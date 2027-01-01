/**
 * Body weight and height as they are read and typed (2026-12-30). Kept in kilos and centimetres whatever the language;
 * shown in English in whichever the reader has chosen: kilos, or stone and feet.
 */

import { language, parseNumber, say, shownNumber } from './language.ts'

export type BodyMeasure = 'kg' | 'st'
const KG_PER_LB = 0.45359237
const CM_PER_INCH = 2.54
const CHOSEN = 'receptbanken-kropp'

/** British readers weigh themselves in either; the others have one way. */
export const canChooseBody = (): boolean => language() === 'en'

export function bodyMeasure(): BodyMeasure {
  if (!canChooseBody()) return 'kg'
  try {
    return localStorage.getItem(CHOSEN) === 'st' ? 'st' : 'kg'
  } catch {
    return 'kg'
  }
}

export function chooseBody(measure: 'kg' | 'st'): void {
  try {
    localStorage.setItem(CHOSEN, measure)
  } catch {
    // Not remembered; the page has it until it is closed.
  }
}

/** "96,4 kg", "11 st 5.6 lb"; a difference keeps its sign. */
export function weightText(kg: number, measure: BodyMeasure, exactly = true): string {
  if (measure === 'kg') return `${shownNumber(kg, 1, exactly)} kg`
  // Rounded before it is split, or 13.96 lb would be "14 lb" and not a stone.
  const lb = Math.round((kg / KG_PER_LB) * 10) / 10
  if (Math.abs(lb) < 14) return `${shownNumber(lb, 1)} lb`
  const stone = Math.trunc(lb / 14)
  return `${stone} st ${shownNumber(Math.abs(lb - stone * 14), 1)} lb`
}

/** What was typed, in kilos; NaN when it is not a weight. `small` is the pounds beside the stone. */
export function typedWeight(big: string, small: string, measure: BodyMeasure): number {
  const first = parseNumber(big)
  if (measure === 'kg') return Math.round(first * 10) / 10
  const rest = small.trim() !== '' ? parseNumber(small) : 0
  if (!(rest >= 0 && rest < 14)) return NaN
  // Two decimals, so that 11 st 6 is still 11 st 6 when it is shown again.
  return Math.round((first * 14 + rest) * KG_PER_LB * 100) / 100
}

/** The lines across the curve: whole kilos or half stones, few enough to be read. */
export function weightLines(min: number, max: number, measure: BodyMeasure): { kg: number; label: string }[] {
  const each = measure === 'kg' ? 1 : KG_PER_LB
  const [low, high] = [Math.ceil(min / each - 1e-9), Math.floor(max / each + 1e-9)]
  const steps = measure === 'kg' ? [1] : [1, 2, 7, 14, 28, 56]
  const step = measure === 'kg' ? Math.max(1, Math.ceil((high - low) / 6)) : (steps.find((s) => (high - low) / s <= 7) ?? steps.at(-1)!)
  const lines: { kg: number; label: string }[] = []
  for (let n = measure === 'kg' ? low : Math.ceil(low / step) * step; n <= high; n += step)
    lines.push({ kg: n * each, label: measure === 'st' ? `${Math.floor(n / 14)} st${n % 14 ? ` ${n % 14}` : ''}` : String(n) })
  return lines
}

export const inFeet = (): boolean => bodyMeasure() !== 'kg'
export const feetOf = (cm: number): [string, string] => {
  const inches = Math.round(cm / CM_PER_INCH)
  return [String(Math.floor(inches / 12)), String(inches % 12)]
}
/** Whole centimetres, as they are kept; NaN when it is not a height. */
export const cmOf = (feet: string, inches: string): number => {
  const [ft, rest] = [Number(feet), Number(inches || '0')]
  return Number.isInteger(ft) && rest >= 0 && rest < 12 ? Math.round((ft * 12 + rest) * CM_PER_INCH) : NaN
}

/** How fast, in what the scale shows. */
export const paceText = (kg: 1 | 2): string =>
  bodyMeasure() !== 'kg'
    ? kg === 1 ? say('Gå ner ungefär 2 pund i månaden') : say('Gå ner ungefär 4 pund i månaden')
    : kg === 1 ? say('Gå ner ungefär 1 kg i månaden') : say('Gå ner ungefär 2 kg i månaden')
