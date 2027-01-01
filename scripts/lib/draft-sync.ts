import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './paths.ts'
import { loadPantry } from './pantry.ts'
import type { Recipe, Ingredient } from '../../src/schema.ts'

export const draftPath = (id: string): string => join(ROOT, 'drafts', `${id}.json`)

/** A draft ingredient row, as add-recipe.ts reads them. */
type DraftItem = {
  pantryId?: string
  name?: string
  fdcId?: number
  slvId?: number
  willysId?: string
  citygrossId?: string
  quantity: number
  unit: string
  grams?: number
  gramsNote?: string
  optional?: boolean
  alternatives?: string[]
  section?: string
  beefPercent?: number
}

/**
 * A manual gram weight leaves its trace in the conversion note as
 * "(manuellt: <gramsNote>)" — add-recipe.ts wrote it there. UI edits scale the
 * grams linearly and append to the note, so the marker survives; finding it
 * means the row cannot be re-resolved from units alone and must carry an
 * explicit grams + gramsNote back into the draft.
 */
const manualNote = (ingredient: Ingredient): string | null => {
  const match = /\(manuellt: (.+?)\)/.exec(ingredient.conversionNote)
  return match ? match[1]! : null
}

function toDraftItem(ingredient: Ingredient, pantryIds: Map<string, string>): DraftItem {
  const pantryId =
    ingredient.fdcId === null ? undefined : pantryIds.get(`${ingredient.fdcDataType}:${ingredient.fdcId}`)
  const sourceRef =
    ingredient.fdcId === null
      ? {}
      : ingredient.fdcDataType === 'Livsmedelsverket'
        ? { slvId: ingredient.fdcId }
        : ingredient.fdcDataType === 'Willys'
          ? { willysId: String(ingredient.fdcId) }
          : ingredient.fdcDataType === 'Citygross'
            ? { citygrossId: String(ingredient.fdcId) }
            : { fdcId: ingredient.fdcId }
  const item: DraftItem = pantryId
    ? { pantryId, quantity: ingredient.quantity, unit: ingredient.unit }
    : {
        name: ingredient.name,
        ...sourceRef,
        quantity: ingredient.quantity,
        unit: ingredient.unit,
      }
  const note = manualNote(ingredient)
  if (note !== null) {
    item.grams = ingredient.grams
    item.gramsNote = note
  }
  if (ingredient.optional) item.optional = true
  if (ingredient.alternatives.length > 0) item.alternatives = [...ingredient.alternatives]
  if (ingredient.section) item.section = ingredient.section
  if (ingredient.beefPercent !== undefined) item.beefPercent = ingredient.beefPercent
  return item
}

/**
 * Rewrite a recipe's draft so it would regenerate exactly the recipe on disk.
 *
 * The recipe file is the source of truth once the UI has written it; without
 * this sync, the next add-recipe.ts run would quietly roll the user's saved
 * edits back to whatever the draft last said. Only the fields the UI can
 * change are rewritten (ingredients, and steps/servings passed through from
 * the recipe); everything else in the draft — photoQuery and any
 * hand-written fields — is left untouched.
 *
 * Returns true if the draft file was changed.
 */
export function syncDraftFromRecipe(recipe: Recipe): boolean {
  const path = draftPath(recipe.id)
  if (!existsSync(path)) return false

  const draft = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
  const pantryIds = new Map(loadPantry().map((entry) => [`${entry.fdcDataType}:${entry.fdcId}`, entry.id]))

  const next = {
    ...draft,
    // The title follows a swapped ingredient (src/title.ts), so it is the app's to change too.
    title: recipe.title,
    servings: recipe.servings,
    // Mat or Bakning och dessert is chosen on the recipe page, and the tags follow. "Ändra receptet" can change all of these.
    ...(recipe.makes || 'makes' in draft ? { makes: recipe.makes } : {}),
    tags: recipe.tags,
    description: recipe.description,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    ...(recipe.batch || 'batch' in draft ? { batch: recipe.batch } : {}),
    ...(recipe.choices || 'choices' in draft ? { choices: recipe.choices } : {}),
    // It says what was swapped, when that has been chosen.
    notes: recipe.notes,
    ingredients: recipe.ingredients.map((ingredient) => toDraftItem(ingredient, pantryIds)),
    steps: recipe.steps,
    ...(recipe.airfryerSteps || 'airfryerSteps' in draft ? { airfryerSteps: recipe.airfryerSteps } : {}),
    ...(recipe.moments || 'moments' in draft ? { moments: recipe.moments } : {}),
    ...(recipe.serve || 'serve' in draft ? { serve: recipe.serve } : {}),
    ...(recipe.swapMeat || 'swapMeat' in draft ? { swapMeat: recipe.swapMeat } : {}),
    ...(recipe.follows || 'follows' in draft ? { follows: recipe.follows } : {}),
    // "Tillbehör att välja": add-recipe takes them from the draft, so they must follow edits too.
    ...(recipe.toppings.length > 0 || 'toppings' in draft ? { toppings: recipe.toppings } : {}),
    // The marinade chosen with Byt: the rows above are already its rows, this names it.
    ...(recipe.marinade
      ? { marinade: { id: recipe.marinade.id, forGrams: recipe.marinade.forGrams } }
      : 'marinade' in draft
        ? { marinade: undefined }
        : {}),
    ...(recipe.sauce
      ? { sauce: { id: recipe.sauce.id, forPortions: recipe.sauce.forPortions } }
      : 'sauce' in draft
        ? { sauce: undefined }
        : {}),
  }

  const serialized = `${JSON.stringify(next, null, 2)}\n`
  if (serialized === readFileSync(path, 'utf8')) return false

  const temp = `${path}.tmp`
  writeFileSync(temp, serialized)
  renameSync(temp, path)
  return true
}
