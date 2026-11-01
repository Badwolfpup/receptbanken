/**
 * One shopping list for several planned evenings: every recipe scaled to the
 * portions eaten that day, the same thing summed across recipes and across a
 * recipe's parts, and the sums rounded to what can be bought or measured.
 *
 * Built from the recipes as saved. Pure, so the Veckan view and a script can
 * both use it.
 */

import { INGREDIENT_CATEGORIES, type PantryIngredient, type Recipe } from './schema.ts'
import { roundForUnit } from './breakfast.ts'
import { formatQuantity } from './format.ts'
import { overridesFor, resolveGrams } from './units.ts'
import { entryFor, goesLast } from './pickerOptions.ts'

export type ShoppingDay = { recipe: Recipe; portions: number }

export type ShoppingLine = {
  /** The saved ingredient's id, or the source pair / name for a row with none. */
  key: string
  name: string
  /** One amount per unit, in the order first met: 2 st + 200 g gul lök. */
  amounts: { quantity: number; unit: string }[]
  category: string
  /** Spices and water: listed under "Har du hemma?", not ticked by default. */
  atHome: boolean
  /** The dishes it is for, for the line under the name. */
  from: string[]
}

/** Swedish kitchen measures in ml, largest last. */
const VOLUME: Readonly<Record<string, number>> = { krm: 1, tsk: 5, msk: 15, dl: 100 }

/**
 * One line's exact amounts, unit by unit, made into as few units as honest:
 * spoon measures add up as volume in the largest one used (3 krm + ½ tsk
 * peppar is 1 tsk); grams absorb any other unit the ingredient can weigh
 * (25 g + ½ msk smör is 32 g). Pieces beside grams stay apart — 1 st + 200 g
 * gul lök is how they were asked for.
 */
function combine(exact: Map<string, number>, entry: PantryIngredient | undefined): Map<string, number> {
  const units = [...exact.keys()]
  if (units.length < 2) return exact
  if (units.every((u) => u in VOLUME)) {
    const ml = units.reduce((sum, u) => sum + exact.get(u)! * VOLUME[u]!, 0)
    const largest = units.reduce((a, b) => (VOLUME[b]! > VOLUME[a]! ? b : a))
    return new Map([[largest, ml / VOLUME[largest]!]])
  }
  if (!exact.has('g') || !entry) return exact
  const out = new Map<string, number>([['g', exact.get('g')!]])
  for (const [unit, quantity] of exact) {
    if (unit === 'g') continue
    try {
      const { grams } = resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry))
      out.set('g', out.get('g')! + grams)
    } catch {
      out.set(unit, quantity)
    }
  }
  return out
}

/** Shop order: produce first, then meat, dairy, dry goods; anything unknown before what is at home. */
const ORDER: readonly string[] = INGREDIENT_CATEGORIES.filter((c) => c !== 'kryddor')

export function shoppingList(days: readonly ShoppingDay[], pantry: readonly PantryIngredient[]): ShoppingLine[] {
  const lines = new Map<string, ShoppingLine & { exact: Map<string, number>; entry?: PantryIngredient }>()
  for (const { recipe, portions } of days) {
    const factor = portions / recipe.servings
    for (const row of recipe.ingredients) {
      const entry = entryFor(row, pantry)
      const key = entry?.id ?? (row.fdcId === null ? row.name : `${row.fdcDataType}:${row.fdcId}`)
      const line = lines.get(key) ?? {
        key,
        name: entry?.name ?? row.name,
        amounts: [],
        category: entry?.category ?? 'okategoriserad',
        atHome: goesLast(entry, row.name),
        from: [],
        exact: new Map<string, number>(),
        entry,
      }
      line.exact.set(row.unit, (line.exact.get(row.unit) ?? 0) + row.quantity * factor)
      if (!line.from.includes(recipe.title)) line.from.push(recipe.title)
      lines.set(key, line)
    }
  }
  const rank = (l: ShoppingLine) => (l.atHome ? ORDER.length + 1 : ORDER.includes(l.category) ? ORDER.indexOf(l.category) : ORDER.length)
  return [...lines.values()]
    .map(({ exact, entry, ...line }) => ({
      ...line,
      amounts: [...combine(exact, entry)].map(([unit, quantity]) => ({ quantity: roundForUnit(quantity, unit), unit })),
    }))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'sv'))
}

/** "2 st + 200 g" */
export const formatAmounts = (line: ShoppingLine): string =>
  line.amounts.map((a) => `${formatQuantity(a.quantity)} ${a.unit}`).join(' + ')

/** The heading a line goes under in the list. */
export const lineGroup = (line: ShoppingLine): string =>
  line.atHome ? 'Har du hemma?' : line.category === 'okategoriserad' ? 'Övrigt' : line.category[0]!.toUpperCase() + line.category.slice(1)
