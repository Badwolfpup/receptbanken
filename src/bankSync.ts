/**
 * How two copies of the bank become one (2026-12-29, the user: all of it both ways, and where both have
 * changed the same thing the latest wins). The phone does the comparing (mobile/bank/sync.ts): it remembers
 * what each file was when the two were last alike, so it knows who has changed what. The computer only says
 * what it has and takes what it is given (server/bank-sync.ts).
 */

/** Raised when an older app or program could spoil what a newer one has written. */
export const SYNC_FORMAT = 4

/** `time`: when it was last written, in milliseconds. */
export type Mark = { hash: string; time: number }
export type BankState = {
  format: number
  files: Record<string, Mark>
  /** Every picture and its version. */
  pictures: Record<string, string>
  /** Of all the above: sent back next time, and answered with `same` when it still holds. */
  mark: string
}
/** `was`: what the sender believes is there now; nothing is written when that is wrong. Null text takes the file away. */
export type FileChange = { path: string; text: string | null; was: string | null }

export type Plan = {
  /** To the computer: new, changed or taken away here. */
  send: string[]
  /** From the computer, likewise. */
  fetch: string[]
  /** Changed on both sides. */
  both: string[]
  /** Alike already. */
  same: string[]
}

export function compare(mine: Readonly<Record<string, Mark>>, theirs: Readonly<Record<string, Mark>>, last: Readonly<Record<string, string>>): Plan {
  const plan: Plan = { send: [], fetch: [], both: [], same: [] }
  for (const path of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(last)])) {
    const [here, there, before] = [mine[path]?.hash, theirs[path]?.hash, last[path]]
    if (here === there) plan.same.push(path)
    else if (there === before) plan.send.push(path)
    else if (here === before) plan.fetch.push(path)
    else plan.both.push(path)
  }
  return plan
}

// --- the files that are lists --------------------------------------------------------------

type Json = unknown
const isObject = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v)
/** What tells one entry in a list from the others, per file and list. */
const KEYS: Readonly<Record<string, Record<string, (entry: Record<string, Json>) => string>>> = {
  'data/plan.json': { entries: (e) => `${e['date']} ${e['meal'] ? 0 : 1}` },
  'data/weight.json': { entries: (e) => String(e['date']) },
  'data/inkopslista.json': { items: (e) => String(e['id']) },
  'data/onskade-varor.json': { added: (e) => String(e['id']), done: (e) => String(e['name']).toLowerCase() },
  'data/receptko.json': { items: (e) => String(e['slug']) },
  'data/sokningar.json': { items: (e) => String(e['q']).toLowerCase() },
  'data/installningar.json': {},
}
/** Kept in order of date, a day's lunch before its dinner, as the program writes them. */
const BY_DATE = ['data/plan.json', 'data/weight.json']

/** Files whose parts are merged one by one; any other is one thing, and the latest is taken whole. */
export const isList = (path: string): boolean => path in KEYS

const alike = (a: Json, b: Json) => JSON.stringify(a) === JSON.stringify(b)

/** Three ways: what only one side has changed is that side's, and `mineIsLater` settles the rest. */
function mergeMaps(before: ReadonlyMap<string, Json>, mine: ReadonlyMap<string, Json>, theirs: ReadonlyMap<string, Json>, pick: (key: string, was: Json, here: Json, there: Json) => Json): Map<string, Json> {
  const out = new Map<string, Json>()
  for (const key of new Set([...theirs.keys(), ...mine.keys()])) {
    const [was, here, there] = [before.get(key), mine.get(key), theirs.get(key)]
    const value = alike(here, there) || alike(here, was) ? there : alike(there, was) ? here : pick(key, was, here, there)
    if (value !== undefined) out.set(key, value)
  }
  return out
}

export function mergeList(path: string, before: string | null, mine: string, theirs: string, mineIsLater: boolean): string {
  // At the first sync a phone's settings are what its first page guessed: the computer's stand, but for what it has not decided.
  const first = before === null && path === 'data/installningar.json'
  const later = (here: Json, there: Json) => (first ? (there ?? here) : here === undefined ? there : there === undefined ? here : mineIsLater ? here : there)
  const entries = (v: Json) => new Map(Object.entries(isObject(v) ? v : {}))
  const listed = (v: Json, key: (entry: Record<string, Json>) => string) => new Map((Array.isArray(v) ? v : []).map((e) => [key(e as Record<string, Json>), e as Json]))
  const [was, here, there] = [before === null ? {} : JSON.parse(before), JSON.parse(mine), JSON.parse(theirs)].map(entries) as [Map<string, Json>, Map<string, Json>, Map<string, Json>]
  const merged = mergeMaps(was, here, there, (name, w, h, t) => {
    const key = KEYS[path]![name]
    if (key) {
      const all = [...mergeMaps(listed(w, key), listed(h, key), listed(t, key), (_, _w, a, b) => later(a, b))]
      if (BY_DATE.includes(path)) all.sort(([a], [b]) => a.localeCompare(b))
      return all.map(([, entry]) => entry)
    }
    // One level down: "Varor du alltid byter", and what each fetched file held.
    if (isObject(h) && isObject(t) && name !== 'band') return Object.fromEntries(mergeMaps(entries(w), entries(h), entries(t), (_, _w, a, b) => later(a, b)))
    return later(h, t)
  })
  return `${JSON.stringify(Object.fromEntries(merged), null, 2)}\n`
}
