/**
 * The phones that may talk to this bank (data/telefoner.json, 2026-12-29). Each has a key of its own,
 * handed over in a QR code on the screen (src/sealed.ts), and can be taken off the list. The file holds
 * the keys: it is not in git, not in the backup file and never shared.
 */

import { existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { z } from 'zod'
import { readText, writeJson } from '../scripts/lib/files.ts'
import { PHONES_PATH } from '../scripts/lib/paths.ts'
import { answerTo, markOf, PICTURES, QUESTION, randomText, seal, unseal, writeCode, WRONG_TIME, type Answer, type Key, type Question } from '../src/sealed.ts'
import { say } from '../src/language.ts'

const PhoneSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  added: z.string(),
  /** ISO time it last synced. */
  seen: z.string(),
})
type Phone = z.infer<typeof PhoneSchema>
const PhonesSchema = z.object({ schemaVersion: z.literal(1), phones: z.array(PhoneSchema) })

const readPhones = (): Phone[] => (existsSync(PHONES_PATH) ? PhonesSchema.parse(JSON.parse(readText(PHONES_PATH))).phones : [])
const writePhones = (phones: readonly Phone[]) => writeJson(PHONES_PATH, { schemaVersion: 1, phones })

export const LAN_PORT = Number(process.env.RECEPTBANKEN_LAN_PORT ?? 8274)

/** How the listener is doing, so the page does not show a code that leads nowhere. */
export const listener: { state: 'off' | 'open' | 'busy'; start?: () => void } = { state: 'off' }

/** A code on the screen, not yet scanned. Only the last one shown is good, and not for long. */
let waiting: (Key & { until: number }) | null = null
const WAIT = 10 * 60_000

/** This computer's addresses at home, the likeliest first: 172.… is most often a virtual one of its own. */
function homeAddresses(): string[] {
  if (process.env.RECEPTBANKEN_DOLD) return ['127.0.0.1'] // a trial is heard by this computer alone
  const rank = (a: string) => (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : 2)
  return Object.values(networkInterfaces())
    .flatMap((all) => all ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address))
    .map((a) => a.address)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 4)
}

export function newCode(): { code: string; id: string; until: number } {
  const addresses = homeAddresses()
  if (addresses.length === 0) throw new Error(say('Datorn är inte ansluten till något hemnätverk.'))
  listener.start?.()
  waiting = { id: randomText(9), key: randomText(32), until: Date.now() + WAIT }
  return { code: writeCode({ ...waiting, port: LAN_PORT, addresses }), id: waiting.id, until: waiting.until }
}

export const listPhones = () => ({ listening: listener.state, phones: readPhones().map(({ key: _, ...phone }) => phone) })

export function removePhone(id: string): boolean {
  const phones = readPhones()
  if (!phones.some((p) => p.id === id)) return false
  writePhones(phones.filter((p) => p.id !== id))
  return true
}

const isWaiting = (id: string) => (waiting && waiting.id === id && waiting.until > Date.now() ? waiting : null)
const keyFor = (id: string): Key | null => readPhones().find((p) => p.id === id) ?? isWaiting(id)

/** The phone was here: on the list the first time, and otherwise its time, at most once a minute. */
function noteSeen(id: string, name: string | undefined): void {
  const now = new Date().toISOString()
  const phones = readPhones()
  const phone = phones.find((p) => p.id === id)
  const code = isWaiting(id)
  if (phone && Date.parse(now) - Date.parse(phone.seen) > 60_000) writePhones(phones.map((p) => (p === phone ? { ...p, seen: now } : p)))
  if (phone || !code) return
  writePhones([...phones, { id, key: code.key, name: name?.trim().slice(0, 40) || say('Telefon'), added: now, seen: now }])
  waiting = null
}

/** How far off a question's time may be, and so how long one is remembered so it is not answered twice. */
const WINDOW = 5 * 60_000
const answered = new Map<string, number>()

/** Asked before the question itself is read off the network. */
export const knows = (id: string): boolean => keyFor(id) !== null

/** Null when it is not from a phone of ours: nothing is said about why. */
export async function answerPhone(
  id: string,
  sealed: string,
  run: (question: Question) => Promise<{ status: number; body: string }>,
): Promise<string | null> {
  const key = keyFor(id)
  if (!key) return null
  let question: Question
  try {
    question = await unseal<Question>(key, QUESTION, sealed)
  } catch {
    return null
  }
  const time = Date.now()
  const reply = (status: number, body: string) => seal(key, answerTo(sealed), { status, body, time } satisfies Answer)
  if (Math.abs(question.time - time) > WINDOW) return reply(WRONG_TIME, '{}')
  for (const [mark, at] of answered) if (time - at > 2 * WINDOW) answered.delete(mark)
  if (answered.has(markOf(sealed))) return null
  answered.set(markOf(sealed), time)
  noteSeen(id, question.name)
  const { status, body } = await run(question)
  return reply(status, body)
}

/** A picture is asked for with the phone's id and a sealed time, good for an hour. */
export async function mayHavePictures(header: string | string[] | undefined): Promise<boolean> {
  const [id, sealed] = String(header ?? '').split(' ')
  const key = id && sealed ? keyFor(id) : null
  if (!key) return false
  try {
    const { time } = await unseal<{ time: number }>(key, PICTURES, sealed!)
    return Math.abs(Date.now() - time) < 60 * 60_000
  } catch {
    return false
  }
}

/** Otherwise the program keeps off the network, and Windows has nothing to ask about. */
export const hasPhones = (): boolean => readPhones().length > 0
