/**
 * The arithmetic behind the Frukost tab: price a list of rows, and scale it
 * to a calorie target with amounts you can actually measure.
 *
 * Everything here is linear in quantity, exactly as in RecipeDetail: grams
 * scale with the amount, and kcal with the grams. What is new is the rounding.
 * A slider set to 340 kcal would otherwise ask for 1,13 dl havregryn and
 * 0,37 tsk kanel, so each unit snaps to a step a person can measure, and the
 * calorie figure shown is the one for the rounded amounts — never the slider's
 * raw target.
 */

import { resolveGrams, overridesFor } from './units.ts'
import type { PantryIngredient } from './schema.ts'
import { formatQuantity } from './format.ts'

export type PricedRow = {
  key: string
  name: string
  quantity: number
  unit: string
  grams: number
  kcalPer100g: number
  /** The saved ingredient's picture, for the card the row is drawn as; null draws an empty square. */
  image?: { src: string; packshot: boolean } | null
  /** "Exempelbild" when the picture is a Willys packshot standing in for a table record. */
  imageTitle?: string
}

export const rowKcal = (row: PricedRow): number => (row.grams * row.kcalPer100g) / 100
export const totalKcal = (rows: readonly PricedRow[]): number => rows.reduce((sum, r) => sum + rowKcal(r), 0)

/** The smallest amount worth writing, per unit. Anything not listed snaps to a tenth. */
const STEP: Readonly<Record<string, number>> = {
  g: 1,
  dl: 0.1,
  msk: 0.25,
  tsk: 0.25,
  krm: 0.25,
  st: 0.25,
  klyfta: 0.25,
}

export function roundForUnit(quantity: number, unit: string): number {
  const step = STEP[unit] ?? 0.1
  // Never round an ingredient away entirely; the smallest step stays.
  // The final rounding strips float noise: 23 × 0,1 is 2,3000000000000003.
  return Math.round(Math.max(step, Math.round(quantity / step) * step) * 1000) / 1000
}

/** Price one item of the frukost config against its saved ingredient. Throws if the unit cannot resolve. */
export function priceItem(
  key: string,
  entry: PantryIngredient,
  quantity: number,
  unit: string,
): PricedRow {
  const { grams } = resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry))
  return { key, name: entry.name, quantity, unit, grams, kcalPer100g: entry.per100g.kcal }
}

/**
 * The kcal a picker card shows, in the measure that suits the item: per st for
 * bread, per dl for yoghurt and milk, otherwise for the configured amount
 * (15 g skinka, 1 msk chiafrön). `exact` always prices the given amount — a
 * recipe row's 200 g kyckling. Null if the unit cannot resolve.
 */
export function cardKcal(
  entry: PantryIngredient,
  quantity: number,
  unit: string,
  exact = false,
): { kcal: number; per: string } | null {
  const perOne = !exact && (unit === 'st' || unit === 'dl')
  try {
    const row = priceItem('card', entry, perOne ? 1 : quantity, unit)
    const per = perOne ? `per ${unit}` : `${exact ? 'för' : 'per'} ${formatQuantity(quantity)} ${unit}`
    return { kcal: rowKcal(row), per }
  } catch {
    return null
  }
}

/** Multiply every row by `factor`, snapping each amount and scaling its grams to match. */
export function scaleRows(rows: readonly PricedRow[], factor: number): PricedRow[] {
  return rows.map((row) => {
    const quantity = roundForUnit(row.quantity * factor, row.unit)
    return { ...row, quantity, grams: row.quantity > 0 ? (row.grams * quantity) / row.quantity : 0 }
  })
}

/** Scale rows so their total lands as near the target as measurable amounts allow. */
export function scaleToKcal(rows: readonly PricedRow[], targetKcal: number): PricedRow[] {
  const base = totalKcal(rows)
  return base > 0 ? scaleRows(rows, targetKcal / base) : [...rows]
}

/** Slider bounds. Wide on purpose: the tab shows numbers, it does not judge them. */
export const SLIDER = { min: 100, max: 700, step: 10 } as const

export const roundToStep = (kcal: number): number =>
  Math.min(SLIDER.max, Math.max(SLIDER.min, Math.round(kcal / SLIDER.step) * SLIDER.step))

/** Recipes shown in the Frukost tab rather than the main list, the Veckan picker or the tag chips. */
export const isBreakfast = (recipe: { tags: readonly string[] }): boolean => recipe.tags.includes('frukost')
