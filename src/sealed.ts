/**
 * What the phone and the program say to each other over the home network (2026-12-29), sealed with the
 * key the phone was given in the QR code: nobody else on the network can read it, change it or make it up,
 * and the key itself is never sent. AES-256-GCM over gzipped JSON, the same code on both sides.
 *
 * `about` is what the message is for, and is sealed in with it: a question cannot be sent back as an
 * answer, nor one answer be passed off as the answer to another question.
 */

/** One phone's own: `key` is 32 random bytes, base64url. */
export type Key = { id: string; key: string }

type Bytes = Uint8Array<ArrayBuffer>

const text = new TextEncoder()

function toBase64(bytes: Bytes): string {
  let out = ''
  // In pieces: a few megabytes are too many arguments for one call.
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(out)
}
const fromBase64 = (base64: string): Bytes => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))

export const toBase64Url = (bytes: Bytes): string => toBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const fromBase64Url = (s: string): Bytes => fromBase64(s.replaceAll('-', '+').replaceAll('_', '/'))

export const randomText = (bytes: number): string => toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)))

async function through(bytes: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
}

const keyOf = ({ key }: Key) => crypto.subtle.importKey('raw', fromBase64Url(key), 'AES-GCM', false, ['encrypt', 'decrypt'])
const aes = ({ id }: Key, iv: Bytes, about: string) => ({ name: 'AES-GCM', iv, additionalData: text.encode(`receptbanken 1 ${id} ${about}`) })

const IV = 12

export async function seal(key: Key, about: string, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV))
  const packed = await through(text.encode(JSON.stringify(value)), new CompressionStream('gzip'))
  const sealed = new Uint8Array(await crypto.subtle.encrypt(aes(key, iv, about), await keyOf(key), packed))
  const whole = new Uint8Array(IV + sealed.length)
  whole.set(iv)
  whole.set(sealed, IV)
  return toBase64(whole)
}

/** Throws when it was sealed with another key, for something else, or changed on the way. */
export async function unseal<T>(key: Key, about: string, sealed: string): Promise<T> {
  const whole = fromBase64(sealed)
  const packed = new Uint8Array(await crypto.subtle.decrypt(aes(key, whole.slice(0, IV), about), await keyOf(key), whole.slice(IV)))
  return JSON.parse(new TextDecoder().decode(await through(packed, new DecompressionStream('gzip')))) as T
}

/** What tells one sealed message from every other: its random beginning. */
export const markOf = (sealed: string): string => sealed.slice(0, (IV / 3) * 4)

export const QUESTION = 'fraga'
export const answerTo = (question: string): string => `svar ${markOf(question)}`
/** The pictures are fetched one by one by Android itself, each with this sealed note in a header. */
export const PICTURES = 'bilder'
export const PICTURES_HEADER = 'X-Receptbanken'

export type Question = {
  /** Milliseconds, by the computer's clock: an old question sent again is not answered. */
  time: number
  method: string
  /** With its query. */
  path: string
  /** JSON as text. */
  body?: string
  /** What the phone calls itself, for the list of connected phones. */
  name?: string
}
export type Answer = { status: number; body: string; time: number }

/** The phone's clock was too far off: ask again with the time in the answer. */
export const WRONG_TIME = 425

// --- the QR code -------------------------------------------------------------------

export type Code = Key & { port: number; addresses: string[] }

export const writeCode = ({ id, key, port, addresses }: Code): string => `receptbanken:1:${id}:${key}:${port}:${addresses.join(',')}`

export function readCode(scanned: string): Code | null {
  const m = /^receptbanken:1:([\w-]{8,32}):([\w-]{43}):(\d{2,5}):((?:\d{1,3}\.){3}\d{1,3}(?:,(?:\d{1,3}\.){3}\d{1,3})*)$/.exec(scanned.trim())
  return m && { id: m[1]!, key: m[2]!, port: Number(m[3]), addresses: m[4]!.split(',') }
}
