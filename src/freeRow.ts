import { say } from './language.ts'
import type { Ingredient } from './schema.ts'

const NOTHING = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: null, sugar: null, satFat: null, sodium: null }

/** In the recipe by its name alone: nothing is known of it but how much. */
export const freeRow = ({ name, quantity, unit }: { name: string; quantity: number; unit: string }, section: string | undefined): Ingredient => ({
  name: name.charAt(0).toUpperCase() + name.slice(1),
  quantity,
  unit,
  grams: 0,
  conversionNote: say('Skriven som fri text, räknas inte i kalorierna.'),
  fdcId: null,
  fdcDataType: null,
  fdcDescription: null,
  per100g: NOTHING,
  computed: NOTHING,
  optional: false,
  alternatives: [],
  ...(section ? { section } : {}),
})
