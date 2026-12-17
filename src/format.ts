/**
 * Swedish formatting helpers.
 *
 * Swedish uses a decimal comma, so `String(18.6)` renders as "18.6" — visibly wrong
 * to a Swedish reader. Everything numeric that reaches the screen goes through here.
 */

const decimal = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 })

/** Calories are always shown whole — a tenth of a kcal is noise. */
export const formatKcal = (value: number): string => whole.format(Math.round(value))

/** Grams, millilitres and the like, to one decimal. Null renders as an em dash. */
export const formatAmount = (value: number | null): string =>
  value === null ? '—' : decimal.format(value)

/** "45 min", "1 tim", "1 tim 20 min". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${whole.format(minutes)} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${whole.format(hours)} tim` : `${whole.format(hours)} tim ${whole.format(rest)} min`
}

export const formatServings = (servings: number): string =>
  `${whole.format(servings)} ${servings === 1 ? 'portion' : 'portioner'}`

export const formatIngredientCount = (count: number): string =>
  `${whole.format(count)} ${count === 1 ? 'ingrediens' : 'ingredienser'}`

export const formatRecipeCount = (count: number): string =>
  `${whole.format(count)} ${count === 1 ? 'recept' : 'recept'}`

/**
 * Quantities as they would be written in a Swedish recipe: "1/2 tsk" reads better
 * than "0,5 tsk", and whole numbers should not gain a decimal.
 */
export function formatQuantity(value: number): string {
  const fractions: Record<number, string> = { 25: '¼', 50: '½', 75: '¾' }
  const hundredths = Math.round(value * 100)
  const whole = Math.floor(hundredths / 100)
  const part = fractions[hundredths % 100]
  // Quarters as fractions up to 10 ("1¾ st", "2½ dl"); larger amounts as decimals.
  if (part && whole < 10) return whole === 0 ? part : `${whole}${part}`
  return decimal.format(value)
}
