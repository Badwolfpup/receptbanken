import { NUTRIENT_KEYS, scaleToGrams, type Ingredient, type Nutrients, type PantryIngredient } from './schema.ts'
import { formatAmount } from './format.ts'
import { say } from './language.ts'

/**
 * Köttfärs as a blend (2026-11-01, the user): not one product but any share of nötfärs and
 * fläskfärs — 70 % fläsk from Citygross, 100 % nöt, whatever is good value in the shop. The
 * figures are Garant's Nötfärs 12 % and Fläskfärs 20 %; another brand's fat differs a little,
 * which the user said does not matter. Shared by the app and the scripts.
 */

/** Weighted per nutrient; unknown in either part is unknown in the blend. */
export function blendNutrients(beef: Nutrients, pork: Nutrients, beefPercent: number): Nutrients {
  const share = beefPercent / 100
  const out = {} as Record<string, number | null>
  for (const key of NUTRIENT_KEYS) {
    const a = beef[key]
    const b = pork[key]
    out[key] = a === null || b === null ? null : Math.round((a * share + b * (1 - share)) * 100) / 100
  }
  return out as Nutrients
}

/** The two entries a blend entry is made of, or null if either is missing. */
export function blendParts(
  entry: PantryIngredient | undefined,
  pantry: readonly PantryIngredient[],
): { beef: PantryIngredient; pork: PantryIngredient } | null {
  if (!entry?.blend) return null
  const beef = pantry.find((p) => p.id === entry.blend!.beef)
  const pork = pantry.find((p) => p.id === entry.blend!.pork)
  return beef && pork ? { beef, pork } : null
}

export const blendLabel = (beefPercent: number): string =>
  beefPercent === 100 ? say('bara nöt') : beefPercent === 0 ? say('bara fläsk') : say('{0} % nöt, {1} % fläsk', beefPercent, 100 - beefPercent)

/** A row of a blend entry at another share: the grams stay, the calories follow. */
export function withBeefPercent(
  row: Ingredient,
  beefPercent: number,
  parts: { beef: PantryIngredient; pork: PantryIngredient },
): Ingredient {
  const per100g = blendNutrients(parts.beef.per100g, parts.pork.per100g, beefPercent)
  return {
    ...row,
    beefPercent,
    per100g,
    computed: scaleToGrams(per100g, row.grams),
    fdcDescription:
      say('{0}: {1} ({2} kcal/100 g) ', blendLabel(beefPercent), parts.beef.fdcDescription, formatAmount(parts.beef.per100g.kcal)) +
      say('och {0} ({1} kcal/100 g)', parts.pork.fdcDescription, formatAmount(parts.pork.per100g.kcal)),
  }
}
