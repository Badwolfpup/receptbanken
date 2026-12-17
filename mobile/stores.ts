import type { Aisles, CatalogShelf, PantryIngredient } from '../src/schema.ts'
import type { ShopLine } from './extras.ts'

/**
 * Two stores (the user, 2026-11-28): Willys, where most is bought, and Citygross,
 * bigger, for what Willys lacks. Citygross sells the same Axfood products under the
 * same codes, so a product is assumed to be at Citygross whenever it is at Willys. A line shows
 * the stores it can be bought in; the shopping list is sorted in the chosen store's order.
 */
export type Shop = 'willys' | 'citygross'

export const SHOPS: { id: Shop; name: string; logo: string }[] = [
  { id: 'willys', name: 'Willys', logo: 'butiker/willys.png' },
  { id: 'citygross', name: 'Citygross', logo: 'butiker/citygross.png' },
]

export type ShopData = {
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  /** Saved Willys ingredients the user's Willys does not sell (data/butik.json). */
  notAtWillys: readonly string[]
}

const BOTH: Shop[] = ['willys', 'citygross']
const CITYGROSS: Shop[] = ['citygross']
const numeric = (code: string) => code.replace(/_[A-Z]+$/, '')

/** A shelf product's code: on the line, or (extras saved before the code was kept) in its packshot's name. */
function codeOf(line: ShopLine): string | undefined {
  if (line.code) return numeric(line.code)
  return line.image ? /(\d{6,})\.\w+$/.exec(line.image)?.[1] : undefined
}

/**
 * Where a line can be bought. A saved Willys product the user's Willys does not sell, a shelf
 * product marked so, or a Citygross product: Citygross only. Free text says nothing: no logo.
 * Everything else (table produce, spices, varor, Willys products): both.
 */
export function shopsOf(line: ShopLine, data: ShopData): Shop[] {
  if (line.extra && !line.pantryId && !line.shelf && !line.vara) return []
  const id = line.extra ? line.pantryId : line.key
  const entry = id ? data.pantry.find((p) => p.id === id) : undefined
  if (entry) {
    if (entry.fdcDataType === 'Citygross') return CITYGROSS
    return data.notAtWillys.includes(entry.id) ? CITYGROSS : BOTH
  }
  if (line.shelf) {
    const code = codeOf(line)
    const product = code
      ? data.shelves.find((s) => s.id === line.shelf)?.products.find((p) => numeric(p.code) === code)
      : undefined
    return product?.elsewhere ? CITYGROSS : BOTH
  }
  return BOTH
}

/** The chosen store's walking order; Willys' when Citygross has none (an older PC). */
export const aislesFor = (shop: Shop, willys: Aisles | null, citygross: Aisles | null): Aisles | null =>
  shop === 'citygross' && citygross ? citygross : willys
