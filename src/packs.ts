/**
 * What to buy, as against what is needed (2026-12-28, the user): a thing sold in a pack of a fixed
 * size is bought by the pack — "2 förp. à 500 g", never "1000 g blodpudding". Only what is sold by
 * weight or loose keeps its amount: vegetables, and meat whose trays weigh differently ("ca: 900g").
 */

import { piecesInPack } from './katalog.ts'
import { shownNumber } from './language.ts'
import { isFoodTable, type CatalogShelf, type PantryIngredient } from './schema.ts'
import { isProduct, isSorted } from './servingBase.ts'
import { overridesFor, resolveGrams } from './units.ts'

export type Buy = {
  count: number
  /** "3 dl", "500 g", "24 st". */
  size: string
}

/** One pack: its size in words and as grams, millilitres or pieces — whichever its label is in. */
type Pack = { size: string; grams?: number; ml?: number; pieces?: number }

const GRAMS: Readonly<Record<string, number>> = { g: 1, kg: 1000 }
const ML: Readonly<Record<string, number>> = { ml: 1, cl: 10, dl: 100, l: 1000 }
const SIZE = /(?:^|\s)(ca:?\s*)?(?:(\d+)\s*(?:x|p\/))?(\d+(?:[.,]\d+)?)(?:(ml|cl|dl)\/\d+(?:[.,]\d+)?l|\/(\d+(?:[.,]\d+)?)(kg|g)|\s*(kg|g|ml|cl|dl|l|p|st))$/i

const number = (s: string) => Number(s.replace(',', '.'))
const shown = (n: number) => shownNumber(n, 2)

/**
 * A pack read off the end of a product's name, as the shop writes it: "… 5dl", "… 24p", "… 4x70g",
 * "… 340/285g" (285 without the liquid, which is what a recipe counts), "… 180ml/4l" (makes four
 * litres). Null for none, and for "ca: 900g", which weighs what it weighs.
 */
export function packIn(description: string): Pack | null {
  const m = SIZE.exec(description.trim())
  if (!m || m[1]) return null
  const [, , times, first, concentrate, drained, drainedUnit, plain] = m
  const unit = (concentrate ?? drainedUnit ?? plain)!.toLowerCase()
  const each = drained ? Math.min(number(first!), number(drained)) : number(first!)
  const total = each * (times ? Number(times) : 1)
  if (!(total > 0)) return null
  if (unit === 'p' || unit === 'st') return { size: `${shown(total)} st`, pieces: total }
  const count = piecesInPack(description, `${shown(total)}${unit}`)?.count
  const size = `${shown(total)} ${unit}`
  return unit in GRAMS
    ? { size, grams: total * GRAMS[unit]!, ...(count ? { pieces: count } : {}) }
    : { size, ml: total * ML[unit]! }
}

const VOLUME: Readonly<Record<string, number>> = { krm: 1, tsk: 5, msk: 15, ml: 1, cl: 10, dl: 100, l: 1000 }
const PIECE = new Set(['st', 'skiva'])
/** Goes off, so the smaller pack is better; dry goods are bought in the size the user has chosen. */
const FRESH = new Set(['mejeri', 'kött', 'fisk'])
/** Short of it by no more than this is enough: 390 g of tomatoes for a recipe's 400. */
const ENOUGH = 0.9

/** What is needed of it as a share of one such pack; null when the units do not meet. */
function packsNeeded(needed: ReadonlyMap<string, number>, pack: Pack, entry: PantryIngredient): number | null {
  const all = [...needed]
  const inPieces = all.every(([unit]) => PIECE.has(unit))
  if (inPieces && pack.pieces) return all.reduce((sum, [, q]) => sum + q, 0) / pack.pieces
  // In the pack's own measure when the need is in volume too: no density needed.
  if (pack.ml && all.every(([unit]) => unit in VOLUME)) return all.reduce((sum, [unit, q]) => sum + q * VOLUME[unit]!, 0) / pack.ml
  const weigh = (quantity: number, unit: string) =>
    resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry)).grams
  try {
    const need = all.reduce((sum, [unit, q]) => sum + weigh(q, unit), 0)
    return need / (pack.grams ?? (pack.ml ? weigh(pack.ml / 100, 'dl') : weigh(pack.pieces!, 'st')))
  } catch {
    return null
  }
}

const SOLD = new Set<string | null>(['Willys', 'Citygross', 'Morrisons', 'Knuspr', 'Auchan', 'Consum', 'Tigros', 'Open Food Facts'])

/** The packs it is sold in: the saved product's own, and for fresh things the other usual sizes of that sort. */
function packsOf(entry: PantryIngredient, shelves: readonly CatalogShelf[]): Pack[] {
  const sort = isSorted(entry) ? shelves.flatMap((s) => s.products).find((p) => isProduct(p.code, entry) && p.sizes) : undefined
  const sizes = entry.sizes ?? sort?.sizes ?? []
  // The everyday goods of the other languages come from a table, and have the usual packs beside them.
  if ((isFoodTable(entry.fdcDataType) || entry.fdcDataType === 'USDA') && entry.sizes) return entry.sizes.flatMap((size) => packIn(` ${size}`) ?? [])
  if (!SOLD.has(entry.fdcDataType)) return []
  const own = packIn(entry.fdcDescription)
  if (!own) return []
  if (entry.fdcDataType !== 'Willys' || !FRESH.has(entry.category)) return [own]
  const others = sizes.flatMap((size) => {
    const pack = packIn(` ${size}`)
    return pack && pack.size !== own.size ? [pack] : []
  })
  return [own, ...others]
}

/** How many of which pack to buy: as few as will do, then the size with least left over. Null when it is not sold in packs. */
export function buyOf(
  needed: ReadonlyMap<string, number>,
  entry: PantryIngredient | undefined,
  shelves: readonly CatalogShelf[],
): Buy | null {
  if (!entry) return null
  // A piece short is a piece short; of what is weighed or poured, nearly enough is enough.
  const share = [...needed.keys()].every((unit) => PIECE.has(unit)) ? 1 : ENOUGH
  let best: (Buy & { over: number }) | null = null
  for (const pack of packsOf(entry, shelves)) {
    const need = packsNeeded(needed, pack, entry)
    if (need === null || !(need > 0)) continue
    const count = Math.max(1, Math.ceil(need * share - 1e-6))
    const over = count / need // how much is bought of what is needed
    if (best && (count > best.count || (count === best.count && over >= best.over))) continue
    const size = pack.pieces && [...needed.keys()].every((unit) => PIECE.has(unit)) ? `${pack.pieces} st` : pack.size
    best = { count, size, over }
  }
  if (!best) return null
  const { over: _, ...buy } = best
  return buy
}
