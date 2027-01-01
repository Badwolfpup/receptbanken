/**
 * Pexels image client.
 *
 * Images are downloaded to data/images/ rather than hotlinked, so the app works
 * offline and a recipe's photo can't change or vanish underneath it. Pexels
 * doesn't require attribution, but the photographer's name and the source URL are
 * stored anyway — it costs nothing and it's the decent thing to do.
 *
 * A note on stock photography's honesty. For a finished dish it is a placeholder:
 * someone else's curry is not your curry, which is why recipes let you drop in
 * your own photo. For an ingredient it is simply accurate — an onion looks like an
 * onion — so the pantry uses stock images without reservation, just at a smaller
 * size, since they are grid thumbnails rather than hero images.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { home } from './net.ts'
import { requireEnv } from './env.ts'
import { IMAGES_DIR } from './paths.ts'
import type { RecipeImage } from '../../src/schema.ts'

const API = home('pexels', 'https://api.pexels.com/v1')

/** large2x is ~1900px, medium ~350px. Recipes get the first, ingredients the second. */
export type PhotoSize = 'large2x' | 'large' | 'medium' | 'small'

export type PexelsCandidate = {
  id: number
  photographer: string
  photographerUrl: string
  pageUrl: string
  /** Every size Pexels offers, so the caller picks rather than the fetcher. */
  src: Record<string, string>
  alt: string
  width: number
  height: number
}

export type PhotoOptions = {
  /** Subdirectory under data/images/, e.g. "ingredienser". */
  subdir?: string
  size?: PhotoSize
}

/** `locale`: the language of the words when it is not English ("sv-SE"). */
export async function searchPhotos(query: string, perPage = 10, locale?: string): Promise<PexelsCandidate[]> {
  const key = requireEnv('PEXELS_API_KEY')
  const params = new URLSearchParams({
    query,
    per_page: String(perPage),
    orientation: 'landscape',
    ...(locale ? { locale } : {}),
  })

  const response = await fetch(`${API}/search?${params}`, { headers: { Authorization: key } })
  if (!response.ok) {
    throw new Error(`Pexels ${response.status}: ${(await response.text()).slice(0, 200)}`)
  }

  const body = (await response.json()) as { photos?: unknown[] }
  return (body.photos ?? []).map((photo) => {
    const p = photo as Record<string, unknown>
    return {
      id: Number(p['id']),
      photographer: String(p['photographer'] ?? 'Unknown'),
      photographerUrl: String(p['photographer_url'] ?? ''),
      pageUrl: String(p['url'] ?? ''),
      src: (p['src'] as Record<string, string>) ?? {},
      alt: String(p['alt'] ?? ''),
      width: Number(p['width']),
      height: Number(p['height']),
    }
  })
}

const pickSize = (src: Record<string, string>, size: PhotoSize): string =>
  src[size] ?? src['large'] ?? src['medium'] ?? src['original'] ?? ''

/**
 * Download a candidate into data/images/[subdir/]<id>.jpg and describe it.
 * `file` carries the subdirectory so the stored reference is self-describing.
 */
export async function downloadPhoto(
  candidate: PexelsCandidate,
  id: string,
  fallbackAlt: string,
  options: PhotoOptions = {},
): Promise<RecipeImage> {
  const url = pickSize(candidate.src, options.size ?? 'large2x')
  if (!url) throw new Error(`Pexels photo ${candidate.id} has no usable size`)

  const response = await fetch(url)
  if (!response.ok) throw new Error(`Pexels image download failed: ${response.status}`)

  const file = options.subdir ? `${options.subdir}/${id}.jpg` : `${id}.jpg`
  const path = join(IMAGES_DIR, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, Buffer.from(await response.arrayBuffer()))

  return {
    file,
    source: 'pexels',
    alt: candidate.alt || fallbackAlt,
    photographer: candidate.photographer,
    photographerUrl: candidate.photographerUrl || null,
    sourceUrl: candidate.pageUrl || null,
  }
}

/** Search and download in one step. Returns null if the query found nothing. */
export async function fetchPhotoFor(
  query: string,
  id: string,
  fallbackAlt: string,
  index = 0,
  options: PhotoOptions = {},
): Promise<RecipeImage | null> {
  const candidates = await searchPhotos(query, Math.max(index + 1, 10))
  const chosen = candidates[index]
  if (!chosen) return null
  return downloadPhoto(chosen, id, fallbackAlt, options)
}
