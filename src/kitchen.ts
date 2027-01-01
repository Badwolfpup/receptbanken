/**
 * What a kitchen's language is made of, beyond its texts (src/sprak/<language>.ts): how the meat, and what a dish is eaten
 * with, are put into a step, how the words of a step are told from each other, and which goods are lighter ones of the
 * same. One file a language in src/sprak/kok/. Swedish has word lists of its own, made before the others, so it has none.
 */
import type { Language } from './language.ts'
import type { Cut } from './meat.ts'
import type { ServingKind } from './schema.ts'
import { DE } from './sprak/kok/de.ts'
import { EN } from './sprak/kok/en.ts'
import { ES } from './sprak/kok/es.ts'
import { FR } from './sprak/kok/fr.ts'
import { IT } from './sprak/kok/it.ts'

export type Span = readonly [from: number, to: number]
/** What the dish is eaten with, as it stands in a sentence: "the rice", "with the rice", "on the rice". In German the first is the accusative. */
export type Eaten = { the: string; with: string; on: string }

export type Kitchen = {
  cuts: readonly Cut[]
  /** After the figure of a temperature: "°C", " °C". */
  degrees: string
  /** When no cut in the table fits. */
  meat: { the: string; it: string; them: string }
  /** The word for each kind of meat in a title, by its tab. */
  heads: Readonly<Record<string, string>>
  /** Words are written together: "Hähnchencurry". */
  compound?: true
  /** Two small words that become one: "de le riz" is "du riz". */
  join?: (text: string) => string
  side: {
    /** Told by its name, the first that fits; pasta when none does. */
    kinds: readonly (readonly [RegExp, ServingKind])[]
    sweet: RegExp
    eaten: (kind: ServingKind, name: string) => Eaten
    /** Said when the recipe has none. */
    none: string
    water: string
    pastaWater: string
    savesWater: RegExp
  }
  /** The steps the program writes itself. `time` is null when the packet has to say. */
  steps: {
    pasta: (time: Span | null) => string
    saveWater: string
    noodles: (time: Span | null) => string
    rice: (time: Span | null) => string
    potatoes: (the: string, minutes: number) => string
    tortillas: string
    bread: (the: string, time: Span) => string
    /** `topping` is the next one, with its space, or nothing. */
    topping: (text: string) => string
    plateUp: (dish: string, topping: string) => string
    servedWith: (eaten: Eaten) => string
    divide: (topping: string) => string
    layUp: (the: string) => string
    spoonOver: (dish: string, topping: string) => string
    meanwhile: string
    withLeft: (minutes: number) => string
  }
  /** Which ingredients a step names. */
  needs: {
    /** What a thing is like, not what it is. */
    describing: ReadonlySet<string>
    /** A word as it is compared: one of it, and "salted" is salt. */
    single: (word: string) => string
    /** The water something is cooked in, which is not that thing. */
    water: RegExp
    /** "Season": the salt and the pepper, as `single` gives them. */
    season: RegExp
    seasoning: readonly string[]
    /** What the meat may be called, whatever it is. */
    meat: readonly string[]
  }
  /** A step that counts something: right for the original's portions only. Never a time, a temperature or a length. */
  counted: RegExp
  /** By the goods' names (src/sprak/varor/): the heavy one and the lighter. */
  lighter: readonly (readonly [string, string])[]
  milk: string
  creams: readonly string[]
  thickens: RegExp
  /** Curdles milk. */
  sour: RegExp
  /** What the meat can be exchanged for in "Ändra receptet", by the goods' names. */
  change: { MINCE: readonly string[]; QUICK: readonly string[]; SLOW: readonly string[] }
  stew: RegExp
  /** In a title without accents: what it would be eaten with is the dish itself, and what is dinner though it could be taken for baking. */
  isItsBase: RegExp
  dinner: RegExp
  /** Baked, or a dessert? Asked of titles without accents (`plain` in src/rough.ts); English is among the Swedish in server/baking.ts. */
  baking: null | {
    surely: RegExp
    perhaps: RegExp
    dish: RegExp
    meat: RegExp
    sweet: RegExp
    flour: RegExp
    /** Pieces said in a step, the number first. */
    counted: RegExp
    /** Among those, the ones cut out of something. */
    cutOut: RegExp
    pieces: RegExp
    slices: RegExp
  }
}

const KITCHENS: Readonly<Record<Exclude<Language, 'sv'>, Kitchen>> = { en: EN, de: DE, fr: FR, es: ES, it: IT }
/** Null in Swedish. */
export const kitchenOf = (language: Language): Kitchen | null => (language === 'sv' ? null : KITCHENS[language])
export const ELSEWHERE: readonly (readonly [Language, Kitchen])[] = Object.entries(KITCHENS) as [Language, Kitchen][]
