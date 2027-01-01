/**
 * Bakning och dessert (2026-12-29, the user: one does not bake to count calories). A recipe that has
 * `makes` is one: its `servings` is how many it makes, its amounts are the original's and are never
 * fitted, and its calories are said for one of them without being judged. It is no dinner either.
 */

import { formatServings, formatQuantity } from './format.ts'
import { MAKES_UNITS, type MakesUnit, type Recipe } from './schema.ts'
import { say } from './language.ts'

export { MAKES_UNITS, type MakesUnit }

type Made = Pick<Recipe, 'servings' | 'makes' | 'batch'>

export const isBaking = (recipe: Pick<Recipe, 'makes'>): boolean => recipe.makes !== undefined

/** "20 st", "1 bit", "4 portioner". */
export const formatMakes = (count: number, unit: MakesUnit): string => {
  // Half a batch of five is two and a half.
  const n = Math.max(0.5, Math.round(count * 2) / 2)
  if (unit === 'portioner') return Number.isInteger(n) ? formatServings(n) : say('{0} portioner', formatQuantity(n))
  return unit === 'st' ? say('{0} st', formatQuantity(n)) : n === 1 ? say('{0} bit', n) : say('{0} bitar', formatQuantity(n))
}

/** What the number of calories is for: "per styck", or "per portion" for a dish. */
export const PER: Record<MakesUnit, string> = { st: say('per styck'), bitar: say('per bit'), portioner: say('per portion') }
export const perOne = ({ makes }: Pick<Recipe, 'makes'>): string => PER[makes ?? 'portioner']

/** "Ger 20 st" for what is baked, "4 portioner" for a dish; `count` when it is made for another number. */
export const formatYield = ({ servings, makes, batch }: Made, count: number = (makes && batch) || servings): string =>
  makes ? say('Ger {0}', formatMakes(count, makes)) : formatServings(count)

/** How many one batch is: the user's own size, else what the original makes. */
export const batchOf = ({ servings, batch }: Pick<Recipe, 'servings' | 'batch'>): number => batch ?? servings
export const withBatch = ({ batch: _, ...recipe }: Recipe, count: number): Recipe => (count === recipe.servings ? recipe : { ...recipe, batch: count })

/** Baked by the batch: a third of an egg is no recipe. */
export const BATCHES = [0.5, 1, 1.5, 2, 3, 4] as const
export const formatBatches = (n: number): string => (n === 0.5 ? say('Halv sats') : n === 1 ? say('1 sats') : say('{0} satser', formatQuantity(n)))

const BAKING_TAGS = ['bakning', 'efterrätt']
/** A recipe moved between Mat and Bakning och dessert, with the tags that say which. */
export function asBaking(recipe: Recipe, makes: MakesUnit | null): Recipe {
  const { makes: _, batch: _batch, ...dish } = recipe
  const kept = recipe.tags.filter((t) => (makes ? t !== 'middag' && t !== 'lunch' : !BAKING_TAGS.includes(t)))
  if (makes) return { ...dish, makes, tags: kept.some((t) => BAKING_TAGS.includes(t)) ? kept : ['bakning', ...kept] }
  return { ...dish, tags: kept.includes('middag') || kept.includes('frukost') ? kept : ['middag', ...kept] }
}
