/**
 * The key and the money (2026-12-30). Where they are kept is the device's own business: the desktop program and
 * the phone app each hand over a store that encrypts (desktop/ai.ts, mobile/bank/ai.ts). Nothing of it is in the
 * bank, so it is in no backup, sync or commit. A program that hands over none has no AI, and says so.
 */
import { isSwedish, say } from '../../src/language.ts'
import { findKey, giveKey, isPasted } from '../../scripts/lib/env.ts'
import { searchPhotos } from '../../scripts/lib/pexels.ts'
import { searchFoods } from '../../scripts/lib/usda.ts'
import { MOST, OTHER_KEYS, type AiCall, type AiJob, jobName, type AiStatus, type OtherKey } from '../../src/aiJobs.ts'
import { MODEL } from '../../src/aiModels.ts'
import { AiError, tryKey, type Purse } from './client.ts'

type Kept = 'nyckel' | 'kassa' | OtherKey
export type AiHost = {
  read: (name: Kept) => Promise<string | null>
  /** Null takes it away. */
  write: (name: Kept, text: string | null) => Promise<void>
  /** Asks for the device's own unlock (fingerprint, face, PIN). True also where the device has none. */
  unlock: (why: string) => Promise<boolean>
}

type Ledger = { ceiling: number; months: Record<string, number>; calls: AiCall[] }
const START: Ledger = { ceiling: 10, months: {}, calls: [] }
const KEPT_CALLS = 20
/** The dearest an ordinary question gets, in dollars: with less than that left it is not asked. */
const ROOM = 0.3

/** As the clients ask for them (scripts/lib/pexels.ts, usda.ts). */
const NAMED: Record<OtherKey, string> = { pexels: 'PEXELS_API_KEY', usda: 'USDA_API_KEY' }

let host: AiHost | null = null
let key: string | null = null
let ledger = START
let opened: Promise<void> | null = null

/** Laga-läget has clips in Swedish only (src/clipsOn.ts): where it has none, none are asked for, nor paid for. */
export const wantsClips = (): boolean => host !== null && isSwedish()

export function setAiHost(next: AiHost): void {
  // The program can keep a key, but nobody has chosen what to ask with it (src/aiModels.ts).
  if (!MODEL) return
  host = next
  opened = null
}

function open(): Promise<void> {
  const from = host
  if (!from) return Promise.resolve()
  return (opened ??= (async () => {
    key = await from.read('nyckel').catch(() => null)
    for (const name of OTHER_KEYS) giveKey(NAMED[name], await from.read(name).catch(() => null))
    const kept = await from.read('kassa').catch(() => null)
    try {
      ledger = kept ? { ...START, ...(JSON.parse(kept) as Ledger) } : START
    } catch {
      ledger = START
    }
  })())
}

/** The user's own month, not Greenwich's. */
const month = (at = new Date()): string => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`
const spentNow = (): number => ledger.months[month()] ?? 0

async function keep(next: Ledger): Promise<void> {
  ledger = next
  await host?.write('kassa', JSON.stringify(next))
}

/** For what goes to Pexels or USDA without an AI: the keys are in place. */
export const openKeys = open

/** Tried first, like the AI's. */
export async function setOtherKey(name: OtherKey, text: string): Promise<void> {
  const to = mustHave()
  await open()
  const wanted = text.trim()
  if (!/^[\x21-\x7e]{20,200}$/.test(wanted)) throw new AiError(say('Det där ser inte ut som en nyckel. Kopiera hela, utan mellanslag.'))
  const before = await to.read(name).catch(() => null)
  giveKey(NAMED[name], wanted)
  try {
    await (name === 'pexels' ? searchPhotos('dinner', 1) : searchFoods('salt', { pageSize: 1 }))
    await to.write(name, wanted)
  } catch (error) {
    giveKey(NAMED[name], before)
    throw new AiError(/\b40[13]\b/.test((error as Error).message) ? say('Tjänsten känner inte igen nyckeln.') : say('Det gick inte att prova nyckeln: {0}', (error as Error).message))
  }
}

export async function dropOtherKey(name: OtherKey): Promise<void> {
  await mustHave().write(name, null)
  giveKey(NAMED[name], null)
}

export async function aiState(): Promise<Omit<AiStatus, 'jobs'>> {
  await open()
  const keys = Object.fromEntries(OTHER_KEYS.map((name) => [name, isPasted(NAMED[name]) ? 'here' : findKey(NAMED[name]) ? 'file' : null])) as AiStatus['keys']
  return { on: host !== null, ready: host !== null && key !== null, ceiling: ledger.ceiling, spent: spentNow(), calls: ledger.calls, keys }
}

const mustHave = (): AiHost => {
  if (!host) throw new AiError(say('Ingen AI är inkopplad.'))
  return host
}

/** Tried first, which costs nothing: a key that does not work is not kept. */
export async function setKey(text: string): Promise<void> {
  const to = mustHave()
  await open()
  const wanted = text.trim()
  await tryKey(wanted)
  await to.write('nyckel', wanted)
  key = wanted
}

export async function dropKey(): Promise<void> {
  const from = mustHave()
  await open()
  await from.write('nyckel', null)
  key = null
}

/** Down is always allowed; up asks for the device's unlock, so that nobody who borrows it can. */
export async function setCeiling(dollars: number): Promise<void> {
  const { unlock } = mustHave()
  await open()
  if (!Number.isInteger(dollars) || dollars < 1 || dollars > MOST) throw new AiError(say('Taket kan vara 1–{0} dollar.', MOST))
  if (dollars > ledger.ceiling && !(await unlock(say('Höj taket för AI till {0} dollar i månaden', dollars)))) {
    throw new AiError(say('Taket är som det var, eftersom upplåsningen avbröts.'))
  }
  await keep({ ...ledger, ceiling: dollars })
}

/** The key and the count for one job. */
export async function purseFor(job: AiJob): Promise<Purse> {
  mustHave()
  await open()
  if (key === null) throw new AiError(say('Det finns ingen nyckel till AI-tjänsten. Klistra in den i Inställningar.'))
  return {
    key,
    before: () => {
      if (spentNow() + ROOM > ledger.ceiling) throw new AiError(say('Ditt tak på {0} dollar för månaden är nått. Du kan höja det i Inställningar.', ledger.ceiling))
    },
    spent: (_, dollars) => {
      job.dollars += dollars
      const now = month()
      const [last] = ledger.calls
      const at = new Date(job.startedAt).toISOString()
      // The questions for one recipe are one line.
      const calls = last?.at === at ? [{ ...last, what: jobName(job) || last.what, dollars: last.dollars + dollars }, ...ledger.calls.slice(1)] : [{ at, what: jobName(job), dollars }, ...ledger.calls]
      void keep({ ...ledger, months: { ...ledger.months, [now]: spentNow() + dollars }, calls: calls.slice(0, KEPT_CALLS) }).catch(() => undefined)
    },
  }
}

/** The recipe's name in the list of what has been paid for, once it has one. */
export async function nameCall(job: AiJob): Promise<void> {
  const at = new Date(job.startedAt).toISOString()
  if (ledger.calls[0]?.at === at) await keep({ ...ledger, calls: [{ ...ledger.calls[0], what: jobName(job) }, ...ledger.calls.slice(1)] })
}
