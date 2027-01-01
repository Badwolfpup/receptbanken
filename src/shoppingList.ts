/**
 * One shopping list for several planned evenings: every recipe scaled to the
 * portions eaten that day, the same thing summed across recipes and across a
 * recipe's parts, and the sums rounded to what can be bought or measured.
 *
 * Built from the recipes as saved. Pure, so the Veckan view and a script can
 * both use it.
 */

import { isShopBaked } from './bread.ts'
import { INGREDIENT_CATEGORIES, type CatalogShelf, type PantryIngredient, type Recipe } from './schema.ts'
import { roundForUnit } from './breakfast.ts'
import { amountToKeep } from './amounts.ts'
import { overridesFor, resolveGrams } from './units.ts'
import { entryFor, goesLast } from './pickerOptions.ts'
import { buyOf, type Buy } from './packs.ts'
import { locale, say, word } from './language.ts'

export type ShoppingDay = { recipe: Recipe; portions: number }

export type ShoppingLine = {
  /** The saved ingredient's id, or the source pair / name for a row with none. */
  key: string
  name: string
  /** One amount per unit, in the order first met: 2 st + 200 g gul lök. */
  amounts: { quantity: number; unit: string }[]
  /** What to buy when it is sold in packs of a fixed size (src/packs.ts); null when it is bought by the amount. */
  buy: Buy | null
  /** Whole pieces to buy of what is needed by the spoon: juice is measured, a lemon is bought. */
  pieces?: number
  category: string
  /** The category of varor it lies in, which has its aisle in the shop. */
  shelf?: string
  /** Spices and water: listed under "Har du hemma?", not ticked by default. */
  atHome: boolean
  /** The dishes it is for, for the line under the name. */
  from: string[]
}

/** Swedish kitchen measures in ml, largest last. */
const VOLUME: Readonly<Record<string, number>> = { krm: 1, ml: 1, tsk: 5, msk: 15, dl: 100 }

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

/** Grams to look for in a shop: up to the next ten. A pinch is left alone. */
const roundNeed = (quantity: number, unit: string): number => {
  const rounded = roundForUnit(quantity, unit)
  return unit === 'g' && rounded > 20 ? Math.ceil(rounded / 10) * 10 : rounded
}

export function shoppingList(
  days: readonly ShoppingDay[],
  pantry: readonly PantryIngredient[],
  shelves: readonly CatalogShelf[],
): ShoppingLine[] {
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
        buy: null,
        category: entry?.category ?? 'okategoriserad',
        ...(entry?.shelf ? { shelf: entry.shelf } : {}),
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
      amounts: [...combine(exact, entry)].map(([unit, quantity]) => ({ quantity: roundNeed(quantity, unit), unit })),
      buy: entry && isShopBaked(entry) ? null : buyOf(exact, entry, shelves),
      ...piecesOf(exact, entry),
    }))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, locale()))
}

/** What is needed, "2 st + 200 g": for seeing whether what is at home will do. */
export const formatAmounts = (line: ShoppingLine): string => written(line.amounts)

const written = (amounts: ShoppingLine['amounts']): string =>
  amounts.map((a) => amountToKeep(a.quantity, a.unit)).join(' + ')

/** What to buy: "2 förp. à 500 g", or the amount for what is sold loose or by weight, in whole pieces: nobody buys 1½ lök. */
export const formatBuy = (line: ShoppingLine): string =>
  line.buy
    ? `${line.buy.count} förp. à ${line.buy.size}`
    : line.pieces
    ? `${line.pieces} st`
    : written(line.amounts.map((a) => (a.unit === 'st' ? { ...a, quantity: Math.ceil(a.quantity) } : a)))

/** A spoon of lemon juice is a lemon to buy, and bread from the shop's oven is taken one by one, not in packs. */
function piecesOf(needed: ReadonlyMap<string, number>, entry: PantryIngredient | undefined): { pieces?: number } {
  if (!entry || (entry.category !== 'frukt' && !isShopBaked(entry)) || entry.units[0] !== 'st' || !entry.pieceGrams || [...needed.keys()].every((unit) => unit === 'st')) return {}
  const grams = [...needed].reduce((sum, [unit, q]) => sum + resolveGrams(q, unit, entry.name, entry.portions, overridesFor(entry)).grams, 0)
  return { pieces: Math.max(1, Math.ceil(grams / entry.pieceGrams - 0.05)) }
}

/** The heading a line goes under in the list. */
export const lineGroup = (line: ShoppingLine): string =>
  line.atHome ? say('Har du hemma?') : line.category === 'okategoriserad' ? say('Övrigt') : word(line.category)[0]!.toUpperCase() + word(line.category).slice(1)
