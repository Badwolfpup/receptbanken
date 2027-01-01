/**
 * Which ingredient a line is, in the languages that go by the everyday goods of their country (src/goods.ts): one saved,
 * else a good, else a food in the country's table. `sure` when it is called just that, or is what the word means there.
 */
import { goodCalled, goodWithin, wordsIn, entryOfGood, goodFrom, type Good } from '../src/goods.ts'
import type { From } from '../src/proposal.ts'
import type { PantryIngredient } from '../src/schema.ts'
import { slugifySwedish } from '../scripts/lib/pantry.ts'
import { foodCalled, foodEntry } from './foodTable.ts'
import { bareName, coreOf, meaningOf, shorterNames, type LineWords } from './lineWords.ts'

export type Found = { from: From; entry: PantryIngredient; sure: boolean }

export async function findGood(raw: string, name: string, unit: string | null, pantry: readonly PantryIngredient[], w: LineWords): Promise<Found | null> {
  const full = bareName(name, w)
  const core = coreOf(full, w)
  const key = (s: string) => wordsIn(s).sort().join(' ')
  const saved = (e: PantryIngredient, sure: boolean): Found => ({ from: { saved: e.id }, entry: e, sure })
  const ofGood = (good: Good, sure: boolean): Found => {
    const mine = pantry.find((p) => p.fdcId === good.source[1] && p.fdcDataType === good.source[0])
    return mine ? saved(mine, sure) : { from: goodFrom(good), entry: entryOfGood(good, slugifySwedish(good.name)), sure }
  }
  const called = (n: string, sure: boolean): Found | null => {
    const k = key(n)
    if (!k) return null
    const mine = pantry.find((p) => !p.unlisted && [p.name, ...p.aliases].some((x) => key(x) === k))
    if (mine) return saved(mine, sure)
    const good = goodCalled(n)
    return good ? ofGood(good, sure) : null
  }
  const means = (n: string, sure: boolean): Found | null => {
    const said = meaningOf(n, w)
    return said ? called(said, sure) : null
  }

  // "1 chicken", "a 1.6kg free-range chicken": a whole one.
  const all = unit === null || unit === 'st' || unit === 'kg' || /(?<!\p{L})(?:whole|ganz(?:e[rsn]?)?|enti?[eè]re?|enter[oa]|inter[oa])(?!\p{L})/iu.test(raw) ? w.counted[wordsIn(core).join(' ')] : undefined
  const allOfIt = all ? called(all, true) : null
  if (allOfIt) return allOfIt

  // A herb by the spoon is dried unless it says fresh, by the bunch the other way round; "a tin of peaches" is tinned ones.
  const spooned = w.dried.test(raw) || ((unit === 'tsk' || unit === 'krm' || unit === 'nypa') && !w.fresh.test(raw))
  const kinds = [...(w.kept.test(raw) || unit === 'burk' ? w.tinned : []), ...(spooned ? w.spooned : []), ...(w.dried.test(raw) ? [] : [...w.bunched, ...(['knippe', 'kvist', 'blad', 'stjälk'].includes(unit ?? '') ? (w.sprigged ?? []) : [])])]
  for (const kind of kinds) {
    const hit = called(`${kind} ${core}`, true)
    if (hit) return hit
  }
  // "fresh bay leaves" is bay leaves, though a leaf is mostly how something is cut.
  for (const n of [full, ...shorterNames(full, w), core]) {
    const hit = called(n, true) ?? means(n, true)
    if (hit) return hit
  }
  const id = await foodCalled(core)
  if (id !== null) {
    const title = core.charAt(0).toUpperCase() + core.slice(1)
    return { from: { slv: id, name: title, category: 'skafferi' }, entry: await foodEntry(id, title), sure: true }
  }
  // Every word of a longer name that is known: "free-range chicken breast fillets with herbs".
  const words = wordsIn(full)
  // What it is stands last (in the Romance languages first): tikka masala paste with chicken in its name is no chicken.
  const heads = w.headFirst ? wordsIn(core).slice(0, 1) : wordsIn(core).slice(-1)
  const within = pantry
    .filter((p) => !p.unlisted)
    .flatMap((p) => [p.name, ...p.aliases].map((n) => ({ p, own: wordsIn(n) })))
    .filter(({ own }) => own.length > 0 && own.every((x) => words.includes(x)) && heads.every((x) => own.includes(x)))
    .sort((a, b) => b.own.length - a.own.length)[0]
  const good = goodWithin(full, heads)
  if (within && (!good || within.own.length >= wordsIn(good.name).length)) return saved(within.p, false)
  if (good) return ofGood(good, false)
  // The last words say what it is, and those before them which.
  const left = core.split(' ').filter(Boolean)
  for (const n of left.map((_, i) => (w.headFirst ? left.slice(0, left.length - i) : left.slice(i)).join(' ')).slice(1)) {
    const hit = called(n, false) ?? means(n, false) ?? kinds.map((k) => called(`${k} ${n}`, false)).find(Boolean)
    if (hit) return hit
  }
  return null
}
