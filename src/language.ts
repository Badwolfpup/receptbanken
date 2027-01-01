/**
 * The language of the program (2026-12-31, the user: Swedish, English, German, French, Spanish and Italian). The Swedish
 * text is the key, and src/sprak/<language>.ts has what it is in the others; `npx tsx scripts/sprak.ts` finds what is
 * missing, and what is for others is never packed or published while anything is.
 *
 * English is British: grams and millilitres. How a kitchen speaks of its meat and its rice is in src/kitchen.ts.
 *
 * A page is drawn again from the start when the language is changed (src/settings.ts), so there it is settled before
 * anything else is read, and a constant may hold a text. The server goes on: what it says must be asked for with say()
 * when it is said, never kept in a constant.
 *
 * What is saved is not translated: units, categories, parts ("Till servering"), meals and amounts kept as text are the
 * same in every bank, and put into words where they are shown (`word`).
 */

import { DE } from './sprak/de.ts'
import { EN } from './sprak/en.ts'
import { ES } from './sprak/es.ts'
import { FR } from './sprak/fr.ts'
import { IT } from './sprak/it.ts'

export const LANGUAGES = ['sv', 'en', 'de', 'fr', 'es', 'it'] as const
export type Language = (typeof LANGUAGES)[number]
/** Each in its own words, so that whoever has landed in the wrong one finds the way. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { sv: 'Svenska', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano' }

export const SPOKEN: Readonly<Record<Exclude<Language, 'sv'>, Readonly<Record<string, string>>>> = { en: EN, de: DE, fr: FR, es: ES, it: IT }
const LOCALES: Readonly<Record<Language, string>> = { sv: 'sv-SE', en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT' }

/** Where the page remembers it, so that it is known before the settings have been read. */
const KEPT = 'receptbanken-sprak'
const storage = (): Storage | undefined => {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage
  } catch {
    return undefined
  }
}
export const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language)

let current: Language = 'sv'
const kept = storage()?.getItem(KEPT)
if (isLanguage(kept)) current = kept

export const language = (): Language => current
export const isSwedish = (): boolean => current === 'sv'
/** Whether this page has been told which one. */
export const languageIsKept = (): boolean => isLanguage(storage()?.getItem(KEPT))
export function setLanguage(next: Language): void {
  current = next
}
export function keepLanguage(next: Language): void {
  storage()?.setItem(KEPT, next)
}

/** The first the computer or phone is set to that there is; English for the rest of the world. */
export const guessLanguage = (wanted: readonly string[]): Language =>
  wanted.map((l) => l.slice(0, 2).toLowerCase()).find(isLanguage) ?? 'en'

type Value = string | number | boolean | null | undefined
const SLOT = /\{(\d)(?::([^|{}]*)\|([^{}]*))?\}/g
/** {0} is the first value; {0:recipe|recipes} is one of two words, by its number. A context after ¦ is never shown. */
const fill = (text: string, values: readonly Value[]): string =>
  text.replace(SLOT, (_, n: string, one: string | undefined, many: string | undefined) => {
    const value = values[Number(n)]
    if (one !== undefined) {
      const n = parseNumber(String(value))
      return n > 0 && n <= 1 ? one : many!
    }
    return value === null || value === undefined || typeof value === 'boolean' ? '' : String(value)
  })

const lookUp = (text: string): string | undefined => (current === 'sv' ? undefined : SPOKEN[current][text])

/** A text of the program's, written here in Swedish. The first argument is always a literal, so that it can be found. */
export function say(text: string, ...values: Value[]): string {
  const said = lookUp(text) ?? text.replace(/¦.*$/, '')
  return values.length > 0 ? fill(said, values) : said
}

/** What a text of the program's is in all of them: to know one that was saved in another language. */
export const inEveryLanguage = (text: string): string[] => [text, ...Object.values(SPOKEN).flatMap((said) => said[text] ?? [])]

/** Something saved that the program knows the word for: a category, a part, a tag. As it is when it does not. */
export const word = (saved: string, count = 2): string => fill(lookUp(saved) ?? saved, [count])

/** A name inside a sentence: with a small letter, but for German, which writes every noun with a capital. */
export const inSentence = (name: string): string => (current === 'de' ? name : name.toLowerCase())

// --- numbers and dates ---------------------------------------------------------------------

export const locale = (): string => LOCALES[current]
/** Written 1.5 and 1,500; the others write 1,5. */
export const pointDecimals = (): boolean => current === 'en'
export const decimalMark = (): string => (pointDecimals() ? '.' : ',')

const formats = new Map<string, Intl.NumberFormat>()
/** A number to be read, with at most (or exactly) this many decimals. */
export function shownNumber(value: number, decimals = 1, exactly = false): string {
  const key = `${current}${decimals}${exactly}`
  let format = formats.get(key)
  if (!format) formats.set(key, (format = new Intl.NumberFormat(locale(), { maximumFractionDigits: decimals, ...(exactly ? { minimumFractionDigits: decimals } : {}) })))
  return format.format(value)
}
/** A number in a field to be changed: never a sign between the thousands. */
export const typedNumber = (value: number, decimals = 3): string => {
  const plain = String(Number(value.toFixed(decimals)))
  return plain.replace('.', decimalMark())
}
/** What somebody typed; NaN when it is no number. In English 1,500 is fifteen hundred, elsewhere one and a half. */
export function parseNumber(text: string): number {
  const bare = text.trim().replace(/[\s\u00a0\u202f]/g, '')
  if (bare === '') return NaN
  return Number((pointDecimals() ? bare.replace(/,(?=\d{3}(\D|$))/g, '') : bare).replace(',', '.'))
}

export const byName = (a: string, b: string): number => a.localeCompare(b, locale())
/** Today and the like as 2026-12-29, the same everywhere: it is saved. */
export const isoDay = (date: Date): string => date.toLocaleDateString('sv-SE')
