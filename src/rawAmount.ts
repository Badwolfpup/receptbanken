/**
 * A line of the original for another number of portions (2026-12-29, the user): "250 g vit fisk"
 * written for four is "65 g vit fisk" for one, so it can be compared with the amount beside it.
 */

import { measurable } from './adapt.ts'
import { formatQuantity } from './format.ts'

const PART: Readonly<Record<string, number>> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 }
const NUMBER = String.raw`(?:\d{1,3}(?: \d{3})+|\d+ \d\/\d|\d+\/\d+|\d+(?:[.,]\d+)?(?: ?[¼½¾⅓⅔])?|[¼½¾⅓⅔])`
const UNIT = 'kg|hg|gram|g|liter|l|dl|cl|ml|msk|tsk|krm|st'
const AMOUNT = String.raw`(${NUMBER})(?:( ?[-–] ?)(${NUMBER}))?( ?)(?:(${UNIT})(?![\p{L}\d]))?(?! ?%)(?![\d.,/])`
/** First on the line, and what may stand instead of it or beside it: "eller 2 tsk torkad". */
const FIRST = new RegExp(String.raw`^((?:ev\.? |eventuellt )?(?:ca\.? |cirka )?)${AMOUNT}`, 'iu')
const MORE = new RegExp(String.raw`((?:\beller|\bplus|\+) (?:ca\.? |cirka )?)${AMOUNT}`, 'giu')

function valueOf(text: string): number {
  if (/^\d{1,3}( \d{3})+$/.test(text)) return Number(text.replaceAll(' ', ''))
  const [, whole = '', over, under, sign] = /^(\d+(?:[.,]\d+)?)?(?: ?(\d+)\/(\d+)| ?([¼½¾⅓⅔]))?$/.exec(/^\d+\/\d+$/.test(text) ? ` ${text}` : text) ?? []
  return Number(whole.replace(',', '.') || 0) + (over ? Number(over) / Number(under) : 0) + (sign ? PART[sign]! : 0)
}

function written(value: number, unit: string | undefined): string {
  const u = unit?.toLowerCase()
  const weighed = u === 'g' || u === 'gram'
  // In the steps of the row beside it, where no unit is so many pieces; a kilo or a centilitre as it comes out.
  if (u && /^(kg|hg|l|liter|cl|ml)$/.test(u)) return formatQuantity(value)
  return formatQuantity(measurable(value, weighed ? 'g' : (u ?? 'st')))
}

/** Null when the line has no amount in figures ("en halv kruka koriander"), so it cannot be made over. */
export function rawFor(raw: string, factor: number): string | null {
  if (factor === 1) return raw
  const over = (_: string, before: string, a: string, dash = '', b: string | undefined, space: string, unit: string | undefined) => {
    let [each, u] = [factor, unit]
    // 0,38 kg is 380 g.
    const large = valueOf(b ?? a) * factor
    if (unit && large < 1 && /^(kg|l|liter)$/i.test(unit)) [each, u] = /kg/i.test(unit) ? [factor * 1000, 'g'] : [factor * 10, 'dl']
    const [low, high] = [written(valueOf(a) * each, u), b && written(valueOf(b) * each, u)]
    return `${before}${low}${high && high !== low ? `${dash}${high}` : ''}${space}${u ?? ''}`
  }
  if (!FIRST.test(raw)) return null
  return raw.replace(FIRST, over).replace(MORE, over)
}
