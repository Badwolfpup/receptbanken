import { isSwedish } from '../language.ts'
import type { Weighs } from '../rough.ts'

/** Hardly anybody but Swedes measures in decilitres. */
const POURED = isSwedish() ? 'dl' : 'ml'

/** Always all of them (the user, 2026-12-29): what one weighs is asked when nobody knows. */
export const MEASURES: readonly string[] = ['g', 'kg', 'st', POURED, 'liter', 'msk', 'tsk', 'krm']

/** The large ones are kept as the small. */
const KEPT: Readonly<Record<string, readonly [string, number]>> = { kg: ['g', 1000], liter: isSwedish() ? ['dl', 10] : ['ml', 1000] }

/** An amount from AmountDialog in the measures the recipes, Veckan and the shopping list use. */
export function inMeasure(amount: number, chosen: string, one?: { grams: number; guessed: boolean }): { quantity: number; unit: string; weighs?: Weighs } {
  const [unit, of] = KEPT[chosen] ?? ([chosen, 1] as const)
  return { quantity: Math.round(amount * of * 1000) / 1000, unit, ...(one ? { weighs: { unit, grams: one.grams / of, guessed: one.guessed } } : {}) }
}
