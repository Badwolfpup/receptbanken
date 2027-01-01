/**
 * The everyday goods of a language's country (src/sprak/varor/): what they are called there, their figures out of that
 * country's food table, the category they lie in, how they are measured and what one or a spoonful of them weighs. It is
 * what "2 onions" is read by, and what is offered before the table itself. Nothing of it is in a bank until a recipe has it.
 * Swedish has word lists of its own (server/words.ts, src/rough.ts, src/foodKinds.ts), made for Livsmedelsverket's table.
 */

import { isoDay, language, say, type Language } from './language.ts'
import { SCHEMA_VERSION, type FdcDataType, type PantryIngredient } from './schema.ts'
import { bare, wordsOf } from './sprak/ordform.ts'
import DE_GOODS from './sprak/varor/de.json'
import EN_GOODS from './sprak/varor/en.json'
import ES_GOODS from './sprak/varor/es.json'
import FR_GOODS from './sprak/varor/fr.json'
import IT_GOODS from './sprak/varor/it.json'

export type Good = {
  name: string
  aliases?: string[]
  /** The table, the record's number there (a last figure added: penne and fusilli are one record) and its wording. */
  source: [Exclude<FdcDataType, null>, number, string]
  /** kcal, protein, carbs, fat, fiber, sugar, satFat, sodium. */
  per100g: [number, number, number, number, number | null, number | null, number | null, number | null]
  category: string
  shelf?: string
  units: string[]
  quantity: number
  piece?: number
  density?: number
  edible?: number
  sizes?: string[]
}

const listed = (goods: unknown) => goods as readonly Good[]
const GOODS: Readonly<Record<Language, readonly Good[]>> = { sv: [], en: listed(EN_GOODS), de: listed(DE_GOODS), fr: listed(FR_GOODS), es: listed(ES_GOODS), it: listed(IT_GOODS) }
export const goodsHere = (): readonly Good[] => GOODS[language()]

/** Its words, each in the singular. */
export const wordsIn = (text: string): string[] => wordsOf(text, language())

type Known = { good: Good; words: string[]; own: boolean }
let known: { of: Language; names: Known[]; exact: Map<string, Good> } | null = null
const keyOf = (words: readonly string[]) => [...words].sort().join(' ')
function names() {
  if (known?.of === language()) return known
  const list = goodsHere().flatMap((good) => [good.name, ...(good.aliases ?? [])].map((n, i) => ({ good, words: wordsIn(n), own: i === 0 })))
  const exact = new Map<string, Good>()
  // Its own name before another's nickname.
  for (const { good, words } of [...list].sort((a, b) => Number(b.own) - Number(a.own))) if (!exact.has(keyOf(words))) exact.set(keyOf(words), good)
  return (known = { of: language(), names: list, exact })
}

/** The good that is called just this, whichever way round it is said. */
export const goodCalled = (name: string): Good | undefined => names().exact.get(keyOf(wordsIn(name)))

/** The good whose whole name is in this one, "large free-range eggs"; the one most is said of, then the one named first. `heads` are words it must have. */
export function goodWithin(name: string, heads: readonly string[] = []): Good | undefined {
  const words = wordsIn(name)
  let best: { good: Good; first: number; count: number } | null = null
  for (const { good, words: own } of names().names) {
    const at = own.map((w) => words.indexOf(w))
    if (at.length === 0 || at.includes(-1) || !heads.every((h) => own.includes(h))) continue
    const first = Math.min(...at)
    if (!best || own.length > best.count || (own.length === best.count && first < best.first)) best = { good, first, count: own.length }
  }
  return best?.good
}

/** The one a proposal names: its source and number. */
export const goodOf = (key: string): Good | undefined => goodsHere().find((g) => `${g.source[0]}-${g.source[1]}` === key)
export const goodFrom = (good: Good): { good: string } => ({ good: `${good.source[0]}-${good.source[1]}` })

let offered: { of: Language; pantry: readonly PantryIngredient[]; all: readonly PantryIngredient[] } | null = null
/** The bank's varor, and those of the country it has not got yet as they will be saved: what a recipe can be made of. */
export function withGoods(pantry: readonly PantryIngredient[]): readonly PantryIngredient[] {
  if (goodsHere().length === 0) return pantry
  if (offered?.of === language() && offered.pantry === pantry) return offered.all
  const has = new Set(pantry.map((p) => `${p.fdcDataType}-${p.fdcId}`)), ids = new Set(pantry.map((p) => p.id))
  const more = goodsHere().filter((g) => !has.has(goodFrom(g).good)).map((g) => {
    const id = slugOfName(g.name)
    let free = id
    for (let n = 2; ids.has(free); n++) free = `${id}-${n}`
    ids.add(free)
    return entryOfGood(g, free)
  })
  offered = { of: language(), pantry, all: [...pantry, ...more] }
  return offered.all
}

/** For the search: every word begins one of its own, those with the shortest name first. */
export function goodsLike(query: string, most = 8): Good[] {
  const wanted = wordsIn(query)
  if (wanted.join('').length < 2) return []
  const fits = (words: readonly string[]) => wanted.every((w) => words.some((x) => x.startsWith(w)))
  const found = new Map<Good, number>()
  for (const { good, words, own } of names().names) {
    if (!fits(words)) continue
    const weight = words.length * 2 + (words[0]!.startsWith(wanted[0]!) ? 0 : 1) + (own ? 0 : 1)
    if (weight < (found.get(good) ?? Infinity)) found.set(good, weight)
  }
  return [...found].sort((a, b) => a[1] - b[1] || a[0].name.length - b[0].name.length).slice(0, most).map(([good]) => good)
}

/** The id it will have, if nobody has it. */
export const slugOfName = (name: string): string => bare(name, language()).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** The good as the ingredient it will be saved as. */
export function entryOfGood(good: Good, id: string): PantryIngredient {
  const [kcal, protein, carbs, fat, fiber, sugar, satFat, sodium] = good.per100g
  const today = isoDay(new Date())
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name: good.name,
    aliases: good.aliases ?? [],
    category: good.category,
    ...(good.shelf ? { shelf: good.shelf } : {}),
    fdcId: good.source[1],
    fdcDataType: good.source[0],
    fdcDescription: good.source[2],
    per100g: { kcal, protein, carbs, fat, fiber, sugar, satFat, sodium },
    portions: [],
    units: good.units,
    defaultQuantity: good.quantity,
    pieceGrams: good.piece ?? null,
    pieceGramsNote: good.piece ? say('vad en brukar väga') : '',
    density: good.density ?? null,
    densityNote: good.density ? say('vad ett mått av den brukar väga') : '',
    ...(good.edible ? { edibleShare: good.edible } : {}),
    ...(good.sizes ? { sizes: good.sizes } : {}),
    image: null,
    notes: say('Sparad när ett recept hämtades {0}.', today),
    resolvedAt: today,
  }
}
