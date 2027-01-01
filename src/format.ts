/**
 * Numbers and counts as they are read in the language chosen (src/language.ts).
 *
 * Swedish uses a decimal comma, so `String(18.6)` renders as "18.6" — visibly wrong
 * to a Swedish reader. Everything numeric that reaches the screen goes through here.
 */

import { isSwedish, say, shownNumber } from './language.ts'

const decimal = { format: (n: number) => shownNumber(n, 1) }
const whole = { format: (n: number) => shownNumber(n, 0) }

/** Calories are always shown whole — a tenth of a kcal is noise. */
export const formatKcal = (value: number): string => whole.format(Math.round(value))

/** Grams, millilitres and the like, to one decimal. Null renders as an em dash. */
export const formatAmount = (value: number | null): string =>
  value === null ? '—' : decimal.format(value)

/** "45 min", "1 tim", "1 tim 20 min". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return say('{0} min', whole.format(minutes))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? say('{0} tim', whole.format(hours)) : say('{0} tim {1} min', whole.format(hours), whole.format(rest))
}

export const formatServings = (servings: number): string =>
  servings === 1 ? say('{0} portion', whole.format(servings)) : say('{0} portioner', whole.format(servings))

export const formatIngredientCount = (count: number): string =>
  count === 1 ? say('{0} ingrediens', whole.format(count)) : say('{0} ingredienser', whole.format(count))

export const formatRecipeCount = (count: number): string =>
  say('{0} recept', whole.format(count))

/**
 * Quantities as they would be written in a Swedish recipe: "1/2 tsk" reads better
 * than "0,5 tsk", and whole numbers should not gain a decimal.
 */
export function formatQuantity(value: number): string {
  const fractions: Record<number, string> = { 25: '¼', 50: '½', 75: '¾' }
  const hundredths = Math.round(value * 100)
  const whole = Math.floor(hundredths / 100)
  const part = fractions[hundredths % 100] ?? (isSwedish() ? undefined : { 13: '⅛', 33: '⅓', 67: '⅔' }[hundredths % 100])
  // Quarters as fractions up to 10 ("1¾ st", "2½ dl"); larger amounts as decimals.
  if (part && whole < 10) return whole === 0 ? part : `${whole}${part}`
  return decimal.format(value)
}
