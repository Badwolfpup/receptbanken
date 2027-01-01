/**
 * What the AI would take instead of the original's own vara, for the user to choose (2026-12-31, the user: champagne
 * had become cooking wine without a word). The recipe is whole with either: the row, the calories and the word in the
 * steps follow the choice, and nothing is asked of the AI again. The first of the options is the original's.
 */
import { blendParts, withBeefPercent } from './blend.ts'
import { freeRow } from './freeRow.ts'
import { inSentence, say } from './language.ts'
import { deriveNutrition, scaleToGrams, type Ingredient, type PantryIngredient, type Recipe, type Step } from './schema.ts'
import { overridesFor, resolveGrams } from './units.ts'

export type Choice = NonNullable<Recipe['choices']>[number]
export type Option = Choice['options'][number]

/** A row of a saved vara, counted. Throws when it cannot be measured so. */
export function pricedRow(entry: PantryIngredient, quantity: number, unit: string, section: string | undefined, pantry: readonly PantryIngredient[], beefPercent = 50): Ingredient {
  if (!entry.units.includes(unit)) throw new Error(say('{0} kan inte mätas i {1}.', entry.name, unit))
  const { grams, note } = resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry))
  const made: Ingredient = {
    name: entry.name, quantity, unit, grams, conversionNote: note,
    fdcId: entry.fdcId, fdcDataType: entry.fdcDataType, fdcDescription: entry.fdcDescription,
    per100g: entry.per100g, computed: scaleToGrams(entry.per100g, grams), optional: false, alternatives: [],
    ...(section ? { section } : {}),
  }
  const parts = blendParts(entry, pantry)
  return parts ? withBeefPercent(made, Math.min(100, Math.max(0, beefPercent)), parts) : made
}

const entryOf = (option: Option, pantry: readonly PantryIngredient[]) => (option.pantryId === null ? undefined : pantry.find((p) => p.id === option.pantryId))

/** The row a choice is about, as it is now; -1 when the user has swapped it or taken it away. */
export function rowOf(recipe: Recipe, choice: Choice, pantry: readonly PantryIngredient[]): number {
  const option = choice.options[choice.now]
  if (!option) return -1
  const entry = entryOf(option, pantry)
  return recipe.ingredients.findIndex((r) =>
    (r.section ?? '') === choice.part &&
    (option.pantryId === null ? r.fdcId === null && r.name.toLowerCase() === option.name.toLowerCase() : !!entry && r.fdcId === entry.fdcId && r.fdcDataType === entry.fdcDataType))
}

/** Those that can still be made, with their place in the recipe's list. */
export const openChoices = (recipe: Recipe, pantry: readonly PantryIngredient[]): { choice: Choice; index: number }[] =>
  (recipe.choices ?? [])
    .map((choice, index) => ({ choice, index }))
    .filter(({ choice }) => rowOf(recipe, choice, pantry) >= 0 && choice.options.every((o) => o.pantryId === null || entryOf(o, pantry)?.units.includes(o.unit)))

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wordIn = (word: string) => new RegExp(`(?<!\\p{L})${escaped(word)}(?!\\p{L})`, 'giu')
export const says = (text: string, word: string): boolean => wordIn(word).test(text)
export const swapWord = (text: string, from: string, to: string): string =>
  from === to ? text : text.replace(wordIn(from), (found) => (found[0] === found[0]!.toUpperCase() ? to[0]!.toUpperCase() + to.slice(1) : to))

/** The recipe with another of the options. The amount follows what the row has become since. */
export function choose(recipe: Recipe, index: number, to: number, pantry: readonly PantryIngredient[]): Recipe {
  const choice = recipe.choices![index]!
  const from = choice.options[choice.now]!, next = choice.options[to]!
  const at = rowOf(recipe, choice, pantry)
  if (at < 0 || to === choice.now) return recipe
  const row = recipe.ingredients[at]!
  const entry = entryOf(next, pantry)
  // Changed by hand since, the other changes as much.
  const quantity = row.unit === from.unit && row.quantity !== from.quantity ? Math.round((next.quantity * row.quantity * 100) / from.quantity) / 100 : next.quantity
  const made = entry ? pricedRow(entry, quantity, next.unit, row.section, pantry) : freeRow({ ...next, quantity }, row.section)
  const ingredients = recipe.ingredients.map((r, i) => (i === at ? made : r))
  const text = (s: string) => swapWord(s, from.word, next.word)
  const step = (s: Step): Step => (typeof s === 'string' ? text(s) : { ...s, text: text(s.text) })
  const { serve } = recipe
  return {
    ...recipe,
    ingredients,
    nutrition: deriveNutrition(ingredients, recipe.servings),
    steps: recipe.steps.map(step),
    ...(recipe.airfryerSteps ? { airfryerSteps: recipe.airfryerSteps.map(step) } : {}),
    ...(recipe.moments ? { moments: recipe.moments.map((m) => ({ ...m, text: text(m.text) })) } : {}),
    ...(serve ? { serve: { ...serve, dish: text(serve.dish), ...(serve.topp ? { topp: { ...serve.topp, text: text(serve.topp.text) } } : {}), ...(serve.mix ? { mix: text(serve.mix) } : {}) } } : {}),
    choices: recipe.choices!.map((c, i) => (i === index ? { ...c, now: to } : c)),
  }
}

/** All is chosen: the questions go, and the note says what is not the original's. */
export function settle(recipe: Recipe): Recipe {
  const { choices = [], ...rest } = recipe
  const swapped = choices.filter((c) => c.now !== 0).map((c) => say('{0} mot {1}', c.options[0]!.name, inSentence(c.options[c.now]!.name)))
  return swapped.length === 0 ? rest : { ...rest, notes: [recipe.notes, say('Utbytt: {0}.', swapped.join(', '))].filter(Boolean).join(' ') }
}
