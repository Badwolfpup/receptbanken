/**
 * What a thing roughly weighs when nothing in the bank says: for a recipe that only counts it
 * (server/propose.ts), and as the suggestion when the user counts it in a measure of their own choice.
 */

import type { PantryIngredient } from './schema.ts'
import { METRIC_VOLUME_TO_ML, overridesFor, resolveGrams } from './units.ts'
import { goodCalled, goodWithin } from './goods.ts'
import { inEveryLanguage, isSwedish, say } from './language.ts'

/** Lower case, no accents, only letters and digits between single spaces. */
export const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ß/g, 'ss')
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Grams of one, by the start of the name. Only where nothing better is saved. */
export const PIECE: readonly (readonly [RegExp, number])[] = [
  [/^kycklinglar/, 90],
  [/^kycklingfile|^kycklingbrost/, 130],
  [/^salladskal/, 600],
  [/^vitkal|^rodkal|^blomkal/, 800],
  [/^broccoli/, 300],
  [/^aubergine/, 300],
  [/^fankal/, 250],
  [/^rotselleri/, 600],
  [/^selleri|^blekselleri/, 40],
  [/^gurka/, 350],
  [/^smorgasgurka|^attiksgurka/, 35],
  [/^purjolok/, 200],
  // A small tin, drained.
  [/^bambuskott/, 140],
  [/^schalotten/, 25],
  [/^lime/, 25],
  [/^citron/, 40],
  [/^apelsin/, 150],
  [/^radis/, 10],
  [/^oliv|^svarta oliver/, 4],
  [/^jordgubb/, 12],
  [/^champinjon/, 15],
  [/^korsbarstomat/, 12],
  [/^avokado/, 150],
  [/^mango/, 250],
  [/^sardell|^ansjovis/, 4],
  [/^lagerblad/, 0.2],
  [/^kryddpeppar|^nejlik|^svartpeppar/, 0.1],
  [/^(?:farsk )?(?:basilika|persilja|timjan|mynta|salvia)/, 0.5],
  [/^torrjast/, 12],
  [/^lax|^torsk|^sej|^kolja/, 125],
  [/^rodbeta/, 100],
  [/^vitlok/, 40],
  [/^broccolini|^sparris/, 20],
  [/^isbergssallad/, 400],
  [/^lasagneplattor/, 18],
  [/^gyozaplattor/, 7],
  [/^blamusslor/, 5],
  [/^mandel/, 1.2],
]

/** Grams of a centimetre of it, by the start of the name. */
export const PER_CM: readonly (readonly [RegExp, number])[] = [
  [/ingefara|ginger/, 6],
  [/^purjolok/, 8],
  [/^gurka/, 12],
  [/chili/, 2],
]

/** Grams per millilitre for what the table in src/units.ts does not know, by the start of the name. */
export const LOOSE: readonly (readonly [RegExp, number])[] = [
  [/^(?:farsk )?(?:persilja|basilika|koriander|dill|graslok|mynta)|^spenat|^ruccola/, 0.2],
  [/ost\b|^parmesan|^cheddar|^pecorino|^hardost/, 0.4],
  [/^champinjon|^broccoli|^svamp/, 0.35],
  [/lok\b|^morot|^paprika|^rod paprika|^gurka|^rodbet|^smorgasgurka/, 0.6],
  [/notter|^mandel|fro/, 0.6],
]
export const LOOSE_DEFAULT = 0.6

/** One portion of what a dish is eaten with, dry or raw, in grams, by shelf. */
export const PORTION: Readonly<Record<string, number>> = { ris: 64, pasta: 75, nudlar: 75, potatis: 200, matbrod: 60 }

export const startOf = <T,>(list: readonly (readonly [RegExp, T])[], name: string): T | undefined => list.find(([re]) => re.test(plain(name)))?.[1]

/** The start of the note on a weight nobody has checked. */
export const guessed = (): string => say('programmets gissning när ett recept hämtades, ej kontrollerat')
/** Whatever language it was noted in. */
export const isGuess = (note: string): boolean => inEveryLanguage('programmets gissning när ett recept hämtades, ej kontrollerat').some((said) => note.startsWith(said)) || /^programmets gissning/.test(note)
const told = (): string => say('angivet när ett recept lades till')

export const canCount = (entry: PantryIngredient, unit: string): boolean => {
  try {
    return resolveGrams(1, unit, entry.name, entry.portions, overridesFor(entry)).grams > 0
  } catch {
    return false
  }
}

const near = (name: string) => goodCalled(name) ?? goodWithin(name)
/** Grams of one, and grams per millilitre, by what the thing is called; null when nothing like it is known. */
export const pieceOf = (name: string): number | null => (isSwedish() ? startOf(PIECE, name) : near(name)?.piece) ?? null
export const looseOf = (name: string): number | null => (isSwedish() ? startOf(LOOSE, name) : near(name)?.density) ?? null

/** Grams in one of a measure, roughly; null for a piece of something not in the table. */
export function roughWeight(name: string, unit: string): number | null {
  const ml = METRIC_VOLUME_TO_ML[unit]
  if (ml === undefined) return pieceOf(name)
  return Math.round(ml * (looseOf(name) ?? LOOSE_DEFAULT) * 10) / 10
}

/** What one of a measure weighs, said by the user for an ingredient that could not be counted in it. */
export type Weighs = { unit: string; grams: number; guessed: boolean }

/** The ingredient with that weight. A decilitre settles spoons and litres too. */
export function withWeight(entry: PantryIngredient, { unit, grams, guessed: guess }: Weighs): PantryIngredient {
  const note = `${guess ? guessed() : told()}.`
  const units = [...new Set([...entry.units, unit])]
  const ml = METRIC_VOLUME_TO_ML[unit]
  return ml === undefined ? { ...entry, units, pieceGrams: grams, pieceGramsNote: note } : { ...entry, units, density: grams / ml, densityNote: note }
}

/** Livsmedelsverket's wording as a name on a shopping list: "Torsk rå" is Torsk. A cooked food keeps saying so. */
export const tableName = (namn: string): string =>
  namn.replace(/ (konserv\.?|m\.|u\.|avrunnen).*$/, '').replace(/ (rå|färsk|okokt)$/, '') || namn
