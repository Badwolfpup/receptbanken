import type { FoundPhoto, FoundPhotos, PhotoSource } from './photos.ts'
import { onOutside } from './outside.ts'
import type { OwnFood } from './ownFood.ts'
import type { InShop } from './shops.ts'
import { WrittenSchema, type LinkResult, type Written, type WrittenForm } from './written.ts'
import { ProposalSchema, type Accept, type From, type Proposal, type Reading } from './proposal.ts'
import {
  RecipeSchema,
  PantryIngredientSchema,
  ProfileSchema,
  WeightLogSchema,
  PlanSchema,
  BreakfastConfigSchema,
  CatalogShelfSchema,
  MarinadeSchema,
  SauceSchema,
  type Marinade,
  type Sauce,
  RecipeQueueSchema,
  ShoppingExtrasSchema,
  GoodsSchema,
  type Goods,
  type ShoppingExtra,
  type RecipeQueue,
  type BreakfastConfig,
  type CatalogShelf,
  type Plan,
  type PlanEntry,
  type Meal,
  type Recipe,
  type PantryIngredient,
  type Profile,
  type WeightLog,
  type WeightEntry,
} from './schema.ts'
import { say } from './language.ts'

/**
 * Client for the local write API in server/api.ts.
 *
 * Everything the app knows about recipes comes through here. Responses are parsed
 * with the same schema the server validated against — belt and braces, but it means
 * a hand-edited file on disk surfaces as a visible error rather than as a component
 * crashing on a missing field halfway down the page.
 */

export type LoadResult = {
  recipes: Recipe[]
  /** Files on disk that failed validation, surfaced rather than silently dropped. */
  invalid: { file: string; error: string }[]
}

class ApiError extends Error {
  constructor(message: string, readonly issues: string[] = []) {
    super(message)
    this.name = 'ApiError'
  }
}

async function unwrap(response: Response): Promise<unknown> {
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const payload = body as { error?: string; issues?: string[] } | null
    throw new ApiError(payload?.error ?? say('Fel {0}', response.status), payload?.issues ?? [])
  }
  return body
}

export async function loadRecipes(): Promise<LoadResult> {
  const body = (await unwrap(await fetch('/api/recipes'))) as {
    recipes: unknown[]
    invalid: LoadResult['invalid']
  }

  const recipes: Recipe[] = []
  const invalid = [...body.invalid]

  for (const raw of body.recipes) {
    const parsed = RecipeSchema.safeParse(raw)
    if (parsed.success) recipes.push(parsed.data)
    else {
      const first = parsed.error.issues[0]
      invalid.push({
        file: `${(raw as { id?: string }).id ?? 'unknown'}.json`,
        error: `${first?.path.join('.') || '(root)'}: ${first?.message ?? 'invalid'}`,
      })
    }
  }

  return { recipes, invalid }
}

export async function saveRecipe(recipe: Recipe): Promise<Recipe> {
  const body = (await unwrap(
    await fetch(`/api/recipes/${recipe.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(recipe),
    }),
  )) as { recipe: Recipe }
  return RecipeSchema.parse(body.recipe)
}

export async function deleteRecipe(id: string): Promise<void> {
  await unwrap(await fetch(`/api/recipes/${id}`, { method: 'DELETE' }))
}

/** Replace a recipe's photo with a local file. Sent as a raw body — no multipart needed. */
/** Save a phone image under data/images/mobilbilder/; returns its path there. */
export async function saveSnapshot(name: string, png: Blob): Promise<string> {
  const body = (await unwrap(
    await fetch(`/api/mobilbilder/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: png,
    }),
  )) as { file: string }
  return body.file
}

export async function uploadImage(id: string, file: File): Promise<Recipe> {
  const body = (await unwrap(
    await fetch(`/api/recipes/${id}/image`, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    }),
  )) as { recipe: Recipe }
  return RecipeSchema.parse(body.recipe)
}

/** Where a dish's or a vara's photos are asked for. */
export type Pictured = `recipes/${string}` | `ingredients/${string}`

/** Photos to choose among: `query` null for its own words, `from` null for Pexels when there is a key. */
export async function findPhotos(of: Pictured, query: string | null, from: PhotoSource | null): Promise<FoundPhotos> {
  const params = new URLSearchParams({ ...(query ? { q: query } : {}), ...(from ? { from } : {}) })
  return (await unwrap(await fetch(`/api/${of}/foton?${params}`))) as FoundPhotos
}

const choose = async (of: Pictured, photo: FoundPhoto) => unwrap(await fetch(`/api/${of}/foton`, { method: 'POST', body: JSON.stringify(photo) }))
export const choosePhoto = async (id: string, photo: FoundPhoto): Promise<Recipe> => RecipeSchema.parse(((await choose(`recipes/${id}`, photo)) as { recipe: unknown }).recipe)
export const chooseFoodPhoto = async (id: string, photo: FoundPhoto): Promise<void> => void (await choose(`ingredients/${id}`, photo))

/** The user's own picture of a vara; without one it goes back to its category's. */
export const pictureFood = async (id: string, picture: Blob | null): Promise<PantryIngredient> =>
  ((await unwrap(await fetch(`/api/egna-varor/${id}/bild`, picture ? { method: 'POST', headers: { 'Content-Type': picture.type }, body: picture } : { method: 'DELETE' }))) as { ingredient: PantryIngredient }).ingredient

/**
 * URL for a recipe photo.
 *
 * Staleness is really handled by the server's `Cache-Control: no-cache`, which
 * forces revalidation and — since no ETag is sent — a fresh fetch every time. The
 * version parameter is belt and braces for the case where a replaced photo keeps
 * the same filename. It only changes daily, so it is not load-bearing.
 */
export const imageUrl = (recipe: Recipe): string | null =>
  recipe.image ? `${imageSrc(recipe.image.file)}?v=${encodeURIComponent(recipe.meta.updatedAt)}` : null

/** Where a file under data/images/ is served from. The phone app has them in a place of its own (mobile/bank/files.ts). */
export const imageSrc = (file: string): string => source(file)
let source = (file: string): string => `/api/images/${file}`
export const setImageSource = (from: (file: string) => string): void => void (source = from)

export async function loadShelf(id: string): Promise<CatalogShelf> {
  const body = (await unwrap(await fetch(`/api/katalog/${encodeURIComponent(id)}`))) as { shelf: unknown }
  return CatalogShelfSchema.parse(body.shelf)
}

/** Every marinade, fetched once per page load (they change only when Claude writes one). */
let marinadesOnce: Promise<Marinade[]> | null = null
export function loadMarinades(): Promise<Marinade[]> {
  marinadesOnce ??= fetch('/api/marinader')
    .then(unwrap)
    .then((body) => (body as { marinades: unknown[] }).marinades.map((m) => MarinadeSchema.parse(m)))
    .catch((e: unknown) => {
      marinadesOnce = null
      throw e
    })
  return marinadesOnce
}

/** Every sauce, the same way. */
let saucesOnce: Promise<Sauce[]> | null = null
export function loadSauces(): Promise<Sauce[]> {
  saucesOnce ??= fetch('/api/saser')
    .then(unwrap)
    .then((body) => (body as { sauces: unknown[] }).sauces.map((s) => SauceSchema.parse(s)))
    .catch((e: unknown) => {
      saucesOnce = null
      throw e
    })
  return saucesOnce
}

/** Every shelf, fetched once per page load — the recipe page asks on each visit. */
let shelvesOnce: Promise<CatalogShelf[]> | null = null
export function loadShelves(): Promise<CatalogShelf[]> {
  shelvesOnce ??= fetch('/api/katalog')
    .then(unwrap)
    .then((body) => (body as { shelves: unknown[] }).shelves.map((s) => CatalogShelfSchema.parse(s)))
    .catch((e: unknown) => {
      shelvesOnce = null
      throw e
    })
  return shelvesOnce
}

export type FrukostSlot =
  | 'smorgas.breads'
  | 'smorgas.toppings'
  | `${'overnightOats' | 'chiapudding' | 'filYoghurt' | 'smoothie'}.${'liquids' | 'mixins' | 'toppings'}`

/**
 * Save a shelf product as an ingredient (or get the one already saved for it),
 * optionally adding it to a frukost builder slot. Returns the new config then.
 */
/**
 * What one of a unit weighs, for a saved ingredient ("1 dl gräddfil = 97 g"): saved on it for new
 * rows; with `everywhere`, every other recipe's rows in that unit are re-weighed on the server.
 */
export async function setUnitGrams(
  id: string,
  request: { unit: string; grams: number; everywhere: boolean; except: string },
): Promise<{ ingredient: PantryIngredient; recipes: { id: string; title: string; before: number; after: number }[] }> {
  const body = (await unwrap(
    await fetch(`/api/ingredients/${encodeURIComponent(id)}/vikt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    }),
  )) as { ingredient: unknown; recipes: { id: string; title: string; before: number; after: number }[] }
  return { ingredient: PantryIngredientSchema.parse(body.ingredient), recipes: body.recipes }
}

export async function promoteProduct(request: {
  shelf: string
  code: string
  slot?: FrukostSlot
  pieceGrams?: number
}): Promise<{ ingredient: PantryIngredient; created: boolean; frukost: BreakfastConfig | null }> {
  const body = (await unwrap(
    await fetch('/api/ingredients/from-catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    }),
  )) as { ingredient: unknown; created: boolean; frukost: unknown }
  return {
    ingredient: PantryIngredientSchema.parse(body.ingredient),
    created: body.created,
    frukost: body.frukost ? BreakfastConfigSchema.parse(body.frukost) : null,
  }
}

// ---------------------------------------------------------------------------
// Hitta recept (ReceptAPI) and the queue for Claude
// ---------------------------------------------------------------------------

export type FoundRecipe = {
  slug: string
  title: string
  description: string | null
  servings: number | null
  total_minutes: number | null
  difficulty: string | null
  category: string | null
  cuisine: string | null
  tags: string[]
}

export type FoundRecipeFull = FoundRecipe & {
  source: { name: string; url: string } | null
  ingredients: { raw_text: string; group: string | null }[]
  steps: { text: string }[]
}

/** One of the day's 50 ReceptAPI requests unless the same page was fetched before. 100 hits a page. */
export async function findRecipes(
  query: string,
  offset = 0,
): Promise<{ hits: FoundRecipe[]; total: number | null; left: string | null }> {
  return (await unwrap(await fetch(`/api/receptapi/sok?${new URLSearchParams({ q: query, offset: String(offset) })}`))) as {
    hits: FoundRecipe[]
    total: number | null
    left: string | null
  }
}

export async function loadFoundRecipe(slug: string): Promise<{ recipe: FoundRecipeFull; left: string | null }> {
  return (await unwrap(await fetch(`/api/receptapi/recept/${encodeURIComponent(slug)}`))) as {
    recipe: FoundRecipeFull
    left: string | null
  }
}

/** The recipe as the program reads it, for the user to go through before it is added. */
export async function loadProposal(slug: string): Promise<Proposal> {
  const body = (await unwrap(await fetch(`/api/receptapi/forslag/${encodeURIComponent(slug)}`))) as { proposal: unknown }
  return ProposalSchema.parse(body.proposal)
}

/** One line read as the ingredient chosen; `sure` is false when how much it is has to be asked. */
export async function readRowAs(slug: string, key: string, from: From): Promise<{ reading: Reading; sure: boolean }> {
  return (await unwrap(await fetch('/api/receptapi/rad', { method: 'POST', body: JSON.stringify({ slug, key, from }) }))) as { reading: Reading; sure: boolean }
}

export async function addFoundRecipe(recipe: Accept): Promise<Recipe> {
  const body = (await unwrap(await fetch('/api/receptapi/lagg-till', { method: 'POST', body: JSON.stringify(recipe) }))) as { recipe: unknown }
  return RecipeSchema.parse(body.recipe)
}

/** The ingredient a choice will be, saved or not. */
export async function ingredientOf(from: From): Promise<PantryIngredient> {
  return ((await unwrap(await fetch('/api/egna/vara', { method: 'POST', body: JSON.stringify(from) }))) as { entry: PantryIngredient }).entry
}

/** The recipe at an address, kept to be gone through, or why it could not be read. */
export const readAddress = async (url: string): Promise<LinkResult> =>
  (await unwrap(await fetch('/api/egna/lank', { method: 'POST', body: JSON.stringify({ url }) }))) as LinkResult

export const loadWritten = async (slug: string): Promise<Written> =>
  WrittenSchema.parse(((await unwrap(await fetch(`/api/egna/${slug}`))) as { recipe: unknown }).recipe)
export const dropWritten = async (slug: string): Promise<void> => void (await unwrap(await fetch(`/api/egna/${slug}`, { method: 'DELETE' })))
export const saveWrittenRecipe = async (form: WrittenForm, slug: string | null): Promise<string> =>
  ((await unwrap(await fetch(`/api/egna${slug ? `/${slug}` : ''}`, { method: slug ? 'PUT' : 'POST', body: JSON.stringify(form) }))) as { slug: string }).slug

/** A vara of the user's own, new or changed; `recipes` is how many were counted anew. */
export async function saveOwnFood(food: OwnFood & { from?: InShop }, id?: string, picture?: Blob): Promise<{ ingredient: PantryIngredient; recipes: number }> {
  const saved = (await unwrap(await fetch(`/api/egna-varor${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(food) }))) as { ingredient: PantryIngredient; recipes: number }
  return picture ? { ...saved, ingredient: await pictureFood(saved.ingredient.id, picture) } : saved
}
export const removeOwnFood = async (id: string): Promise<void> => void (await unwrap(await fetch(`/api/egna-varor/${id}`, { method: 'DELETE' })))

/** One the program fetched, out of the bank again: its recipes keep only its name. */
export const dropFetchedFood = async (id: string): Promise<void> => void (await unwrap(await fetch(`/api/egna-varor/${id}/recept`, { method: 'DELETE' })))

export async function loadQueue(): Promise<RecipeQueue> {
  const body = (await unwrap(await fetch('/api/receptko'))) as { queue: unknown }
  return RecipeQueueSchema.parse(body.queue)
}

export async function queueRecipe(item: { slug: string; title: string; source: string | null; note?: string }): Promise<RecipeQueue> {
  const body = (await unwrap(
    await fetch('/api/receptko', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    }),
  )) as { queue: unknown }
  return RecipeQueueSchema.parse(body.queue)
}

export async function unqueueRecipe(slug: string): Promise<RecipeQueue> {
  const body = (await unwrap(await fetch(`/api/receptko/${encodeURIComponent(slug)}`, { method: 'DELETE' }))) as {
    queue: unknown
  }
  return RecipeQueueSchema.parse(body.queue)
}

export type ReplaceResult = {
  ingredient: PantryIngredient
  /** Recipes rewritten, with kcal per portion before and after. */
  recipes: { id: string; title: string; before: number; after: number }[]
  /** frukost.json items moved to the new product. */
  frukost: number
}

/**
 * Move every recipe row and frukost item priced from one saved ingredient to
 * another product — a saved one, or a shelf product (saved first). Same amount
 * and unit; the server changes nothing if any row cannot be counted.
 */
export async function replaceEverywhere(
  id: string,
  choice: { pantryId: string } | { shelf: string; code: string; pieceGrams?: number },
): Promise<ReplaceResult> {
  const body = (await unwrap(
    await fetch(`/api/ingredients/${encodeURIComponent(id)}/replace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(choice),
    }),
  )) as { ingredient: unknown; recipes: ReplaceResult['recipes']; frukost: number }
  return { ingredient: PantryIngredientSchema.parse(body.ingredient), recipes: body.recipes, frukost: body.frukost }
}

export { ApiError }

/**
 * The pantry. Invalid entries are dropped with a console warning rather than
 * failing the whole load — one bad file should not empty the ingredient view.
 */
export async function loadIngredients(): Promise<PantryIngredient[]> {
  const body = (await unwrap(await fetch('/api/ingredients'))) as { ingredients: unknown[] }
  const out: PantryIngredient[] = []
  for (const raw of body.ingredients) {
    const parsed = PantryIngredientSchema.safeParse(raw)
    if (parsed.success) out.push(parsed.data)
    else console.warn('Ogiltig ingrediens hoppades över:', parsed.error.issues[0]?.message)
  }
  return out
}

export type WeightData = { profile: Profile | null; log: WeightLog }

export async function loadWeight(): Promise<WeightData> {
  const body = (await unwrap(await fetch('/api/weight'))) as { profile: unknown; log: unknown }
  return { profile: ProfileSchema.nullable().parse(body.profile), log: WeightLogSchema.parse(body.log) }
}

export async function saveProfile(profile: Profile): Promise<Profile> {
  const body = (await unwrap(await fetch('/api/profil', { method: 'PUT', body: JSON.stringify(profile) }))) as { profile: unknown }
  return ProfileSchema.parse(body.profile)
}

export async function saveWeight(entry: WeightEntry): Promise<WeightLog> {
  const body = (await unwrap(
    await fetch('/api/weight', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    }),
  )) as { log: unknown }
  return WeightLogSchema.parse(body.log)
}

/** Null when the bank has no breakfast set up yet (no data/frukost.json). */
export async function loadFrukost(): Promise<BreakfastConfig | null> {
  const body = (await unwrap(await fetch('/api/frukost'))) as { config: unknown }
  return body.config === null ? null : BreakfastConfigSchema.parse(body.config)
}

/** Write frukost.json back after amounts were changed and "Spara" pressed. Returns what was written. */
export async function saveFrukost(config: BreakfastConfig): Promise<BreakfastConfig> {
  const body = (await unwrap(
    await fetch('/api/frukost', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config }),
    }),
  )) as { config: unknown }
  return BreakfastConfigSchema.parse(body.config)
}

export async function loadPlan(): Promise<Plan> {
  const body = (await unwrap(await fetch('/api/plan?meals=1'))) as { plan: unknown }
  return PlanSchema.parse(body.plan)
}

export async function savePlanEntry(entry: PlanEntry): Promise<Plan> {
  const body = (await unwrap(
    await fetch('/api/plan?meals=1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    }),
  )) as { plan: unknown }
  return PlanSchema.parse(body.plan)
}

/** Clear one meal of a day: its dinner, or its lunch. */
export async function clearPlanEntry(date: string, meal: Meal): Promise<Plan> {
  const url = `/api/plan/${date}${meal === 'lunch' ? '/lunch' : ''}?meals=1`
  const body = (await unwrap(await fetch(url, { method: 'DELETE' }))) as { plan: unknown }
  return PlanSchema.parse(body.plan)
}

const parseExtras = (body: unknown): ShoppingExtra[] =>
  ShoppingExtrasSchema.shape.items.parse((body as { extras: unknown }).extras)

/** The extra varor on the shopping list, shared with the phone. */
export async function loadExtras(): Promise<ShoppingExtra[]> {
  return parseExtras(await unwrap(await fetch('/api/inkopslista')))
}

export async function saveExtra(extra: ShoppingExtra): Promise<ShoppingExtra[]> {
  return parseExtras(
    await unwrap(
      await fetch('/api/inkopslista', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(extra),
      }),
    ),
  )
}

export async function deleteExtra(id: string): Promise<ShoppingExtra[]> {
  return parseExtras(await unwrap(await fetch(`/api/inkopslista/${id}`, { method: 'DELETE' })))
}

/** The varor without a brand that matters (data/varor.json). */
export async function loadGoods(): Promise<Goods['goods']> {
  const body = (await unwrap(await fetch('/api/varor'))) as { goods: unknown }
  return GoodsSchema.shape.goods.parse(body.goods)
}

export async function deleteWeight(date: string): Promise<WeightLog> {
  const body = (await unwrap(await fetch(`/api/weight/${date}`, { method: 'DELETE' }))) as {
    log: unknown
  }
  return WeightLogSchema.parse(body.log)
}

// Kept for as long as the page is open, unless someone else changes what they are read from.
onOutside((paths) => {
  if (paths && !paths.some((p) => /^data\/(katalog|marinader|saser|butik)/.test(p))) return
  marinadesOnce = null
  saucesOnce = null
  shelvesOnce = null
})
