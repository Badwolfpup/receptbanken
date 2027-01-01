/**
 * Citygross client (2026-11-28) — the reserve store, for what Willys does not sell.
 *
 * Unofficial: the JSON citygross.se's own shop front uses, found in its JavaScript. No key,
 * no login. Two calls:
 *
 *   GET /api/v1/Loop54/search?SearchQuery=<query>&take=N   product list, labels included
 *   GET /api/v1/Loop54/products/<code>                      one product (items[0])
 *
 * Citygross buys through Axfood, so its product codes are Willys' codes ("101274037_ST" is
 * Garant Kapris at both). A product Willys sells stays a Willys entry; this is for the rest,
 * stored with `fdcDataType: 'Citygross'` and the numeric code in `fdcId`.
 *
 * Nutrients are in `foodAndBeverageExtension.nutrientInformations`, by GS1 type code
 * (ENER- in kilokalori, FAT, FASAT, CHOAVL, SUGER-, FIBGT, PRO-, SALTEQ). Salt becomes sodium
 * at 393 mg per gram, as for Willys. Same manners as the Willys client: 2–3 s between
 * requests, everything cached, a 403/429 or HTML where JSON was expected stops the run.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { home } from './net.ts'
import { DATA_DIR } from './paths.ts'
import { NutrientsSchema, scaleToGrams, type FdcDataType, type Nutrients } from '../../src/schema.ts'
import { tableDensity } from '../../src/units.ts'

const SITE = home('citygross', 'https://www.citygross.se')
const API = `${SITE}/api/v1/Loop54`
const CACHE_DIR = join(DATA_DIR, '.cache', 'citygross')
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (receptbank, local)', Accept: 'application/json' }
const SODIUM_MG_PER_G_SALT = 393

export const CITYGROSS_DATA_TYPE: FdcDataType = 'Citygross'

export type CitygrossHit = { code: string; name: string; brand: string; size: string; category: string }

export type CitygrossProduct = {
  code: string
  id: number
  name: string
  brand: string
  /** "Garant Kapris Medelstora 205/120G", stored as fdcDescription. */
  description: string
  per100g: Nutrients
  /** Set when the label was per 100 ml and was converted with a density. */
  basisNote: string | null
  imageUrl: string | null
}

export class CitygrossBlockedError extends Error {
  constructor(detail: string) {
    super(`Citygross verkar spärra (${detail}). Körningen stoppad; allt hämtat är cachat — vänta och kör igen.`)
    this.name = 'CitygrossBlockedError'
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let lastRequestAt = 0

async function request(url: string): Promise<unknown> {
  const wait = lastRequestAt + 2000 + Math.random() * 1000 - Date.now()
  if (wait > 0) await sleep(wait)
  try {
    const response = await fetch(url, { headers: HEADERS })
    if (response.status === 403 || response.status === 429) throw new CitygrossBlockedError(`HTTP ${response.status}`)
    const text = await response.text()
    if (text.trimStart().startsWith('<')) throw new CitygrossBlockedError('en webbsida i stället för JSON')
    if (!response.ok) throw new Error(`Citygross svarade ${response.status}: ${text.slice(0, 120)}`)
    return JSON.parse(text)
  } finally {
    lastRequestAt = Date.now()
  }
}

type Raw = Record<string, unknown>

const numericId = (code: string): number => Number(code.replace(/_[A-Z]+$/, ''))

export async function searchProducts(query: string, take = 20): Promise<CitygrossHit[]> {
  const params = new URLSearchParams({ SearchQuery: query, take: String(take) })
  const json = (await request(`${API}/search?${params}`)) as { searchResults?: { products?: Raw[] } }
  return (json.searchResults?.products ?? []).map((p) => ({
    code: String(p['id'] ?? ''),
    name: String(p['name'] ?? ''),
    brand: String(p['brand'] ?? ''),
    size: String(p['descriptiveSize'] ?? ''),
    category: [p['superCategory'], p['category']].filter(Boolean).join(' / '),
  }))
}

/** One product, from the cache unless `refresh`. "101274037" tries _ST, then _KG. */
async function fetchRaw(code: string, refresh: boolean): Promise<Raw> {
  mkdirSync(CACHE_DIR, { recursive: true })
  for (const candidate of /_[A-Z]+$/.test(code) ? [code] : [`${code}_ST`, `${code}_KG`]) {
    const file = join(CACHE_DIR, `${candidate}.json`)
    if (!refresh && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as Raw
    const json = (await request(`${API}/products/${encodeURIComponent(candidate)}`)) as { items?: Raw[] }
    const item = json.items?.find((i) => String(i['id']) === candidate)
    if (item) {
      writeFileSync(file, JSON.stringify(item))
      return item
    }
  }
  throw new Error(`Citygross har ingen vara ${code}.`)
}

type RawNutrient = { typeCode?: string; unitOfMeasure?: string; value?: number }

export async function getProduct(
  code: string,
  options: { refresh?: boolean; density?: number | null; nameHint?: string } = {},
): Promise<CitygrossProduct> {
  const raw = await fetchRaw(code, options.refresh ?? false)
  const name = String(raw['name'] ?? '')
  const brand = String(raw['brand'] ?? '')
  const size = String(raw['descriptiveSize'] ?? '')
  const titleBrand = brand ? brand.charAt(0) + brand.slice(1).toLowerCase() : ''
  const description = [titleBrand, name, size].filter(Boolean).join(' ')
  const infos =
    ((raw['foodAndBeverageExtension'] as Raw | undefined)?.['nutrientInformations'] as Raw[] | undefined) ?? []
  // The unprepared per-100 table; a label can also carry one for the prepared food.
  const info =
    infos.find((i) => Number(i['nutrientBasisQuantity']) === 100 && Number(i['preparationState'] ?? 0) === 0) ??
    infos.find((i) => Number(i['nutrientBasisQuantity']) === 100)
  if (!info) throw new Error(`${description}: ingen näringsdeklaration per 100 hos Citygross.`)
  const list = (info['nutrients'] as RawNutrient[] | undefined) ?? []
  const pick = (type: string, unit = 'gram'): number | null => {
    const row = list.find((n) => n.typeCode === type && n.unitOfMeasure === unit)
    return row && typeof row.value === 'number' ? row.value : null
  }
  const kcal = pick('ENER-', 'kilokalori')
  if (kcal === null) throw new Error(`${description}: ingen energi i kcal i näringsdeklarationen.`)
  const r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100)
  const salt = pick('SALTEQ')
  let per100g = NutrientsSchema.parse({
    kcal,
    protein: pick('PRO-') ?? 0,
    carbs: pick('CHOAVL') ?? 0,
    fat: pick('FAT') ?? 0,
    fiber: r2(pick('FIBGT')),
    sugar: r2(pick('SUGER-')),
    satFat: r2(pick('FASAT')),
    sodium: salt === null ? null : r2(salt * SODIUM_MG_PER_G_SALT),
  })

  let basisNote: string | null = null
  if (String(info['nutrientBasisQuantityUnit']).toLowerCase().startsWith('milli')) {
    const found =
      options.density != null
        ? { key: 'angiven', density: options.density }
        : (tableDensity(name) ?? (options.nameHint ? tableDensity(options.nameHint) : null))
    if (!found) {
      throw new Error(`${description}: etiketten är per 100 ml och ingen täthet är känd — ange density.`)
    }
    per100g = scaleToGrams(per100g, 100 / found.density)
    basisNote = `Etiketten är per 100 ml; omräknad till per 100 g med ${String(found.density).replace('.', ',')} g/ml (${found.key === 'angiven' ? 'angiven täthet' : `täthetstabell: "${found.key}"`}).`
  }

  const images = (raw['images'] as { url?: string }[] | undefined) ?? []
  return {
    code: String(raw['id']),
    id: numericId(String(raw['id'])),
    name,
    brand,
    description,
    per100g,
    basisNote,
    imageUrl: images[0]?.url ? `${SITE}/images/products/${images[0].url}?w=500` : null,
  }
}
