/**
 * The local write API, mounted into Vite's dev and preview servers.
 *
 * This exists so the browser can edit recipe files, which a page loaded from disk
 * cannot do. It binds to localhost, has no auth, and is not meant to be exposed —
 * it is the smallest thing that turns a read-only page into an editable one.
 *
 * Writes go through the same Zod schema and the same total-recomputation as
 * scripts/add-recipe.ts, so the UI cannot produce a file the CLI would reject.
 *
 *   GET    /api/recipes            list, alphabetical by title
 *   GET    /api/recipes/:id        one recipe
 *   PUT    /api/recipes/:id        replace; totals are re-derived, not trusted
 *   DELETE /api/recipes/:id        remove the file and its image
 *   POST   /api/recipes/:id/image  replace the photo with a raw image body
 *   GET    /api/ingredients        the pantry, alphabetical
 *   GET    /api/mobil/paket        recipes, ingredients, plan and a photo list with versions, for the phone app
 *   GET    /api/mobil/app          the latest phone APK's version.json (or null); GET /api/mobil/app.apk the file
 *   POST   /api/ingredients/:id/replace  {pantryId} or {shelf, code, pieceGrams?}: move every recipe
 *                                  row and frukost.json item from this ingredient to another product,
 *                                  same amount and unit; all-or-nothing
 *   POST   /api/ingredients/:id/vikt  {unit, grams, everywhere, except?}: what one of the unit weighs (the
 *                                  user's scale); with everywhere, every recipe row in that unit moves to it
 *   POST   /api/ingredients/from-catalog  {shelf, code, slot?}: save a shelf product as an
 *                                  ingredient (or return the one already saved for it) and
 *                                  optionally add it to a frukost builder slot
 *   GET    /api/receptapi/sok?q=   ReceptAPI search, 100 hits (1 of 50 daily requests; cached)
 *   GET    /api/receptapi/recept/:slug  one ReceptAPI recipe in full (1 request; cached)
 *   GET    /api/receptko           recipes picked in "Hitta recept", waiting for Claude
 *   POST   /api/receptko           queue {slug, title, source?, note?}; DELETE /api/receptko/:slug
 *   GET    /api/katalog            every shelf, lean (no ingredient lists or rejects)
 *   GET    /api/marinader          every marinade (data/marinader/), for the recipe page's Byt
 *   GET    /api/saser              every sauce (data/saser/), likewise
 *   GET    /api/katalog/:id        one curated Willys shelf (data/katalog/<id>.json)
 *   GET    /api/weight             profile + every weigh-in, ascending by date
 *   PUT    /api/weight             upsert one {date, kg}; same date overwrites
 *   DELETE /api/weight/:date       remove one weigh-in
 *   GET    /api/images/:file       serve a photo (optionally under one subdirectory)
 *   GET    /api/frukost            the breakfast builder options (data/frukost.json)
 *   PUT    /api/frukost            write it back (amounts changed in the Frukost tab, then "Spara")
 *   GET    /api/plan               the Veckan plan (dinners, and lunches with ?meals=1), ascending by date
 *   PUT    /api/plan               upsert one {date, meal?, recipeId, title}; same date and meal overwrites
 *   DELETE /api/plan/:date         clear one day's dinner; /api/plan/:date/lunch its lunch
 *   GET    /api/inkopslista        extra varor on the shopping list (shared with the phone)
 *   PUT    /api/inkopslista        add or replace one by id; DELETE /api/inkopslista/:id removes it
 *   POST   /api/mobilbilder/:name  save a phone-sized recipe PNG (fallback when the
 *                                  clipboard refuses); overwrites a file of the same name
 *
 * The phone app reads over the home network from a second listener on LAN_PORT, which
 * answers GET on LAN_ROUTES and two writes, the Veckan plan and the shopping list's extra
 * varor (LAN_WRITES, validated as from the web app) — nothing else is reachable from another device.
 */

import { readdirSync, readFileSync, writeFileSync, existsSync, renameSync, unlinkSync, mkdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Plugin, ViteDevServer, PreviewServer } from 'vite'
import {
  RECIPES_DIR,
  IMAGES_DIR,
  PROFILE_PATH,
  WEIGHT_PATH,
  PLAN_PATH,
  FRUKOST_PATH,
  RECEPTKO_PATH,
  APK_DIR,
  AISLES_PATH,
  CITYGROSS_AISLES_PATH,
  STORE_LOGOS,
  GOODS_PATH,
  EXTRAS_PATH,
  STORE_PATH,
  recipePath,
} from '../scripts/lib/paths.ts'
import { loadPantry, savePantryEntry } from '../scripts/lib/pantry.ts'
import { loadParts, savePart } from '../scripts/lib/parts.ts'
import { readWanted, writeWanted } from '../scripts/lib/wanted.ts'
import { syncDraftFromRecipe } from '../scripts/lib/draft-sync.ts'
import {
  SLOTS,
  addToSlot,
  loadShelf,
  loadShelves,
  promoteFromShelf,
  replaceInFrukost,
  saveFrukost,
  shelfPath,
  slotLink,
} from '../scripts/lib/katalog.ts'
import { withProduct } from '../src/katalog.ts'
import { noteWanted } from '../src/wanted.ts'
import { normalizeUnit, overridesFor, resolveGrams, MASS_TO_GRAMS } from '../src/units.ts'
import { getRecipe as getRapiRecipe, requestsLeft, searchPage } from '../scripts/lib/receptapi.ts'
import { z } from 'zod'
import {
  RecipeSchema,
  SlugSchema,
  scaleToGrams,
  ProfileSchema,
  WeightLogSchema,
  WeightEntrySchema,
  PlanSchema,
  PlanEntrySchema,
  comparePlanEntries,
  entryKey,
  planKey,
  type Meal,
  AislesSchema,
  GoodsSchema,
  StoreAssortmentSchema,
  ShoppingExtraSchema,
  ShoppingExtrasSchema,
  type ShoppingExtra,
  BreakfastConfigSchema,
  RecipeQueueSchema,
  RecipeQueueItemSchema,
  type RecipeQueue,
  deriveNutrition,
  type Recipe,
  type WeightLog,
  type Plan,
  type PantryIngredient,
} from '../src/schema.ts'

type Req = IncomingMessage
type Res = ServerResponse

const MAX_IMAGE_BYTES = 10 * 1024 * 1024

const IMAGE_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
}

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
}

// ---------------------------------------------------------------------------

const sendJson = (res: Res, status: number, body: unknown): void => {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  // These files change underneath the browser constantly; never let one be cached.
  res.setHeader('Cache-Control', 'no-store')
  res.end(payload)
}

const fail = (res: Res, status: number, message: string): void =>
  sendJson(res, status, { error: message })

async function readBody(req: Req, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    total += (chunk as Buffer).length
    if (total > limit) throw new Error(`Request body exceeds ${Math.round(limit / 1024 / 1024)} MB`)
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks)
}

/**
 * Write via a temporary file and rename. A recipe bank is the user's own data and
 * a half-written JSON file after a crash would be worse than a failed save.
 */
function writeAtomic(path: string, contents: string | Buffer): void {
  const temp = `${path}.tmp`
  writeFileSync(temp, contents)
  renameSync(temp, path)
}

function readRecipe(id: string): Recipe | null {
  const path = recipePath(id)
  if (!existsSync(path)) return null
  return RecipeSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}

const today = (): string => new Date().toISOString().slice(0, 10)

/** Reject anything that isn't a plain slug before it reaches the filesystem. */
function safeId(raw: string): string | null {
  const decoded = decodeURIComponent(raw)
  return SlugSchema.safeParse(decoded).success ? decoded : null
}

// ---------------------------------------------------------------------------
// Weight log
// ---------------------------------------------------------------------------

function readWeightLog(): WeightLog {
  if (!existsSync(WEIGHT_PATH)) return { schemaVersion: 1, entries: [] }
  return WeightLogSchema.parse(JSON.parse(readFileSync(WEIGHT_PATH, 'utf8')))
}

function sendWeight(res: Res): void {
  const profile = ProfileSchema.parse(JSON.parse(readFileSync(PROFILE_PATH, 'utf8')))
  sendJson(res, 200, { profile, log: readWeightLog() })
}

async function putWeight(req: Req, res: Res): Promise<void> {
  const body = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8'))
  const parsed = WeightEntrySchema.safeParse(body)
  if (!parsed.success) {
    return sendJson(res, 400, {
      error: 'Weight entry failed validation',
      issues: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    })
  }

  const log = readWeightLog()
  const entries = log.entries.filter((e) => e.date !== parsed.data.date)
  entries.push(parsed.data)
  entries.sort((a, b) => a.date.localeCompare(b.date))

  const next: WeightLog = { ...log, entries }
  writeAtomic(WEIGHT_PATH, `${JSON.stringify(next, null, 2)}
`)
  sendJson(res, 200, { log: next })
}

function deleteWeight(res: Res, date: string): void {
  const log = readWeightLog()
  if (!log.entries.some((e) => e.date === date)) return fail(res, 404, `No weigh-in on ${date}`)
  const next: WeightLog = { ...log, entries: log.entries.filter((e) => e.date !== date) }
  writeAtomic(WEIGHT_PATH, `${JSON.stringify(next, null, 2)}
`)
  sendJson(res, 200, { log: next })
}

// ---------------------------------------------------------------------------
// The Veckan plan: dinners, and lunches (2026-12-05)
// ---------------------------------------------------------------------------

function readPlan(): Plan {
  if (!existsSync(PLAN_PATH)) return { schemaVersion: 1, entries: [] }
  return PlanSchema.parse(JSON.parse(readFileSync(PLAN_PATH, 'utf8')))
}

const writePlan = (plan: Plan): void => writeAtomic(PLAN_PATH, `${JSON.stringify(plan, null, 2)}\n`)

/**
 * The plan as this client may see it. Lunches go only to a client that asks with ?meals=1
 * (the web app, and the phone app from 2026-12-05): an older phone app keys its plan by date
 * alone, so it would take a lunch for that day's dinner and could write over the dinner.
 */
const planFor = (req: Req, plan: Plan): Plan =>
  new URL(req.url ?? '/', 'http://localhost').searchParams.get('meals') === '1'
    ? plan
    : { ...plan, entries: plan.entries.filter((e) => !e.meal) }

async function putPlan(req: Req, res: Res): Promise<void> {
  const body = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8'))
  const parsed = PlanEntrySchema.safeParse(body)
  if (!parsed.success) {
    return sendJson(res, 400, {
      error: 'Plan entry failed validation',
      issues: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    })
  }
  const plan = readPlan()
  const key = entryKey(parsed.data)
  const entries = plan.entries.filter((e) => entryKey(e) !== key)
  entries.push(parsed.data)
  entries.sort(comparePlanEntries)
  const next: Plan = { ...plan, entries }
  writePlan(next)
  sendJson(res, 200, { plan: planFor(req, next) })
}

/** Clear one meal of a day; the other stays. */
function deletePlan(req: Req, res: Res, date: string, meal: Meal): void {
  const plan = readPlan()
  const key = planKey(date, meal)
  const next: Plan = { ...plan, entries: plan.entries.filter((e) => entryKey(e) !== key) }
  writePlan(next)
  sendJson(res, 200, { plan: planFor(req, next) })
}

// ---------------------------------------------------------------------------
// Extra varor on the shopping list, shared with the phone
// ---------------------------------------------------------------------------

function readExtras(): ShoppingExtra[] {
  if (!existsSync(EXTRAS_PATH)) return []
  return ShoppingExtrasSchema.parse(JSON.parse(readFileSync(EXTRAS_PATH, 'utf8'))).items
}

const writeExtras = (items: readonly ShoppingExtra[]): void =>
  writeAtomic(EXTRAS_PATH, `${JSON.stringify({ schemaVersion: 1, items }, null, 2)}\n`)

/** Add an extra, or replace the one with the same id (its amount changed). */
async function putExtra(req: Req, res: Res): Promise<void> {
  const parsed = ShoppingExtraSchema.safeParse(JSON.parse((await readBody(req, 16 * 1024)).toString('utf8')))
  if (!parsed.success) {
    return sendJson(res, 400, {
      error: 'Extra vara failed validation',
      issues: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    })
  }
  const items = readExtras()
  const next = items.some((x) => x.id === parsed.data.id)
    ? items.map((x) => (x.id === parsed.data.id ? parsed.data : x))
    : [...items, parsed.data]
  writeExtras(next)
  // Typed in by hand: kept as a wanted vara. The list itself is saved whatever happens here.
  try {
    const wanted = noteWanted(readWanted(), parsed.data, new Date().toLocaleDateString('sv-SE'))
    if (wanted) writeWanted(wanted)
  } catch (e) {
    console.error('Önskade varor kunde inte sparas:', e)
  }
  sendJson(res, 200, { extras: next })
}

function deleteExtra(res: Res, id: string): void {
  const next = readExtras().filter((x) => x.id !== id)
  writeExtras(next)
  sendJson(res, 200, { extras: next })
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

function listRecipes(res: Res): void {
  sendJson(res, 200, readRecipes())
}

function readRecipes(): { recipes: Recipe[]; invalid: { file: string; error: string }[] } {
  if (!existsSync(RECIPES_DIR)) return { recipes: [], invalid: [] }

  const recipes: Recipe[] = []
  const invalid: { file: string; error: string }[] = []

  for (const file of readdirSync(RECIPES_DIR).filter((f) => f.endsWith('.json'))) {
    try {
      const parsed = RecipeSchema.safeParse(JSON.parse(readFileSync(join(RECIPES_DIR, file), 'utf8')))
      if (parsed.success) recipes.push(parsed.data)
      else {
        const first = parsed.error.issues[0]
        invalid.push({ file, error: `${first?.path.join('.') || '(root)'}: ${first?.message ?? 'invalid'}` })
      }
    } catch (error) {
      invalid.push({ file, error: (error as Error).message })
    }
  }

  recipes.sort((a, b) => a.title.localeCompare(b.title))
  return { recipes, invalid }
}

/** What the user's Willys does not sell (scripts/butik.ts); null before the first check. */
const readStore = () =>
  existsSync(STORE_PATH) ? StoreAssortmentSchema.parse(JSON.parse(readFileSync(STORE_PATH, 'utf8'))) : null

/**
 * Every shelf without the ingredient lists and the rejects, which neither the
 * recipe page's "Byt produkt" nor the phone shows; a product the user's Willys does
 * not sell carries the store's name in `elsewhere`, so every picker can hide it.
 */
const leanShelves = () => {
  const store = readStore()
  const missing = new Set(store?.notCarried.map((p) => p.code.replace(/_[A-Z]+$/, '')))
  return loadShelves().map((s) => ({
    ...s,
    rejected: [],
    undecided: [],
    products: s.products.map(({ ingredients: _, ...p }) =>
      store && missing.has(p.code.replace(/_[A-Z]+$/, '')) ? { ...p, elsewhere: store.storeName } : p,
    ),
  }))
}

/**
 * Everything the phone app keeps (docs/mobilapp-plan.html, steg 1): recipes, saved
 * ingredients and the plan, plus every photo they name with its size and mtime, so
 * the phone fetches only the photos that are new or changed. The shelves come lean, with
 * their packshots, so a shelf product can be put on the shopping list as is; so do the
 * varor without a brand (data/varor.json).
 */
const readGoods = () =>
  existsSync(GOODS_PATH) ? GoodsSchema.parse(JSON.parse(readFileSync(GOODS_PATH, 'utf8'))).goods : []

const readAisles = (path: string) => (existsSync(path) ? AislesSchema.parse(JSON.parse(readFileSync(path, 'utf8'))) : null)

/** Saved Willys ingredients the user's Willys does not sell (data/butik.json): the phone marks them Citygross. */
function notAtWillys(ingredients: readonly PantryIngredient[]): string[] {
  const missing = new Set(readStore()?.notCarried.map((p) => p.code.replace(/_[A-Z]+$/, '')))
  return ingredients.filter((i) => i.fdcDataType === 'Willys' && missing.has(String(i.fdcId))).map((i) => i.id)
}

/** Also what `npm run dela` builds into the shared app (scripts/dela.ts), with no plan and no extras. */
export function mobilePackage(plan: Plan, extras: ShoppingExtra[]) {
  const { recipes } = readRecipes()
  const ingredients = loadPantry()
  const shelves = leanShelves()
  const goods = readGoods()
  const files = new Set<string>()
  for (const item of [...recipes, ...ingredients]) if (item.image) files.add(item.image.file)
  for (const shelf of shelves) for (const p of shelf.products) if (p.image) files.add(p.image)
  for (const item of goods) if (item.image) files.add(item.image)
  for (const logo of STORE_LOGOS) files.add(logo)
  const images = [...files].sort().flatMap((file) => {
    const path = join(IMAGES_DIR, file)
    if (!existsSync(path)) return []
    const stat = statSync(path)
    return [{ file, version: `${stat.size}-${Math.round(stat.mtimeMs)}` }]
  })
  return {
    createdAt: new Date().toISOString(),
    recipes,
    ingredients,
    shelves,
    goods,
    extras,
    aisles: readAisles(AISLES_PATH),
    citygrossAisles: readAisles(CITYGROSS_AISLES_PATH),
    notAtWillys: notAtWillys(ingredients),
    plan,
    images,
  }
}

function sendMobilePackage(req: Req, res: Res): void {
  sendJson(res, 200, mobilePackage(planFor(req, readPlan()), readExtras()))
}

async function putRecipe(req: Req, res: Res, id: string): Promise<void> {
  const body = JSON.parse((await readBody(req, 2 * 1024 * 1024)).toString('utf8'))
  const result = storeRecipe(body, id)
  if ('issues' in result) return sendJson(res, 400, { error: 'Recipe failed validation', issues: result.issues })
  sendJson(res, 200, { recipe: result.recipe })
}

/**
 * The one write path for a recipe, from the UI or from a product replaced in
 * every recipe: totals re-derived, validated, written atomically, draft kept
 * in step.
 */
function storeRecipe(body: Recipe, id: string): { recipe: Recipe } | { issues: string[] } {
  const existing = readRecipe(id)

  const parsed = RecipeSchema.safeParse({
    ...body,
    id,
    // Totals are always re-derived from the ingredient list. A client that sends
    // stale or hand-edited totals gets them corrected rather than persisted.
    nutrition: deriveNutrition(body.ingredients ?? [], body.servings ?? 1),
    meta: {
      ...body.meta,
      createdAt: existing?.meta.createdAt ?? body.meta?.createdAt ?? today(),
      updatedAt: today(),
    },
  })

  if (!parsed.success) {
    return { issues: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) }
  }

  writeAtomic(recipePath(id), `${JSON.stringify(parsed.data, null, 2)}\n`)
  // Keep the draft regenerable: without this, the next add-recipe.ts run would
  // quietly roll a UI edit back to whatever the draft last said.
  syncDraftFromRecipe(parsed.data)
  return { recipe: parsed.data }
}

// ---------------------------------------------------------------------------
// Hitta recept: ReceptAPI search, one recipe, and the queue for Claude
// ---------------------------------------------------------------------------

/** 100 hits per request — filtering them afterwards is free; `offset` fetches the next hundred. */
async function findRecipes(res: Res, query: string, offset: number): Promise<void> {
  if (query.trim().length < 2) return fail(res, 400, 'Skriv minst två bokstäver')
  const { hits, total } = await searchPage(query.trim(), 100, offset)
  sendJson(res, 200, { hits, total, left: requestsLeft() })
}

function readQueue(): RecipeQueue {
  if (!existsSync(RECEPTKO_PATH)) return { schemaVersion: 1, items: [] }
  return RecipeQueueSchema.parse(JSON.parse(readFileSync(RECEPTKO_PATH, 'utf8')))
}

function writeQueue(queue: RecipeQueue): void {
  writeAtomic(RECEPTKO_PATH, `${JSON.stringify(RecipeQueueSchema.parse(queue), null, 2)}\n`)
}

async function addToQueue(req: Req, res: Res): Promise<void> {
  const body = JSON.parse((await readBody(req, 16 * 1024)).toString('utf8'))
  const parsed = RecipeQueueItemSchema.safeParse({ ...body, addedAt: today() })
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message ?? 'Bad request')
  const queue = readQueue()
  if (!queue.items.some((i) => i.slug === parsed.data.slug)) queue.items.push(parsed.data)
  writeQueue(queue)
  sendJson(res, 200, { queue })
}

// ---------------------------------------------------------------------------
// Replace a product everywhere
// ---------------------------------------------------------------------------

const ReplaceSchema = z.union([
  z.object({ pantryId: SlugSchema }),
  z.object({
    shelf: SlugSchema,
    code: z.string().regex(/^\d+(_[A-Z]+)?$/),
    pieceGrams: z.number().positive().max(2000).optional(),
  }),
])

/**
 * "Byt produkt" from the Ingredienser tab: every recipe row priced from one
 * saved ingredient moves to another product, at the same amount and unit, and
 * frukost.json follows. Every row is priced before anything is written, so a
 * product that cannot be counted in some recipe's unit changes nothing.
 */
async function replaceEverywhere(req: Req, res: Res, id: string): Promise<void> {
  const parsed = ReplaceSchema.safeParse(JSON.parse((await readBody(req, 64 * 1024)).toString('utf8')))
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message ?? 'Bad request')
  const pantry = loadPantry()
  const old = pantry.find((e) => e.id === id)
  if (!old) return fail(res, 404, `Ingen ingrediens "${id}"`)
  const choice = parsed.data
  const target =
    'pantryId' in choice
      ? pantry.find((e) => e.id === choice.pantryId)
      : promoteFromShelf(choice.shelf, choice.code, { pieceGrams: choice.pieceGrams }).entry
  if (!target) return fail(res, 404, 'Ingen sådan ingrediens')
  if (target.id === old.id) return sendJson(res, 200, { ingredient: target, recipes: [], frukost: 0 })

  const uses = (row: { fdcDataType: string | null; fdcId: number | null }) =>
    row.fdcDataType === old.fdcDataType && row.fdcId === old.fdcId
  const planned: { recipe: Recipe; ingredients: Recipe['ingredients']; toppings: Recipe['toppings'] }[] = []
  for (const file of readdirSync(RECIPES_DIR).filter((f) => f.endsWith('.json'))) {
    const recipe = RecipeSchema.parse(JSON.parse(readFileSync(join(RECIPES_DIR, file), 'utf8')))
    // The "Tillbehör att välja" chips name the ingredient by id; they move with the rows.
    const offers = recipe.toppings.some((t) => t.pantryId === old.id)
    if (!recipe.ingredients.some(uses) && !offers) continue
    const ingredients = recipe.ingredients.map((row) => (uses(row) ? withProduct(row, target) : row))
    const bad = ingredients.findIndex((row) => row === null)
    if (bad >= 0) {
      const row = recipe.ingredients[bad]!
      return fail(res, 400, `${target.name} går inte att räkna i ${row.unit} (${recipe.title}) — inget ändrades.`)
    }
    const toppings = recipe.toppings.map((t) => (t.pantryId === old.id ? { ...t, pantryId: target.id } : t))
    for (const t of toppings) {
      if (t.pantryId !== target.id) continue
      try {
        resolveGrams(t.quantity, t.unit, target.name, target.portions, overridesFor(target))
      } catch {
        return fail(res, 400, `${target.name} går inte att räkna i ${t.unit} (tillbehör i ${recipe.title}) — inget ändrades.`)
      }
    }
    planned.push({ recipe, ingredients: ingredients as Recipe['ingredients'], toppings })
  }

  // The marinade and sauce files name ingredients by id too; recipes keep their own copy, moved above.
  const moved = <T extends { ingredients: { pantryId: string; quantity: number; unit: string }[] }>(list: T[]): T[] =>
    list
      .filter((m) => m.ingredients.some((row) => row.pantryId === old.id))
      .map((m) => ({ ...m, ingredients: m.ingredients.map((row) => (row.pantryId === old.id ? { ...row, pantryId: target.id } : row)) }))
  const marinades = moved(loadParts('marinade'))
  const sauces = moved(loadParts('sauce'))
  for (const m of [...marinades, ...sauces]) {
    for (const row of m.ingredients) {
      if (row.pantryId !== target.id) continue
      try {
        resolveGrams(row.quantity, row.unit, target.name, target.portions, overridesFor(target))
      } catch {
        return fail(res, 400, `${target.name} går inte att räkna i ${row.unit} (${m.name}) — inget ändrades.`)
      }
    }
  }

  const changed: { id: string; title: string; before: number; after: number }[] = []
  for (const { recipe, ingredients, toppings } of planned) {
    const result = storeRecipe(
      { ...recipe, ingredients, toppings, meta: { ...recipe.meta, verified: false, source: 'user-edited' } },
      recipe.id,
    )
    if ('issues' in result) return fail(res, 500, `${recipe.title}: ${result.issues[0]}`)
    changed.push({
      id: recipe.id,
      title: recipe.title,
      before: recipe.nutrition.perServing.kcal,
      after: result.recipe.nutrition.perServing.kcal,
    })
  }
  for (const m of marinades) savePart('marinade', m)
  for (const s of sauces) savePart('sauce', s)
  const frukost = replaceInFrukost(old.id, target)
  sendJson(res, 200, { ingredient: target, recipes: changed, frukost })
}

const UnitGramsSchema = z.object({
  unit: z.string().min(1),
  grams: z.number().positive().max(5000),
  /** Also move every recipe row of this ingredient in this unit to the new weight. */
  everywhere: z.boolean().default(false),
  /** The recipe the user is on: its rows wait for "Spara ändringar" there. */
  except: z.string().optional(),
})

/**
 * The user's weight for one of a unit ("1 dl gräddfil = 97 g", typed on the recipe page): saved
 * on the ingredient as `unitGrams`, so new rows use it. With `everywhere`, every saved recipe's
 * rows of it in that unit are re-weighed and their kcal follow; otherwise recipes keep their own
 * copy, as when any ingredient changes.
 */
async function setUnitGrams(req: Req, res: Res, id: string): Promise<void> {
  const parsed = UnitGramsSchema.safeParse(JSON.parse((await readBody(req, 16 * 1024)).toString('utf8')))
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message ?? 'Bad request')
  const { unit, grams, everywhere, except } = parsed.data
  if (MASS_TO_GRAMS[normalizeUnit(unit)] !== undefined) return fail(res, 400, `${unit} är redan en vikt`)
  const old = loadPantry().find((e) => e.id === id)
  if (!old) return fail(res, 404, `Ingen ingrediens "${id}"`)
  const entry = savePantryEntry({ ...old, unitGrams: { ...old.unitGrams, [unit]: grams } })

  const changed: { id: string; title: string; before: number; after: number }[] = []
  if (everywhere) {
    const overrides = overridesFor(entry)
    for (const file of readdirSync(RECIPES_DIR).filter((f) => f.endsWith('.json'))) {
      const recipe = RecipeSchema.parse(JSON.parse(readFileSync(join(RECIPES_DIR, file), 'utf8')))
      if (recipe.id === except) continue
      let touched = false
      const ingredients = recipe.ingredients.map((row) => {
        if (row.fdcDataType !== entry.fdcDataType || row.fdcId !== entry.fdcId || row.unit !== unit) return row
        const resolved = resolveGrams(row.quantity, row.unit, entry.name, entry.portions, overrides)
        touched = true
        return { ...row, grams: resolved.grams, conversionNote: resolved.note, computed: scaleToGrams(row.per100g, resolved.grams) }
      })
      if (!touched) continue
      const result = storeRecipe(
        { ...recipe, ingredients, meta: { ...recipe.meta, verified: false, source: 'user-edited' } },
        recipe.id,
      )
      if ('issues' in result) return fail(res, 500, `${recipe.title}: ${result.issues[0]}`)
      changed.push({
        id: recipe.id,
        title: recipe.title,
        before: recipe.nutrition.perServing.kcal,
        after: result.recipe.nutrition.perServing.kcal,
      })
    }
  }
  sendJson(res, 200, { ingredient: entry, recipes: changed })
}

function deleteRecipe(res: Res, id: string): void {
  const recipe = readRecipe(id)
  if (!recipe) return fail(res, 404, `No recipe "${id}"`)

  unlinkSync(recipePath(id))
  if (recipe.image) {
    const imagePath = join(IMAGES_DIR, recipe.image.file)
    if (existsSync(imagePath)) unlinkSync(imagePath)
  }
  sendJson(res, 200, { deleted: id })
}

async function putImage(req: Req, res: Res, id: string): Promise<void> {
  const recipe = readRecipe(id)
  if (!recipe) return fail(res, 404, `No recipe "${id}"`)

  const contentType = (req.headers['content-type'] ?? '').split(';')[0]!.trim()
  const extension = IMAGE_EXTENSIONS[contentType]
  if (!extension) {
    return fail(res, 415, `Unsupported image type "${contentType}". Use JPEG, PNG, WebP or AVIF.`)
  }

  const bytes = await readBody(req, MAX_IMAGE_BYTES)
  if (bytes.length === 0) return fail(res, 400, 'Empty image body')

  mkdirSync(IMAGES_DIR, { recursive: true })

  // Replacing a .jpg with a .png would otherwise strand the old file.
  const previous = recipe.image?.file
  if (previous && previous !== `${id}${extension}`) {
    const previousPath = join(IMAGES_DIR, previous)
    if (existsSync(previousPath)) unlinkSync(previousPath)
  }

  const file = `${id}${extension}`
  writeAtomic(join(IMAGES_DIR, file), bytes)

  const updated: Recipe = {
    ...recipe,
    image: {
      file,
      source: 'user',
      // A Pexels alt describes the Pexels photo, not the one just uploaded, so it
      // is dropped rather than carried over. An alt the user wrote themselves stays.
      alt: recipe.image?.source === 'user' ? recipe.image.alt : recipe.title,
      // Your own photo has no Pexels credit to carry over.
      photographer: null,
      photographerUrl: null,
      sourceUrl: null,
    },
    meta: { ...recipe.meta, updatedAt: today() },
  }

  writeAtomic(recipePath(id), `${JSON.stringify(updated, null, 2)}\n`)
  sendJson(res, 200, { recipe: updated })
}

// ---------------------------------------------------------------------------
// Phone images
// ---------------------------------------------------------------------------

/**
 * The fallback for the "Bild" buttons: when the clipboard write fails, the PNG
 * is saved under data/images/mobilbilder/ instead. The folder is gitignored —
 * these are throwaway snapshots of whatever portion count was on screen, not
 * recipe data. Same name overwrites, so it holds the latest of each.
 */
const SNAPSHOT_DIR = join(IMAGES_DIR, 'mobilbilder')

async function saveSnapshot(req: Req, res: Res, name: string): Promise<void> {
  if ((req.headers['content-type'] ?? '').split(';')[0]!.trim() !== 'image/png') {
    return fail(res, 415, 'Expected image/png')
  }
  const bytes = await readBody(req, MAX_IMAGE_BYTES)
  if (bytes.length === 0) return fail(res, 400, 'Empty image body')
  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  const file = `${name}.png`
  writeAtomic(join(SNAPSHOT_DIR, file), bytes)
  sendJson(res, 200, { file: `mobilbilder/${file}` })
}

function serveImage(res: Res, rawFile: string): void {
  const file = decodeURIComponent(rawFile)
  // At most one subdirectory level ("ingredienser/"), and only plain slugs either
  // side of it. No "..", no absolute paths, no deeper nesting — this string is
  // about to be joined onto a filesystem path.
  if (!/^([a-z0-9][a-z0-9-]*\/)?[a-z0-9][a-z0-9-]*\.(jpg|png|webp|avif)$/i.test(file)) {
    return fail(res, 400, 'Bad image name')
  }

  const path = join(IMAGES_DIR, file)
  if (!existsSync(path)) return fail(res, 404, 'No such image')

  res.statusCode = 200
  res.setHeader('Content-Type', CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.end(readFileSync(path))
}

// ---------------------------------------------------------------------------
// Katalog → saved ingredient
// ---------------------------------------------------------------------------

const PromoteSchema = z.object({
  shelf: SlugSchema,
  code: z.string().regex(/^\d+(_[A-Z]+)?$/),
  /** Also add it to this frukost builder slot. */
  slot: z.enum(SLOTS).optional(),
  /** Piece weight typed in by the user, for a pack that does not state one. */
  pieceGrams: z.number().positive().max(2000).optional(),
})

async function promote(req: Req, res: Res): Promise<void> {
  const parsed = PromoteSchema.safeParse(JSON.parse((await readBody(req, 64 * 1024)).toString('utf8')))
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message ?? 'Bad request')
  const { shelf, code, slot, pieceGrams } = parsed.data
  if (slot) slotLink(slot, shelf) // before anything is saved
  const { entry, created } = promoteFromShelf(shelf, code, { pieceGrams })
  const frukost = slot ? addToSlot(slot, shelf, entry) : null
  sendJson(res, created ? 201 : 200, { ingredient: entry, created, frukost })
}

// ---------------------------------------------------------------------------

/** Returns true if the request was handled. */
export async function handleApiRequest(req: Req, res: Res): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname
  if (!path.startsWith('/api/')) return false

  try {
    const imageMatch = /^\/api\/images\/(.+)$/.exec(path)
    if (imageMatch && req.method === 'GET') {
      serveImage(res, imageMatch[1]!)
      return true
    }

    if (path === '/api/recipes' && req.method === 'GET') {
      listRecipes(res)
      return true
    }

    if (path === '/api/ingredients' && req.method === 'GET') {
      sendJson(res, 200, { ingredients: loadPantry() })
      return true
    }

    if (path === '/api/mobil/paket' && req.method === 'GET') {
      sendMobilePackage(req, res)
      return true
    }

    if (path === '/api/mobil/app' && req.method === 'GET') {
      const versionPath = join(APK_DIR, 'version.json')
      sendJson(res, 200, { app: existsSync(versionPath) ? JSON.parse(readFileSync(versionPath, 'utf8')) : null })
      return true
    }

    if (path === '/api/mobil/app.apk' && req.method === 'GET') {
      const apk = join(APK_DIR, 'Receptbanken.apk')
      if (!existsSync(apk)) return (fail(res, 404, 'Ingen APK byggd'), true)
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/vnd.android.package-archive')
      res.setHeader('Content-Length', statSync(apk).size)
      res.end(readFileSync(apk))
      return true
    }

    if (path === '/api/weight') {
      if (req.method === 'GET') sendWeight(res)
      else if (req.method === 'PUT') await putWeight(req, res)
      else fail(res, 405, `${req.method} not allowed here`)
      return true
    }

    const weightDate = /^\/api\/weight\/(\d{4}-\d{2}-\d{2})$/.exec(path)
    if (weightDate && req.method === 'DELETE') {
      deleteWeight(res, weightDate[1]!)
      return true
    }

    const vikt = /^\/api\/ingredients\/([^/]+)\/vikt$/.exec(path)
    if (vikt && req.method === 'POST') {
      const id = safeId(vikt[1]!)
      if (!id) return (fail(res, 400, 'Bad ingredient id'), true)
      await setUnitGrams(req, res, id)
      return true
    }

    const replace = /^\/api\/ingredients\/([^/]+)\/replace$/.exec(path)
    if (replace && req.method === 'POST') {
      const id = safeId(replace[1]!)
      if (!id) return (fail(res, 400, 'Bad ingredient id'), true)
      await replaceEverywhere(req, res, id)
      return true
    }

    if (path === '/api/receptapi/sok' && req.method === 'GET') {
      await findRecipes(res, url.searchParams.get('q') ?? '', Math.max(0, Number(url.searchParams.get('offset')) || 0))
      return true
    }

    const found = /^\/api\/receptapi\/recept\/([^/]+)$/.exec(path)
    if (found && req.method === 'GET') {
      const recipe = await getRapiRecipe(decodeURIComponent(found[1]!))
      sendJson(res, 200, { recipe, left: requestsLeft() })
      return true
    }

    if (path === '/api/receptko') {
      if (req.method === 'GET') sendJson(res, 200, { queue: readQueue() })
      else if (req.method === 'POST') await addToQueue(req, res)
      else fail(res, 405, `${req.method} not allowed here`)
      return true
    }

    const queued = /^\/api\/receptko\/([^/]+)$/.exec(path)
    if (queued && req.method === 'DELETE') {
      const slug = decodeURIComponent(queued[1]!)
      const queue = readQueue()
      writeQueue({ ...queue, items: queue.items.filter((i) => i.slug !== slug) })
      sendJson(res, 200, { queue: readQueue() })
      return true
    }

    if (path === '/api/ingredients/from-catalog' && req.method === 'POST') {
      await promote(req, res)
      return true
    }

    if (path === '/api/marinader' && req.method === 'GET') {
      sendJson(res, 200, { marinades: loadParts('marinade') })
      return true
    }

    if (path === '/api/saser' && req.method === 'GET') {
      sendJson(res, 200, { sauces: loadParts('sauce') })
      return true
    }

    if (path === '/api/katalog' && req.method === 'GET') {
      sendJson(res, 200, { shelves: leanShelves() })
      return true
    }

    const shelf = /^\/api\/katalog\/([^/]+)$/.exec(path)
    if (shelf && req.method === 'GET') {
      const id = safeId(shelf[1]!)
      if (!id || !existsSync(shelfPath(id))) return (fail(res, 404, `Ingen hylla "${shelf[1]}"`), true)
      sendJson(res, 200, { shelf: loadShelf(id) })
      return true
    }

    if (path === '/api/frukost' && req.method === 'GET') {
      // A new bank has no frukost.json until breakfast is set up: the tab says so.
      const config = existsSync(FRUKOST_PATH) ? BreakfastConfigSchema.parse(JSON.parse(readFileSync(FRUKOST_PATH, 'utf8'))) : null
      sendJson(res, 200, { config })
      return true
    }

    if (path === '/api/frukost' && req.method === 'PUT') {
      const body = JSON.parse((await readBody(req, 256 * 1024)).toString('utf8')) as { config?: unknown }
      try {
        sendJson(res, 200, { config: saveFrukost(body.config, loadPantry()) })
      } catch (e) {
        fail(res, 400, e instanceof z.ZodError ? (e.issues[0]?.message ?? 'Ogiltig frukostlista') : (e as Error).message)
      }
      return true
    }

    if (path === '/api/plan') {
      if (req.method === 'GET') sendJson(res, 200, { plan: planFor(req, readPlan()) })
      else if (req.method === 'PUT') await putPlan(req, res)
      else fail(res, 405, `${req.method} not allowed here`)
      return true
    }

    const planDate = /^\/api\/plan\/(\d{4}-\d{2}-\d{2})(\/lunch)?$/.exec(path)
    if (planDate && req.method === 'DELETE') {
      deletePlan(req, res, planDate[1]!, planDate[2] ? 'lunch' : 'middag')
      return true
    }

    if (path === '/api/varor' && req.method === 'GET') {
      sendJson(res, 200, { goods: readGoods() })
      return true
    }

    if (path === '/api/inkopslista') {
      if (req.method === 'GET') sendJson(res, 200, { extras: readExtras() })
      else if (req.method === 'PUT') await putExtra(req, res)
      else fail(res, 405, `${req.method} not allowed here`)
      return true
    }

    const extraId = /^\/api\/inkopslista\/([a-z0-9-]{1,40})$/.exec(path)
    if (extraId && req.method === 'DELETE') {
      deleteExtra(res, extraId[1]!)
      return true
    }

    const snapshot = /^\/api\/mobilbilder\/([^/]+)$/.exec(path)
    if (snapshot) {
      const name = safeId(snapshot[1]!)
      if (!name) return (fail(res, 400, 'Bad file name'), true)
      if (req.method !== 'POST') return (fail(res, 405, `${req.method} not allowed here`), true)
      await saveSnapshot(req, res, name)
      return true
    }

    const imageUpload = /^\/api\/recipes\/([^/]+)\/image$/.exec(path)
    if (imageUpload) {
      const id = safeId(imageUpload[1]!)
      if (!id) return (fail(res, 400, 'Bad recipe id'), true)
      if (req.method !== 'POST' && req.method !== 'PUT') {
        return (fail(res, 405, `${req.method} not allowed here`), true)
      }
      await putImage(req, res, id)
      return true
    }

    const single = /^\/api\/recipes\/([^/]+)$/.exec(path)
    if (single) {
      const id = safeId(single[1]!)
      if (!id) return (fail(res, 400, 'Bad recipe id'), true)

      if (req.method === 'GET') {
        const recipe = readRecipe(id)
        recipe ? sendJson(res, 200, { recipe }) : fail(res, 404, `No recipe "${id}"`)
        return true
      }
      if (req.method === 'PUT') {
        await putRecipe(req, res, id)
        return true
      }
      if (req.method === 'DELETE') {
        deleteRecipe(res, id)
        return true
      }
      fail(res, 405, `${req.method} not allowed here`)
      return true
    }

    fail(res, 404, `No API route for ${path}`)
    return true
  } catch (error) {
    // Surface the real message — this only ever runs on the user's own machine.
    fail(res, 500, (error as Error).message)
    return true
  }
}

/** The port the phone app reads from; the firewall rule "Receptbanken mobil" opens it on private networks. */
const LAN_PORT = 8274

/** What the phone may read. */
const LAN_ROUTES = [/^\/api\/recipes$/, /^\/api\/mobil\/(paket|app|app\.apk)$/, /^\/api\/images\/.+$/]

/**
 * What the phone may change (the user, 2026-10-30): the Veckan plan, one day at a time
 * (its dinner or, from 2026-12-05, its lunch), and the extra varor on the shopping list,
 * one at a time. Nothing else.
 */
const LAN_WRITES: readonly { method: string; route: RegExp }[] = [
  { method: 'PUT', route: /^\/api\/plan$/ },
  { method: 'DELETE', route: /^\/api\/plan\/\d{4}-\d{2}-\d{2}(\/lunch)?$/ },
  { method: 'PUT', route: /^\/api\/inkopslista$/ },
  { method: 'DELETE', route: /^\/api\/inkopslista\/[a-z0-9-]{1,40}$/ },
]

/**
 * A listener on every interface, beside Vite's own on 127.0.0.1, for the phone
 * app. It lives and dies with the dev server, so nothing extra has to start.
 */
function startLanListener(server: ViteDevServer): void {
  const lan = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname
    const allowed =
      req.method === 'GET'
        ? LAN_ROUTES.some((route) => route.test(path))
        : LAN_WRITES.some((write) => write.method === req.method && write.route.test(path))
    if (!allowed) return fail(res, 404, `No ${req.method} ${path} from the network`)
    handleApiRequest(req, res).catch((error: Error) => fail(res, 500, error.message))
  })
  // When Vite restarts itself (a changed config dependency, this file among them) the new
  // server starts before the old one has closed, so the port is briefly taken: try again
  // for a while. Any other error is logged and must not take the app down with it.
  let closed = false
  let tries = 0
  lan.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE' && !closed && ++tries <= 40) {
      setTimeout(() => !closed && lan.listen(LAN_PORT, '0.0.0.0'), 250)
      return
    }
    server.config.logger.warn(`Mobil-lyssnaren på ${LAN_PORT}: ${error.message}`)
  })
  lan.listen(LAN_PORT, '0.0.0.0')
  server.httpServer?.on('close', () => {
    closed = true
    lan.close()
  })
}

/** Vite plugin mounting the API into both `vite dev` and `vite preview`. */
export function recipeApiPlugin(): Plugin {
  const mount = (server: ViteDevServer | PreviewServer): void => {
    server.middlewares.use((req, res, next) => {
      // Connect's `use` is not promise-aware, so unhandled rejections have to be
      // routed to `next` explicitly or a thrown error would hang the request.
      handleApiRequest(req, res)
        .then((handled) => {
          if (!handled) next()
        })
        .catch(next)
    })
  }

  return {
    name: 'recipe-api',
    configureServer: (server) => {
      mount(server)
      startLanListener(server)
    },
    configurePreviewServer: mount,
  }
}
