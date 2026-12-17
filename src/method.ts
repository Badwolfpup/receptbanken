import type { Recipe } from './schema.ts'

/**
 * Ugn or Airfryer (2026-12-10, the user): a recipe with `airfryerSteps` shows two tabs over
 * its steps, and the chosen one's whole list is what is cooked from. Shared by the web app
 * and the phone; each keeps the last choice on its own device.
 */
export type Method = 'ugn' | 'airfryer'

export const METHODS: readonly { id: Method; label: string }[] = [
  { id: 'ugn', label: 'Ugn' },
  { id: 'airfryer', label: 'Airfryer' },
]

/** Whether the recipe can be made both ways, so the tabs are shown. */
export const hasMethods = (recipe: Pick<Recipe, 'airfryerSteps'>): boolean => (recipe.airfryerSteps?.length ?? 0) > 0

/** The steps for the chosen way; the oven's when the recipe has no air fryer version. */
export const stepsFor = (recipe: Pick<Recipe, 'steps' | 'airfryerSteps'>, method: Method): readonly string[] =>
  method === 'airfryer' && recipe.airfryerSteps?.length ? recipe.airfryerSteps : recipe.steps
