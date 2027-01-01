import type { Recipe } from './schema.ts'
import { say } from './language.ts'

/**
 * Ugn or Airfryer (2026-12-10, the user): a recipe with `airfryerSteps` shows two tabs over
 * its steps, and the chosen one's whole list is what is cooked from (src/stepPlan.ts). Shared by the program
 * and the phone; each keeps the last choice on its own device.
 */
export type Method = 'ugn' | 'airfryer'

export const METHODS: readonly { id: Method; label: string }[] = [
  { id: 'ugn', label: say('Ugn') },
  { id: 'airfryer', label: say('Airfryer') },
]

/** Whether the recipe can be made both ways, so the tabs are shown. */
export const hasMethods = (recipe: Pick<Recipe, 'airfryerSteps'>): boolean => (recipe.airfryerSteps?.length ?? 0) > 0
