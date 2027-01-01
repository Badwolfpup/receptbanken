/**
 * Reads a ReceptAPI recipe without anyone's help (2026-12-28): which saved ingredient, shelf product
 * or table food each line is, and how much of it. It is sure of a line whose name is the bank's own
 * and whose amount can be weighed; what it guessed is marked, and what it cannot read is asked.
 */

import { existsSync } from 'node:fs'
import type { z } from 'zod'
import { loadShelf, promoteFromShelf } from '../scripts/lib/katalog.ts'
import { draftPath, syncDraftFromRecipe } from '../scripts/lib/draft-sync.ts'
import { writeJson } from '../scripts/lib/files.ts'
import { findBySource, loadPantry, pantryPath, savePantryEntry, slugifySwedish } from '../scripts/lib/pantry.ts'
import { recipePath } from '../scripts/lib/paths.ts'
import { dropWritten, isWritten, readWritten } from '../scripts/lib/written.ts'
import { getRecipe, originRating, type RapiIngredient, type RapiRecipe } from '../scripts/lib/receptapi.ts'
import { getFood, listFoods, SLV_DATA_TYPE } from '../scripts/lib/slv.ts'
import { gramsOf, isBase } from '../src/adapt.ts'
import { kindByName } from '../src/foodKinds.ts'
import { isBaked, makesOf } from './baking.ts'
import { withBeefPercent, blendParts } from '../src/blend.ts'
import { shelfIngredient } from '../src/katalog.ts'
import { packIn } from '../src/packs.ts'
import { freeRow } from '../src/freeRow.ts'
import { savedReading, type Accept, type From, type Proposal, type ProposedRow, type Reading } from '../src/proposal.ts'
import {
  deriveNutrition,
  RecipeSchema,
  SCHEMA_VERSION,
  scaleToGrams,
  type CatalogShelf,
  type Ingredient,
  type PantryIngredient,
  type Recipe,
} from '../src/schema.ts'
import { guessed, isGuess, LOOSE, LOOSE_DEFAULT, looseOf, PER_CM, PIECE, pieceOf, plain, PORTION, startOf, tableName, withWeight } from '../src/rough.ts'
import { SERVING_SECTION, shelfHas, isProduct } from '../src/servingBase.ts'
import { stepTimers } from '../src/stepTimes.ts'
import type { WrittenRow } from '../src/written.ts'
import { overridesFor, resolveGrams, tableDensity } from '../src/units.ts'
import { changeSettings, readSettings } from './settings.ts'
import { findGood, type Found } from './findGood.ts'
import { foodEntry, foodName, searchFoods, tableHere } from './foodTable.ts'
import { bareName, coreOf, lineWords, splitLine, type LineWords } from './lineWords.ts'
import { entryOfGood, goodCalled, goodFrom, goodOf, goodsLike, wordsIn } from '../src/goods.ts'
import { DESCRIBES, KITCHEN, LIKE, listed, MEASURE, SAME, sameWord, TABLE_EXTRAS, UNCOUNTED, withoutPart, type Known } from './words.ts'
import { kitchenOf } from '../src/kitchen.ts'
import { inSentence, isSwedish, language, say } from '../src/language.ts'

const today = (): string => new Date().toISOString().slice(0, 10)

/** ReceptAPI's kinds of food as this bank's. */
const CATEGORY: Readonly<Record<string, string>> = {
  kott_chark: 'kött', fisk_skaldjur: 'fisk', fisk: 'fisk', mejeri: 'mejeri', frukt_gront: 'grönsaker', brod: 'spannmål', kryddor: 'kryddor',
}

/** ReceptAPI's kind when it says one, else by name: "800 g flundra" comes without. */
function categoryOf(line: RapiIngredient, name: string): string {
  return CATEGORY[line.ingredient?.category ?? ''] ?? kindByName(name)
}

/** ReceptAPI files bread, nuts, oil and beans alike under the larder, so that rules out only what goes in the fridge. */
const CHILLED = new Set(['kött', 'fisk', 'mejeri', 'ägg'])
const sameKind = (a: string, b: string) => a === b || (b === 'skafferi' && !CHILLED.has(a))

// ---------------------------------------------------------------------------
// Which ingredient
// ---------------------------------------------------------------------------

/** A food from Livsmedelsverket's table, or the country's own, as the ingredient it will be saved as. */
export async function tableEntry(nummer: number, name: string, category: string): Promise<PantryIngredient> {
  if (!isSwedish()) return foodEntry(nummer, name)
  const food = await getFood(nummer)
  const piece = startOf(PIECE, name)
  const known = tableDensity(name)
  const loose = known ? null : (startOf(LOOSE, name) ?? LOOSE_DEFAULT)
  return {
    schemaVersion: SCHEMA_VERSION,
    id: slugifySwedish(name) || 'ny-ingrediens',
    name,
    aliases: [],
    category,
    fdcId: food.nummer,
    fdcDataType: SLV_DATA_TYPE,
    fdcDescription: food.namn,
    per100g: food.per100g,
    portions: [],
    units: piece ? ['st', 'g'] : ['g'],
    defaultQuantity: piece ? 1 : 100,
    pieceGrams: piece ?? null,
    pieceGramsNote: piece ? `${guessed()}.` : '',
    density: known?.density ?? loose,
    densityNote: known ? say('Täthetstabellen ("{0}").', known.key) : `${guessed()}.`,
    image: null,
    notes: say('Sparad när ett recept hämtades {0}.', today()),
    resolvedAt: today(),
  }
}

/** Livsmedelsverket's own word first in the name, and nothing after it that makes it another food. */
async function inTable(words: readonly string[]): Promise<number | null> {
  const hits = (await listFoods()).flatMap((food) => {
    const name = plain(food.namn).split(' ')
    if (!sameWord(name[0]!, words[0]!)) return []
    if (!words.every((w) => name.some((n) => sameWord(n, w)))) return []
    const extra = name.filter((n) => !words.some((w) => sameWord(n, w)))
    if (!extra.every((n) => TABLE_EXTRAS.has(n) || /^\d+$/.test(n))) return []
    return [{ nummer: food.nummer, score: extra.length + (name.includes('ra') || name.includes('farsk') ? -1 : 0) + (food.livsmedelsTyp.startsWith('Anal') ? 0 : 2) }]
  })
  return hits.sort((a, b) => a.score - b.score)[0]?.nummer ?? null
}

export type TableHit = { from: From; name: string; detail: string; kcal: number | null }
/** For the user's own search: the everyday goods and then the table, every word in the name, raw and measured foods first. */
export async function searchTable(query: string): Promise<TableHit[]> {
  const table = tableHere()
  if (table) {
    const mine = new Set(loadPantry().map((p) => `${p.fdcDataType}-${p.fdcId}`))
    return [
      ...goodsLike(query).filter((g) => !mine.has(goodFrom(g).good)).map((g) => ({ from: goodFrom(g), name: g.name, detail: '', kcal: g.per100g[0] })),
      ...(await searchFoods(query)).map((f) => ({ from: { slv: f.id, name: foodName(f.name), category: 'skafferi' }, name: f.name, detail: table.name, kcal: f.kcal })),
    ]
  }
  const words = plain(query).split(' ').filter(Boolean)
  if (words.join('').length < 2) return []
  const weight = (name: string, kind: string) => name.length + (plain(name).startsWith(words[0]!) ? 0 : 40) + (/\bra\b|farsk/.test(plain(name)) ? -15 : 0) + (kind.startsWith('Anal') ? 0 : 25)
  return (await listFoods())
    .filter((f) => words.every((w) => plain(f.namn).includes(w)))
    .sort((a, b) => weight(a.namn, a.livsmedelsTyp) - weight(b.namn, b.livsmedelsTyp))
    .slice(0, 10)
    .map(({ nummer, namn }) => ({ from: { slv: nummer, name: tableName(namn), category: 'skafferi' }, name: namn, detail: 'Livsmedelsverket', kcal: null }))
}

/**
 * The plainest product on the shelves that is called it: its name begins with the word and it is the
 * same kind of food, so "dragon" is no crème fraiche. Never what the store lacks.
 */
function onShelf(words: readonly string[], shelves: readonly CatalogShelf[], category: string | null): Found | null {
  let best: { found: Found; score: number } | null = null
  for (const shelf of shelves) {
    if (!shelf.ingredient || (category && !sameKind(shelf.ingredient.category, category))) continue
    const shelfWords = plain(shelf.name).split(' ')
    for (const product of shelf.products) {
      if (!product.name || !product.per100g || product.elsewhere) continue
      const fitting = [product.name, ...(product.aliases ?? [])]
        .map((n) => plain(n).split(' '))
        .filter((n) => words.some((w) => sameWord(w, n[0]!)) && words.every((w) => n.some((x) => sameWord(x, w))))
      if (fitting.length === 0) continue
      const length = Math.min(...fitting.map((n) => n.length))
      const score = length - words.length - (words.some((w) => shelfWords.some((s) => sameWord(s, w))) ? 2 : 0)
      if (best && best.score <= score) continue
      best = { score, found: { from: { shelf: shelf.id, code: product.code }, entry: shelfIngredient(shelf, product, today()), sure: false } }
    }
  }
  return best?.found ?? null
}

const UNITS = 'g|gram|kg|hg|dl|msk|tsk|krm|st|cl|ml|l|liter|port|burk|burkar|frp|förp|förpackning|förpackningar|forpackning|paket|pkt|påse|påsar|tub|flaska|flaskor|ask|askar|tärning|tärningar|bit|bitar|knippe|knippen|bunt|kruka|krukor|klyfta|klyftor|skiva|skivor|ark|näve|nävar|nypa|kvist|kvistar|stjälk|stjälkar|blad|portion|portioner|matsked|matskedar|tesked|teskedar|liter|kilo|styck|stycken|cm'
const AMOUNT = new RegExp(`^(?:ca\\s+)?[\\d\\s,./½¼¾–-]+(?:(${UNITS})\\s+)?`, 'i')
/** "2 msk smör, till stekning" as "smör". */
const withoutAmount = (raw: string) => raw.replace(AMOUNT, '').replace(/\([^)]*\)?|\bà \d+(?:[.,]\d+)? ?\p{L}+/gu, ' ').replace(/,.*$/, '').replace(/\s+/g, ' ').trim()

const DRY = /\b(torkad|torkade|malen|malet|mald|malda)\b/
const FRESH = /\b(farsk|farska|farskt)\b/
/** A herb in the list is the dried one unless it says fresh: Timjan and Färsk timjan. */
const isDried = (e: PantryIngredient): boolean => DRY.test(plain(e.name)) || e.id.endsWith('-torkad')

/** What the line is of, amount and measure taken away. */
export const nameOf = (line: Pick<RapiIngredient, 'raw_text'>, w: LineWords): string => splitLine(line.raw_text, w, (n) => goodCalled(n) !== undefined).name

/** "tomatpassata" from "1,5 dl tomatpassata, kall", as it is remembered and as it is shown. */
function termOf(line: RapiIngredient): { key: string; text: string } {
  const w = lineWords()
  if (w) {
    const text = inSentence(bareName(nameOf(line, w), w) || line.raw_text)
    return { key: wordsIn(coreOf(text, w)).join(' ') || text, text }
  }
  const text = withoutAmount(line.raw_text).toLowerCase() || line.raw_text.toLowerCase()
  const key = plain(text).split(' ').filter((w) => w && !DESCRIBES.has(w)).join(' ') || plain(text) || text
  return { key, text }
}

type Bank = { pantry: readonly PantryIngredient[]; shelves: readonly CatalogShelf[] }

async function find(line: RapiIngredient, { pantry, shelves }: Bank): Promise<Found | null> {
  // What the user has said it always is goes before anything the program thinks.
  const told = readSettings().words[termOf(line).key]
  const theirs = told && pantry.find((p) => p.id === told.id)
  if (theirs) return { from: { saved: theirs.id }, entry: theirs, sure: true }

  const w = lineWords()
  if (w) return findGood(line.raw_text, nameOf(line, w), line.unit, pantry, w)

  // "2 cm färsk ingefära (eller 1 tsk malen)" is the fresh one.
  const raw = plain(line.raw_text.replace(/\([^)]*\b(?:eller|alt)\b[^)]*\)?/gi, ' '))
  // The recipe's own words first: ReceptAPI makes "jasminris" and "inlagda rödbetor" into ris and rödbeta.
  const written = plain(withoutAmount(line.raw_text))
  const own = plain(line.ingredient?.name_sv ?? written)
  const slug = plain(line.ingredient?.slug ?? '')
  const category = categoryOf(line, written)
  const head = (s: string) => s.replace(/^(.*?\w) (?:eller|el|till|i|a|med|fran|och|av) .*$/, '$1')
  const undescribed = (s: string) => head(s).split(' ').filter((w) => w && !DESCRIBES.has(w) && !/^\d+$/.test(w))
  // "färska eller tinade frysta hallon": what it is stands after the last of how it is.
  const bare = undescribed(own).length > 0 ? undescribed(own) : own.split(' ').filter((w) => w && !DESCRIBES.has(w) && !/^(eller|el|och)$/.test(w))
  const parted = bare.map(withoutPart).join(' ')
  const names = [...new Set([written, head(written), undescribed(written).join(' '), own, head(own), bare.join(' '), parted, slug])].filter(Boolean)

  // Dried and fresh herbs are different things with the same name.
  const fits = (e: PantryIngredient) => {
    const name = plain(e.name)
    if (DRY.test(raw) && FRESH.test(name)) return false
    if (FRESH.test(raw) && isDried(e)) return false
    // "2 chilifrukter" is no spice jar.
    if (e.category === 'kryddor' && line.unit === null && !/lagerblad|kryddpeppar|persilja|koriander|dill|graslok|mynta|citrongras/.test(name)) return false
    return true
  }
  const saved = (e: PantryIngredient | undefined, sure: boolean): Found | null =>
    e && fits(e) ? { from: { saved: e.id }, entry: e, sure } : null
  const known = async (k: Known, sure: boolean, name: string): Promise<Found | null> => {
    if ('saved' in k) return saved(pantry.find((p) => p.id === k.saved), sure)
    const mine = pantry.find((p) => p.fdcId === k.slv && p.fdcDataType === SLV_DATA_TYPE)
    if (mine) return saved(mine, sure)
    const title = k.name ?? name.charAt(0).toUpperCase() + name.slice(1)
    return { from: { slv: k.slv, name: title, category }, entry: await tableEntry(k.slv, title, category), sure }
  }
  /** As the recipe writes it, without how it was cut: what it will be called if it is saved. */
  const ownWords = withoutAmount(line.raw_text).replace(/ (?:eller|el|till|i|à|med|från|och|av) .*$/, '').split(' ').filter((w) => !DESCRIBES.has(plain(w))).join(' ')
  const readable = (line.ingredient?.name_sv ?? (ownWords || bare.join(' '))).toLowerCase()

  const called = (e: PantryIngredient) => [e.name, e.id, e.titleName ?? '', ...e.aliases].map(plain).filter(Boolean)
  // Herbs by the spoon are out of a jar unless the recipe says fresh: "1 tsk basilika".
  if (DRY.test(raw) || (/^(tsk|krm)$/.test(line.unit ?? '') && !FRESH.test(raw))) {
    const jar = names.map((n) => pantry.find((p) => p.id === `${n}-torkad`)).find(Boolean)
    if (jar) return saved(jar, true)
  }
  const core = (s: string) => s.split(' ').filter((w) => w && !DESCRIBES.has(w))
  const alike = (a: string[], b: string[]) => a.length > 0 && a.length === b.length && a.every((w, i) => sameWord(w, b[i]!))
  // One name at a time, the recipe's own first: "japanskt ris" is nearer jasmine rice than ReceptAPI's plain "ris".
  for (const n of names) {
    const [same_, like] = [listed(SAME, n), listed(LIKE, n)]
    const same = same_ && (await known(same_, true, readable))
    // By its own name before another's nickname: smör is Smör, not Bregott.
    const exact = same || saved(pantry.find((e) => fits(e) && plain(e.name) === n) ?? pantry.find((e) => fits(e) && called(e).includes(n)) ?? (core(n).length > 1 ? pantry.find((e) => fits(e) && called(e).some((c) => alike(core(n), core(c)))) : undefined), true)
    const hit = exact || (like && (await known(like, false, readable)))
    if (hit) return hit
  }
  for (const n of names) {
    const exact = saved(pantry.find((e) => fits(e) && called(e).some((c) => alike(core(n), core(c)))), true)
    if (exact) return exact
  }
  if (bare.length === 0) return null
  // "kalvfärs" before ReceptAPI's kalvkött, "glasnudlar" before its risnudel.
  const said = undescribed(written)
  for (const words of said.length > 0 && said.join(' ') !== bare.join(' ') ? [said, bare] : [bare]) {
    const nummer = await inTable(words)
    if (nummer) return known({ slv: nummer }, true, readable)
    const shelf = onShelf(words, shelves, line.ingredient || category !== 'skafferi' ? category : null)
    if (!shelf) continue
    const code = 'code' in shelf.from ? shelf.from.code : ''
    return saved(pantry.find((p) => isProduct(code, p)), false) ?? shelf
  }
  // Every word in a saved ingredient's longer name: "senap" for Senap sötstark.
  const near = pantry
    .filter((e) => fits(e) && called(e).some((c) => bare.every((w) => w.length > 2 && c.split(' ').some((x) => sameWord(x, w))) && c.split(' ').length <= bare.length + 1))
    .sort((a, b) => a.name.length - b.name.length)[0]
  if (near) return saved(near, false)
  // "crème fraiche paprika & chili": what it is comes first when it is a name of several words.
  const runs = [0, 1].flatMap((from) => Array.from({ length: Math.max(0, bare.length - from - 2) }, (_, i) => bare.slice(from, bare.length - 1 - i)))
  for (const first of runs.map((r) => r.join(' '))) {
    const kind = listed(SAME, first) ?? listed(LIKE, first)
    const hit = (kind && (await known(kind, false, first))) || saved(pantry.find((e) => fits(e) && called(e).includes(first)), false)
    if (hit) return hit
  }
  // The last word says what it is and those before it which: "japansk soja", "Arla Ko Gräddfil".
  const last = bare.length > 1 && head(own) === own ? withoutPart(bare.at(-1)!) : ''
  if (last.length < 3) return null
  const kind = listed(SAME, last) ?? listed(LIKE, last)
  return (kind && (await known(kind, false, last))) || saved(pantry.find((e) => fits(e) && sameWord(plain(e.name), last)) ?? pantry.find((e) => fits(e) && called(e).some((c) => sameWord(c, last))), false)
}

// ---------------------------------------------------------------------------
// How much
// ---------------------------------------------------------------------------

const resolves = (entry: PantryIngredient, unit: string): boolean => {
  try {
    return gramsOf({ entry, quantity: 1, unit }) > 0
  } catch {
    return false
  }
}

/** So many grams, in the measure the ingredient is written in when that is not grams. */
function inGrams(entry: PantryIngredient, grams: number): { quantity: number; unit: string } {
  const unit = entry.units[0] ?? 'g'
  const poured = ['dl', 'msk', 'tsk'].includes(unit) && resolves(entry, unit)
  if (!isSwedish() || !poured || entry.units.includes('g')) return { quantity: Math.round(grams * 10) / 10, unit: 'g' }
  return { quantity: Math.max(0.25, Math.round((grams / gramsOf({ entry, quantity: 1, unit })) * 100) / 100), unit }
}

type Amount = { quantity: number; unit: string; guessed: boolean }

/**
 * The weight a line gives beside its count: "1 burk (400 g)", "2 laxfiléer à 125 g", "4 filéer (ca 600 g)".
 * À is for each, and so is what is written on a pack; else it is all of them.
 */
function weightBeside(line: RapiIngredient, unit: string): { quantity: number; unit: string } | null {
  if (!PACK.test(unit) && unit !== 'st' && unit !== 'bit' && (isSwedish() || unit !== 'skiva')) return null
  const w = lineWords()
  if (w) {
    // "2 salmon fillets (about 125g each)", "1 tin (400g) chickpeas".
    // "4 Lachsfilets (je 125 g)": for each is said before the weight too.
    const said = new RegExp(`\\((?<each>(?:je|jeweils|à)\\s+)?(?:${w.about})?\\s*(\\d+(?:[.,]\\d+)?) ?(kg|g|ml|cl)(?!\\p{L})([^)]*)`, 'iu').exec(line.raw_text)
    if (!said) return null
    const all = Number(said[2]!.replace(',', '.')) * ({ kg: 1000, cl: 10 }[said[3]!.toLowerCase()] ?? 1)
    return { quantity: all * (PACK.test(unit) || said[1] || new RegExp(w.per, 'iu').test(said[4]!) ? line.amount! : 1), unit: /l$/i.test(said[3]!) ? 'ml' : 'g' }
  }
  const [, before, each, number, measure] = /(\(|\s)(?:ca\.? ?|cirka ?)?(à|a|á)? ?(?:ca\.? ?|cirka ?)?(\d+(?:[.,]\d+)?) ?(g|gram|kg|ml|cl|dl)\b(?!\s*\p{L}*\s*(?:eller|per))/iu.exec(line.raw_text.replace(AMOUNT, ' ')) ?? []
  if (!number || (before !== '(' && !each)) return null
  const [factor, u] = ({ g: [1, 'g'], gram: [1, 'g'], kg: [1000, 'g'], ml: [0.01, 'dl'], cl: [0.1, 'dl'], dl: [1, 'dl'] } as const)[measure!.toLowerCase() as 'g']
  return { quantity: Number(number.replace(',', '.')) * factor * (each || PACK.test(unit) ? line.amount! : 1), unit: u }
}
const PACK = /^(burk|burkar|forp|forpackning|forpackningar|frp|pkt|paket|pase|pasar|tub|flaska|flaskor|ask|askar)$/

/** Buljongtärning, of whichever taste. */
const isCube = (entry: PantryIngredient): boolean => entry.id.startsWith('buljongtarning') || /stock-cube$/.test(entry.id)

function amountOf(line: RapiIngredient, entry: PantryIngredient, shelves: readonly CatalogShelf[]): Amount | null {
  const n = line.amount!
  // ReceptAPI misses a unit now and then ("1 forpackning philadelphiaost").
  const unit = plain(line.unit ?? (isSwedish() ? AMOUNT.exec(line.raw_text)?.[1] : null) ?? 'st')
  const as = (quantity: number, u: string, guessed = false): Amount => ({ quantity: Math.round(quantity * 1000) / 1000, unit: u, guessed })
  const weighed = (grams: number, guessed: boolean): Amount => ({ ...inGrams(entry, grams), guessed })

  const metric: Record<string, [number, string]> = { g: [1, 'g'], kg: [1000, 'g'], hg: [100, 'g'], l: [10, 'dl'], cl: [0.1, 'dl'], ml: [0.01, 'dl'], dl: [1, 'dl'], msk: [1, 'msk'], tsk: [1, 'tsk'], krm: [1, 'krm'] }
  const beside = weightBeside(line, unit)
  if (beside && !isCube(entry) && resolves(entry, beside.unit)) return as(beside.quantity, beside.unit)
  const m = metric[unit]
  // Where nobody says dl, what is poured stays in millilitres.
  const poured = { ml: 1, cl: 10, dl: 100, l: 1000 }[unit]
  if (!isSwedish() && poured && !isCube(entry) && resolves(entry, 'ml')) return as(n * poured, 'ml')
  // Stock ready to pour is a cube to half a litre of water; the water is not worth a row.
  if (isCube(entry) && m && (m[1] === 'dl')) return as(Math.max(0.25, (n * m[0]) / 5), 'st', true)
  // By the spoon it is fond or powder: one makes a quarter of a litre.
  if (isCube(entry) && m?.[1] === 'msk') return as(n / 2, 'st', true)
  if (m) {
    const [factor, u] = m
    if (u === 'g' || resolves(entry, u)) return as(n * factor, u)
    const ml = { dl: 100, msk: 15, tsk: 5, krm: 1 }[u]!
    return weighed(n * factor * ml * (looseOf(entry.name) ?? LOOSE_DEFAULT), true)
  }
  if (unit === 'port') {
    const shelf = shelves.find((s) => PORTION[s.id] && shelfHas(s, entry))
    return weighed(n * (shelf ? PORTION[shelf.id]! : 100), true)
  }
  if (unit === 'tarning' && resolves(entry, 'st')) return as(n, 'st')
  if (unit === 'klyfta' && entry.units.includes('klyfta')) return as(n, 'klyfta')
  if (unit === 'skiva' && entry.units.includes('skiva')) return as(n, 'skiva')
  // "4 rashers of bacon", "2 sheets of filo", "1 head of garlic", "2 bay leaves": the thing itself, where it is counted.
  if (!isSwedish() && ['skiva', 'ark', 'huvud', 'blad', 'bit', 'stjalk'].includes(unit) && entry.units[0] === 'st' && resolves(entry, 'st')) return as(n, 'st')
  // A bunch of spring onions is some eight; a stick of cinnamon is a teaspoon.
  if (!isSwedish() && unit === 'knippe' && entry.units[0] === 'st' && resolves(entry, 'st')) return as(n * (gramsOf({ entry, quantity: 1, unit: 'st' }) < 40 ? 8 : 1), 'st', true)
  if (!isSwedish() && unit === 'stjalk' && entry.units[0] === 'tsk') return as(n, 'tsk', true)
  // A head of garlic is ten cloves; a pack of fresh herbs is a small one.
  if (!isSwedish() && unit === 'huvud' && entry.units[0] === 'klyfta') return as(n * 10, 'klyfta')
  if (!isSwedish() && unit === 'paket' && entry.category === 'kryddor') return weighed(n * 30, true)
  // "2 st vitlöksklyftor" are cloves, not two whole ones.
  if (unit === 'st' && /klyft/.test(plain(line.raw_text)) && entry.units.includes('klyfta')) return as(n, 'klyfta')
  // "4 dillkvistar": the piece is said in the name.
  const part = unit === 'st' ? /(kvist|blad|stjalk)(?:ar)?\b/.exec(plain(withoutAmount(line.raw_text)))?.[1] : undefined
  if (part && entry.category === 'kryddor' && entry.id !== 'lagerblad') return weighed(n * MEASURE[part]!, true)
  if (unit === 'st') {
    for (const u of ['st', 'skiva']) if (entry.units.includes(u) && resolves(entry, u)) return as(n, u, isGuess(entry.pieceGramsNote))
    const grams = pieceOf(entry.name) ?? startOf(PIECE, line.ingredient?.name_sv ?? '')
    return grams ? weighed(n * grams, true) : null
  }
  if (unit === 'cm') {
    const each = startOf(PER_CM, entry.name)
    return each ? weighed(n * each, true) : null
  }
  const pack = packIn(entry.fdcDescription) ?? (!isSwedish() && entry.sizes?.[0] ? packIn(` ${entry.sizes[0]}`) : null)
  if (PACK.test(unit) && pack) {
    if (pack.grams) return weighed(n * pack.grams, false)
    if (pack.ml && resolves(entry, 'dl')) return as((n * pack.ml) / 100, 'dl')
  }
  const grams = MEASURE[unit]
  return grams ? weighed(n * grams, true) : null
}

/** One line by the country's goods alone: scripts/rader-prov.ts. */
export async function readLineAs(line: RapiIngredient): Promise<(Found & { amount: Amount | null }) | null> {
  const w = lineWords()!
  const found = await findGood(line.raw_text, nameOf(line, w), line.unit, loadPantry(), w)
  return found && { ...found, amount: line.amount ? amountOf(line, found.entry, []) : null }
}

// ---------------------------------------------------------------------------
// The whole recipe
// ---------------------------------------------------------------------------

/** Rice that is the dish is not something it is served with. */
const BASE_IS_THE_DISH = /gratang|lasagne|risotto|paella|soppa|carbonara|pytt|stuvad|sallad|pizza|macka|smorgas|ramen|wok|bolognese|pasta/

type Read = readonly Pick<Reading, 'entry' | 'quantity' | 'unit'>[]

const kindOf = (r: RapiRecipe, rows: Read): Proposal['kind'] =>
  isBaked(r, rows.map((x) => ({ name: x.entry.name, category: x.entry.category, grams: gramsOf(x) }))) ? 'bake'
  // Meatballs filed under baking are still dinner.
  : (kitchenOf(language())?.dinner ?? /kott|kyckling|fisk|korv|biff|revben|lamm|flask|schnitzel|gryta|gratang/).test(plain(r.title)) ? 'meal'
  : r.category && !['huvudratt', 'sallad', 'soppa', 'bakning'].includes(r.category) ? 'other' : 'meal'

/** "indisk" as this bank writes it: Indiskt. */
const cuisineOf = (c: string | null): string | null =>
  !c ? null : plain(c) === 'svensk' ? 'Husmanskost' : c.charAt(0).toUpperCase() + c.slice(1) + (/sk$/.test(c) ? 't' : '')

/** The tags this bank uses, read off the category, the kitchen, the ingredients and the steps. */
function tagsOf(r: RapiRecipe, rows: Read, kind: Proposal['kind']): string[] {
  const tags: string[] = []
  if (kind === 'bake') {
    tags.push(r.category === 'efterratt' ? 'efterrätt' : 'bakning')
    if (r.steps.some((s) => /\b(ugn|oven\b|bake\b)/i.test(s.text))) tags.push('ugn')
    return tags
  }
  if (kind === 'meal') tags.push('middag')
  else if (r.category === 'frukost') tags.push('frukost')
  const heaviest = [...rows]
    .filter((x) => x.entry.category === 'kött' || x.entry.category === 'fisk')
    .sort((a, b) => gramsOf(b) - gramsOf(a))[0]
  const id = heaviest?.entry.id ?? ''
  if (/kyckling|chicken|turkey/.test(id)) tags.push('kyckling')
  else if (/fars|mince|^ground-/.test(id)) tags.push('köttfärs')
  else if (/korv|sausage|frankfurter|hot-dog/.test(id)) tags.push('korv')
  else if (/not|hogrev|biff|entrecote|oxfile|fransyska|beef|steak|brisket/.test(id)) tags.push('nöt')
  else if (/flask|bacon|skinka|pancetta|pork|\bham\b|gammon/.test(id)) tags.push('fläsk')
  else if (heaviest?.entry.category === 'fisk') tags.push('fisk')
  else if (kind === 'meal' && !heaviest) tags.push('vegetariskt')
  const title = plain(r.title)
  if (/gryta|\bstew|casserole/.test(title)) tags.push('gryta')
  if (r.category === 'soppa' || /soppa|soup|chowder/.test(title)) tags.push('soppa')
  if (/curry/.test(title)) tags.push('curry')
  if (r.steps.some((s) => /\b(ugn|oven\b|bake\b)/i.test(s.text))) tags.push('ugn')
  const kitchen = KITCHEN[plain(r.cuisine ?? '')]
  if (kitchen) tags.push(kitchen)
  return tags
}

/** Lines as they are read, and numbered: kitchen paper is no ingredient. */
const linesOf = (r: RapiRecipe) => r.ingredients.filter((i) => !(lineWords()?.notFood ?? /bakplåtspapper|aluminiumfolie|grillspett|träspett|grillpinn|tandpetare/i).test(i.raw_text))

/** The user says what a line is; how much of it follows from the line. */
export async function readAs(slug: string, key: string, from: From, shelves: readonly CatalogShelf[]): Promise<{ reading: Reading; sure: boolean }> {
  const line = linesOf(await getRecipe(slug))[Number(key.replace('rad-', ''))]
  if (!line) throw new Error(say('Raden finns inte i receptet.'))
  // The search does not know what kind of food it found: a cod kept under Skafferi is in the wrong aisle.
  if ('slv' in from) from = { ...from, category: categoryOf(line, from.name) }
  const { entry } = await entryOf(from)
  const amount = line.amount ? amountOf(line, entry, shelves) : null
  return { reading: { from, entry, quantity: amount?.quantity ?? 100, unit: amount?.unit ?? 'g' }, sure: amount !== null }
}

async function readLine(line: RapiIngredient, key: string, bank: Bank): Promise<ProposedRow> {
  const row = { key, raw: line.raw_text, term: termOf(line), ...(line.group ? { section: line.group } : {}), ways: [] }
  const found = await find(line, bank)
  if (!found) return { ...row, reading: null, question: say('Den varan finns inte än.') }
  const { from, entry } = found
  const raw = plain(line.raw_text.replace(/\([^)]*\b(?:eller|alt)\b[^)]*\)?/gi, ' '))

  // Thighs may be with the bone or without, and it is half the calories.
  if (/\bkycklinglar\b/.test(raw) && !/file|benfri|med ben/.test(raw)) {
    const boneless = bank.pantry.find((p) => p.id === 'kycklinglarfile')
    const bone = bank.pantry.find((p) => p.edibleShare && /^kycklingben/.test(p.id))
    if (boneless && bone) {
      const weight = line.unit === null ? null : (amountOf(line, boneless, bank.shelves)?.quantity ?? null)
      const ways = [
        { label: say('Lårfilé'), reading: savedReading(boneless, weight ?? line.amount! * 90, 'g') },
        { label: say('Lår med ben'), reading: savedReading(bone, weight ?? line.amount! * 150, 'g') },
      ]
      return { ...row, reading: ways[0]!.reading, ways, question: say('Det kan vara med eller utan ben.') }
    }
  }

  // "4 japanskt ris": portions, or decilitres?
  const base = bank.shelves.find((s) => PORTION[s.id] && s.id !== 'matbrod' && shelfHas(s, entry))
  if (base && line.unit === null && !resolves(entry, 'st')) {
    const cooked = /kokt/.test(raw)
    const ways = [
      { label: say('I portioner'), reading: { from, entry, ...inGrams(entry, line.amount! * PORTION[base.id]!) } },
      { label: cooked ? say('I dl, kokt') : say('I dl'), reading: { from, entry, ...inGrams(entry, line.amount! * (cooked ? 32 : 85)) } },
    ]
    return { ...row, reading: ways[0]!.reading, ways, question: say('Receptet säger inte vad mängden räknas i.') }
  }

  const amount = amountOf(line, entry, bank.shelves)
  if (!amount) return { ...row, reading: { from, entry, quantity: 100, unit: 'g' }, question: say('Hur mycket är det? Programmet vet inte vad en väger.') }
  const reading: Reading = { from, entry, quantity: amount.quantity, unit: amount.unit }
  const guess = !found.sure ? say('liknande vara') : amount.guessed ? say('gissad vikt') : undefined
  return { ...row, reading, ...(guess ? { guess } : {}) }
}

/** A row the user chose: the ingredient as it is now, and only gone if it is. */
async function chosenRow(row: WrittenRow, line: RapiIngredient, key: string): Promise<ProposedRow> {
  const made = { key, raw: line.raw_text, term: termOf(line), ...(line.group ? { section: line.group } : {}), ways: [], reading: null }
  if ('free' in row) return { ...made, chosen: true, free: row.free }
  if (!('reading' in row)) throw new Error(say('En rubrik är ingen ingrediens.'))
  const { from, weighs } = row.reading
  try {
    const { entry } = await entryOf(from)
    return { ...made, chosen: true, reading: { ...row.reading, entry: weighs ? withWeight(entry, weighs) : entry } }
  } catch {
    return { ...made, question: say('Den varan finns inte längre.') }
  }
}

/** What `from` will be when it is saved, so the page can count it. */
export async function previewOf(from: From): Promise<PantryIngredient> {
  return (await entryOf('slv' in from ? { ...from, category: kindByName(from.name) } : from)).entry
}

export const propose = async (slug: string, shelves: readonly CatalogShelf[]): Promise<Proposal> =>
  proposeFrom(await getRecipe(slug), shelves, isWritten(slug) ? readWritten(slug).rows : null)

export async function proposeFrom(r: RapiRecipe, shelves: readonly CatalogShelf[], chosen: readonly WrittenRow[] | null = null): Promise<Proposal> {
  const bank: Bank = { pantry: loadPantry(), shelves }
  const lines = linesOf(r)
  const rows: ProposedRow[] = []
  const toTaste: string[] = []
  const uncounted: string[] = []
  for (const [n, line] of lines.entries()) {
    if (chosen) {
      rows.push(await chosenRow(chosen[line.position]!, line, `rad-${n}`))
      continue
    }
    const w = lineWords()
    const name = plain(w ? bareName(nameOf(line, w), w) : withoutAmount(line.raw_text))
    // "0,5 salt" is a slip for some salt, and drops of water are no amount.
    const slip = line.unit === null && (w?.slip ?? /^(salt|svartpeppar|vitpeppar|peppar)\b/).test(name)
    const free = !line.amount || line.amount <= 0 || slip || (w ? w.peelOnly.test(line.raw_text) : false) || /\b(apelsin|citron|lime)(skal|blad)\b|\bdropp/.test(plain(line.raw_text)) || ((w?.uncounted ?? UNCOUNTED).test(name) && !bank.pantry.some((p) => plain(p.name) === name))
    const row = free ? null : await readLine(line, `rad-${n}`, bank)
    // A pinch of a spice nobody has saved is not worth a question.
    if (row && (row.reading || !/^(krm|tsk|nypa)$/.test(line.unit ?? ''))) rows.push(row)
    else if (line.amount) uncounted.push(line.raw_text)
    else toTaste.push(inSentence(line.ingredient?.name_sv ?? (w ? bareName(line.raw_text, w) || line.raw_text : line.raw_text)))
  }

  // What it is eaten with stands last, under its own heading, where it can be changed for something else.
  const readings = rows.flatMap((x) => (x.reading ? [x.reading] : []))
  const kind = kindOf(r, readings)
  if (kind === 'meal' && !(kitchenOf(language())?.isItsBase ?? BASE_IS_THE_DISH).test(plain(r.title)))
    for (const row of rows) if (row.reading && isBase(row.reading.entry, shelves) && !/potatis|potato/.test(row.reading.entry.id)) row.section = SERVING_SECTION
  const order = [...new Set(rows.map((x) => x.section))].filter((s) => s !== undefined && s !== SERVING_SECTION)
  const place = (s: string | undefined) => (s === undefined ? -1 : s === SERVING_SECTION ? order.length : order.indexOf(s))
  rows.sort((a, b) => place(a.section) - place(b.section))

  const active = r.active_minutes ?? 0
  // Köket gives no times: then what the steps say, added up.
  const total = r.total_minutes ?? r.steps.flatMap((s) => stepTimers(s.text)).reduce((sum, t) => sum + t.minutes, 0)
  return {
    slug: r.slug,
    written: !isWritten(r.slug) ? null : r.source ? 'page' : 'own',
    title: r.title,
    description: r.description ?? '',
    servings: r.servings ?? 4,
    prepMinutes: active,
    cookMinutes: Math.max(0, total - active),
    tags: tagsOf(r, readings, kind),
    cuisine: cuisineOf(r.cuisine),
    source: r.source,
    kind,
    makes: makesOf(r),
    rows,
    toTaste,
    uncounted,
    steps: r.steps.map((s) => s.text),
    clips: r.steps.some((s) => s.clips) ? r.steps.map((s) => s.clips ?? null) : null,
  }
}

// ---------------------------------------------------------------------------
// Into the bank
// ---------------------------------------------------------------------------

const free = (path: (id: string) => string, id: string): string => {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? id : `${id}-${n}`
    if (!existsSync(path(candidate))) return candidate
  }
}

/** Every ingredient is counted before any is saved, so a recipe that cannot be added leaves nothing behind. */
async function entryOf(from: From): Promise<{ entry: PantryIngredient; save: () => PantryIngredient }> {
  if ('saved' in from) {
    const entry = loadPantry().find((p) => p.id === from.saved)
    if (!entry) throw new Error(say('Ingrediensen "{0}" finns inte längre.', from.saved))
    return { entry, save: () => entry }
  }
  if ('good' in from) {
    const good = goodOf(from.good)
    if (!good) throw new Error(say('Den varan finns inte längre.'))
    const saved = () => findBySource(good.source[0], good.source[1])
    const entry = saved() ?? entryOfGood(good, slugifySwedish(good.name))
    return { entry, save: () => saved() ?? savePantryEntry({ ...entry, id: free(pantryPath, entry.id) }) }
  }
  const source = tableHere()?.name ?? SLV_DATA_TYPE
  if ('slv' in from) {
    const mine = findBySource(source, from.slv)
    const entry = mine ?? (await tableEntry(from.slv, from.name, from.category))
    return { entry, save: () => findBySource(source, from.slv) ?? savePantryEntry({ ...entry, id: free(pantryPath, entry.id) }) }
  }
  const shelf = loadShelf(from.shelf)
  const product = shelf.products.find((p) => p.code === from.code)
  if (!product) throw new Error(say('Varan {0} finns inte på hyllan {1}.', from.code, shelf.name))
  return { entry: shelfIngredient(shelf, product, today()), save: () => promoteFromShelf(from.shelf, from.code).entry }
}

/** A recipe that is new, under the first free name, and the draft it can be rebuilt from: what is not in here is filled in from the recipe. */
export function saveNew(made: z.input<typeof RecipeSchema>, photoQuery = ''): Recipe {
  const recipe = RecipeSchema.parse({ ...(isSwedish() ? {} : { language: language() }), ...made, id: free(recipePath, made.id) })
  const { id } = recipe
  writeJson(recipePath(id), recipe)
  writeJson(draftPath(id), {
    id,
    title: recipe.title,
    description: recipe.description,
    ...(recipe.language ? { language: recipe.language } : {}),
    servings: recipe.servings,
    ...(recipe.makes ? { makes: recipe.makes } : {}),
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    tags: recipe.tags,
    cuisine: recipe.cuisine,
    origin: recipe.origin,
    ingredients: [],
    steps: recipe.steps,
    notes: recipe.notes,
    ...(photoQuery.trim() ? { photoQuery: photoQuery.trim() } : {}),
  })
  syncDraftFromRecipe(recipe)
  return recipe
}

export async function accept(wanted: Accept, shelves: readonly CatalogShelf[]): Promise<Recipe> {
  const proposal = await propose(wanted.slug, shelves)
  const counted = wanted.rows.filter((row) => 'from' in row)
  if (counted.length === 0) throw new Error(say('Receptet behöver minst en ingrediens som går att räkna.'))
  const found = await Promise.all(
    counted.map(async (row) => {
      const { entry, save } = await entryOf(row.from)
      const { weighs } = row
      return weighs ? { entry: withWeight(entry, weighs), save: () => savePantryEntry(withWeight(save(), weighs)) } : { entry, save }
    }),
  )
  const count = (entry: PantryIngredient, row: (typeof counted)[number]) => resolveGrams(row.quantity, row.unit, entry.name, entry.portions, overridesFor(entry))
  counted.forEach((row, i) => count(found[i]!.entry, row))

  // The original's own rating is nice to have; its site may be slow or gone.
  const rating = proposal.written
    ? readWritten(wanted.slug).rating
    : proposal.source
    ? await Promise.race([originRating(proposal.source.url).catch(() => null), new Promise<null>((r) => setTimeout(r, 5000, null))])
    : null

  const entries = found.map((f) => f.save())
  const always = wanted.always ?? []
  if (always.length > 0) {
    const words = { ...readSettings().words }
    for (const { key, text, from } of always) words[key] = { text, id: (await entryOf(from)).save().id }
    changeSettings({ words })
  }
  const pantry = loadPantry()
  const ingredients = wanted.rows.map((row): Ingredient => {
    if ('free' in row) return freeRow(row.free, row.section)
    const entry = entries[counted.indexOf(row)]!
    const { grams, note } = count(entry, row)
    const made: Ingredient = {
      name: entry.name,
      quantity: row.quantity,
      unit: row.unit,
      grams,
      conversionNote: note,
      fdcId: entry.fdcId,
      fdcDataType: entry.fdcDataType,
      fdcDescription: entry.fdcDescription,
      per100g: entry.per100g,
      computed: scaleToGrams(entry.per100g, grams),
      optional: false,
      alternatives: [],
      ...(row.section ? { section: row.section } : {}),
    }
    const parts = blendParts(entry, pantry)
    return parts ? withBeefPercent(made, 50, parts) : made
  })

  // Off what it became, not what was proposed: a fish the user had to choose makes it no vegetarian dish.
  const kind = wanted.makes ? 'bake' : proposal.kind === 'bake' ? 'meal' : proposal.kind
  const tags = tagsOf(await getRecipe(wanted.slug), counted.map((row, i) => ({ entry: entries[i]!, quantity: row.quantity, unit: row.unit })), kind)
  const recipe = saveNew({
    schemaVersion: SCHEMA_VERSION,
    id: slugifySwedish(wanted.title) || 'recept',
    title: wanted.title,
    description: proposal.description,
    servings: wanted.servings,
    ...(wanted.makes ? { makes: wanted.makes } : {}),
    prepMinutes: proposal.prepMinutes,
    cookMinutes: proposal.cookMinutes,
    tags,
    cuisine: proposal.cuisine,
    image: null,
    origin: proposal.source && {
      ...proposal.source,
      rating,
      ...(proposal.written ? {} : { via: 'ReceptAPI', viaUrl: `https://receptapi.se/recept/${proposal.slug}` }),
    },
    ingredients,
    steps: wanted.steps,
    notes: wanted.notes,
    nutrition: deriveNutrition(ingredients, wanted.servings),
    meta: { createdAt: today(), updatedAt: today(), source: 'programmet' },
  })
  if (proposal.written) dropWritten(wanted.slug)
  return recipe
}
