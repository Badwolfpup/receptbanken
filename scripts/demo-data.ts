/**
 * The demo bank: invented recipes on real table figures, for the static demo page.
 *
 *   npx tsx scripts/demo-data.ts     # → demo/fixtures.json and demo/public/bilder/*.svg
 *
 * Raw food comes from Livsmedelsverket (open data, no key; cached in data/.cache/slv/);
 * vegetables, spices and a few others are copied from the saved ingredients when they are
 * table records (never a store's product, never a photo). The recipes are written here,
 * priced with the same resolveGrams/deriveNutrition as the real bank. Shelf products and
 * brands are made up ("Exempel…") so the demo names no shop. Pictures are drawn as SVG.
 * The plan and the weigh-ins are made at run time relative to today (demo/mock.ts).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  BreakfastConfigSchema,
  CatalogShelfSchema,
  GoodsSchema,
  PantryIngredientSchema,
  RecipeSchema,
  deriveNutrition,
  scaleToGrams,
  type CatalogShelf,
  type Ingredient,
  type Nutrients,
  type PantryIngredient,
  type Recipe,
} from '../src/schema.ts'
import { overridesFor, resolveGrams } from '../src/units.ts'
import { blendNutrients, withBeefPercent } from '../src/blend.ts'
import { getFood } from './lib/slv.ts'
import { PANTRY_DIR } from './lib/pantry.ts'
import { ROOT } from './lib/paths.ts'

const OUT = join(ROOT, 'demo')
const PICTURES = join(OUT, 'public', 'bilder')
const DAY = '2026-11-01'
for (const dir of ['ingredienser', 'recept', 'hylla']) mkdirSync(join(PICTURES, dir), { recursive: true })

// --- ingredients ------------------------------------------------------------

type Spec = {
  id: string
  name: string
  category: string
  units: string[]
  defaultQuantity: number
  pieceGrams?: number
  density?: number
  aliases?: string[]
}

/** New from Livsmedelsverket: record number and how the food is counted. */
const FROM_SLV: (Spec & { slv: number })[] = [
  { slv: 1173, id: 'kycklingfile', name: 'Kycklingfilé', category: 'kött', units: ['g'], defaultQuantity: 150, aliases: ['kyckling'] },
  { slv: 951, id: 'notfars', name: 'Nötfärs 10%', category: 'kött', units: ['g'], defaultQuantity: 150, aliases: ['nötfärs'] },
  { slv: 980, id: 'flaskfars', name: 'Fläskfärs 20%', category: 'kött', units: ['g'], defaultQuantity: 150, aliases: ['fläskfärs'] },
  { slv: 1255, id: 'lax', name: 'Laxfilé', category: 'fisk', units: ['g'], defaultQuantity: 125 },
  { slv: 1009, id: 'skinka', name: 'Rökt skinka', category: 'kött', units: ['g'], defaultQuantity: 15, aliases: ['pålägg'] },
  { slv: 2481, id: 'ris', name: 'Ris, långkornigt', category: 'spannmål', units: ['dl', 'g'], defaultQuantity: 1, density: 0.85 },
  { slv: 845, id: 'pasta', name: 'Pasta, torkad', category: 'spannmål', units: ['g'], defaultQuantity: 80 },
  { slv: 5974, id: 'tortilla', name: 'Tortillabröd', category: 'spannmål', units: ['st'], defaultQuantity: 2, pieceGrams: 40 },
  { slv: 1941, id: 'vetemjol', name: 'Vetemjöl', category: 'spannmål', units: ['dl', 'msk'], defaultQuantity: 1, density: 0.6 },
  { slv: 702, id: 'havregryn', name: 'Havregryn', category: 'spannmål', units: ['dl'], defaultQuantity: 1, density: 0.4 },
  { slv: 209, id: 'brod', name: 'Rågsiktsbröd', category: 'spannmål', units: ['skiva', 'g'], defaultQuantity: 1, pieceGrams: 30 },
  { slv: 171, id: 'knackebrod', name: 'Knäckebröd', category: 'spannmål', units: ['st'], defaultQuantity: 1, pieceGrams: 12 },
  { slv: 1717, id: 'matlagningsgradde', name: 'Matlagningsgrädde 15%', category: 'mejeri', units: ['dl'], defaultQuantity: 1, density: 1 },
  { slv: 123, id: 'mjolk', name: 'Mjölk 3%', category: 'mejeri', units: ['dl'], defaultQuantity: 1, density: 1.03 },
  { slv: 114, id: 'filmjolk', name: 'Filmjölk 3%', category: 'mejeri', units: ['dl'], defaultQuantity: 2, density: 1.03 },
  { slv: 124, id: 'yoghurt', name: 'Yoghurt naturell 3%', category: 'mejeri', units: ['dl'], defaultQuantity: 2, density: 1.03 },
  { slv: 1713, id: 'graddfil', name: 'Gräddfil 12%', category: 'mejeri', units: ['dl', 'msk'], defaultQuantity: 1, density: 1 },
  { slv: 29, id: 'smor', name: 'Smör', category: 'fett och olja', units: ['g', 'msk'], defaultQuantity: 10, density: 0.93 },
  { slv: 79, id: 'hardost', name: 'Hårdost 26%', category: 'mejeri', units: ['g'], defaultQuantity: 15, aliases: ['ost'] },
  { slv: 1225, id: 'agg', name: 'Ägg', category: 'ägg', units: ['st'], defaultQuantity: 2, pieceGrams: 50 },
  { slv: 2189, id: 'rapsolja', name: 'Rapsolja', category: 'fett och olja', units: ['msk', 'tsk'], defaultQuantity: 1, density: 0.92, aliases: ['olja'] },
  { slv: 407, id: 'krossade-tomater', name: 'Krossade tomater', category: 'grönsaker', units: ['g'], defaultQuantity: 400 },
  { slv: 410, id: 'tomatpure', name: 'Tomatpuré', category: 'skafferi', units: ['msk', 'g'], defaultQuantity: 2, density: 1.1 },
  { slv: 1566, id: 'kokosmjolk', name: 'Kokosmjölk, lätt', category: 'skafferi', units: ['dl'], defaultQuantity: 2, density: 1 },
  { slv: 1798, id: 'lingonsylt', name: 'Lingonsylt', category: 'skafferi', units: ['msk', 'g'], defaultQuantity: 1, density: 1.3 },
  { slv: 1896, id: 'honung', name: 'Honung', category: 'skafferi', units: ['tsk', 'msk'], defaultQuantity: 1, density: 1.4 },
  { slv: 555, id: 'blabar', name: 'Blåbär', category: 'frukt', units: ['dl', 'g'], defaultQuantity: 1, density: 0.6 },
  { slv: 6157, id: 'chiafron', name: 'Chiafrön', category: 'nötter och frön', units: ['msk', 'g'], defaultQuantity: 2, density: 0.65 },
  { slv: 4457, id: 'potatis', name: 'Potatis', category: 'grönsaker', units: ['g', 'st'], defaultQuantity: 300, pieceGrams: 100 },
]

/** Table records already saved in this bank: copied without notes or pictures. */
const FROM_SAVED = [
  'gul-lok', 'vitlok', 'morot', 'rod-paprika', 'champinjoner', 'palsternacka', 'rodbeta', 'spenat', 'tomat',
  'gurka', 'banan', 'apple', 'dill', 'persilja', 'salt', 'svartpeppar', 'currypulver', 'timjan-torkad', 'kanel',
  'flaskkarre', 'vatten', 'broccoli',
]

const CATEGORY_COLOR: Record<string, string> = {
  kött: '#c97b63', fisk: '#e39b7b', spannmål: '#d9b46a', mejeri: '#e9e4d4', 'fett och olja': '#e8c95a',
  grönsaker: '#8fb57f', frukt: '#e7a24a', kryddor: '#9a8a5a', skafferi: '#b5664f', ägg: '#f2d27a',
  'nötter och frön': '#a58b6a',
}

/** A round chip with the food's first letter, in its category's colour. */
function ingredientPicture(entry: { id: string; name: string; category: string }): string {
  const color = CATEGORY_COLOR[entry.category] ?? '#b9c4b0'
  const letter = entry.name.charAt(0).toUpperCase()
  writeFileSync(
    join(PICTURES, 'ingredienser', `${entry.id}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fbf6e9"/>` +
      `<circle cx="50" cy="50" r="38" fill="${color}"/><text x="50" y="63" text-anchor="middle" font-family="sans-serif" ` +
      `font-size="38" font-weight="700" fill="#1f2a26" opacity=".72">${letter}</text></svg>\n`,
  )
  return `ingredienser/${entry.id}.svg`
}

function entryFrom(spec: Spec, source: { fdcId: number; fdcDataType: PantryIngredient['fdcDataType']; fdcDescription: string; per100g: Nutrients; portions?: PantryIngredient['portions'] }): PantryIngredient {
  return PantryIngredientSchema.parse({
    schemaVersion: 1,
    id: spec.id,
    name: spec.name,
    aliases: spec.aliases ?? [],
    category: spec.category,
    fdcId: source.fdcId,
    fdcDataType: source.fdcDataType,
    fdcDescription: source.fdcDescription,
    per100g: source.per100g,
    portions: source.portions ?? [],
    units: spec.units,
    defaultQuantity: spec.defaultQuantity,
    pieceGrams: spec.pieceGrams ?? null,
    pieceGramsNote: spec.pieceGrams ? 'uppskattning för demon' : '',
    density: spec.density ?? null,
    densityNote: spec.density ? 'uppskattning för demon' : '',
    image: { file: ingredientPicture(spec), source: 'user', alt: spec.name },
    notes: '',
    resolvedAt: DAY,
  })
}

async function buildPantry(): Promise<PantryIngredient[]> {
  const out: PantryIngredient[] = []
  for (const spec of FROM_SLV) {
    const food = await getFood(spec.slv)
    out.push(entryFrom(spec, { fdcId: food.nummer, fdcDataType: 'Livsmedelsverket', fdcDescription: food.namn, per100g: food.per100g }))
  }
  for (const id of FROM_SAVED) {
    const path = join(PANTRY_DIR, `${id}.json`)
    if (!existsSync(path)) throw new Error(`${id} saknas i data/ingredients/ — demon tar tabellposter därifrån`)
    const saved = PantryIngredientSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
    if (saved.fdcDataType === 'Willys' || saved.fdcDataType === 'Blandning') throw new Error(`${id} är en butiksprodukt`)
    out.push({
      ...saved,
      aliases: saved.aliases,
      notes: '',
      image: { file: ingredientPicture(saved), source: 'user', alt: saved.name, photographer: null, photographerUrl: null, sourceUrl: null },
      resolvedAt: DAY,
    })
  }
  const beef = out.find((p) => p.id === 'notfars')!
  const pork = out.find((p) => p.id === 'flaskfars')!
  const mince = { id: 'kottfars', name: 'Köttfärs', category: 'kött' }
  out.push(
    PantryIngredientSchema.parse({
      schemaVersion: 1,
      ...mince,
      aliases: ['blandfärs', 'färs'],
      fdcId: 1,
      fdcDataType: 'Blandning',
      fdcDescription: `Blandning av ${beef.fdcDescription} och ${pork.fdcDescription}, i valfri andel`,
      per100g: blendNutrients(beef.per100g, pork.per100g, 50),
      units: ['g'],
      defaultQuantity: 400,
      image: { file: ingredientPicture(mince), source: 'user', alt: 'Köttfärs' },
      blend: { beef: 'notfars', pork: 'flaskfars' },
      resolvedAt: DAY,
    }),
  )
  // Every declared unit must resolve, as validate.ts demands of a real bank.
  for (const p of out) {
    for (const unit of p.units) resolveGrams(1, unit, p.name, p.portions, overridesFor(p))
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'sv'))
}

// --- recipes ----------------------------------------------------------------

type Row = [id: string, quantity: number, unit: string, section?: string, beefPercent?: number]
type RecipeSpec = {
  id: string
  title: string
  description: string
  servings: number
  prepMinutes: number
  cookMinutes: number
  tags: string[]
  cuisine: string | null
  rating: number | null
  rows: Row[]
  steps: string[]
  notes?: string
  /** Colours for the drawn plate: the base and two toppings. */
  plate: [string, string, string]
}

const S = 'Till servering'

const RECIPES: RecipeSpec[] = [
  {
    id: 'kottfarssas-med-pasta',
    title: 'Köttfärssås med pasta',
    description: 'Vardagens klassiker: färs, lök och morot puttrad i tomat. Färsen kan vara nöt, fläsk eller något emellan.',
    servings: 2, prepMinutes: 10, cookMinutes: 30, tags: ['middag', 'lunch', 'köttfärs', 'italienskt'], cuisine: 'Italienskt', rating: 4,
    rows: [
      ['kottfars', 300, 'g', undefined, 50], ['gul-lok', 1, 'st'], ['vitlok', 2, 'klyfta'], ['morot', 1, 'st'],
      ['rapsolja', 1, 'msk'], ['krossade-tomater', 400, 'g'], ['tomatpure', 2, 'msk'], ['salt', 1, 'tsk'], ['svartpeppar', 1, 'krm'],
      ['pasta', 160, 'g', S],
    ],
    steps: [
      'Hacka löken och vitlöken, riv moroten.',
      'Bryn färsen i oljan, lägg i lök, vitlök och morot och låt dem mjukna.',
      'Rör ner tomatpuré och krossade tomater, smaka av med salt och peppar och låt puttra 20 minuter.',
      'Koka pastan enligt paketet och servera med såsen.',
    ],
    plate: ['#e9d9a6', '#b5452f', '#8fb57f'],
  },
  {
    id: 'kycklingcurry-med-ris',
    title: 'Kycklingcurry med ris',
    description: 'Mild curry på kyckling, paprika och lätt kokosmjölk.',
    servings: 2, prepMinutes: 10, cookMinutes: 20, tags: ['middag', 'lunch', 'kyckling', 'curry', 'asiatiskt'], cuisine: 'Asiatiskt', rating: 5,
    rows: [
      ['kycklingfile', 300, 'g'], ['gul-lok', 1, 'st'], ['rod-paprika', 1, 'st'], ['rapsolja', 1, 'msk'], ['currypulver', 1, 'msk'],
      ['kokosmjolk', 2, 'dl'], ['salt', 0.5, 'tsk'],
      ['ris', 1.5, 'dl', S],
    ],
    steps: [
      'Skär kycklingen i bitar och lök och paprika i strimlor.',
      'Stek kycklingen i oljan, lägg i lök, paprika och curry och fräs en minut.',
      'Häll på kokosmjölken och låt sjuda tills kycklingen är genomstekt, cirka 10 minuter.',
      'Koka riset under tiden och servera.',
    ],
    plate: ['#f3ecd9', '#e2a93b', '#c0483a'],
  },
  {
    id: 'ugnslax-med-dillpotatis',
    title: 'Ugnslax med dillpotatis',
    description: 'Lax i ugn, kokt potatis och en snabb sås på gräddfil och dill.',
    servings: 2, prepMinutes: 10, cookMinutes: 25, tags: ['middag', 'lunch', 'fisk', 'ugn', 'husman'], cuisine: 'Husmanskost', rating: null,
    rows: [
      ['lax', 250, 'g'], ['salt', 0.5, 'tsk'], ['graddfil', 1, 'dl', 'Sås'], ['dill', 10, 'g', 'Sås'],
      ['potatis', 400, 'g', S],
    ],
    steps: [
      'Sätt ugnen på 175° varmluft (200° över-/undervärme). Koka potatisen.',
      'Lägg laxen i en form, salta och baka cirka 15 minuter. Varmluft bryner fortare, så se efter färgen.',
      'Rör ihop gräddfil och hackad dill till såsen.',
    ],
    plate: ['#f0c9a4', '#e9e4d4', '#7aa35f'],
  },
  {
    id: 'kramig-svamppasta',
    title: 'Krämig svamppasta',
    description: 'Champinjoner brynta tills de fått färg, grädde och riven ost.',
    servings: 2, prepMinutes: 5, cookMinutes: 20, tags: ['middag', 'lunch', 'vegetariskt', 'italienskt'], cuisine: 'Italienskt', rating: 4,
    rows: [
      ['champinjoner', 250, 'g'], ['gul-lok', 1, 'st'], ['vitlok', 1, 'klyfta'], ['smor', 10, 'g'],
      ['matlagningsgradde', 2, 'dl'], ['hardost', 40, 'g'], ['persilja', 1, 'msk'], ['salt', 0.5, 'tsk'],
      ['pasta', 160, 'g', S],
    ],
    steps: [
      'Skiva svampen och bryn den i smöret tills vätskan kokat bort.',
      'Lägg i hackad lök och vitlök och fräs mjukt.',
      'Häll på grädden, låt koka ihop och rör ner riven ost.',
      'Vänd ner den kokta pastan och strö över persilja.',
    ],
    plate: ['#efe3c4', '#a07850', '#7aa35f'],
  },
  {
    id: 'ugnspannkaka',
    title: 'Ugnspannkaka med lingon',
    description: 'Tjock pannkaka i långpanna, med lingonsylt.',
    servings: 3, prepMinutes: 10, cookMinutes: 30, tags: ['middag', 'lunch', 'vegetariskt', 'ugn', 'husman'], cuisine: 'Husmanskost', rating: 3,
    rows: [
      ['vetemjol', 2.5, 'dl'], ['mjolk', 6, 'dl'], ['agg', 3, 'st'], ['smor', 25, 'g'], ['salt', 0.5, 'tsk'],
      ['lingonsylt', 6, 'msk', S],
    ],
    steps: [
      'Sätt ugnen på 200° varmluft (225° över-/undervärme) och smält smöret i en långpanna.',
      'Vispa mjöl, salt och hälften av mjölken slät, vispa i resten av mjölken och äggen.',
      'Häll smeten i pannan och grädda cirka 25 minuter, tills den fått färg.',
      'Servera med lingonsylt.',
    ],
    plate: ['#efc86a', '#b8342f', '#efc86a'],
  },
  {
    id: 'flaskkarre-med-rotfrukter',
    title: 'Fläskkarré med rotfrukter',
    description: 'Karré och rotfrukter på samma plåt.',
    servings: 2, prepMinutes: 15, cookMinutes: 40, tags: ['middag', 'lunch', 'fläsk', 'ugn'], cuisine: null, rating: null,
    rows: [
      ['flaskkarre', 300, 'g'], ['palsternacka', 2, 'st'], ['morot', 2, 'st'], ['rodbeta', 2, 'st'], ['gul-lok', 1, 'st'],
      ['rapsolja', 1, 'msk'], ['timjan-torkad', 1, 'tsk'], ['salt', 1, 'tsk'], ['svartpeppar', 1, 'krm'],
      ['potatis', 300, 'g', S],
    ],
    steps: [
      'Sätt ugnen på 200° varmluft (225° över-/undervärme).',
      'Skär rotfrukterna och potatisen i bitar, vänd dem i olja, timjan och salt på en plåt.',
      'Lägg karrén i mitten och rosta allt cirka 35 minuter.',
    ],
    plate: ['#d99478', '#e2a93b', '#8b2f4a'],
  },
]

/** A plate seen from above, the food as three soft shapes in the dish's colours. */
function recipePicture(spec: RecipeSpec): string {
  const [base, a, b] = spec.plate
  writeFileSync(
    join(PICTURES, 'recept', `${spec.id}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#e6efe2"/>` +
      `<circle cx="200" cy="150" r="118" fill="#fffdf7"/><circle cx="200" cy="150" r="96" fill="#f4ecd6"/>` +
      `<ellipse cx="185" cy="160" rx="72" ry="58" fill="${base}"/><ellipse cx="225" cy="135" rx="44" ry="36" fill="${a}"/>` +
      `<circle cx="170" cy="120" r="18" fill="${b}"/><circle cx="240" cy="180" r="12" fill="${b}"/></svg>\n`,
  )
  return `recept/${spec.id}.svg`
}

function buildRecipe(spec: RecipeSpec, pantry: PantryIngredient[]): Recipe {
  const ingredients: Ingredient[] = spec.rows.map(([id, quantity, unit, section, beefPercent]) => {
    const entry = pantry.find((p) => p.id === id)
    if (!entry) throw new Error(`${spec.id}: ingen ingrediens ${id}`)
    const { grams, note } = resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry))
    const row: Ingredient = {
      name: entry.name,
      quantity,
      unit,
      grams,
      conversionNote: note,
      fdcId: entry.fdcId,
      fdcDataType: entry.fdcDataType,
      fdcDescription: entry.fdcDescription,
      per100g: entry.per100g,
      computed: scaleToGrams(entry.per100g, grams),
      optional: false,
      alternatives: [],
      ...(section ? { section } : {}),
    }
    if (beefPercent === undefined) return row
    const beef = pantry.find((p) => p.id === entry.blend!.beef)!
    const pork = pantry.find((p) => p.id === entry.blend!.pork)!
    return withBeefPercent(row, beefPercent, { beef, pork })
  })
  return RecipeSchema.parse({
    schemaVersion: 1,
    id: spec.id,
    title: spec.title,
    description: spec.description,
    servings: spec.servings,
    prepMinutes: spec.prepMinutes,
    cookMinutes: spec.cookMinutes,
    tags: spec.tags,
    cuisine: spec.cuisine,
    image: { file: recipePicture(spec), source: 'user', alt: spec.title },
    ingredients,
    steps: spec.steps,
    notes: spec.notes ?? '',
    nutrition: deriveNutrition(ingredients, spec.servings),
    meta: { createdAt: DAY, updatedAt: DAY, verified: false, rating: spec.rating, source: 'demo' },
  })
}

// --- shelves, varor, frukost --------------------------------------------------

/** A carton with the product's name, for made-up shelf products. */
function packshot(id: string, name: string, color: string): string {
  writeFileSync(
    join(PICTURES, 'hylla', `${id}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fff"/>` +
      `<rect x="26" y="14" width="48" height="72" rx="6" fill="${color}"/><rect x="31" y="40" width="38" height="22" rx="3" fill="#fffdf7"/>` +
      `<text x="50" y="55" text-anchor="middle" font-family="sans-serif" font-size="8" font-weight="700" fill="#1f2a26">${name}</text></svg>\n`,
  )
  return `hylla/${id}.svg`
}

const n = (kcal: number, protein: number, carbs: number, fat: number): Nutrients => ({
  kcal, protein, carbs, fat, fiber: null, sugar: null, satFat: null, sodium: null,
})

let shelfCount = 0
function shelf(
  id: string,
  name: string,
  ingredient: CatalogShelf['ingredient'],
  appliesTo: string[],
  products: { name: string; size: string; per100g: Nutrients; labels: Record<string, string | number | boolean>; color: string }[],
): CatalogShelf {
  return CatalogShelfSchema.parse({
    schemaVersion: 1,
    id,
    name,
    definition: { include: [`Exempelprodukter för demon: ${name.toLowerCase()}.`], exclude: [] },
    queries: [name.toLowerCase()],
    products: products.map((p, i) => {
      // Made-up product numbers, far from any real one; numeric, as the app expects of a code.
      shelfCount += 1
      return {
        code: `${90000000 + shelfCount}_ST`,
        name: p.name,
        brand: 'Exempel',
        size: p.size,
        per100g: p.per100g,
        labels: p.labels,
        image: packshot(`${id}-${i}`, p.name.split(' ')[0]!, p.color),
        fetchedAt: DAY,
      }
    }),
    ingredient,
    appliesTo,
  })
}

const SHELVES: CatalogShelf[] = [
  shelf('yoghurt', 'Yoghurt', { category: 'mejeri', units: ['dl'], defaultQuantity: 2, density: 1.03 }, ['yoghurt'], [
    { name: 'Yoghurt Naturell 3%', size: '1000g', per100g: n(60, 3.6, 4.4, 3), labels: { smak: 'naturell', fett: 3 }, color: '#dfe8ef' },
    { name: 'Grekisk Yoghurt 10%', size: '1000g', per100g: n(122, 4, 4, 10), labels: { smak: 'naturell', stil: 'grekisk', fett: 10 }, color: '#d7e2ec' },
    { name: 'Vaniljyoghurt 2%', size: '1000g', per100g: n(85, 3.4, 12, 2), labels: { smak: 'vanilj', fett: 2 }, color: '#f2e2b1' },
    { name: 'Skogsbärsyoghurt 2%', size: '1000g', per100g: n(83, 3.3, 11.5, 2), labels: { smak: 'skogsbär', fett: 2 }, color: '#d8b3c4' },
    { name: 'Laktosfri Yoghurt 1,5%', size: '1000g', per100g: n(47, 3.6, 3.5, 1.5), labels: { smak: 'naturell', fett: 1.5, laktosfri: true }, color: '#cfe3d4' },
  ]),
  shelf('pasta', 'Pasta, torkad', { category: 'spannmål', units: ['g'], defaultQuantity: 80 }, ['pasta'], [
    { name: 'Spaghetti', size: '1000g', per100g: n(358, 12, 71, 1.5), labels: { form: 'spaghetti' }, color: '#e9c46a' },
    { name: 'Penne', size: '1000g', per100g: n(358, 12, 71, 1.5), labels: { form: 'penne' }, color: '#e9b44a' },
    { name: 'Fullkornsfusilli', size: '500g', per100g: n(345, 13, 64, 2.5), labels: { form: 'fusilli', fullkorn: true }, color: '#b98a4a' },
  ]),
  shelf('ris', 'Ris', { category: 'spannmål', units: ['dl', 'g'], defaultQuantity: 1, density: 0.85 }, ['ris'], [
    { name: 'Jasminris', size: '1000g', per100g: n(355, 7, 79, 0.6), labels: { sort: 'jasmin' }, color: '#eef1e6' },
    { name: 'Basmatiris', size: '1000g', per100g: n(352, 8, 78, 0.8), labels: { sort: 'basmati' }, color: '#e7ecdc' },
  ]),
  shelf('potatis', 'Potatis', { category: 'grönsaker', units: ['g'], defaultQuantity: 300 }, ['potatis'], []),
  shelf('matbrod', 'Matbröd', { category: 'spannmål', units: ['st'], defaultQuantity: 2 }, ['tortilla'], [
    { name: 'Tortilla Original 8p', size: '320g', per100g: n(300, 8.5, 50, 6.5), labels: { sort: 'tortilla' }, color: '#efd8a8' },
    { name: 'Naan Garlic 2p', size: '260g', per100g: n(285, 8, 48, 6), labels: { sort: 'naan' }, color: '#e8c48a' },
  ]),
]

const GOODS = GoodsSchema.parse({
  schemaVersion: 1,
  goods: ['Tandkräm', 'Toalettpapper', 'Diskmedel', 'Soppåsar', 'Hushållspapper', 'Tvål'].map((name, i) => ({
    id: name.toLowerCase().replace(/å/g, 'a').replace(/ä/g, 'a').replace(/ö/g, 'o'),
    name,
    aisle: 'resten',
    image: packshot(`vara-${i}`, name, '#cfd9e6'),
  })),
}).goods

const item = (pantryId: string, quantity: number, unit: string, note = '') => ({ pantryId, quantity, unit, note })

const FRUKOST = BreakfastConfigSchema.parse({
  schemaVersion: 1,
  smorgas: {
    spread: item('smor', 5, 'g'),
    breads: [item('brod', 1, 'skiva'), item('knackebrod', 1, 'st')],
    toppings: [item('hardost', 15, 'g', 'två tunna skivor'), item('skinka', 15, 'g'), item('gurka', 20, 'g'), item('tomat', 30, 'g')],
  },
  grot: {
    grains: [{ ...item('havregryn', 1, 'dl'), water: { quantity: 2.5, unit: 'dl' }, cookNote: 'Koka upp och sjud ett par minuter under omrörning.' }],
    water: 'vatten',
    salt: item('salt', 0.5, 'krm'),
    toppings: [item('mjolk', 1, 'dl'), item('kanel', 0.5, 'tsk'), item('lingonsylt', 1, 'msk'), item('banan', 0.5, 'st')],
    presets: [{ name: 'Klassisk', toppings: ['mjolk', 'kanel'] }, { name: 'Lingon', toppings: ['mjolk', 'lingonsylt'] }],
  },
  overnightOats: {
    base: [item('havregryn', 1, 'dl')],
    liquids: [item('mjolk', 1, 'dl'), item('yoghurt', 1, 'dl')],
    mixins: [item('honung', 1, 'tsk'), item('chiafron', 1, 'msk')],
    toppings: [item('blabar', 0.5, 'dl'), item('banan', 0.5, 'st')],
    presets: [{ name: 'Blåbär', liquid: 'mjolk', mixins: ['honung'], toppings: ['blabar'] }],
  },
  chiapudding: {
    base: [item('chiafron', 2, 'msk')],
    liquids: [item('mjolk', 2, 'dl')],
    mixins: [item('honung', 1, 'tsk')],
    toppings: [item('blabar', 0.5, 'dl')],
  },
  filYoghurt: {
    liquids: [item('filmjolk', 2, 'dl'), item('yoghurt', 2, 'dl')],
    toppings: [item('blabar', 0.5, 'dl'), item('honung', 1, 'tsk'), item('havregryn', 0.5, 'dl')],
    shelves: { liquids: [{ shelf: 'yoghurt', quantity: 2, unit: 'dl' }] },
  },
  smoothie: {
    liquids: [item('mjolk', 2, 'dl'), item('yoghurt', 1, 'dl')],
    mixins: [item('banan', 1, 'st'), item('blabar', 1, 'dl')],
    toppings: [],
  },
  agg: {
    egg: item('agg', 1, 'st'),
    boiled: { toppings: [item('hardost', 10, 'g')] },
    fried: { fat: item('smor', 5, 'g'), milk: item('mjolk', 0.25, 'dl'), fillings: [item('skinka', 20, 'g'), item('spenat', 20, 'g')] },
  },
})

/** What "Hitta recept" finds in the demo: a few made-up ReceptAPI answers. */
const FOUND = [
  { slug: 'demo-pytt-i-panna', title: 'Pytt i panna', description: 'Tärnad potatis, lök och kött stekt knaprigt, med stekt ägg.', servings: 4, total_minutes: 40, cuisine: 'Svenskt', tags: ['husman'], source: 'Exempelkokboken' },
  { slug: 'demo-linssoppa', title: 'Röd linssoppa', description: 'Len soppa på röda linser, morot och spiskummin.', servings: 4, total_minutes: 35, cuisine: 'Mellanöstern', tags: ['vegetariskt', 'soppa'], source: 'Exempelkokboken' },
  { slug: 'demo-kycklingwok', title: 'Kycklingwok med nudlar', description: 'Snabb wok med kyckling, broccoli och soja.', servings: 2, total_minutes: 20, cuisine: 'Asiatiskt', tags: ['kyckling', 'asiatiskt'], source: 'Exempelkokboken' },
  { slug: 'demo-kottbullar', title: 'Köttbullar med potatismos', description: 'Små köttbullar, gräddsås och lingon.', servings: 4, total_minutes: 50, cuisine: 'Svenskt', tags: ['husman', 'köttfärs'], source: 'Exempelkokboken' },
  { slug: 'demo-fiskgratang', title: 'Fiskgratäng med räkor', description: 'Vit fisk i ugn med dill, räkor och potatismos.', servings: 4, total_minutes: 45, cuisine: 'Svenskt', tags: ['fisk', 'ugn'], source: 'Exempelkokboken' },
  { slug: 'demo-chili', title: 'Chili con carne', description: 'Färs, bönor och tomat, kryddigt och mustigt.', servings: 4, total_minutes: 60, cuisine: 'Tex-mex', tags: ['köttfärs', 'tex-mex'], source: 'Exempelkokboken' },
].map((r) => ({
  ...r,
  difficulty: 'Lätt',
  category: 'Middag',
  ingredients: [{ raw_text: 'Ingredienserna visas i den riktiga appen, från ReceptAPI.', group: null }],
  steps: [{ text: 'I den riktiga appen hämtas hela receptet. Här är det påhittat.' }],
}))

// --- write ------------------------------------------------------------------

const pantry = await buildPantry()
const recipes = RECIPES.map((r) => buildRecipe(r, pantry))
const fixtures = {
  note: 'Påhittad demodata (scripts/demo-data.ts). Siffror från Livsmedelsverket och USDA, recept och produkter påhittade.',
  profile: { schemaVersion: 1, sex: 'man', heightCm: 178, birthYear: 1985, activityFactor: 1.3, deficitKcal: 500 },
  ingredients: pantry,
  recipes,
  shelves: SHELVES,
  goods: GOODS,
  frukost: FRUKOST,
  found: FOUND,
}
writeFileSync(join(OUT, 'fixtures.json'), `${JSON.stringify(fixtures, null, 1)}\n`)
for (const r of recipes) console.log(`${r.title}: ${Math.round(r.nutrition.perServing.kcal)} kcal per portion`)
console.log(`${pantry.length} ingredienser, ${SHELVES.length} hyllor, ${GOODS.length} varor → demo/fixtures.json`)
