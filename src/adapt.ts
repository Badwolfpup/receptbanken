/**
 * A recipe from elsewhere made to fit (2026-12-28, the user): first to the number of portions they
 * cook for, by scaling every amount, and then to their calories per portion. Too much: cream becomes
 * lighter cream, then milk where the dish can take it, then less of what it is eaten with, then less
 * fat, and last a little less of everything. Too little: more of what it is eaten with. Each change is
 * named and can be turned down, and the next one then does what it did not. The steps are not touched.
 *
 * What the user chooses to eat with it is theirs (2026-12-29): it is added to the finished dish in the
 * amount they gave, and nothing is then made bigger or smaller to land within the calories.
 */

import { roundForUnit } from './breakfast.ts'
import { shelfIngredient } from './katalog.ts'
import type { From } from './proposal.ts'
import type { CatalogShelf, PantryIngredient } from './schema.ts'
import { SERVING_SECTION, shelfHas, isProduct } from './servingBase.ts'
import { overridesFor, resolveGrams } from './units.ts'
import { amountText } from './amounts.ts'
import { kitchenOf } from './kitchen.ts'
import { inSentence, isSwedish, language, say, shownNumber } from './language.ts'
import { entryOfGood, goodCalled, goodFrom, goodOf, slugOfName } from './goods.ts'

export type AdaptRow = {
  key: string
  entry: PantryIngredient
  quantity: number
  unit: string
  section?: string
  /** Where the ingredient is, when it was swapped for one that may not be saved yet. */
  from?: From
  /** An amount the user has typed for the portions chosen: left as it is. */
  fixed?: boolean
}

export type Change = {
  id: string
  text: string
  /** What it does to one portion. */
  kcal: number
  on: boolean
}

export type Band = { min: number; max: number }

export const gramsOf = (row: Pick<AdaptRow, 'entry' | 'quantity' | 'unit'>): number =>
  resolveGrams(row.quantity, row.unit, row.entry.name, row.entry.portions, overridesFor(row.entry)).grams

export const kcalOf = (row: Pick<AdaptRow, 'entry' | 'quantity' | 'unit'>): number =>
  (gramsOf(row) * row.entry.per100g.kcal) / 100

/** An amount someone can measure: 345 g rather than 343, half an onion, a quarter of a spoon. */
export function measurable(quantity: number, unit: string): number {
  if (unit !== 'g') return roundForUnit(quantity, unit)
  const step = quantity >= 200 ? 10 : quantity >= 20 ? 5 : 1
  return Math.max(1, Math.round(quantity / step) * step)
}

const times = (row: AdaptRow, factor: number): AdaptRow =>
  row.fixed ? row : { ...row, quantity: measurable(row.quantity * factor, row.unit) }

const BASE_SHELVES = new Set(['ris', 'pasta', 'nudlar', 'potatis', 'matbrod', 'tortilla', 'hamburgerbrod', 'korvbrod'])

/** Rice, pasta, noodles, potatoes or bread: what fills a plate, whichever part of the recipe it stands in. */
export const isBase = (entry: PantryIngredient, shelves: readonly CatalogShelf[]): boolean =>
  shelves.some((s) => BASE_SHELVES.has(s.id) && shelfHas(s, entry)) || (entry.category === 'spannmål' && /brod|nudlar/.test(entry.id))

/** Lighter goods for the same use, by saved ingredient: another saved one, or one from a shelf. */
const LIGHTER = (): readonly (readonly [string, From, string])[] => [
  ['vispgradde', { saved: 'matgradde' }, say('Vispgrädde blir matlagningsgrädde')],
  ['creme-fraiche-32', { saved: 'creme-fraiche-latt-laktosfri-13' }, say('Crème fraiche blir lätt crème fraiche')],
  ['laktosfri-original-21', { saved: 'farskost-latt' }, say('Färskost blir lätt färskost')],
  ['majonnas', { saved: 'lattmajonnas' }, say('Majonnäs blir lättmajonnäs')],
]
const lighter = (): readonly (readonly [string, From, string])[] =>
  isSwedish()
    ? LIGHTER()
    : kitchen()!.lighter.flatMap(([heavy, light]) => {
        const good = goodCalled(light)
        return good ? [[slugOfName(heavy), goodFrom(good), say('{0} blir {1}', heavy, inSentence(light))] as const] : []
      })
const kitchen = () => kitchenOf(language())
/** Cream that is to be whipped, in any of the languages. */
const WHIPPED = /vispa\s+(upp\s+)?(visp)?grädde|(whip|beat|whisk) the (double |heavy |whipping )?cream|sahne[^.]*(steif|schlagen)|(montez|fouettez)[^.]*crème|(monta|bate)[^.]*nata|(monta|montare)[^.]*panna/i
const creams = (): string[] => kitchen()?.creams.map(slugOfName) ?? ['vispgradde', 'matgradde']
const milk = (): From => {
  const good = goodCalled(kitchen()?.milk ?? '')
  return good ? goodFrom(good) : { saved: 'standardmjolk' }
}

/** Thickened, or a gratin where the potatoes do it: only then does milk stand in for cream. */
const THICKENS = /vetemjöl|majsstärkelse|maizena|potatismjöl|redning/i
/** Curdles milk. */
const SOUR = /tomat|vin\b|vinäger|citron|lime|sambal|ättik/i

/** A change of a few kcal is not worth touching a recipe for. */
const WORTH_IT = 15

export type AdaptOptions = {
  /** Portions the amounts are written for, and the ones wanted. */
  from: number
  to: number
  /** Null for a cake, a drink, a breakfast, and for someone with no goal: only the portions then. */
  band: Band | null
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  /** The steps, to leave cream that is to be whipped alone. */
  steps: readonly string[]
  /** Changes turned down, by id. */
  refused: ReadonlySet<string>
  /** What the user has chosen to eat with it, for the portions wanted. */
  side?: AdaptRow | null
}

export type Adapted = {
  rows: AdaptRow[]
  /** Per portion. */
  kcal: number
  /** Per portion with nothing but the portions changed. */
  plainKcal: number
  changes: Change[]
  /** Too light, and nothing in it to have more of: worth asking what it is eaten with. */
  wantsSide: boolean
  /** There is room for something to eat with it, even if more of the dish itself has filled it. */
  roomForSide: boolean
}

export function adapt(written: readonly AdaptRow[], options: AdaptOptions): Adapted {
  const { from, to, band, pantry, shelves, refused, side } = options
  const find = (from: From): PantryIngredient | undefined => {
    if ('saved' in from) return pantry.find((p) => p.id === from.saved)
    if ('good' in from) {
      const good = goodOf(from.good)
      return good && (pantry.find((p) => p.fdcId === good.source[1] && p.fdcDataType === good.source[0]) ?? entryOfGood(good, slugOfName(good.name)))
    }
    if (!('shelf' in from)) return undefined
    const shelf = shelves.find((s) => s.id === from.shelf)
    const product = shelf?.products.find((p) => p.code === from.code && !p.elsewhere)
    const mine = pantry.find((p) => isProduct(from.code, p))
    return mine ?? (shelf && product && shelfIngredient(shelf, product, product.fetchedAt ?? '2026-01-01'))
  }
  const perPortion = (rows: readonly AdaptRow[]) => rows.reduce((sum, r) => sum + kcalOf(r), 0) / to

  let rows = written.map((r) => times(r, to / from))
  const plainKcal = perPortion(rows)
  const changes: Change[] = []
  const base = (r: AdaptRow) => isBase(r.entry, shelves)
  const served = rows.some((r) => base(r) && r.section === SERVING_SECTION)
  const done = (wantsSide: boolean, roomForSide: boolean): Adapted => {
    if (side && !served) rows = [...rows, side]
    return { rows, kcal: perPortion(rows), plainKcal, changes, wantsSide, roomForSide }
  }
  if (!band) return done(false, !served)
  const middle = (band.min + band.max) / 2

  /** Do it, or only offer it when it has been turned down. Nothing is offered that changes nothing. */
  const propose = (id: string, text: (next: readonly AdaptRow[]) => string, next: AdaptRow[]) => {
    const kcal = Math.round(perPortion(next) - perPortion(rows))
    if (Math.abs(kcal) < WORTH_IT) return
    const on = !refused.has(id)
    changes.push({ id, text: text(next), kcal, on })
    if (on) rows = next
  }
  const over = () => perPortion(rows) > band.max
  const under = () => perPortion(rows) < band.min
  const swap = (id: string, fromIds: readonly string[], to: From, text: string) => {
    const entry = find(to)
    if (!entry || !rows.some((r) => !r.fixed && fromIds.includes(r.entry.id))) return
    const next = rows.map((r) => (!r.fixed && fromIds.includes(r.entry.id) ? { ...r, entry, from: to } : r))
    try {
      propose(id, () => text, next)
    } catch {
      // Not countable in the row's unit: then it cannot stand in.
    }
  }
  /** The rows `which` picks, scaled towards the middle of the band but no further than the limits. */
  const lever = (id: string, which: (r: AdaptRow) => boolean, least: number, most: number, text: string) => {
    const mine = rows.filter((r) => !r.fixed && which(r))
    const has = mine.reduce((sum, r) => sum + kcalOf(r), 0) / to
    if (has <= 0) return
    const factor = Math.min(most, Math.max(least, (has + middle - perPortion(rows)) / has))
    const next = rows.map((r) => (mine.includes(r) ? times(r, factor) : r))
    const amounts = mine.map((r) => `${inSentence(r.entry.name)} ${shown(r)} → ${shown(next[rows.indexOf(r)]!)}`)
    propose(id, () => (mine.length <= 2 && new Set(mine.map((r) => r.entry.id)).size === mine.length ? `${text}: ${amounts.join(', ')}` : text), next)
  }
  if (over()) {
    const whipped = options.steps.some((s) => WHIPPED.test(s))
    if (!whipped) for (const [heavy, light, says] of lighter()) if (over()) swap(`latt-${heavy}`, [heavy], light, says)
    const text = rows.map((r) => r.entry.name).join(' ')
    if (over() && !whipped && (kitchen()?.thickens ?? THICKENS).test(text) && !(kitchen()?.sour ?? SOUR).test(text)) swap('mjolk', creams(), milk(), say('Grädden blir mjölk'))
    if (over()) lever('bas', base, 0.6, 1, say('Mindre tillbehör'))
    if (over()) lever('fett', (r) => r.entry.category === 'fett och olja', 0.6, 1, say('Mindre fett'))
    if (over()) lever('allt', (r) => r.entry.category !== 'kryddor' && !base(r), 0.75, 1, say('Lite mindre av allt annat'))
  }
  const room = under() && !served
  if (under() && !(side && !served)) {
    // The potatoes in a pudding or a soup are the dish: more of them alone would be another dish.
    const within = !served && rows.filter(base).every((r) => /potatis|potato|kartoffel|patat|pomme/.test(r.entry.id))
    if (within && rows.some(base) && !rows.some((r) => r.fixed)) lever('ratten-upp', (r) => r.entry.category !== 'kryddor', 1, 1.4, say('Lite mer av allt'))
    else lever('bas-upp', base, 1, 1.5, say('Mer tillbehör'))
    // With nothing to eat it with, that is what is missing: asked, not made up for with more meat.
    // An amount of it given by the user is their answer to how much there is to be.
    if (under() && !within && rows.some(base) && !rows.some((r) => base(r) && r.fixed)) lever('allt-upp', (r) => r.entry.category !== 'kryddor' && !base(r), 1, 1.25, say('Lite mer av allt annat'))
  }
  return done(under() && !rows.some(base), room)
}

const shown = (r: AdaptRow) => (isSwedish() ? `${shownNumber(r.quantity, 2)} ${r.unit}` : amountText(r.quantity, r.unit))
