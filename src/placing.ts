/** Which category a vara lies in when nobody has said (data/katalog/): one from Livsmedelsverket's table, or the user's own. */

import { goodCalled, goodWithin } from './goods.ts'
import { isSwedish } from './language.ts'
import type { CatalogShelf, PantryIngredient } from './schema.ts'

/** Meat and fish by what animal it is off; the first that fits. */
const ANIMALS: readonly (readonly [RegExp, string])[] = [
  [/färs(?!k)/i, 'kottfars'],
  [/bacon|sidfläsk|blodpudding|pancetta/i, 'bacon'],
  [/korv|chorizo|bratwurst/i, 'tjockkorv'],
  [/kyckling|kalkon|höna|tupp/i, 'kyckling'],
  [/anka|ankbröst|gås/i, 'anka'],
  [/lamm|får/i, 'lamm'],
  [/älg|ren(?:skav|stek)|rådjur|hjort|vildsvin|hare|kanin|vilt/i, 'vilt'],
  [/fläsk|gris|skink|kassler|kotlett|karré|revben/i, 'flask'],
  [/nöt|ox|kalv|biff|entrecote|högrev|rostbiff|stek/i, 'not'],
]
const SEAFOOD = /räk|mussl|kräft|hummer|krabb|ostron|bläckfisk|scampi/i

const BY_CATEGORY: Readonly<Record<string, string>> = {
  grönsaker: 'gronsaker', frukt: 'frukt', kryddor: 'kryddor', ägg: 'agg', }
/** Peas, beans, lentils and seeds: dry, unless the name says tinned. */
const PULSES: readonly (readonly [RegExp, string])[] = [[/lins/i, 'linser'], [/ärt/i, 'artor'], [/bön/i, 'bonor']]
const SEEDS = /frö|kärn(?:a|or)/i

const pulse = (name: string) => {
  const kind = PULSES.find(([re]) => re.test(name))?.[1]
  return kind && `${kind}-${/burk|konserv|kokt/i.test(name) ? 'burk' : 'torkade'}`
}

/** How it is kept says more than what it is. */
const KEPT: readonly (readonly [string, RegExp, string])[] = [
  ['grönsaker', /pommes|klyftpotatis/i, 'fryst-potatis'], ['grönsaker', /^(?:potatis|färskpotatis|sötpotatis)(?![a-zåäö])/i, 'potatis'],
  ['grönsaker', /fryst/i, 'frysta-gronsaker'], ['grönsaker', /krossad|passerad/i, 'krossade-tomater'], ['grönsaker', /inlagd|syltad|(?<!r)ättik/i, 'inlagt'],
  ['frukt', /fryst/i, 'frysta-bar'], ['frukt', /torkad|russin/i, 'torkad-frukt'], ['frukt', /burk|konserv/i, 'frukt-burk'], ['frukt', /(?:hallon|blåbär|björnbär|jordgubb)/i, 'farska-bar'],
  ['fisk', /burk|konserv|i olja|tomatsås/i, 'konservfisk'], ['fisk', /rökt|gravad/i, 'rokt-fisk'], ['fisk', /sill|kaviar|löjrom/i, 'sill'],
  ['kött', /(?:kyckling|kalkon).*(?:ben|klubb|ving|hel)|hel kyckling/i, 'kyckling-ben'], ['kött', /(?:älg|hjort|ren)färs/i, 'vilt'],
  ['kött', /varmkorv|grillkorv|prinskorv|wiener/i, 'varmkorv'], ['kött', /salami|lufttorkad/i, 'lufttorkat-salami'],
]

export function shelfFor({ name, category }: Pick<PantryIngredient, 'name' | 'category'>, shelves: readonly Pick<CatalogShelf, 'id'>[]): string | undefined {
  if (!isSwedish()) {
    const like = (goodCalled(name) ?? goodWithin(name))?.shelf
    return shelves.some((s) => s.id === like) ? like : undefined
  }
  const id =
    KEPT.find(([of, re]) => of === category && re.test(name))?.[2] ??
    (category === 'kött' ? ANIMALS.find(([re]) => re.test(name))?.[1]
    : category === 'baljväxter' ? pulse(name)
    : category === 'nötter och frön' ? (SEEDS.test(name) ? 'fron' : 'notter')
    : category === 'fisk' ? (SEAFOOD.test(name) ? 'skaldjur' : 'fisk')
    : /färsk(?:a)? (?:basilika|timjan|koriander|mynta|salvia|oregano|rosmarin|dill|persilja)/i.test(name) ? 'kryddor'
    : BY_CATEGORY[category])
  return shelves.some((s) => s.id === id) ? id : undefined
}
