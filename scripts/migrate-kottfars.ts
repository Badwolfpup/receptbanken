/**
 * One-off (2026-11-01): Köttfärs as a blend of nötfärs and fläskfärs.
 *
 *   npx tsx scripts/migrate-kottfars.ts [--dry-run]
 *
 * Saves the blend entry `kottfars` (src/blend.ts), names the two parts plainly
 * (`flaskfars`, saved from the köttfärs shelf as flaskfars-20-sverige), and moves
 * every recipe row of Garant blandfärs to Köttfärs at 50 % nöt and of Garant
 * nötfärs to 100 % — the user's wish: open on what the recipe had. The grams stay;
 * blandfärs rows fall from 250 to 215 kcal/100 g (the blend of Garant's own nötfärs
 * 12 % and fläskfärs 20 %), nötfärs rows keep 190. Drafts are synced from the result.
 */
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { deriveNutrition, RecipeSchema, type Ingredient, type PantryIngredient } from '../src/schema.ts'
import { withProduct } from '../src/katalog.ts'
import { blendNutrients, blendParts, withBeefPercent } from '../src/blend.ts'
import { formatKcal } from '../src/format.ts'
import { loadPantry, pantryPath, savePantryEntry } from './lib/pantry.ts'
import { RECIPES_DIR } from './lib/paths.ts'
import { syncDraftFromRecipe } from './lib/draft-sync.ts'

const dryRun = process.argv.includes('--dry-run')
const today = new Date().toISOString().slice(0, 10)

// --- the two parts, named plainly -------------------------------------------
const saved = loadPantry()
const byId = (id: string) => saved.find((p) => p.id === id)

let pork = byId('flaskfars')
const promoted = byId('flaskfars-20-sverige')
if (!pork && promoted) {
  pork = { ...promoted, id: 'flaskfars', name: 'Fläskfärs 20%', aliases: ['fläskfärs'] }
  if (!dryRun) {
    savePantryEntry(pork)
    unlinkSync(pantryPath('flaskfars-20-sverige'))
  }
}
if (!pork) throw new Error('Fläskfärs saknas: spara Garant Fläskfärs 20 % (101106241) från hyllan köttfärs först.')

const beef = byId('notfars')
if (!beef) throw new Error('notfars saknas')
// The entry was named for 10 % but has always been Garant's 12 % product, and priced as it.
const beefNamed: PantryIngredient = { ...beef, name: 'Nötfärs 12%', aliases: ['nötfärs'] }
if (!dryRun) savePantryEntry(beefNamed)

const mince = byId('blandfars')!
if (!dryRun) savePantryEntry({ ...mince, aliases: ['blandfärs 50/50'] })

// --- the blend entry --------------------------------------------------------
const kottfars: PantryIngredient = {
  schemaVersion: 1,
  id: 'kottfars',
  name: 'Köttfärs',
  aliases: ['blandfärs', 'färs', 'nötfärs', 'fläskfärs'],
  category: 'kött',
  fdcId: 1,
  fdcDataType: 'Blandning',
  fdcDescription: 'Blandning av Garant Nötfärs 12 % och Garant Fläskfärs 20 %, i valfri andel',
  per100g: blendNutrients(beefNamed.per100g, pork.per100g, 50),
  portions: [],
  units: ['g'],
  defaultQuantity: 500,
  pieceGrams: null,
  pieceGramsNote: '',
  density: null,
  densityNote: '',
  image: mince.image ? { ...mince.image, alt: 'Köttfärs' } : null,
  notes:
    'Ingen produkt utan en blandning (2026-11-01, användaren): nötfärs och fläskfärs i den andel affären har, ' +
    'från 100 % nöt till 100 % fläsk — receptraden har ett reglage. Siffrorna är Garants Nötfärs 12 % och ' +
    'Fläskfärs 20 %; en annan fetthalt skiljer lite, vilket användaren sa inte spelar någon roll. Sparade ' +
    'värden här är 50/50. Ersätter blandfärs (Garant 20 %, 250 kcal/100 g) som standardfärs.',
  blend: { beef: 'notfars', pork: 'flaskfars' },
  resolvedAt: today,
} as PantryIngredient
if (!dryRun) savePantryEntry(kottfars)

const parts = blendParts(kottfars, [beefNamed, pork])!
console.log(`kottfars: ${formatKcal(kottfars.per100g.kcal)} kcal/100 g vid 50/50`)

// --- recipes ----------------------------------------------------------------
const share = (row: Ingredient): number | null =>
  row.fdcDataType !== 'Willys' ? null : row.fdcId === mince.fdcId ? 50 : row.fdcId === beef.fdcId ? 100 : null

for (const file of readdirSync(RECIPES_DIR).filter((f) => f.endsWith('.json'))) {
  const path = join(RECIPES_DIR, file)
  const recipe = RecipeSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
  if (!recipe.ingredients.some((r) => share(r) !== null)) continue
  const ingredients = recipe.ingredients.map((row) => {
    const percent = share(row)
    if (percent === null) return row
    const moved = withProduct(row, kottfars)
    if (!moved) throw new Error(`${recipe.id}: ${row.name} går inte att räkna som köttfärs`)
    return withBeefPercent({ ...moved, conversionNote: row.conversionNote }, percent, parts)
  })
  const nutrition = deriveNutrition(ingredients, recipe.servings)
  const before = recipe.nutrition.perServing.kcal
  const after = nutrition.perServing.kcal
  const changed = Math.round(before) !== Math.round(after)
  console.log(`${recipe.id}: ${formatKcal(before)} → ${formatKcal(after)} kcal per portion`)
  const next = RecipeSchema.parse({
    ...recipe,
    ingredients,
    nutrition,
    meta: { ...recipe.meta, ...(changed ? { verified: false } : {}) },
  })
  if (dryRun) continue
  writeFileSync(path, JSON.stringify(next, null, 2) + '\n')
  syncDraftFromRecipe(next)
}
