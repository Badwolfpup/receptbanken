/** Photos of dishes and varor to choose from, and the chosen one's file. Only these two places are ever fetched from. */
import { existsSync, readFileSync } from 'node:fs'
import { findKey } from '../scripts/lib/env.ts'
import { searchPhotos } from '../scripts/lib/pexels.ts'
import { home } from '../scripts/lib/net.ts'
import { draftPath } from '../scripts/lib/draft-sync.ts'
import { language, locale, say } from '../src/language.ts'
import type { FoundPhoto, FoundPhotos, PhotoSource } from '../src/photos.ts'
import type { PantryIngredient, Recipe } from '../src/schema.ts'
import { openKeys } from './ai/host.ts'

const COMMONS = home('commons', 'https://commons.wikimedia.org')
const HOSTS = ['images.pexels.com', 'thumb.wikimedia.org', 'upload.wikimedia.org']
const SHOWN = 8
const MAX_BYTES = 15 * 1024 * 1024
/** Said by a program that fetches, as Wikimedia asks for; nothing in it is the user's. */
const AGENT = { 'User-Agent': 'recipe-photo-search/1.0' }

/** Something the user can do something about, said as it is. */
export class NoPhoto extends Error {}

/** What is looked for: `words` first, then the fewer ones. `own`: they are in the bank's language, not in English. */
export type Looked = { words: string; fewer: string[]; own: boolean }

/** The words the recipe was written with for this, in English, else its title. */
export function lookedForDish(recipe: Recipe): Looked {
  const path = draftPath(recipe.id)
  let words = ''
  try {
    const { photoQuery } = (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}) as { photoQuery?: unknown }
    if (typeof photoQuery === 'string') words = photoQuery.trim()
  } catch {
    // A draft in pieces says nothing.
  }
  const own = !words
  words ||= recipe.title
  // Swedish dishes lie on Commons under their own name.
  return { words, own, fewer: [words.split(' ').slice(0, 2).join(' '), recipe.title.split(/ (?:med|och|i|with|and) /)[0]!] }
}

/** A vara by its name, without what only tells one packet from another: "Yoghurt, blåbär", then "Yoghurt". */
export function lookedForFood({ name }: PantryIngredient): Looked {
  const plain = name.replace(/\([^)]*\)|[\d,.]+\s*(?:%|g|kg|ml|cl|dl|l)(?![\p{L}])/gu, ' ')
  const parts = plain.split(',').map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const words = parts.join(' ') || name
  return { words, own: true, fewer: [parts[0] ?? name, (parts[0] ?? name).split(' ').at(-1)!] }
}

const text = (html: unknown): string => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
const address = (s: string): string | null => (/^https?:\/\//.test(s) ? s : null)

async function pexels(query: string, own: boolean): Promise<FoundPhoto[]> {
  return (await searchPhotos(query, SHOWN, own && language() !== 'en' ? locale() : undefined)).flatMap((p) => {
    const full = p.src['large2x'] ?? p.src['large']
    const thumb = p.src['medium'] ?? full
    return full && thumb ? [{ from: 'pexels' as const, thumb, full, alt: p.alt.slice(0, 400), by: p.photographer.slice(0, 200), byUrl: address(p.photographerUrl), page: address(p.pageUrl) }] : []
  })
}

type CommonsPage = { title: string; index?: number; imageinfo?: { thumburl?: string; url: string; descriptionurl: string; mime: string; width: number; height: number; extmetadata?: Record<string, { value?: unknown }> }[] }

const PICTURE = { prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName|ImageDescription', iiurlwidth: '1280' }

type WikiAnswer = { error?: { code: string }; query?: { pages?: Record<string, CommonsPage & { langlinks?: { '*': string }[] }> } }
async function wiki(host: string, asked: Record<string, string>): Promise<WikiAnswer> {
  const answer = await fetch(`${host}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', ...asked })}`, { headers: AGENT, signal: AbortSignal.timeout(20_000) })
  // Asked too often: nothing more until the user asks again.
  if (answer.status === 429) throw new NoPhoto(say('Wikipedia har för mycket att göra just nu. Försök igen om en stund.'))
  return answer.ok ? ((await answer.json()) as WikiAnswer) : { error: { code: String(answer.status) } }
}

const photosOf = ({ query }: WikiAnswer): FoundPhoto[] =>
  Object.values(query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((p) => {
      const i = p.imageinfo?.[0]
      if (!i || !/^image\/(jpeg|png|webp)$/.test(i.mime) || i.width < 600) return []
      const full = i.thumburl ?? i.url
      const said = (name: string) => text(i.extmetadata?.[name]?.value)
      return [{
        from: 'wikimedia' as const, full,
        // Only certain widths are given out; this is one of them.
        thumb: full.replace('/1280px-', '/500px-'),
        alt: (said('ImageDescription') || p.title.replace(/^[^:]+:|\.\w+$/g, '')).slice(0, 400),
        by: (said('Artist') || say('okänd')).slice(0, 200), byUrl: null, page: address(i.descriptionurl), license: said('LicenseShortName').slice(0, 80),
      }]
    })

/** Null when the search is too busy, as it often is. */
async function searched(query: string): Promise<FoundPhoto[] | null> {
  const answer = await wiki(COMMONS, { generator: 'search', gsrnamespace: '6', gsrlimit: '20', gsrsearch: `${query} filetype:bitmap`, ...PICTURE })
  return answer.error ? null : photosOf(answer).slice(0, SHOWN)
}

/** The pictures in the article of that name, which is no search and always answers: in the bank's language and in English. */
async function inArticle(words: string): Promise<FoundPhoto[]> {
  const title = words.charAt(0).toUpperCase() + words.slice(1).toLowerCase()
  const at = (lang: string) => home('wikipedia', `https://${lang}.wikipedia.org`)
  const pictures = async (lang: string, name: string) =>
    photosOf(await wiki(at(lang), { titles: name, redirects: '1', generator: 'images', gimlimit: '30', ...PICTURE })).filter(({ full }) => {
      const file = decodeURIComponent(new URL(full).pathname)
      return /\.jpe?g$/i.test(file) && !/illustration|karta|map|logo/i.test(file)
    })
  const lang = language()
  if (lang === 'en') return (await pictures('en', title)).slice(0, SHOWN)
  const here = await pictures(lang, title)
  if (here.length >= SHOWN / 2) return here.slice(0, SHOWN)
  const article = Object.values((await wiki(at(lang), { titles: title, redirects: '1', prop: 'langlinks', lllang: 'en' })).query?.pages ?? {})[0]
  const found = [...here, ...(await pictures('en', article?.langlinks?.[0]?.['*'] ?? title))]
  return found.filter((p, i) => found.findIndex((o) => o.page === p.page) === i).slice(0, SHOWN)
}

async function onCommons(asked: string[]): Promise<{ words: string; photos: FoundPhoto[] }> {
  let busy = false
  for (const words of asked) {
    let photos = busy ? null : await searched(words)
    if (photos === null) {
      busy = true
      photos = await inArticle(words)
    }
    if (photos.length > 0) return { words, photos }
  }
  for (let turn = 1; busy && turn <= 2; turn++) {
    await new Promise((r) => setTimeout(r, 3000 * turn))
    const photos = await searched(asked[0]!)
    if (photos) return { words: asked[0]!, photos }
  }
  if (busy) throw new NoPhoto(say('Wikipedia har för mycket att göra just nu. Försök igen om en stund.'))
  return { words: asked[0]!, photos: [] }
}

export async function findPhotos(looked: Looked, asked: { query: string | null; from: PhotoSource | null }): Promise<FoundPhotos> {
  await openKeys()
  const hasKey = findKey('PEXELS_API_KEY') !== null
  const from = asked.from === 'wikimedia' || !hasKey ? 'wikimedia' : 'pexels'
  const mine = [...new Set([looked.words, ...looked.fewer])]
  const typed = asked.query?.trim().slice(0, 100)
  // Every word must be found, so with none for all of them fewer are tried.
  const all = typed ? [typed] : mine
  try {
    if (from === 'wikimedia') {
      const { words, photos } = await onCommons(all)
      return { query: words, from, pexels: hasKey, photos }
    }
    for (const words of all) {
      const photos = await pexels(words, looked.own && mine.includes(words))
      if (photos.length > 0) return { query: words, from, pexels: hasKey, photos }
    }
    return { query: all[0]!, from, pexels: hasKey, photos: [] }
  } catch (error) {
    if (error instanceof NoPhoto) throw error
    if (/\b40[13]\b/.test((error as Error).message)) throw new NoPhoto(say('Pexels känner inte igen nyckeln. Byt den i Inställningar.'))
    throw new NoPhoto(from === 'pexels' ? say('Det gick inte att nå Pexels. Kontrollera internet och försök igen.') : say('Det gick inte att nå Wikipedia. Kontrollera internet och försök igen.'))
  }
}

/** The chosen one's bytes, and what kind of file it is. */
export async function fetchPhoto({ full }: FoundPhoto): Promise<{ bytes: Buffer; type: string }> {
  const url = new URL(full)
  const trial = home('foto', '')
  if (!(url.protocol === 'https:' && HOSTS.includes(url.hostname)) && !(trial && full.startsWith(`${trial}/`))) throw new NoPhoto(say('Bilden ligger inte hos Pexels eller Wikipedia.'))
  const answer = await fetch(full, { headers: AGENT, signal: AbortSignal.timeout(30_000) }).catch(() => null)
  if (!answer?.ok) throw new NoPhoto(say('Det gick inte att hämta bilden. Försök igen, eller välj en annan.'))
  const bytes = Buffer.from(await answer.arrayBuffer())
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new NoPhoto(say('Bilden är för stor. Välj en annan.'))
  return { bytes, type: (answer.headers.get('content-type') ?? '').split(';')[0]!.trim() }
}
