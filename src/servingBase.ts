/**
 * Which shelves a row belongs to, and what counts as a dish's base under "Till servering".
 * No page code here: the server and the scripts put steps together from it too (src/stepPlan.ts).
 */

import type { CatalogShelf, PantryIngredient } from './schema.ts'

/** The numeric part of a Willys code, which is what a saved ingredient stores in fdcId. */
export const willysNumber = (code: string): number => Number(code.replace(/_[A-Z]+$/, ''))

export type SourceRef = { fdcDataType: string | null; fdcId: number | null }

/** The record a shelf product's code stands for. */
export const sourceOf = (code: string): { fdcDataType: 'Willys'; fdcId: number } => ({ fdcDataType: 'Willys', fdcId: willysNumber(code) })
export const sourceKey = ({ fdcDataType, fdcId }: SourceRef): string => `${fdcDataType}:${fdcId}`
/** One kept as a shelf's product is. */
export const isSorted = ({ fdcDataType }: SourceRef): boolean => fdcDataType === 'Willys'
/** The row or saved ingredient is this product. */
export const isProduct = (code: string, ref: SourceRef): boolean => {
  if (!isSorted(ref)) return false
  const source = sourceOf(code)
  return source.fdcId === ref.fdcId && source.fdcDataType === ref.fdcDataType
}

/** The saved ingredient a recipe row was priced from, by the (source, id) pair. */
export const entryFor = (row: SourceRef, pantry: readonly PantryIngredient[]): PantryIngredient | undefined =>
  row.fdcId === null ? undefined : pantry.find((p) => p.fdcId === row.fdcId && p.fdcDataType === row.fdcDataType)

/** The ingredient lies on this shelf: it says so itself, or it is one of the shelf's products, or is named in `appliesTo`. */
export const shelfHas = (shelf: CatalogShelf, entry: PantryIngredient): boolean =>
  entry.shelf === shelf.id ||
  shelf.appliesTo.includes(entry.id) ||
  shelf.products.some((p) => isProduct(p.code, entry))

/**
 * Shelves that can stand in for a row's product: the product is on the shelf,
 * or the shelf names the saved ingredient in `appliesTo` (raw chicken from
 * Livsmedelsverket on the kyckling shelf) — and the shelves grouped with those
 * (kyckling med ben beside kyckling). Only shelves that can be chosen from.
 */
export function shelvesFor(row: SourceRef, pantry: readonly PantryIngredient[], shelves: readonly CatalogShelf[]): CatalogShelf[] {
  const entry = entryFor(row, pantry)
  const direct = shelves.filter(
    (shelf) =>
      shelf.ingredient &&
      !shelf.mixed &&
      ((entry && shelfHas(shelf, entry)) ||
        shelf.products.some((p) => isProduct(p.code, row))),
  )
  const groups = new Set(direct.flatMap((s) => (s.group ? [s.group] : [])))
  // The row's own shelves first, so its tab comes first.
  return [...direct, ...shelves.filter((s) => !direct.includes(s) && s.ingredient && s.group && groups.has(s.group))]
}

/** The part of a recipe that holds what the dish is eaten with. */
export const SERVING_SECTION = 'Till servering'

/**
 * The kinds of base a dish is eaten with, as tabs in that order: each a
 * shelf and the saved ingredient that stands for it. A row under "Till
 * servering" whose product is on one of these shelves can become any of them,
 * whatever the recipe was written with (the user, 2026-10-29).
 */
export const SERVING_KINDS = [
  { shelf: 'ris', entry: 'ris' },
  { shelf: 'pasta', entry: 'pasta' },
  { shelf: 'nudlar', entry: 'nudlar' },
  { shelf: 'potatis', entry: 'potatis' },
  { shelf: 'matbrod', entry: 'butiksbakat-smabrod' },
] as const

/** A base under "Till servering": the row gets the four tabs. */
export const isServingBase = (
  row: SourceRef & { section?: string },
  pantry: readonly PantryIngredient[],
  shelves: readonly CatalogShelf[],
): boolean =>
  row.section === SERVING_SECTION &&
  shelvesFor(row, pantry, shelves).some((s) => SERVING_KINDS.some((k) => k.shelf === s.id))

/**
 * Spices and water go last in an ingredient list: a pinch of salt or a glass
 * from the tap is never the product anyone is choosing, and the list reads
 * better with the real ingredients first. Display order only — the recipe
 * file keeps its own.
 */
export const goesLast = (entry: PantryIngredient | undefined, name: string): boolean =>
  entry?.category === 'kryddor' || entry?.id === 'vatten' || /^vatten\b/i.test(name)

/** Stable: the order within each group is unchanged. */
export const lastToBottom = <T,>(items: readonly T[], last: (item: T) => boolean): T[] => [
  ...items.filter((i) => !last(i)),
  ...items.filter(last),
]

/**
 * A recipe in parts ("Gryta", "Rostade rotsaker"), each with what goes last
 * moved to the bottom of its own part, so the salt for the roots stays with the
 * roots. Parts keep the order they first appear in; a recipe without sections
 * is one part.
 */
export const lastWithinSections = <T,>(
  items: readonly T[],
  sectionOf: (item: T) => string | undefined,
  last: (item: T) => boolean,
): T[] => {
  const parts = new Map<string | undefined, T[]>()
  for (const item of items) {
    const key = sectionOf(item)
    parts.set(key, [...(parts.get(key) ?? []), item])
  }
  return [...parts.values()].flatMap((part) => lastToBottom(part, last))
}
