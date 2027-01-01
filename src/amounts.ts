/**
 * Amounts as they are read (2026-12-29). A measure is saved by its Swedish id whatever the language ("msk", "klyfta",
 * "st"), and an amount kept as text is written the Swedish way ("1,5 kg", "2 förp. à 500 g"): here both are put into
 * words where they are shown.
 */

import { formatQuantity } from './format.ts'
import { isSwedish, pointDecimals, say, word } from './language.ts'

/** "tbsp", "cloves"; "st" for a piece in Swedish, "pieces" in English. */
export const unitWord = (unit: string, count = 2): string => word(unit, count)

/** The number and the measure apart, for a list in columns. What is counted has a measure in Swedish only: "2" onions. */
export const amountParts = (quantity: number, unit: string): [string, string] => [formatQuantity(quantity), unit === 'st' && !isSwedish() ? '' : unitWord(unit, quantity)]

/** "2 dl", "1½ tbsp", "3 cloves", "2". */
export const amountText = (quantity: number, unit: string): string => amountParts(quantity, unit).join(' ').trim()

/** An amount to be saved as text. */
export const amountToKeep = (quantity: number, unit: string): string =>
  isSwedish() ? `${formatQuantity(quantity)} ${unit}` : `${String(Math.round(quantity * 100) / 100).replace('.', ',')} ${unit}`

const PART: Readonly<Record<string, number>> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 }
/** "1½", "1,5", "1.5"; in English "1,500" is fifteen hundred. Null for what is not a number. */
export function keptNumber(text: string): number | null {
  const m = /^(\d[\d\s\u00a0\u202f]*(?:[.,]\d+)*)?\s*([¼½¾⅓⅔])?$/.exec(text.trim())
  if (!m || (!m[1] && !m[2])) return null
  const plain = (m[1] ?? '0').replace(/[\s\u00a0\u202f]/g, '')
  const n = Number((pointDecimals() ? plain.replace(/,(?=\d{3}(\D|$))/g, '') : plain).replace(',', '.')) + (m[2] ? PART[m[2]]! : 0)
  return Number.isFinite(n) ? n : null
}

/** A text amount as it is shown: "2 förp. à 500 g" is "2 × 500 g" in English, and what is no amount is left alone. */
export function shownAmount(text: string): string {
  if (isSwedish()) return text
  return text
    .split(' + ')
    .map((piece) => {
      const m = /^([\d\s\u00a0\u202f.,¼½¾⅓⅔]+)([\p{L}.]*)(?: à (.+))?$/u.exec(piece.trim())
      const n = m && keptNumber(m[1]!)
      if (!m || n === null) return piece
      if (m[3]) return m[3].endsWith(' st') ? say('{0} förp. à {1}¦stycken', n, m[3].slice(0, -3)) : say('{0} förp. à {1}', n, shownAmount(m[3]))
      return amountText(n, m[2] || 'st')
    })
    .join(' + ')
}
