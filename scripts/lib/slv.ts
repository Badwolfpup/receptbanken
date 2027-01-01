/**
 * Livsmedelsverket (the Swedish Food Agency) client — Livsmedelsdatabasen via
 * the open API at dataportal.livsmedelsverket.se. No key, no quota, Swedish names.
 *
 * Same two jobs as the USDA client: find the right record, and turn its nutrient
 * list into the per-100g profile the recipe schema wants. Records are identified
 * by `nummer` (the "livsmedelsnummer"), which is stored in `fdcId` with
 * `fdcDataType: 'Livsmedelsverket'` — see the schema for why the field keeps its
 * old name.
 *
 * What it does not have: portion sizes. Livsmedelsverket reports per 100 g of
 * edible part and nothing else, so "1 gul lök" and "1 dl mjölk" need `pieceGrams`
 * or `density` on the pantry entry (or the density table in src/units.ts). The
 * migration from USDA carried those over from the USDA portion tables, so
 * nothing that used to resolve stopped resolving.
 *
 * There is no search endpoint either. The full list (~2 600 foods) is one
 * request and is cached for a day, then filtered locally.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { home } from './net.ts'
import { DATA_DIR } from './paths.ts'
import { NutrientsSchema, type Nutrients, type FdcDataType } from '../../src/schema.ts'

const API = home('slv', 'https://dataportal.livsmedelsverket.se/livsmedel/api/v1')
const CACHE_DIR = join(DATA_DIR, '.cache', 'slv')
/** sprak=1 is Swedish; 2 gives English names, which we never want stored. */
const LANG = 'sprak=1'

export const SLV_DATA_TYPE: FdcDataType = 'Livsmedelsverket'

/**
 * EuroFIR component codes. Energy appears twice under ENERC (kJ and kcal) and is
 * told apart by unit, so the unit check in pickComponent is load-bearing.
 */
const COMPONENT_CODES: Readonly<Record<keyof Nutrients, string>> = {
  kcal: 'ENERC',
  protein: 'PROT',
  carbs: 'CHO',
  fat: 'FAT',
  fiber: 'FIBT',
  sugar: 'SUGAR',
  satFat: 'FASAT',
  sodium: 'NA',
}

const EXPECTED_UNIT: Readonly<Record<keyof Nutrients, string>> = {
  kcal: 'kcal', protein: 'g', carbs: 'g', fat: 'g',
  fiber: 'g', sugar: 'g', satFat: 'g', sodium: 'mg',
}

export type SlvFood = {
  /** Livsmedelsnummer. */
  nummer: number
  namn: string
  /** "Analyserat" or "Beräknat" — measured in a lab, or computed from a recipe. */
  livsmedelsTyp: string
  per100g: Nutrients
}

export type SlvListEntry = {
  nummer: number
  namn: string
  livsmedelsTyp: string
}

// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** GET with a few retries for network blips. The API itself has been reliable. */
async function request(url: string): Promise<unknown> {
  const maxAttempts = 5
  let lastError = ''
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(url)
      if (response.ok) return response.json()
      const body = await response.text()
      lastError = `${response.status}: ${body.slice(0, 160)}`
      if (response.status === 404) break
    } catch (error) {
      lastError = `network: ${(error as Error).message}`
    }
    if (attempt < maxAttempts - 1) await sleep(500 * (attempt + 1))
  }
  throw new Error(`Livsmedelsverket ${lastError}`)
}

type RawNutrient = {
  euroFIRkod?: string
  namn?: string
  varde?: number
  enhet?: string
}

/** The component in the unit we store it in, or null if the record lacks it. */
function pickComponent(list: readonly RawNutrient[], key: keyof Nutrients): number | null {
  const code = COMPONENT_CODES[key]
  const expected = EXPECTED_UNIT[key]
  const found = list.find(
    (n) =>
      n.euroFIRkod === code &&
      (n.enhet ?? '').toLowerCase() === expected &&
      typeof n.varde === 'number',
  )
  return found ? found.varde! : null
}

const round2 = (n: number | null): number | null => (n === null ? null : Math.round(n * 100) / 100)

function extractNutrients(list: readonly RawNutrient[], label: string): Nutrients {
  const pick = (key: keyof Nutrients) => round2(pickComponent(list, key))
  const kcal = pick('kcal')
  if (kcal === null) {
    throw new Error(`${label}: inget energivärde i kcal (ENERC) i svaret från Livsmedelsverket.`)
  }
  return NutrientsSchema.parse({
    kcal,
    // Macros are required by the schema; 0 is the honest reading of "measured
    // and absent" for water or salt, and a real food without them is a bad match.
    protein: pick('protein') ?? 0,
    carbs: pick('carbs') ?? 0,
    fat: pick('fat') ?? 0,
    fiber: pick('fiber'),
    sugar: pick('sugar'),
    satFat: pick('satFat'),
    sodium: pick('sodium'),
  })
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const LIST_CACHE = join(CACHE_DIR, 'livsmedel.json')
const LIST_MAX_AGE_MS = 24 * 60 * 60 * 1000

/** Every food in the database — one request, cached for a day. */
export async function listFoods(options: { refresh?: boolean } = {}): Promise<SlvListEntry[]> {
  mkdirSync(CACHE_DIR, { recursive: true })
  const fresh =
    existsSync(LIST_CACHE) && Date.now() - statSync(LIST_CACHE).mtimeMs < LIST_MAX_AGE_MS
  if (!options.refresh && fresh) {
    return JSON.parse(readFileSync(LIST_CACHE, 'utf8')) as SlvListEntry[]
  }

  const raw = (await request(`${API}/livsmedel?offset=0&limit=5000&${LANG}`)) as {
    livsmedel?: Record<string, unknown>[]
  }
  const list: SlvListEntry[] = (raw.livsmedel ?? []).map((f) => ({
    nummer: Number(f['nummer']),
    namn: String(f['namn'] ?? ''),
    livsmedelsTyp: String(f['livsmedelsTyp'] ?? ''),
  }))
  writeFileSync(LIST_CACHE, JSON.stringify(list, null, 2))
  return list
}

/**
 * Local substring search: every word in the query must occur in the name.
 * Analysed foods sort before calculated ones, and shorter names — the plain
 * ingredient rather than a dish containing it — sort first within each group.
 */
export async function searchFoods(query: string): Promise<SlvListEntry[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const list = await listFoods()
  const typeRank = (t: string) => (t === 'Analyserat' ? 0 : 1)
  return list
    .filter((f) => {
      const name = f.namn.toLowerCase()
      return words.every((w) => name.includes(w))
    })
    .sort(
      (a, b) =>
        typeRank(a.livsmedelsTyp) - typeRank(b.livsmedelsTyp) || a.namn.length - b.namn.length,
    )
}

export async function getFood(nummer: number, options: { refresh?: boolean } = {}): Promise<SlvFood> {
  mkdirSync(CACHE_DIR, { recursive: true })
  const cachePath = join(CACHE_DIR, `${nummer}.json`)

  let raw: { food: Record<string, unknown>; nutrients: RawNutrient[] }
  if (!options.refresh && existsSync(cachePath)) {
    raw = JSON.parse(readFileSync(cachePath, 'utf8'))
  } else {
    const food = (await request(`${API}/livsmedel/${nummer}?${LANG}`)) as Record<string, unknown>
    const nutrients = (await request(`${API}/livsmedel/${nummer}/naringsvarden?${LANG}`)) as RawNutrient[]
    raw = { food, nutrients }
    writeFileSync(cachePath, JSON.stringify(raw, null, 2))
  }

  const namn = String(raw.food['namn'] ?? `livsmedelsnummer ${nummer}`)
  return {
    nummer,
    namn,
    livsmedelsTyp: String(raw.food['livsmedelsTyp'] ?? ''),
    per100g: extractNutrients(raw.nutrients, namn),
  }
}
