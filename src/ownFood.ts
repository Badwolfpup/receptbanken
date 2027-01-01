/**
 * A vara the user adds themself (2026-12-29): what is on the packet and nothing more. Saved as an
 * ingredient like any other, with fdcDataType 'Egen'. Only calories are asked for, the one number
 * that counts here, so its other nutrients say nothing and are never shown.
 */

import { z } from 'zod'
import { INGREDIENT_CATEGORIES, type PantryIngredient } from './schema.ts'
import { isSwedish, say } from './language.ts'

export const OwnFoodSchema = z.object({
  name: z.string().trim().min(1, { message: 'Varan behöver ett namn.' }).max(80),
  /** Per 100 g; pure fat is 900. */
  kcal: z.number().min(0).max(900),
  category: z.enum(INGREDIENT_CATEGORIES),
  /** What one weighs, when it is counted in pieces. */
  pieceGrams: z.number().positive().max(20_000).nullable(),
  /** What a decilitre weighs, when it is measured in dl, msk or tsk. */
  dlGrams: z.number().positive().max(2000).nullable(),
})
export type OwnFood = z.infer<typeof OwnFoodSchema>


/** What the user has weighed on a recipe page is in the form too, so it is not kept beside it. */
function withoutWeights({ unitGrams, ...entry }: PantryIngredient): Omit<PantryIngredient, 'unitGrams'> & Pick<PantryIngredient, 'unitGrams'> {
  const rest = Object.fromEntries(Object.entries(unitGrams ?? {}).filter(([unit]) => !['st', 'dl', 'msk', 'tsk', 'krm', 'ml'].includes(unit)))
  return Object.keys(rest).length > 0 ? { ...entry, unitGrams: rest } : entry
}

/** The ingredient it is saved as; `before` is it as it was, when it is changed. */
export function ownEntry(food: OwnFood, id: string, number: number, today: string, before?: PantryIngredient): PantryIngredient {
  const units = [...(food.pieceGrams ? ['st'] : []), ...(food.dlGrams ? [isSwedish() ? 'dl' : 'ml', 'msk', 'tsk'] : []), 'g']
  return {
    aliases: [],
    portions: [],
    image: null,
    notes: '',
    ...(before && withoutWeights(before)),
    schemaVersion: 1,
    id,
    name: food.name,
    category: food.category,
    fdcId: number,
    fdcDataType: 'Egen',
    fdcDescription: food.name,
    per100g: { kcal: food.kcal, protein: 0, carbs: 0, fat: 0, fiber: null, sugar: null, satFat: null, sodium: null },
    units,
    defaultQuantity: units[0] === 'g' || units[0] === 'ml' ? 100 : 1,
    pieceGrams: food.pieceGrams,
    pieceGramsNote: food.pieceGrams ? say('Angivet av dig.') : '',
    density: food.dlGrams ? food.dlGrams / 100 : null,
    densityNote: food.dlGrams ? say('Angivet av dig.') : '',
    resolvedAt: today,
  }
}

export const ownFoodOf = (entry: PantryIngredient): OwnFood => ({
  name: entry.name,
  kcal: entry.per100g.kcal,
  category: (INGREDIENT_CATEGORIES as readonly string[]).includes(entry.category) ? (entry.category as OwnFood['category']) : 'skafferi',
  pieceGrams: entry.unitGrams?.st ?? entry.pieceGrams,
  dlGrams: entry.unitGrams?.dl ?? (entry.density === null ? null : Math.round(entry.density * 1000) / 10),
})
