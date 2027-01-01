import type { CatalogShelf, PantryIngredient, Recipe } from './schema.ts'
import { sideAtSameKcal } from './katalog.ts'
import { entryFor, isServingBase, SERVING_KINDS, shelvesFor } from './servingBase.ts'
import { swapTitle } from './title.ts'
import { inSentence, say } from './language.ts'

/**
 * What a dish is eaten with, chosen per day in Veckan (`PlanEntry.side`) or per
 * dish on the phone: the recipe's base under "Till servering" swapped to another
 * kind at the same calories. Shared so the PC's and the phone's shopping lists agree.
 */

export type ServingTab = { entry: string; label: string }

type Data = { pantry: readonly PantryIngredient[]; shelves: readonly CatalogShelf[] }

/** The tabs, Ris, Pasta, Nudlar, Potatis, Bröd, named as on the recipe page. */
export function servingTabs({ pantry, shelves }: Data): ServingTab[] {
  return SERVING_KINDS.flatMap((kind) => {
    if (!pantry.some((p) => p.id === kind.entry)) return []
    const shelf = shelves.find((s) => s.id === kind.shelf)
    return [{ entry: kind.entry, label: shelf?.tab ?? (shelf?.name ?? kind.entry).split(',')[0]!.trim() }]
  })
}

const baseIndex = (recipe: Recipe, { pantry, shelves }: Data): number =>
  recipe.ingredients.findIndex((row) => isServingBase(row, pantry, shelves))

/** Which tab the recipe is written with, or null when it has no base to swap. */
export function writtenTab(recipe: Recipe, data: Data): string | null {
  const row = recipe.ingredients[baseIndex(recipe, data)]
  if (!row) return null
  const own = shelvesFor(row, data.pantry, data.shelves).map((s) => s.id)
  return SERVING_KINDS.find((kind) => own.includes(kind.shelf))?.entry ?? null
}

/**
 * The recipe with its base swapped to another kind at the same calories, as the
 * recipe page does it, and a title that names the base naming the new one
 * ("Kalops med ris och rödbetor"). Unchanged when nothing is chosen, or the written kind is.
 */
export function withSide(recipe: Recipe, side: string | undefined, data: Data): Recipe {
  if (!side || side === writtenTab(recipe, data)) return recipe
  const index = baseIndex(recipe, data)
  const row = recipe.ingredients[index]
  const entry = data.pantry.find((p) => p.id === side)
  if (!row || !entry) return recipe
  const swapped = sideAtSameKcal(row, entryFor(row, data.pantry)?.id, row.computed.kcal, entry)
  if (!swapped) return recipe
  return {
    ...recipe,
    title: swapTitle(recipe.title, entryFor(row, data.pantry), entry),
    ingredients: recipe.ingredients.map((r, i) => (i === index ? swapped : r)),
  }
}

/** "ris" → "med ris", for a line under a dish; null when nothing was swapped. */
export function sideNote(side: string | undefined, data: Data): string | null {
  const label = side ? servingTabs(data).find((t) => t.entry === side)?.label : undefined
  return label ? say('med {0}', inSentence(label)) : null
}
