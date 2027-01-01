/**
 * ReceptAPI (receptapi.se) — Swedish recipes as structured data.
 *
 * ~11 800 recipes gathered from ICA, Arla, Tasteline and others: ingredient
 * lines already parsed into amount, unit and a normalised ingredient (whose
 * slug is often exactly a saved-ingredient id here), servings, times, steps
 * rewritten in ReceptAPI's own words, and a link to the original. No ratings;
 * those come from the original page (see `originRating`).
 *
 * Used without a key: 50 requests a day per IP, attribution required — every
 * imported recipe records "via ReceptAPI" and the original source. Responses
 * are cached in data/.cache/receptapi/, so looking at a recipe twice costs one
 * request. A search is asked again when it is a week old and someone makes it (2026-12-29, the user);
 * a recipe is kept for good.
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR } from './paths.ts'
import type { ClipSpec } from '../../src/schema.ts'
import { readOpened } from './opened.ts'
import { asRapi, isWritten, readWritten } from './written.ts'

const API = 'https://receptapi.se/api/v1'
const CACHE_DIR = join(DATA_DIR, '.cache', 'receptapi')
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (receptbank, local)', Accept: 'application/json' }

export type RapiIngredient = {
  position: number
  raw_text: string
  amount: number | null
  unit: string | null
  note: string | null
  group: string | null
  ingredient: { slug: string; name_sv: string; category: string; allergens: string[] } | null
}

export type RapiRecipe = {
  slug: string
  title: string
  description: string | null
  servings: number | null
  total_minutes: number | null
  active_minutes: number | null
  difficulty: string | null
  category: string | null
  cuisine: string | null
  tags: string[]
  text_status: string
  verified: boolean
  source: { name: string; url: string } | null
  ingredients: RapiIngredient[]
  /** `clips`: only on the user's own, chosen while it was written (src/written.ts). */
  steps: { position: number; text: string; timer_seconds: number | null; clips?: ClipSpec[] | null }[]
  url: string
}

/** A search hit: enough to choose on, without the ingredients and steps (no source either). */
export type RapiHit = Pick<
  RapiRecipe,
  'slug' | 'title' | 'description' | 'servings' | 'total_minutes' | 'difficulty' | 'category' | 'cuisine' | 'tags'
>

let remaining: string | null = null
/** Requests left today, from the last response's X-RateLimit-Remaining. */
export const requestsLeft = (): string | null => remaining

async function get(path: string): Promise<unknown> {
  const response = await fetch(`${API}${path}`, { headers: HEADERS, signal: AbortSignal.timeout(20_000) })
  remaining = response.headers.get('x-ratelimit-remaining')
  if (response.status === 429) throw new Error('ReceptAPI: dagens 50 anrop är slut — försök i morgon.')
  if (!response.ok) throw new Error(`ReceptAPI ${response.status}: ${(await response.text()).slice(0, 160)}`)
  return response.json()
}

const WEEK = 7 * 24 * 60 * 60 * 1000

/** `maxAge`: when what is kept is older, it is fetched anew; if that fails the old one still answers. */
function cached<T>(name: string, load: () => Promise<T>, maxAge = Infinity): Promise<T> {
  const path = join(CACHE_DIR, `${name}.json`)
  const kept = () => JSON.parse(readFileSync(path, 'utf8')) as T
  const has = existsSync(path)
  if (has && Date.now() - statSync(path).mtimeMs < maxAge) return Promise.resolve(kept())
  const fresh = load().then((value) => {
    mkdirSync(CACHE_DIR, { recursive: true })
    writeFileSync(path, JSON.stringify(value, null, 2))
    return value
  })
  return has ? fresh.catch(kept) : fresh
}

const fileSafe = (s: string) => s.toLowerCase().replace(/[^a-z0-9åäö]+/g, '-').slice(0, 80)

/**
 * One page of hits — the match is on title, description and tags — and how
 * many there are in all. A page of 100 costs the same single request as 20.
 */
export async function searchPage(query: string, limit = 100, offset = 0): Promise<{ hits: RapiHit[]; total: number | null }> {
  const page = await cached(`sok-${fileSafe(query)}-${limit}-${offset}`, async () => {
    const params = new URLSearchParams({ q: query, limit: String(limit), offset: String(offset) })
    const body = (await get(`/recipes?${params}`)) as { data: RapiHit[]; meta?: { total?: number } }
    return { hits: body.data, total: body.meta?.total ?? null }
  }, WEEK)
  // Pages cached before the total was kept are bare arrays.
  return Array.isArray(page) ? { hits: page as RapiHit[], total: null } : page
}

export async function searchRecipes(query: string, limit = 20): Promise<RapiHit[]> {
  return (await searchPage(query, limit)).hits
}

/** Also one from a pasted address or typed in (scripts/lib/written.ts), which costs no request. */
export async function getRecipe(slug: string): Promise<RapiRecipe> {
  if (isWritten(slug)) return asRapi(readWritten(slug))
  return cached(`recept-${fileSafe(slug)}`, async () => {
    // Opened on another device and come with the sync.
    const kept = readOpened(slug)?.recipe
    if (kept) return kept as unknown as RapiRecipe
    const body = (await get(`/recipes/${encodeURIComponent(slug)}`)) as { data?: RapiRecipe } & RapiRecipe
    return body.data ?? body
  })
}

/** As it was fetched earlier on this device, without asking anybody. */
export function fetchedBefore(slug: string): RapiRecipe | null {
  const path = join(CACHE_DIR, `recept-${fileSafe(slug)}.json`)
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as RapiRecipe) : null
}

/**
 * The original page's own rating, from the schema.org Recipe data ICA and Arla
 * embed for search engines. One request to the source site; null when the page
 * has none (Tasteline, or a recipe that has moved).
 */
export async function originRating(url: string): Promise<{ value: number; count: number } | null> {
  return cached(`betyg-${fileSafe(url.replace(/^https?:\/\//, ''))}`, async () => {
    const response = await fetch(url, { headers: { 'User-Agent': HEADERS['User-Agent'] } }).catch(() => null)
    if (!response?.ok) return null
    const html = await response.text()
    for (const match of html.matchAll(/<script[^>]*application\/ld(?:\+|&#x2B;)json[^>]*>([\s\S]*?)<\/script>/g)) {
      let data: unknown
      try {
        data = JSON.parse(match[1]!)
      } catch {
        continue
      }
      const nodes = (Array.isArray(data) ? data : [data]).flatMap((d) =>
        d && typeof d === 'object' && '@graph' in d ? ((d as { '@graph': unknown[] })['@graph']) : [d],
      ) as Record<string, unknown>[]
      const recipe = nodes.find((n) => n?.['@type'] === 'Recipe' || (Array.isArray(n?.['@type']) && (n['@type'] as string[]).includes('Recipe')))
      const rating = recipe?.['aggregateRating'] as Record<string, unknown> | undefined
      if (rating) {
        const value = Number(rating['ratingValue'])
        const count = Number(rating['ratingCount'] ?? rating['reviewCount'])
        if (Number.isFinite(value) && Number.isFinite(count)) return { value, count }
      }
    }
    return null
  })
}
