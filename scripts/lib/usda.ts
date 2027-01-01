/**
 * USDA FoodData Central client.
 *
 * Two jobs: find the right food record, and turn its nutrient list into the
 * per-100g profile the recipe schema wants. Detail responses are cached on disk
 * because rebuilding a recipe shouldn't cost quota (1,000 requests/hour) and the
 * underlying data changes about twice a year.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { home } from './net.ts'
import { requireEnv } from './env.ts'
import { DATA_DIR } from './paths.ts'
import { NutrientsSchema, type Nutrients } from '../../src/schema.ts'
import type { FdcDataType } from '../../src/schema.ts'

const API = home('usda', 'https://api.nal.usda.gov/fdc/v1')
const CACHE_DIR = join(DATA_DIR, '.cache', 'usda')

/**
 * Dataset preference for generic ingredients, best first.
 *
 * Foundation is the modern, lab-analysed set. SR Legacy is the older but broad and
 * well-curated standard reference. Survey (FNDDS) is built for dietary recall and
 * covers prepared dishes. Branded is manufacturer-submitted, unreviewed, and full
 * of near-duplicates — useful only for an actual packaged product.
 */
export const DATA_TYPE_PRIORITY: readonly FdcDataType[] = [
  'Foundation',
  'SR Legacy',
  'Survey (FNDDS)',
  'Branded',
]

/**
 * What a search actually asks for unless told otherwise.
 *
 * Survey and Branded are both excluded by default, for different reasons.
 * Branded is manufacturer-submitted noise for any generic ingredient. Survey is
 * excluded because including it makes the request itself unreliable — see the
 * comment on `request` — and because it describes prepared dishes rather than the
 * raw ingredients a recipe is built from. Both can be opted back in.
 */
export const DEFAULT_SEARCH_TYPES: readonly FdcDataType[] = ['Foundation', 'SR Legacy']

/**
 * FDC nutrient ids, in fallback order.
 *
 * Energy needs a chain. SR Legacy carries 1008 (Energy, kcal), but many Foundation
 * foods carry no 1008 at all — only Atwater-derived values: 2047 (General Factors,
 * the familiar 4/4/9) and 2048 (Specific Factors, tuned per food).
 *
 * 2047 is preferred over 2048 despite Specific Factors being the more precise
 * measure, because the calorie figure has to reconcile with the macros displayed
 * beside it. Foundation chicken thigh (fdcId 2646171) reports 18.61 g protein,
 * 7.92 g fat, 0 g carbs — which is 145.8 kcal by 4/4/9, matching 2047's 144.07 but
 * not 2048's 149.31. Storing the Specific figure would make every recipe look like
 * it had an arithmetic error to anyone checking the maths by hand, and would also
 * disagree with the packet in front of them.
 */
const NUTRIENT_IDS: Readonly<Record<keyof Nutrients, readonly number[]>> = {
  kcal: [1008, 2047, 2048],
  protein: [1003],
  carbs: [1005],
  fat: [1004],
  fiber: [1079],
  sugar: [2000, 1063],
  satFat: [1258],
  sodium: [1093],
}

/** Nutrients we refuse to accept in the wrong unit rather than silently mis-scale. */
const EXPECTED_UNIT: Readonly<Record<keyof Nutrients, string>> = {
  kcal: 'kcal', protein: 'g', carbs: 'g', fat: 'g',
  fiber: 'g', sugar: 'g', satFat: 'g', sodium: 'mg',
}

export type UsdaPortion = {
  gramWeight: number
  amount: number
  modifier: string | null
  measureUnitName: string | null
  portionDescription: string | null
}

export type UsdaFood = {
  fdcId: number
  description: string
  dataType: FdcDataType
  brandOwner: string | null
  per100g: Nutrients
  portions: UsdaPortion[]
}

export type UsdaSearchHit = {
  fdcId: number
  description: string
  dataType: FdcDataType
  brandOwner: string | null
  kcal: number | null
}

// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * GET with retries.
 *
 * The 400 retry is not defensive padding — it works around a real, measured USDA
 * bug. Any search whose `dataType` includes the literal "Survey (FNDDS)" is
 * rejected by nginx with a 400 roughly half the time, while the identical URL
 * succeeds on the next attempt. Measured 22 Aug 2026: 6/6 success without that
 * value, ~50% failure with it, across every encoding of the parentheses (`+`,
 * `%20`, comma-joined, repeated params). The parentheses appear to trip a request
 * filter on some fraction of USDA's load-balanced nodes.
 *
 * So a 400 here is not reliable evidence of a malformed request, and retrying is
 * the only way to use the Survey dataset at all. Genuinely bad requests just cost
 * six attempts before surfacing.
 */
async function request(url: string): Promise<unknown> {
  const maxAttempts = 10
  let lastError = ''
  let used = 0

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    used = attempt + 1

    let response: Response
    try {
      response = await fetch(url)
    } catch (error) {
      // Connection-level failure, not an answer from USDA. Building a fourteen
      // ingredient recipe makes fourteen calls, and one flaky moment should not
      // discard the other thirteen.
      lastError = `network: ${(error as Error).message}`
      if (attempt < maxAttempts - 1) await sleep(500 * (attempt + 1))
      continue
    }

    if (response.ok) return response.json()

    if (response.status === 429) {
      // Hourly quota (1,000/hr). Back off properly rather than hammering it.
      const wait = 2000 * 2 ** attempt
      console.error(`  USDA rate limited, retrying in ${wait / 1000}s...`)
      await sleep(wait)
      continue
    }

    const body = await response.text()

    /*
     * USDA's gateway misroutes a large share of requests to their Angular web app
     * instead of the API, and the web app answers 404 with its HTML shell. Measured
     * 22 Aug 2026: 27 of 60 detail requests (45%) came back 404, and all 27 carried
     * HTML rather than a JSON error — for records that plainly exist.
     *
     * The body tells the two cases apart precisely. Across 10 attempts each:
     *   175167 (exists)         -> only 200 or 404/html, never once 404/json
     *   330137, 746782 (absent) -> never 200, and 404/json appears repeatedly
     *
     * So an HTML error body means the request never reached the API and must be
     * retried; a JSON 404 is a real answer and is reported straight away. Without
     * this, roughly half of all recipe builds fail on a healthy ingredient.
     */
    const misrouted = /^\s*(<!doctype|<html)/i.test(body)

    lastError = misrouted
      ? `${response.status}: request was served the FDC website instead of the API`
      : `${response.status}${response.status === 404 ? ' (no such fdcId)' : ''}: ${body.slice(0, 160)}`

    if (misrouted) {
      if (attempt < maxAttempts - 1) await sleep(250 * (attempt + 1))
      continue
    }

    // 404 and 403 with a real API body are settled answers; 400 and 5xx are the
    // flaky classes (see the Survey (FNDDS) note above).
    if (response.status !== 400 && response.status < 500) break
    if (attempt < maxAttempts - 1) await sleep(300 * (attempt + 1))
  }

  throw new Error(`USDA ${lastError} (${used} attempt${used === 1 ? '' : 's'})`)
}

// ---------------------------------------------------------------------------
// Nutrient extraction
// ---------------------------------------------------------------------------

type RawNutrient = {
  id: number
  unitName: string
  amount: number
}

/**
 * Flattens both response shapes into one list. Search results inline `nutrientId`
 * and `value`; detail responses nest under `nutrient` with `amount`. Category rows
 * such as "Proximates" carry no amount at all and are dropped.
 */
function readNutrients(raw: unknown): RawNutrient[] {
  const list = (raw as { foodNutrients?: unknown[] }).foodNutrients ?? []
  const out: RawNutrient[] = []

  for (const entry of list) {
    const e = entry as Record<string, unknown>
    const nested = e['nutrient'] as Record<string, unknown> | undefined

    const id = Number(nested?.['id'] ?? e['nutrientId'])
    const unitName = String(nested?.['unitName'] ?? e['unitName'] ?? '')
    const rawAmount = e['amount'] ?? e['value']

    if (!Number.isFinite(id) || rawAmount === null || rawAmount === undefined) continue
    const amount = Number(rawAmount)
    if (!Number.isFinite(amount)) continue

    out.push({ id, unitName, amount })
  }
  return out
}

const indexById = (nutrients: readonly RawNutrient[]): Map<number, RawNutrient> => {
  const byId = new Map<number, RawNutrient>()
  for (const n of nutrients) if (!byId.has(n.id)) byId.set(n.id, n)
  return byId
}

/**
 * Resolve one nutrient by trying its ids in *our* priority order — not the order
 * USDA happens to list them in. Search results and detail responses list nutrients
 * differently, and honouring the response order would mean a food could be chosen
 * on one energy figure and stored with another.
 */
function pickNutrient(
  byId: Map<number, RawNutrient>,
  key: keyof Nutrients,
  label: string,
): number | null {
  for (const id of NUTRIENT_IDS[key]) {
    const found = byId.get(id)
    if (!found) continue
    const expected = EXPECTED_UNIT[key]
    if (found.unitName.toLowerCase() !== expected.toLowerCase()) {
      console.error(
        `  warn  ${label}: nutrient ${id} (${key}) is in "${found.unitName}", expected "${expected}" — skipped`,
      )
      continue
    }
    return found.amount
  }
  return null
}

/** USDA reports to absurd precision (149.306475 kcal). Two decimals is past any real accuracy. */
const round2 = (n: number | null): number | null => (n === null ? null : Math.round(n * 100) / 100)

function extractNutrients(raw: unknown, label: string): Nutrients {
  const byId = indexById(readNutrients(raw))
  const pick = (key: keyof Nutrients) => round2(pickNutrient(byId, key, label))

  const kcal = pick('kcal')
  if (kcal === null) {
    throw new Error(
      `${label}: no usable energy value (tried FDC ids ${NUTRIENT_IDS.kcal.join(', ')}). ` +
        `Pick a different fdcId.`,
    )
  }

  return NutrientsSchema.parse({
    kcal,
    // Macros are required by the schema. A food genuinely reporting no protein
    // record is almost always a bad match, but 0 is the honest reading of
    // "measured and absent" for things like salt or water.
    protein: pick('protein') ?? 0,
    carbs: pick('carbs') ?? 0,
    fat: pick('fat') ?? 0,
    fiber: pick('fiber'),
    sugar: pick('sugar'),
    satFat: pick('satFat'),
    sodium: pick('sodium'),
  })
}

function readPortions(raw: unknown): UsdaPortion[] {
  const list = (raw as { foodPortions?: unknown[] }).foodPortions ?? []
  const out: UsdaPortion[] = []

  for (const entry of list) {
    const e = entry as Record<string, unknown>
    const gramWeight = Number(e['gramWeight'])
    if (!Number.isFinite(gramWeight) || gramWeight <= 0) continue

    const measureUnit = e['measureUnit'] as { name?: string } | undefined
    const name = measureUnit?.name
    out.push({
      gramWeight,
      amount: Number(e['amount']) || 1,
      modifier: (e['modifier'] as string) ?? null,
      // SR Legacy fills this with the literal string "undetermined" — treat as absent.
      measureUnitName: name && name !== 'undetermined' ? name : null,
      portionDescription: (e['portionDescription'] as string) ?? null,
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function searchFoods(
  query: string,
  options: { dataTypes?: readonly FdcDataType[]; pageSize?: number } = {},
): Promise<UsdaSearchHit[]> {
  const key = requireEnv('USDA_API_KEY')
  const dataTypes = options.dataTypes ?? DEFAULT_SEARCH_TYPES
  const params = new URLSearchParams({
    api_key: key,
    query,
    pageSize: String(options.pageSize ?? 25),
    dataType: dataTypes.join(','),
  })

  const raw = (await request(`${API}/foods/search?${params}`)) as { foods?: unknown[] }
  const hits: UsdaSearchHit[] = []

  for (const food of raw.foods ?? []) {
    const f = food as Record<string, unknown>
    const description = String(f['description'] ?? '')
    hits.push({
      fdcId: Number(f['fdcId']),
      description,
      dataType: (f['dataType'] as FdcDataType) ?? null,
      brandOwner: (f['brandOwner'] as string) ?? null,
      // Same priority as extractNutrients, so the kcal shown here is the kcal stored later.
      kcal: round2(pickNutrient(indexById(readNutrients(f)), 'kcal', description)),
    })
  }

  // USDA's relevance ranking ignores data quality, so re-sort by dataset trust.
  const rank = (t: FdcDataType) => {
    const i = DATA_TYPE_PRIORITY.indexOf(t)
    return i === -1 ? DATA_TYPE_PRIORITY.length : i
  }
  return hits.sort((a, b) => rank(a.dataType) - rank(b.dataType))
}

export async function getFood(fdcId: number, options: { refresh?: boolean } = {}): Promise<UsdaFood> {
  mkdirSync(CACHE_DIR, { recursive: true })
  const cachePath = join(CACHE_DIR, `${fdcId}.json`)

  let raw: unknown
  if (!options.refresh && existsSync(cachePath)) {
    raw = JSON.parse(readFileSync(cachePath, 'utf8'))
  } else {
    const key = requireEnv('USDA_API_KEY')
    raw = await request(`${API}/food/${fdcId}?api_key=${key}`)
    writeFileSync(cachePath, JSON.stringify(raw, null, 2))
  }

  const r = raw as Record<string, unknown>
  const description = String(r['description'] ?? `fdcId ${fdcId}`)

  return {
    fdcId,
    description,
    dataType: (r['dataType'] as FdcDataType) ?? null,
    brandOwner: (r['brandOwner'] as string) ?? null,
    per100g: extractNutrients(raw, description),
    portions: readPortions(raw),
  }
}
