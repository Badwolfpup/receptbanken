/**
 * The phone's end of the sync with the desktop program (2026-12-29): the key from the QR code, finding the
 * computer on the wifi, and asking it things sealed (src/sealed.ts, server/lan.ts). The computer proves who
 * it is by answering at all: only the one that showed the code has the key.
 */

import { CapacitorHttp } from '@capacitor/core'
import {
  answerTo, PICTURES, PICTURES_HEADER, QUESTION, readCode, seal, unseal, WRONG_TIME,
  type Answer, type Code, type Question,
} from '../src/sealed.ts'
import { say } from '../src/language.ts'

/** `last`: the address it answered at latest, tried first. */
export type Link = Code & { last?: string }

/** `away`: no answer, not at home or the program is closed. `removed`: the computer does not know this phone. */
export class LinkError extends Error {
  constructor(readonly why: 'away' | 'removed', message: string) {
    super(message)
  }
}

let link: Link | null = null
let save: (link: Link) => void = () => undefined
/** Where the computer has answered since the app was opened. */
let host: string | null = null
/** The computer's clock minus this one's. */
let ahead = 0

export function useLink(saved: Link | null, onChange: (link: Link) => void): void {
  link = saved
  save = onChange
  host = null
}

/** "SM-S921B" out of what Android's browser says of itself: the name in the program's list. */
const phoneName = () => /Android [^;)]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(navigator.userAgent)?.[1] ?? say('Telefon')

const within = <T>(ms: number, promise: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error(say('Inget svar'))), ms)
    promise.then(resolve, reject)
  })

async function askAt(to: Link, address: string, wait: number, method: string, path: string, body?: string, again = true): Promise<Answer> {
  const question: Question = { time: Date.now() + ahead, method, path, name: phoneName(), ...(body ? { body } : {}) }
  const sealed = await seal(to, QUESTION, question)
  const response = await within(
    wait + 30_000,
    CapacitorHttp.post({
      url: `http://${address}:${to.port}/api/synk/${to.id}`,
      headers: { 'Content-Type': 'text/plain' },
      data: sealed,
      responseType: 'text',
      connectTimeout: wait,
      readTimeout: 30_000,
    }),
  )
  if (response.status === 403) throw new LinkError('removed', say('Datorn känner inte igen telefonen. Koppla den igen.'))
  if (response.status !== 200) throw new Error(say('Datorn svarade {0}', response.status))
  const answer = await unseal<Answer>(to, answerTo(sealed), String(response.data))
  if (answer.status !== WRONG_TIME || !again) return answer
  ahead = answer.time - Date.now()
  return askAt(to, address, wait, method, path, body, false)
}

const HELLO = '/api/mobil/hej'

/** The first address that answers as the right computer; `many` at a time. */
async function firstOf(to: Link, addresses: readonly string[], wait: number, many: number): Promise<string | null> {
  const queue = [...addresses]
  let found: string | null = null
  let removed: LinkError | null = null
  const worker = async () => {
    for (let a = queue.shift(); a && !found; a = queue.shift()) {
      try {
        await within(wait * 3, askAt(to, a, wait, 'GET', HELLO))
        found ??= a
      } catch (e) {
        if (e instanceof LinkError) removed = e
      }
    }
  }
  await new Promise<void>((done) => {
    // Not waiting for the slow ones once somebody has answered.
    void Promise.all(Array.from({ length: Math.min(many, addresses.length) }, () => worker().then(() => found && done()))).then(() => done())
  })
  if (!found && removed) throw removed
  return found
}

/** Every address on the same home network: where the computer is after the router has given it another. */
const neighbours = (addresses: readonly string[]): string[] =>
  [...new Set(addresses.map((a) => a.slice(0, a.lastIndexOf('.') + 1)))].flatMap((net) => Array.from({ length: 254 }, (_, i) => `${net}${i + 1}`))

async function find(to: Link, search: boolean): Promise<string> {
  const known = [...new Set([...(to.last ? [to.last] : []), ...to.addresses])]
  let removed: LinkError | null = null
  let at = await firstOf(to, known, 2500, known.length).catch((e: LinkError) => ((removed = e), null))
  if (!at && search) at = await firstOf(to, neighbours(known).filter((a) => !known.includes(a)), 1200, 64).catch(() => null)
  if (at) return at
  throw removed ?? new LinkError('away', say('Når inte datorn. Är Receptbanken öppen på den, och telefonen på samma wifi?'))
}

/** Finds the computer unless it has answered already. `search`: look at every address on the network too. */
export async function reach(search = false): Promise<void> {
  if (!link) throw new LinkError('away', say('Telefonen är inte kopplad till någon dator.'))
  if (host) return
  host = await find(link, search)
  if (host === link.last) return
  link = { ...link, last: host }
  save(link)
}

/** The computer's clock minus this one's. */
export const clockAhead = (): number => ahead

export async function ask(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  const once = async () => {
    await reach()
    try {
      const answer = await askAt(link!, host!, 4000, method, path, body === undefined ? undefined : JSON.stringify(body))
      return { status: answer.status, data: JSON.parse(answer.body) as unknown }
    } catch (e) {
      host = null
      throw e
    }
  }
  // Gone from where it was: looked for once more, which finds it or says in words that it is away. Asked twice does
  // no harm: a change is only taken where the file still is what the phone believes (server/bank-sync.ts).
  return once().catch((e: unknown) => {
    if (e instanceof LinkError) throw e
    return once()
  })
}

/** Where Android fetches the pictures itself, and the note that lets it. */
export async function pictures(): Promise<{ base: string; headers: Record<string, string> }> {
  await reach()
  const note = await seal(link!, PICTURES, { time: Date.now() + ahead })
  return { base: `http://${host}:${link!.port}/api/images/`, headers: { [PICTURES_HEADER]: `${link!.id} ${note}` } }
}

/** "192.168.1.20:8274", for the app's own file, which is open to anyone. */
export const hostPort = (): string | null => (host && link ? `${host}:${link.port}` : null)

/** What the camera read, tried on the computer before it is kept. */
export async function connect(scanned: string): Promise<Link> {
  const code = readCode(scanned)
  if (!code) throw new Error(say('Det är inte koden från Receptbanken på datorn.'))
  try {
    return { ...code, last: await find(code, false) }
  } catch (e) {
    if (e instanceof LinkError && e.why === 'removed') throw new Error(say('Koden gäller inte längre. Visa en ny på datorn.'))
    throw e
  }
}
