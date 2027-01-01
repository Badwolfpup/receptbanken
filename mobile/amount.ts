/**
 * An extra vara's amount as a number and a measure (2026-12-17, the user: the number pad and
 * a row of buttons, not the whole keyboard). It is still stored as the text the list shows.
 */

import { decimalMark, isSwedish } from '../src/language.ts'

export type Measure = 'st' | 'g' | 'kg' | 'dl' | 'ml' | 'liter'

/** The measures to buy in, the usual one first; a pack, a jar or a bag is a "st". "liter" is
 * written out, since "1 l" reads as 11. */
export const MEASURES: readonly Measure[] = ['st', 'g', 'kg', isSwedish() ? 'dl' : 'ml', 'liter']

const SPELLINGS: Record<string, Measure> = {
  '': 'st', st: 'st', styck: 'st', stycken: 'st',
  g: 'g', gram: 'g',
  kg: 'kg', kilo: 'kg',
  dl: 'dl', deciliter: 'dl',
  l: 'liter', liter: 'liter',
  ml: 'ml',
}

const MARK = decimalMark()
const QUARTERS: Record<string, string> = { '¼': `${MARK}25`, '½': `${MARK}5`, '¾': `${MARK}75` }

/** "200g" → 200 and g, "1½ st" → 1,5 and st; null for what the buttons cannot say ("2 msk", "1 st + 200 g"). */
export function splitAmount(text: string): { number: string; measure: Measure } | null {
  const match = /^(\d[\d\s]*)?(?:[.,](\d+)|([¼½¾]))?\s*([a-zåäö]*)\.?$/i.exec(text.trim())
  if (!match) return null
  const [, whole, decimals, quarter, word] = match
  const measure = SPELLINGS[word!.toLowerCase()]
  if (!measure || !MEASURES.includes(measure) || (!whole && !quarter)) return null
  const number = (whole ?? '0').replace(/\s/g, '') + (quarter ? QUARTERS[quarter]! : decimals ? `${MARK}${decimals}` : '')
  return isTypedNumber(number) ? { number, measure } : null
}

/** What the number field accepts while typing: at most 99999,999, with the language's own decimal mark. */
export const typedNumber = (text: string): string | null => {
  const number = text.trim().replace(/[.,]/, MARK)
  return isTypedNumber(number) ? number : null
}

const isTypedNumber = (text: string): boolean => /^\d{0,5}([.,]\d{0,3})?$/.test(text)

/** The text to store, or undefined when no number (or nought) is typed. */
export function joinAmount(number: string, measure: Measure): string | undefined {
  const value = Number(number.replace(',', '.'))
  return value > 0 ? `${String(value).replace('.', ',')} ${measure}` : undefined
}
