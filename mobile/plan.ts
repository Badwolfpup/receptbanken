import type { Meal, PlanEntry } from '../src/schema.ts'

/**
 * Veckan on the phone (2026-10-30): the bank's plan, plus dishes meant for "Någon dag"
 * that only the phone keeps. A day holds a dinner and, now and then, a lunch
 * (2026-12-05), each changed on its own.
 */

/** A dish without a day ("Någon dag"), phone only. */
export type Choice = {
  recipeId: string
  portions: number
  /** The saved ingredient chosen under "Till servering"; absent means as the recipe has it. */
  side?: string
}

/** Where a dish goes: a day's dinner or lunch in the plan, or "Någon dag". */
export type Placement = { date: string; meal: Meal } | 'someday'

/**
 * The key a dish's "Handla" tick is kept under. A day's tick lives on its plan entry
 * (`shop`), shared with the PC — `d:<date>` for a dinner, `l:<date>` for a lunch; a
 * "Någon dag" dish's in handla-inte.json.
 */
export const shopKey = (placement: Placement, recipeId: string): string =>
  placement === 'someday' ? `r:${recipeId}` : `${placement.meal === 'lunch' ? 'l' : 'd'}:${placement.date}`

/** A day's tick key back to its day and meal; null for a "Någon dag" dish. */
export const placementOfKey = (key: string): { date: string; meal: Meal } | null =>
  key.startsWith('d:') ? { date: key.slice(2), meal: 'middag' } : key.startsWith('l:') ? { date: key.slice(2), meal: 'lunch' } : null

/** The entry with its Handla tick set; ticked is the field absent. */
export const withShop = ({ shop: _, ...entry }: PlanEntry, on: boolean): PlanEntry =>
  on ? entry : { ...entry, shop: false }
