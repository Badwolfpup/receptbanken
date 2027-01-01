/**
 * One and several are the same thing, in each language: tomatoes and tomato, Zwiebeln and Zwiebel, oignons and oignon.
 * What comes out is only to be compared with what else comes out, never shown. Without accents, in lower case.
 */
import type { Language } from '../language.ts'

type Elsewhere = Exclude<Language, 'sv'>
const words = (list: string): ReadonlySet<string> => new Set(list.split(' '))

/** Said between the words of a name and nothing of what it is: "blanc de poulet". */
const SMALL: Readonly<Record<Elsewhere, ReadonlySet<string>>> = {
  en: new Set(),
  de: words('der die das den dem des ein eine einen einem einer'),
  fr: words('de du des d la le les l un une a au aux en et'),
  es: words('de del la las el los un una a al en y'),
  it: words('di del dello della dell dei degli delle d il lo la l i gli le un uno una al allo alla all ai agli alle in e da'),
}

const DE_ODD: Readonly<Record<string, string>> = { eier: 'ei', eiern: 'ei', ei: 'ei', ol: 'ol', reis: 'reis', gries: 'gries', griess: 'gries', mais: 'mais', eis: 'eis', wasser: 'wasser', fleisch: 'fleisch' }
const IT_ODD: Readonly<Record<string, string>> = { pesce: 'pesce', pesci: 'pesce', latta: 'latta', latte: 'latte', lattina: 'lattina', sale: 'sale', sala: 'sala', te: 'te' }

const ONE: Readonly<Record<Elsewhere, (w: string) => string>> = {
  en: (w) => (w.length < 4 || /ss$/.test(w) ? w : w.replace(/ies?$/, 'y').replace(/oes$/, 'o').replace(/(loa|lea|hal|cal)ves$/, '$1f').replace(/(ch|sh|x|s)es$/, '$1').replace(/s$/, '')),
  de: (w) => DE_ODD[w] ?? (w.length < 4 ? w : w.replace(/(?<=^.{3,})(?:ern|em|en|er|es|e|n|s)$/, '')),
  fr: (w) => (w.length < 4 ? w : w.replace(/eaux$/, 'eau').replace(/(?<=^.{3,})[sx]$/, '').replace(/(?<=^.{3,})e$/, '').replace(/(?<=^.{3,})e$/, '')),
  es: (w) => (w.length < 4 ? w : w.replace(/ces$/, 'z').replace(/([aeiou][nrzj])es$/, '$1').replace(/([aeiou]l)es$/, '$1').replace(/s$/, '').replace(/ce$/, 'z')),
  it: (w) => IT_ODD[w] ?? (w.length < 4 ? w : w.replace(/(?<=^.{2,})[aeiou]+$/, '').replace(/([cg])h$/, '$1')),
}

const APART: ReadonlySet<Elsewhere> = new Set(['fr', 'it'])
/** Lower case, no accents, "ß" as "ss"; "l'ail" is two words where that is how it is written. */
export const bare = (text: string, language: Language): string =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[’']/g, language !== 'sv' && APART.has(language) ? ' ' : '')

export const singular = (word: string, language: Language): string => (language === 'sv' ? word : ONE[language](word))

/** Its words, each in the singular, without those that say nothing. */
export function wordsOf(text: string, language: Language): string[] {
  const all = bare(text, language).match(/[a-z]+|\d+%?/g) ?? []
  const said = language === 'sv' ? all : all.filter((w) => !SMALL[language].has(w))
  return (said.length > 0 ? said : all).map((w) => singular(w, language))
}
/** One word of a step, as wordsOf has it. */
export const wordAlone = (word: string, language: Language): string => singular(bare(word, language).trim(), language)
