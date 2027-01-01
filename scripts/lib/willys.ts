/**
 * Willys client — the label on the product the user actually buys.
 *
 * Unofficial: these are the JSON endpoints willys.se's own shop front uses. No
 * key, no login for reading. Two calls matter:
 *
 *   GET /search/clean?q=<query>&size=N     product list (name, brand, size, price)
 *   GET /axfood/rest/p/<code>              one product, with the packaging's
 *                                          näringsdeklaration per 100 g
 *
 * Product codes look like "100008803_ST" (or "_KG" for weighed goods). The
 * numeric part is stored in `fdcId` with `fdcDataType: 'Willys'`; the suffix
 * is re-derived on fetch by trying _ST then _KG.
 *
 * This is the third source, for branded goods only. A packet of falukorv or a
 * jar of chilibearnaise has one true calorie figure — the one printed on it —
 * and tables (Livsmedelsverket, USDA) can miss it by a factor of two for
 * sauces. Raw produce stays on Livsmedelsverket; the label on a bag of
 * potatoes is the same generic number anyway.
 *
 * Nutrients are read from `nutrientHeaders[0].nutrientDetails`, keyed by
 * Swedish `nutrientTypeCode` ("energi" in kilokalori, "fett", "varav mättat
 * fett", "kolhydrat", "varav sockerarter", "fiber", "protein", "salt"). Salt is
 * converted to sodium at 400 mg per gram (NaCl is 39.3 % sodium), because the
 * schema stores sodium. No portion data of any kind — pieces and volumes need
 * `pieceGrams` / `density` on the saved entry, as for Livsmedelsverket.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { home } from './net.ts'
import { DATA_DIR } from './paths.ts'
import { NutrientsSchema, scaleToGrams, type Nutrients, type FdcDataType } from '../../src/schema.ts'
import { tableDensity } from '../../src/units.ts'

const SITE = home('willys', 'https://www.willys.se')
const CACHE_DIR = join(DATA_DIR, '.cache', 'willys')
/** The shop front rejects requests without a browser-ish user agent. */
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (receptbank, local)', Accept: 'application/json' }

export const WILLYS_DATA_TYPE: FdcDataType = 'Willys'

export type WillysHit = {
  code: string
  name: string
  manufacturer: string
  /** "SCAN, 800g" — brand and pack size as the shop shows them. */
  line: string
  price: string
  comparePrice: string
  /** Its picture, 500 px; absent in lists cached before 2026-12-30. */
  imageUrl?: string
}

export type WillysProduct = {
  /** Full code including suffix, e.g. "100008803_ST". */
  code: string
  /** The numeric part, what goes in fdcId. */
  id: number
  name: string
  manufacturer: string
  displayVolume: string
  /** "Scan Falukorv Ring 800g" — stored as fdcDescription. */
  description: string
  ingredients: string
  /** "gram" normally; "milliliter" for liquids and some sauces — converted, see below. */
  basisUnit: string
  per100g: Nutrients
  /**
   * Set when the label was per 100 ml and had to be converted to per 100 g.
   * Soja, tzatziki, sushivinäger and kokosmjölk are labelled this way; reading
   * per-100-ml values as per-100-g overstates energy by the density (15 % for
   * soja). The note names the density used, for the audit trail.
   */
  basisNote: string | null
  /** Willys' own category path, e.g. ["Mejeri, ost & ägg", "Allergi mejeri", "Filmjölk & Yoghurt"]. */
  categoryPath: string[]
  /** The store's picture (500 px), or null. Not kept: a vara's picture is chosen by hand (scripts/varubild.ts). */
  imageUrl: string | null
  /**
   * The label's per-portion basis in grams, when it carries one beside the
   * per-100 table — Wasa declares "per 8,8 g", which is one slice. Null otherwise.
   */
  portionGrams: number | null
  /** Shelf price when fetched; changes with the week, so shown with its date. */
  /** Minutes to cook or bake it, from–to, as the packet says. */
  cookMinutes: [number, number] | null
  price: WillysPrice | null
}

// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * The API is unofficial; being blocked would cost the whole katalog. So every
 * request to willys.se, from any caller, is at least 2–3 s (randomised) after
 * the previous one, and a 403, 429 or an HTML page where JSON was expected
 * stops the run at once instead of being retried — the caller reports it and
 * a human decides when to try again. Everything is cached, so a stopped run
 * resumes where it left off.
 */
const MIN_GAP_MS = 2000
const JITTER_MS = 1000
let lastRequestAt = 0

export class WillysBlockedError extends Error {
  constructor(detail: string) {
    super(`Willys verkar spärra (${detail}). Körningen stoppad; allt hämtat är cachat — vänta och kör igen.`)
    this.name = 'WillysBlockedError'
  }
}

/** Cookies by name, for a session that has chosen a store (StoreSession). */
type Jar = Map<string, string>

type RequestOptions = { method?: 'GET' | 'POST'; headers?: Record<string, string>; jar?: Jar }

async function paced(url: string, options: RequestOptions = {}): Promise<Response> {
  const wait = lastRequestAt + MIN_GAP_MS + Math.random() * JITTER_MS - Date.now()
  if (wait > 0) await sleep(wait)
  const { jar } = options
  const cookie = jar ? [...jar].map(([k, v]) => `${k}=${v}`).join('; ') : ''
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: { ...HEADERS, ...options.headers, ...(cookie ? { Cookie: cookie } : {}) },
    })
    if (jar) {
      for (const line of response.headers.getSetCookie()) {
        const [pair = ''] = line.split(';')
        const at = pair.indexOf('=')
        if (at > 0) jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim())
      }
    }
    return response
  } finally {
    lastRequestAt = Date.now()
  }
}

async function request(url: string, options: RequestOptions = {}): Promise<{ status: number; json: unknown }> {
  const maxAttempts = 4
  let lastError = ''
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await paced(url, options)
      if (response.status === 403 || response.status === 429) throw new WillysBlockedError(`HTTP ${response.status}`)
      if (response.ok) {
        const text = await response.text()
        if (text.trim() === '') return { status: response.status, json: null }
        try {
          return { status: response.status, json: JSON.parse(text) }
        } catch {
          throw new WillysBlockedError(`fick HTML i stället för JSON: ${text.slice(0, 60).replace(/\s+/g, ' ')}`)
        }
      }
      if (response.status === 404 || response.status === 400) return { status: response.status, json: null }
      lastError = `${response.status}: ${(await response.text()).slice(0, 160)}`
    } catch (error) {
      if (error instanceof WillysBlockedError) throw error
      lastError = `network: ${(error as Error).message}`
    }
    if (attempt < maxAttempts - 1) await sleep(500 * (attempt + 1))
  }
  throw new Error(`Willys ${lastError}`)
}

type RawNutrient = {
  nutrientTypeCode?: string
  quantityContained?: string | number
  measurementUnitCode?: string
}

/** Swedish label rows → schema keys. Energy is matched on unit, since kJ shares the code. */
const ROWS: Readonly<Record<keyof Nutrients, { code: string; unit: string }>> = {
  kcal: { code: 'energi', unit: 'kilokalori' },
  protein: { code: 'protein', unit: 'gram' },
  carbs: { code: 'kolhydrat', unit: 'gram' },
  fat: { code: 'fett', unit: 'gram' },
  fiber: { code: 'fiber', unit: 'gram' },
  sugar: { code: 'varav sockerarter', unit: 'gram' },
  satFat: { code: 'varav mättat fett', unit: 'gram' },
  sodium: { code: 'salt', unit: 'gram' },
}

const largePicture = (r: Record<string, unknown>): { imageUrl?: string } => {
  const url = (r['image'] as { url?: string } | null | undefined)?.url
  return url ? { imageUrl: url.replace(/,t_\d+/, ',t_500') } : {}
}

/** Grams of salt to milligrams of sodium: NaCl is 39.3 % Na by mass. */
const SODIUM_MG_PER_G_SALT = 393

function pickRow(list: readonly RawNutrient[], key: keyof Nutrients): number | null {
  const { code, unit } = ROWS[key]
  const found = list.find(
    (n) => (n.nutrientTypeCode ?? '').toLowerCase() === code && (n.measurementUnitCode ?? '') === unit,
  )
  if (!found) return null
  const value = Number(String(found.quantityContained).replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

const round2 = (n: number | null): number | null => (n === null ? null : Math.round(n * 100) / 100)

function extractNutrients(list: readonly RawNutrient[], label: string): Nutrients {
  const kcal = pickRow(list, 'kcal')
  if (kcal === null) {
    throw new Error(`${label}: ingen näringsdeklaration med energi i kcal hos Willys.`)
  }
  const salt = pickRow(list, 'sodium')
  return NutrientsSchema.parse({
    kcal,
    protein: pickRow(list, 'protein') ?? 0,
    carbs: pickRow(list, 'carbs') ?? 0,
    fat: pickRow(list, 'fat') ?? 0,
    fiber: round2(pickRow(list, 'fiber')),
    sugar: round2(pickRow(list, 'sugar')),
    satFat: round2(pickRow(list, 'satFat')),
    sodium: salt === null ? null : round2(salt * SODIUM_MG_PER_G_SALT),
  })
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function searchProducts(query: string, size = 20): Promise<WillysHit[]> {
  const params = new URLSearchParams({ q: query, size: String(size) })
  const { json } = await request(`${SITE}/search/clean?${params}`)
  const raw = (json as { results?: Record<string, unknown>[] } | null)?.results ?? []
  return raw.map((r) => ({
    code: String(r['code'] ?? ''),
    name: String(r['name'] ?? ''),
    manufacturer: String(r['manufacturer'] ?? ''),
    line: String(r['productLine2'] ?? ''),
    price: String(r['price'] ?? ''),
    comparePrice: `${r['comparePrice'] ?? ''}/${r['comparePriceUnit'] ?? ''}`,
    ...largePicture(r),
  }))
}

/**
 * Every hit for a query, page by page, with a pause between pages. Willys'
 * search is broad on purpose (a query for yoghurt returns drinks, kvarg and
 * müsli cups too) — this only collects; deciding what belongs is the caller's
 * job. Polite by design: one request at a time, `delayMs` apart.
 */
export async function searchAll(
  query: string,
  options: { pageSize?: number; delayMs?: number; jar?: Jar } = {},
): Promise<WillysHit[]> {
  const pageSize = options.pageSize ?? 50
  const delayMs = options.delayMs ?? 1000
  const out: WillysHit[] = []
  for (let page = 0; ; page++) {
    const params = new URLSearchParams({ q: query, size: String(pageSize), page: String(page) })
    const { json } = await request(`${SITE}/search/clean?${params}`, { jar: options.jar })
    const body = json as { results?: Record<string, unknown>[]; pagination?: { numberOfPages?: number } } | null
    for (const r of body?.results ?? []) {
      out.push({
        code: String(r['code'] ?? ''),
        name: String(r['name'] ?? ''),
        manufacturer: String(r['manufacturer'] ?? ''),
        line: String(r['productLine2'] ?? ''),
        price: String(r['price'] ?? ''),
        comparePrice: `${r['comparePrice'] ?? ''}/${r['comparePriceUnit'] ?? ''}`,
      })
    }
    const pages = body?.pagination?.numberOfPages ?? 1
    if (page + 1 >= pages || (body?.results ?? []).length === 0) break
    await sleep(delayMs)
  }
  // The same product can surface on two pages when the ranking shifts mid-crawl.
  return [...new Map(out.map((h) => [h.code, h])).values()]
}

/** "100008803_ST" or "100008803" both work; the suffix is tried when absent. */
const candidates = (code: string): string[] =>
  /_[A-Z]+$/.test(code) ? [code] : [`${code}_ST`, `${code}_KG`]

export const numericId = (code: string): number => Number(code.replace(/_[A-Z]+$/, ''))

export async function getProduct(
  code: string,
  options: { refresh?: boolean; density?: number | null; nameHint?: string } = {},
): Promise<WillysProduct> {
  const raw = await fetchRaw(code, options.refresh ?? false)
  const listing = listingOf(raw, code)
  const { name, manufacturer, displayVolume } = listing
  // Some labels carry a per-portion table first (Wasa: per slice) and the
  // per-100 table second. Take the per-100 one; keep the portion as a hint.
  const headers = (raw['nutrientHeaders'] as Record<string, unknown>[] | undefined) ?? []
  const header = headers.find((h) => String(h['nutrientBasisQuantity']) === '100') ?? headers[0]
  const portion = headers.find(
    (h) => h !== header && String(h['nutrientBasisQuantityMeasurementUnitCode']) === 'gram',
  )
  const portionGrams = portion ? Number(portion['nutrientBasisQuantity']) || null : null
  const details = (header?.['nutrientDetails'] as RawNutrient[] | undefined) ?? []
  const basisQty = String(header?.['nutrientBasisQuantity'] ?? '100')
  const basisUnit = String(header?.['nutrientBasisQuantityMeasurementUnitCode'] ?? 'gram')
  const description = [manufacturer, name, displayVolume].filter(Boolean).join(' ')

  if (basisQty !== '100') {
    throw new Error(`${description}: näringsdeklarationen är per ${basisQty} ${basisUnit}, inte per 100 — hantera för hand.`)
  }

  let per100g = extractNutrients(details, description)
  let basisNote: string | null = null
  if (basisUnit === 'milliliter') {
    // Label is per 100 ml. Per 100 g = per 100 ml / density (g/ml).
    const found =
      options.density != null
        ? { key: 'angiven', density: options.density }
        : tableDensity(name) ?? (options.nameHint ? tableDensity(options.nameHint) : null)
    if (!found) {
      throw new Error(
        `${description}: etiketten är per 100 ml och ingen täthet är känd. ` +
          `Lägg till en täthet i DENSITY_G_PER_ML i src/units.ts eller ange density.`,
      )
    }
    per100g = scaleToGrams(per100g, 100 / found.density)
    basisNote = `Etiketten är per 100 ml; omräknad till per 100 g med ${String(found.density).replace('.', ',')} g/ml (${found.key === 'angiven' ? 'angiven täthet' : `täthetstabell: "${found.key}"`}).`
  }

  return {
    code: String(raw['code'] ?? code),
    id: numericId(String(raw['code'] ?? code)),
    name,
    manufacturer,
    displayVolume,
    description,
    ingredients: String(raw['ingredients'] ?? ''),
    basisUnit,
    per100g,
    basisNote,
    categoryPath: listing.categoryPath,
    imageUrl: listing.imageUrl,
    portionGrams,
    cookMinutes: listing.cookMinutes,
    price: listing.price,
  }
}

/** The product JSON, from the cache unless `refresh`. Throws if Willys has no such code. */
async function fetchRaw(code: string, refresh: boolean): Promise<Record<string, unknown>> {
  mkdirSync(CACHE_DIR, { recursive: true })
  const cachePath = join(CACHE_DIR, `${numericId(code)}.json`)
  if (!refresh && existsSync(cachePath)) return JSON.parse(readFileSync(cachePath, 'utf8'))
  for (const candidate of candidates(code)) {
    const { status, json } = await request(`${SITE}/axfood/rest/p/${candidate}`)
    if (status === 200 && json) {
      writeFileSync(cachePath, JSON.stringify(json, null, 2))
      return json as Record<string, unknown>
    }
  }
  throw new Error(`Willys: ingen produkt med kod ${code} (provade ${candidates(code).join(', ')}).`)
}

export type WillysPrice = {
  /** Shelf price in kronor, per `unit`. */
  value: number
  /** "kr/st", or "kr/kg" for a product sold by weight. */
  unit: string
  /** "64,81 kr/kg" — Willys' own comparison price. */
  compare: string
}

export type WillysListing = {
  code: string
  name: string
  manufacturer: string
  displayVolume: string
  categoryPath: string[]
  imageUrl: string | null
  /** Minutes to cook or bake it, from–to, as the packet says. */
  cookMinutes: [number, number] | null
  price: WillysPrice | null
}

/**
 * How long the packet says to cook or bake it: "Kokas 8-9 minuter", "Koktid 8", "Grädda … i ugnen …
 * 10–12 minuter". The first time in it is the cooking, what comes after is resting. Null when it gives
 * none, or is not read safely (the shop's answer is cut off after some 200 characters): rice steeped for hours, tortillas in seconds and foil.
 */
export function cookMinutesIn(text: string): [number, number] | null {
  if (/förkokning|sek\b|sekunder|folie|frysta \d/i.test(text)) return null
  const m = /(\d+)\s*(?:[-–]\s*(\d+)\s*)?min/i.exec(text) ?? /koktid:?\s*(\d+)(?:\s*[-–]\s*(\d+))?/i.exec(text)
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null
}

function listingOf(raw: Record<string, unknown>, code: string): WillysListing {
  const name = String(raw['name'] ?? code)
  const priceValue = typeof raw['priceValue'] === 'number' ? raw['priceValue'] : null
  const compare = raw['comparePrice'] ? `${String(raw['comparePrice'])}/${String(raw['comparePriceUnit'] ?? '')}` : ''
  return {
    code: String(raw['code'] ?? code),
    name,
    manufacturer: String(raw['manufacturer'] ?? ''),
    displayVolume: String(raw['displayVolume'] ?? ''),
    categoryPath: ((raw['breadcrumbs'] as { name?: string }[] | undefined) ?? [])
      .map((b) => String(b.name ?? ''))
      // The last crumb is the product itself; the path is only its categories.
      .filter((n) => n && n !== 'Alla varor' && n !== name),
    imageUrl: ((raw['image'] as { url?: string } | undefined)?.url as string | undefined) ?? null,
    cookMinutes: cookMinutesIn(String(raw['preparationDescription'] ?? '')),
    price: priceValue === null ? null : { value: priceValue, unit: String(raw['priceUnit'] ?? 'kr/st'), compare },
  }
}

/**
 * Everything but the nutrition: name, brand, size, category, packshot, price.
 * For a product whose label has no energy figure (some honey), which
 * `getProduct` rejects but a shelf still wants to show.
 */
export async function getListing(code: string, options: { refresh?: boolean } = {}): Promise<WillysListing> {
  return listingOf(await fetchRaw(code, options.refresh ?? false), code)
}

export const productUrl = (id: number | string): string => `${SITE}/produkt/${numericId(String(id))}_ST`

/** Any JSON path on willys.se, through the same pacing and block detection; for probing the API. */
export const getJson = async (pathAndQuery: string): Promise<unknown> => (await request(`${SITE}${pathAndQuery}`)).json

/**
 * A session with one store chosen, as the shop front does it (found 2026-10-30): the
 * store lives in the session, not in a parameter. An anonymous session gets a CSRF
 * token, activates the store, and from then on search lists only what that store sells
 * and `/axfood/rest/p/<code>` answers 404 for a product it does not carry. Same pacing
 * and block detection as every other request; one session per process.
 */
export class StoreSession {
  private readonly jar: Jar = new Map()

  private constructor(readonly storeId: string) {}

  static async open(storeId: string): Promise<StoreSession> {
    const session = new StoreSession(storeId)
    await session.activate()
    return session
  }

  private async activate(): Promise<void> {
    this.jar.clear()
    const { json: token } = await request(`${SITE}/axfood/rest/v2/csrf-token`, { jar: this.jar })
    if (typeof token !== 'string') throw new Error('Willys gav ingen CSRF-nyckel.')
    const params = new URLSearchParams({ storeId: this.storeId, activelySelected: 'true', forceAsPickingStore: 'false' })
    const response = await paced(`${SITE}/axfood/rest/v2/store/activate?${params}`, {
      method: 'POST',
      headers: { 'X-CSRF-Token': token },
      jar: this.jar,
    })
    if (response.status === 403 || response.status === 429) throw new WillysBlockedError(`HTTP ${response.status}`)
    if (!response.ok) throw new Error(`Willys: kunde inte välja butik ${this.storeId} (HTTP ${response.status}).`)
    if (!(await this.isActive())) throw new Error(`Willys: butik ${this.storeId} valdes men är inte aktiv i sessionen.`)
  }

  /** Whether the session still has this store; a lost session falls back to the default store. */
  async isActive(): Promise<boolean> {
    const { json } = await request(`${SITE}/axfood/rest/v2/store/active`, { jar: this.jar })
    return new RegExp(`(^|\\D)${this.storeId}(\\D|$)`).test(JSON.stringify(json ?? ''))
  }

  /** Start over with a fresh session, when `isActive` says the store was lost. */
  reopen = () => this.activate()

  search = (query: string) => searchAll(query, { jar: this.jar })

  /** True if the store sells the product, false on 404. The code with its suffix ("…_ST"). */
  async carries(code: string): Promise<boolean> {
    const { status } = await request(`${SITE}/axfood/rest/p/${code}`, { jar: this.jar })
    return status === 200
  }
}
