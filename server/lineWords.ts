/**
 * A recipe's line in another language than Swedish: how much, of what, and what it is called when how it is cut has been
 * taken away. The words of each language are in server/lineWords/; the measures come out by the ids that are saved
 * ("msk", "klyfta"). Swedish has readers of its own (scripts/lib/written.ts, server/words.ts), tried on 800 lines.
 */

import { wordsIn } from '../src/goods.ts'
import { language, type Language } from '../src/language.ts'
import { DE_LINES } from './lineWords/de.ts'
import { EN_LINES } from './lineWords/en.ts'
import { ES_LINES } from './lineWords/es.ts'
import { FR_LINES } from './lineWords/fr.ts'
import { IT_LINES } from './lineWords/it.ts'

export type LineWords = {
  /** A measure as it is written: the saved one, and how many of it. */
  units: Readonly<Record<string, readonly [string, number]>>
  numbers: Readonly<Record<string, number>>
  about: string
  sizes: string
  /** Between the measure and the thing, with the space after it: "of ", "de la ", "d’". */
  of: string
  /** Between two numbers: "2 to 3". */
  range: string
  /** Between a pack and what it holds: "une boîte de 400 g". */
  holding?: string
  /** What the thing is stands first, and how it is after it: "pechugas de pollo fileteadas". */
  headFirst?: true
  /** The measure written together with the thing: "Knoblauchzehen" is the thing and then the measure. */
  glued?: RegExp
  per: string
  or: RegExp
  and: string
  squeezed: RegExp
  peelOnly: RegExp
  dried: RegExp
  fresh: RegExp
  kept: RegExp
  spooned: readonly string[]
  bunched: readonly string[]
  /** The same, only when it is counted in bunches, sprigs or leaves: "queso fresco" is another cheese. */
  sprigged?: readonly string[]
  tinned: readonly string[]
  describes: ReadonlySet<string>
  /** How it is cut, said after it with no comma: "2 carrots trimmed and finely chopped". */
  cut: RegExp
  /** What a word means when whole ones are counted: "1 chicken". */
  counted: Readonly<Record<string, string>>
  same: Readonly<Record<string, string>>
  uncounted: RegExp
  notFood: RegExp
  slip: RegExp
  headings: RegExp
  serving: RegExp
  ingredients: RegExp
  /** What a page made for people calls its parts (scripts/lib/page-recipe.ts). */
  page: { how: RegExp; ingredients: RegExp; serves: RegExp; servesLine: RegExp }
}

const WORDS: Readonly<Record<Exclude<Language, 'sv'>, LineWords>> = { en: EN_LINES, de: DE_LINES, fr: FR_LINES, es: ES_LINES, it: IT_LINES }
/** Null in Swedish. */
export const lineWords = (): LineWords | null => (language() === 'sv' ? null : WORDS[language() as Exclude<Language, 'sv'>])

const SIGNS: Readonly<Record<string, number>> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
const NUMBER = String.raw`(?:\d+ \d\/\d|\d+\/\d+|\d+(?:[.,]\d+)?(?: ?[¼½¾⅓⅔⅛])?|[¼½¾⅓⅔⅛])`

function numberOf(text: string): number {
  const fraction = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(text)
  if (fraction) return Number(fraction[1] ?? 0) + (Number(fraction[3]) ? Number(fraction[2]) / Number(fraction[3]) : 0)
  const sign = /[¼½¾⅓⅔⅛]/.exec(text)?.[0]
  return Number(text.replace(/ ?[¼½¾⅓⅔⅛]/, '').replace(',', '.') || 0) + (sign ? SIGNS[sign]! : 0)
}

type Shapes = { about: RegExp; word: RegExp; inside: RegExp; one: RegExp; times: RegExp; leading: RegExp; also: RegExp; packed: RegExp; trailing: RegExp; count: RegExp; beside: RegExp; behind: RegExp; holds: RegExp; between: RegExp }
const shapes = new Map<LineWords, Shapes>()
const longest = (words: readonly string[]) => [...words].sort((a, b) => b.length - a.length).join('|')
function shapesOf(w: LineWords): Shapes {
  const known = shapes.get(w)
  if (known) return known
  const unit = longest(Object.keys(w.units))
  const packs = longest(Object.keys(w.units).filter((u) => ['burk', 'paket', 'påse', 'flaska', 'bit'].includes(w.units[u]![0])))
  const loose = longest(Object.keys(w.units).filter((u) => ['knippe', 'näve', 'klick', 'nypa', 'skvätt', 'bit', 'kvist', 'paket', 'påse', 'burk'].includes(w.units[u]![0]) && u.length > 2 && !/s$/.test(u)))
  const parts = longest(Object.keys(w.units).filter((u) => ['klyfta', 'skiva', 'stjälk', 'kvist', 'blad', 'bit'].includes(w.units[u]![0])))
  const made: Shapes = {
    about: new RegExp(`^(?:${w.about})\\s+`, 'i'),
    word: new RegExp(`^(${longest(Object.keys(w.numbers))})(?=\\s)`, 'i'),
    // "1 (15 oz) can": what is in each.
    inside: new RegExp(`^(${NUMBER}) \\((${NUMBER})[ -]?(${unit})\\.?\\) ?(?=(?:${packs})(?!\\p{L}))`, 'iu'),
    // "small bunch parsley", "large splash of": one of them.
    one: new RegExp(`^(?:(?:${w.sizes}) )*(?:${loose})(?!\\p{L})`, 'iu'),
    // "2 x 400g tins", "2 400g tins", "half a 340g jar"; "1 1/2 cups" is one amount.
    times: new RegExp(`^(${NUMBER})(?: ?[x×] ?| (?=\\d{2}))(${NUMBER}) ?-?(${unit})(?!\\p{L})\\.?`, 'iu'),
    leading: new RegExp(`^(${NUMBER})(?: ?(?:[-–]|(?:${w.range})(?= )) ?${NUMBER})?(?: ?[x×](?= ))?(?:(?: (?:${w.sizes}))* ?-?(${unit})(?!\\p{L})\\.?)?`, 'iu'),
    also: new RegExp(`^ ?(?:\\/|\\() ?${NUMBER} ?(?:${unit})(?!\\p{L})\\)?`, 'iu'),
    packed: new RegExp(`^ ?(?:(?:${w.sizes}) )*(?:${packs})(?!\\p{L})`, 'iu'),
    // "Farina 00 300 g": a number may be a part of the name.
    trailing: new RegExp(`^(\\p{L}.*?|\\D+?)[\\s,:–-]+(${NUMBER}(?: ?[-–] ?${NUMBER})?) ?(${unit})\\.?$`, 'iu'),
    // "Uova 4": how many, said last.
    count: new RegExp(`^(\\p{L}\\D*?)[\\s,:–-]+(${NUMBER})$`, 'iu'),
    // "2 scatole di ceci da 240 g": what is in each, without brackets.
    beside: new RegExp(`^(${NUMBER}) (?:${packs}) ([^(\\d]*?) (?:${w.holding}) ?(${NUMBER}) ?(${unit})\\.?$`, 'iu'),
    // "1 Dose (400 g) Tomaten", "1 boîte de 400 g de tomates", "1 lata de tomate (400 g)": what is in it.
    holds: new RegExp(`^(${NUMBER}) (?:${packs})\\s*(?:\\((?:(?:${w.holding}) ?)?|(?:${w.holding}) ?)(${NUMBER}) ?(${unit})(?!\\p{L})\\.?\\)?`, 'iu'),
    between: new RegExp(`^(${NUMBER}) (?:${packs}) ([^(]*)\\((?:(?:${w.holding}) ?)?(${NUMBER}) ?(${unit})\\.?\\)`, 'iu'),
    behind: new RegExp(`^(.*\\p{L}.*?) (${parts})$`, 'iu'),
  }
  shapes.set(w, made)
  return made
}

const meanings = new Map<LineWords, Map<string, string>>()
/** What a word alone means, by its words in the singular. */
export function meaningOf(name: string, w: LineWords): string | undefined {
  let known = meanings.get(w)
  if (!known) meanings.set(w, (known = new Map(Object.entries(w.same).map(([k, v]) => [wordsIn(k).join(' '), v]))))
  return known.get(wordsIn(name).join(' '))
}

/** "carrots" out of "carrots trimmed and finely chopped"; "chopped tomatoes" is left as it is, since nothing is named before. */
function uncut(name: string, w: LineWords): string {
  for (const m of name.matchAll(w.cut)) if (coreOf(name.slice(0, m.index), w)) return name.slice(0, m.index).trim()
  return name
}

/** One sign for the apostrophe, and none of the spaces that do not break: English has always been read as it stands. */
const tidy = (line: string, w: LineWords): string => (w === EN_LINES ? line : line.replace(/['´`]/g, '’').replace(/[\u00a0\u202f]/g, ' '))

export type Line = { amount: number | null; unit: string | null; name: string }

/** "2 x 400g tins of chopped tomatoes, drained" is 800 g of "chopped tomatoes, drained". `whole`: a name that is not to be parted ("bay leaves"). */
export function splitLine(line: string, w: LineWords, whole: (name: string) => boolean = () => false): Line {
  const s = shapesOf(w)
  const of = new RegExp(`^ ?(?:${w.of})`, 'i')
  let text = tidy(line, w).replace(s.about, '').trim()
  const squeezed = w.squeezed.exec(text)
  if (squeezed) text = squeezed[2]!
  // "un’arancia".
  if (w !== EN_LINES) text = text.replace(/^(un|une|mezz)’(?=\p{L})/iu, (_, said: string) => (/^mezz/i.test(said) ? '0.5 ' : '1 '))
  text = text.replace(s.word, (said) => `${w.numbers[said.toLowerCase()]}`)
  if (s.one.test(text)) text = `1 ${text}`
  text = text.replace(s.inside, (_, n: string, each: string, unit: string) => `${n} x ${each}${unit} `)
  if (w.holding) text = text.replace(s.between, (_, n: string, name: string, each: string, unit: string) => `${n} x ${each}${unit} ${name}`).replace(s.holds, (_, n: string, each: string, unit: string) => `${n} x ${each}${unit}`)
  if (w.holding) text = text.replace(s.beside, (_, n: string, name: string, each: string, unit: string) => `${n} x ${each}${unit} ${name}`)
  if (w !== EN_LINES) text = text.replace(s.count, (_, name: string, n: string) => `${n} ${name}`)
  const last = s.trailing.exec(text)
  if (last) text = `${last[2]} ${last[3]} ${last[1]!.trim()}`
  const rest = (from: number) => {
    let left = text.slice(from)
    left = left.replace(s.also, '')
    return left.replace(s.packed, '').replace(of, '').replace(/^[\s,.]+/, '').trim()
  }
  const packs = s.times.exec(text)
  if (packs) {
    const [unit, factor] = w.units[packs[3]!.toLowerCase()]!
    return { amount: numberOf(packs[1]!) * numberOf(packs[2]!) * factor, unit, name: rest(packs[0].length) }
  }
  const found = s.leading.exec(text)
  if (!found) return { amount: null, unit: null, name: text }
  const amount = numberOf(found[1]!)
  if (found[2]) {
    const [unit, factor] = w.units[found[2].toLowerCase()]!
    const isPack = s.packed.test(` ${found[2]}`)
    const name = isPack ? text.slice(found[0].length).replace(of, '').trim() : rest(found[0].length)
    // "2 cloves" of nothing is the thing itself.
    if (name) return { amount: amount * factor || null, unit, name }
  }
  const name = text.slice(new RegExp(`^${NUMBER}(?: ?(?:[-–]|(?:${w.range})(?= )) ?${NUMBER})?(?: ?[x×](?= ))?`, 'iu').exec(text)![0].length).trim()
  // "3 garlic cloves", "2 celery sticks": the measure is said last.
  const head = uncut(name.split(/[,(]/)[0]!.trim(), w)
  const part = [head, ...shorterNames(head, w)].some(whole) ? null : s.behind.exec(head)
  if (part) return { amount: amount || null, unit: w.units[part[2]!.toLowerCase()]![0], name: part[1]! }
  const together = [head, ...shorterNames(head, w)].some(whole) ? null : w.glued?.exec(head)
  if (together) return { amount: amount || null, unit: w.units[together[2]!.toLowerCase()]![0], name: together[1]! }
  return { amount: amount || null, unit: null, name }
}

/** The name alone: without what is in brackets, how it is cut, and what it could be instead. */
export function bareName(name: string, w: LineWords): string {
  const open = name.replace(/\([^)]*\)?/g, ' ').replace(/\s+/g, ' ').trim()
  // "skinless, boneless chicken thighs": the first part that says what it is.
  const parts = open.split(/\s*[,;]\s*| [–-] /)
  const says = parts.findIndex((p) => p.toLowerCase().split(/[\s-]+/).some((x) => x && !w.describes.has(x)))
  return uncut((parts[says < 0 ? 0 : says] ?? open).replace(w.or, '').trim(), w)
}
/** Said of it, in one or in many. */
const describes = (word: string, w: LineWords): boolean => w.describes.has(word.toLowerCase()) || w.describes.has(wordsIn(word)[0] ?? '')
export const coreOf = (name: string, w: LineWords): string => name.split(/[\s-]+/).filter((x) => x && !describes(x, w)).join(' ')
/** The name with fewer and fewer of the words before it: "fresh bay leaves", "bay leaves". */
export function shorterNames(name: string, w: LineWords): string[] {
  const said = name.split(' ')
  const shorter = said.map((_, i) => said.slice(i).join(' ')).filter((_, i) => i > 0 && said.slice(0, i).every((x) => describes(x, w)))
  if (!w.headFirst) return shorter
  // "tomates mûres coupées", "tomates mûres", "tomates".
  return [...said.map((_, i) => said.slice(0, -i).join(' ')).filter((_, i) => i > 0 && i < said.length && said.slice(-i).every((x) => describes(x, w))), ...shorter]
}
