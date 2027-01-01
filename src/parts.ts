/**
 * Parts of a dish a recipe can swap for another (the user, 2026-11-14): its marinade
 * (data/marinader/) and the sauce served with it (data/saser/). A recipe that takes one has
 * its rows under the part "Marinad" or "Sås" and a copy of the part's name and steps in
 * `recipe.marinade` / `recipe.sauce`. Choosing another replaces the whole part — the rows
 * are not edited one by one, so name, steps and rows agree.
 *
 * Shared by the recipe page and add-recipe.ts, so both scale a part alike.
 */

import { roundForUnit } from './breakfast.ts'
import { scaleToGrams, type Ingredient, type Marinade, type PantryIngredient, type Recipe, type Sauce } from './schema.ts'
import { overridesFor, resolveGrams } from './units.ts'
import { say } from './language.ts'

export type PartKind = 'marinade' | 'sauce'
export type PartFile = Marinade | Sauce
export type MarinadeCopy = NonNullable<Recipe['marinade']>
export type SauceCopy = NonNullable<Recipe['sauce']>

export const MARINADE_SECTION = 'Marinad'
export const SAUCE_SECTION = 'Sås'

/** What each kind is called where it shows. */
export const PARTS = {
  marinade: { section: MARINADE_SECTION, steps: say('Marinaden'), pick: say('Välj marinad'), dir: 'marinader' },
  sauce: { section: SAUCE_SECTION, steps: say('Såsen'), pick: say('Välj sås'), dir: 'saser' },
} as const satisfies Record<PartKind, { section: string; steps: string; pick: string; dir: string }>

/** "Ingen sås": the slot kept, nothing in it. A marinade has no such choice — "Bara salt och peppar" is one. */
export const noSauce = (forPortions: number): SauceCopy => ({ id: null, name: say('Ingen sås'), forPortions, steps: [] })

/** What the recipe's copy is scaled to: grams of meat for a marinade, portions for a sauce. */
export const copyAmount = (kind: PartKind, copy: MarinadeCopy | SauceCopy): number =>
  kind === 'marinade' ? (copy as MarinadeCopy).forGrams : (copy as SauceCopy).forPortions

const fileAmount = (kind: PartKind, file: PartFile): number =>
  kind === 'marinade' ? (file as Marinade).forGrams : (file as Sauce).forPortions

/** The part's rows for the recipe's amount, as draft rows: measurable amounts, by saved-ingredient id. */
export function partAmounts(
  kind: PartKind,
  file: PartFile,
  amount: number,
): { pantryId: string; quantity: number; unit: string }[] {
  const factor = amount / fileAmount(kind, file)
  return file.ingredients.map((row) => ({
    ...row,
    quantity: factor === 1 ? row.quantity : roundForUnit(row.quantity * factor, row.unit),
  }))
}

/** A saved ingredient as a recipe row; throws if the unit will not resolve (validate prevents it). */
export function pricedRow(entry: PantryIngredient, quantity: number, unit: string): Ingredient {
  const { grams, note } = resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry))
  return {
    name: entry.name,
    quantity,
    unit,
    grams,
    conversionNote: note,
    fdcId: entry.fdcId,
    fdcDataType: entry.fdcDataType,
    fdcDescription: entry.fdcDescription,
    per100g: entry.per100g,
    computed: scaleToGrams(entry.per100g, grams),
    optional: false,
    alternatives: [],
  }
}

/** The part's rows for the recipe's amount, priced and under the part's heading. */
export function partRows(
  kind: PartKind,
  file: PartFile,
  amount: number,
  pantry: readonly PantryIngredient[],
): Ingredient[] {
  return partAmounts(kind, file, amount).map((row) => {
    const entry = pantry.find((p) => p.id === row.pantryId)
    if (!entry) throw new Error(say('{0}: {1} finns inte bland ingredienserna.', file.name, row.pantryId))
    return { ...pricedRow(entry, row.quantity, row.unit), section: PARTS[kind].section }
  })
}

/** What a recipe keeps of the part it was given. */
export const marinadeCopy = (file: Marinade, forGrams: number): MarinadeCopy => ({
  id: file.id,
  name: file.name,
  forGrams,
  steps: [...file.steps],
})
export const sauceCopy = (file: Sauce, forPortions: number): SauceCopy => ({
  id: file.id,
  name: file.name,
  forPortions,
  steps: [...file.steps],
})

/**
 * Where a part's rows go in a list that has none of them yet: a marinade right after the
 * rows without a part (before the first part), a sauce just before "Tillbehör" or "Till
 * servering", else last. Where the part already is, it stays.
 */
export function partIndex<T>(rows: readonly T[], sectionOf: (row: T) => string | undefined, kind: PartKind): number {
  const own = rows.findIndex((r) => sectionOf(r) === PARTS[kind].section)
  if (own !== -1) return own
  if (kind === 'marinade') {
    const firstPart = rows.findIndex((r) => sectionOf(r) !== undefined)
    return firstPart === -1 ? rows.length : firstPart
  }
  const end = rows.findIndex((r) => sectionOf(r) === 'Tillbehör' || sectionOf(r) === 'Till servering')
  return end === -1 ? rows.length : end
}

/** Replace a part's rows (all of them, wherever they are) with `added`, at the part's place. */
export function withPartRows<T>(
  rows: readonly T[],
  sectionOf: (row: T) => string | undefined,
  kind: PartKind,
  added: readonly T[],
): T[] {
  const at = partIndex(rows, sectionOf, kind)
  const before = rows.slice(0, at).filter((r) => sectionOf(r) !== PARTS[kind].section)
  const after = rows.slice(at).filter((r) => sectionOf(r) !== PARTS[kind].section)
  return [...before, ...added, ...after]
}
