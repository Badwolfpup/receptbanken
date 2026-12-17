import fixtures from './fixtures.json'
import {
  comparePlanEntries,
  entryKey,
  planKey,
  BreakfastConfigSchema,
  CatalogShelfSchema,
  PantryIngredientSchema,
  RecipeSchema,
  deriveNutrition,
  type BreakfastConfig,
  type BreakfastItem,
  type CatalogShelf,
  type PantryIngredient,
  type Plan,
  type PlanEntry,
  type Recipe,
  type RecipeQueue,
  type ShelfLink,
  type ShoppingExtra,
  type WeightLog,
} from '../src/schema.ts'
import { shelfIngredient } from '../src/katalog.ts'
import { isoLocal, windowDays } from '../src/planDays.ts'

/**
 * The demo's server: the same /api routes the app calls, answered in the browser from
 * demo/fixtures.json. Changes live in memory until the page is reloaded. What needs the
 * real computer — a photo upload, replacing a product in every recipe — says so.
 */

const today = isoLocal(new Date())
const recipes: Recipe[] = fixtures.recipes.map((r) => RecipeSchema.parse(r))
let ingredients: PantryIngredient[] = fixtures.ingredients.map((p) => PantryIngredientSchema.parse(p))
const shelves: CatalogShelf[] = fixtures.shelves.map((s) => CatalogShelfSchema.parse(s))
let frukost: BreakfastConfig = BreakfastConfigSchema.parse(fixtures.frukost)
let extras: ShoppingExtra[] = []
let queue: RecipeQueue = { schemaVersion: 1, items: [] }

/** The week: dinners on the first five evenings of the window, the last two left to choose. */
const plan: Plan = {
  schemaVersion: 1,
  entries: windowDays(new Date())
    .slice(0, 5)
    .map((date, i): PlanEntry => {
      const recipe = recipes[i % recipes.length]!
      return { date, recipeId: recipe.id, title: recipe.title }
    }),
}

/** Eight weeks of weigh-ins, twice a week, slowly down. */
const weight: WeightLog = {
  schemaVersion: 1,
  entries: Array.from({ length: 16 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (15 - i) * 3.5)
    return { date: isoLocal(d), kg: Math.round((84.6 - i * 0.28 + ((i * 7) % 5) * 0.12) * 10) / 10 }
  }),
}

class Refused extends Error {}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function bodyOf<T>(init: RequestInit | undefined): Promise<T> {
  return JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as T
}

function slotItems(config: BreakfastConfig, slot: string): { items: BreakfastItem[]; links: ShelfLink[] } {
  if (slot === 'smorgas.breads') return { items: config.smorgas.breads, links: config.smorgas.shelves.breads }
  if (slot === 'smorgas.toppings') return { items: config.smorgas.toppings, links: config.smorgas.shelves.toppings }
  const [jar, part] = slot.split('.') as ['overnightOats', 'liquids']
  return { items: config[jar][part], links: config[jar].shelves[part] }
}

async function handle(method: string, url: URL, init: RequestInit | undefined): Promise<Response> {
  const path = url.pathname.replace(/^.*?\/api\//, '/api/')
  const at = (pattern: RegExp) => pattern.exec(path)
  let m: RegExpExecArray | null

  if (path === '/api/recipes' && method === 'GET') return json(200, { recipes, invalid: [] })
  if ((m = at(/^\/api\/recipes\/([^/]+)$/))) {
    const index = recipes.findIndex((r) => r.id === m![1])
    if (method === 'PUT') {
      const sent = RecipeSchema.parse(await bodyOf(init))
      const saved = RecipeSchema.parse({
        ...sent,
        nutrition: deriveNutrition(sent.ingredients, sent.servings),
        meta: { ...sent.meta, updatedAt: today, verified: false, source: 'user-edited' },
      })
      if (index === -1) recipes.push(saved)
      else recipes[index] = saved
      return json(200, { recipe: saved })
    }
    if (method === 'DELETE') {
      if (index !== -1) recipes.splice(index, 1)
      return json(200, { ok: true })
    }
  }
  if (at(/^\/api\/recipes\/[^/]+\/image$/)) throw new Refused('Egna foton laddas upp i den riktiga appen, inte i demon.')

  if (path === '/api/ingredients' && method === 'GET') return json(200, { ingredients })
  if (path === '/api/ingredients/from-catalog' && method === 'POST') {
    const { shelf: shelfId, code, slot, pieceGrams } = await bodyOf<{ shelf: string; code: string; slot?: string; pieceGrams?: number }>(init)
    const shelf = shelves.find((s) => s.id === shelfId)
    const product = shelf?.products.find((p) => p.code === code)
    if (!shelf || !product) throw new Refused('Produkten finns inte på hyllan.')
    const numeric = Number(code.replace(/_[A-Z]+$/, ''))
    let entry = ingredients.find((p) => p.fdcDataType === 'Willys' && p.fdcId === numeric)
    const created = !entry
    if (!entry) {
      entry = { ...shelfIngredient(shelf, product, today, pieceGrams) }
      if (product.image) entry = { ...entry, image: { file: product.image, source: 'willys', alt: entry.name, photographer: null, photographerUrl: null, sourceUrl: null } }
      ingredients = [...ingredients, entry].sort((a, b) => a.name.localeCompare(b.name, 'sv'))
    }
    let changed: BreakfastConfig | null = null
    if (slot) {
      const next = structuredClone(frukost)
      const { items, links } = slotItems(next, slot)
      const link = links.find((l) => l.shelf === shelfId)
      if (link && !items.some((i) => i.pantryId === entry!.id)) {
        items.push({ pantryId: entry.id, quantity: link.quantity, unit: link.unit, note: link.note })
        frukost = BreakfastConfigSchema.parse(next)
      }
      changed = frukost
    }
    return json(created ? 201 : 200, { ingredient: entry, created, frukost: changed })
  }
  if (at(/^\/api\/ingredients\/[^/]+\/replace$/)) {
    throw new Refused('Att byta en produkt i alla recept görs i den riktiga appen, inte i demon.')
  }

  if (path === '/api/katalog') return json(200, { shelves })
  if ((m = at(/^\/api\/katalog\/([^/]+)$/))) {
    const shelf = shelves.find((s) => s.id === decodeURIComponent(m![1]!))
    return shelf ? json(200, { shelf }) : json(404, { error: 'Ingen sådan hylla' })
  }

  if (path === '/api/weight' && method === 'GET') return json(200, { profile: fixtures.profile, log: weight })
  if (path === '/api/weight' && method === 'PUT') {
    const entry = await bodyOf<{ date: string; kg: number }>(init)
    weight.entries = [...weight.entries.filter((e) => e.date !== entry.date), entry].sort((a, b) => a.date.localeCompare(b.date))
    return json(200, { log: weight })
  }
  if ((m = at(/^\/api\/weight\/(\d{4}-\d{2}-\d{2})$/)) && method === 'DELETE') {
    weight.entries = weight.entries.filter((e) => e.date !== m![1])
    return json(200, { log: weight })
  }

  if (path === '/api/frukost' && method === 'GET') return json(200, { config: frukost })
  if (path === '/api/frukost' && method === 'PUT') {
    frukost = BreakfastConfigSchema.parse(await bodyOf(init))
    return json(200, { config: frukost })
  }

  if (path === '/api/plan' && method === 'GET') return json(200, { plan })
  if (path === '/api/plan' && method === 'PUT') {
    const entry = await bodyOf<PlanEntry>(init)
    plan.entries = [...plan.entries.filter((e) => entryKey(e) !== entryKey(entry)), entry].sort(comparePlanEntries)
    return json(200, { plan })
  }
  if ((m = at(/^\/api\/plan\/(\d{4}-\d{2}-\d{2})(\/lunch)?$/)) && method === 'DELETE') {
    const key = planKey(m[1]!, m[2] ? 'lunch' : 'middag')
    plan.entries = plan.entries.filter((e) => entryKey(e) !== key)
    return json(200, { plan })
  }

  if (path === '/api/inkopslista' && method === 'GET') return json(200, { extras })
  if (path === '/api/inkopslista' && method === 'PUT') {
    const extra = await bodyOf<ShoppingExtra>(init)
    extras = [...extras.filter((x) => x.id !== extra.id), extra]
    return json(200, { extras })
  }
  if ((m = at(/^\/api\/inkopslista\/([^/]+)$/)) && method === 'DELETE') {
    extras = extras.filter((x) => x.id !== m![1])
    return json(200, { extras })
  }

  if (path === '/api/varor') return json(200, { goods: fixtures.goods })

  if (path === '/api/receptko' && method === 'GET') return json(200, { queue })
  if (path === '/api/receptko' && method === 'POST') {
    const item = await bodyOf<{ slug: string; title: string; source: string | null; note?: string }>(init)
    queue = {
      ...queue,
      items: [...queue.items.filter((i) => i.slug !== item.slug), { ...item, note: item.note ?? '', addedAt: today }],
    }
    return json(200, { queue })
  }
  if ((m = at(/^\/api\/receptko\/([^/]+)$/)) && method === 'DELETE') {
    queue = { ...queue, items: queue.items.filter((i) => i.slug !== decodeURIComponent(m![1]!)) }
    return json(200, { queue })
  }

  if (path === '/api/receptapi/sok') {
    const words = (url.searchParams.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    const hits = fixtures.found.filter((r) =>
      words.every((w) => `${r.title} ${r.description} ${r.tags.join(' ')}`.toLowerCase().includes(w)),
    )
    return json(200, { hits, total: hits.length, left: null })
  }
  if ((m = at(/^\/api\/receptapi\/recept\/([^/]+)$/))) {
    const found = fixtures.found.find((r) => r.slug === decodeURIComponent(m![1]!))
    return found ? json(200, { recipe: { ...found, source: { name: found.source, url: 'https://example.com' } }, left: null }) : json(404, { error: 'Finns inte' })
  }

  if (at(/^\/api\/mobilbilder\//)) return json(200, { file: 'demo.png' })

  return json(404, { error: `Demon svarar inte på ${method} ${path}` })
}

/** Put the demo server in front of fetch: /api/ goes here, everything else as usual. */
export function installMock(): void {
  const real = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href)
    if (!url.pathname.includes('/api/')) return real(input, init)
    const method = (init?.method ?? 'GET').toUpperCase()
    try {
      return await handle(method, url, init)
    } catch (e) {
      return json(e instanceof Refused ? 400 : 500, { error: (e as Error).message })
    }
  }
}
