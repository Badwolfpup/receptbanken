/** What the AI is given to read: a recipe found in Hitta recept, one from a page, or the user's own text and photos. */
import { fetchPage, pageText } from '../../scripts/lib/page-recipe.ts'
import { getRecipe, originRating, type RapiRecipe } from '../../scripts/lib/receptapi.ts'
import { isWritten, readWritten } from '../../scripts/lib/written.ts'
import type { AiAsk, AiPicture } from '../../src/aiJobs.ts'
import { say } from '../../src/language.ts'
import type { Recipe } from '../../src/schema.ts'
import { addressOf } from '../../src/written.ts'
import { AiError } from './client.ts'

export type Original = { text: string; pictures?: readonly AiPicture[] }

/** More than this of a page is comments and other recipes. */
const MOST_TEXT = 30_000

export function asText(r: RapiRecipe): string {
  const parts = [...new Set(r.ingredients.map((i) => i.group))]
  const minutes = (n: number | null, what: string) => (n ? [`${what}: ${n} minuter`] : [])
  return [
    r.title,
    r.description ?? '',
    [`${r.servings ?? 4} portioner`, ...minutes(r.total_minutes, 'Tid'), ...minutes(r.active_minutes, 'Varav arbete')].join('. '),
    'Ingredienser:',
    ...parts.flatMap((part) => [...(part ? [`${part}:`] : []), ...r.ingredients.filter((i) => i.group === part).map((i) => `- ${i.raw_text}`)]),
    'Gör så här:',
    ...r.steps.map((s, i) => `${i + 1}. ${s.text}`),
  ].filter(Boolean).join('\n')
}

/** Nice to have; its site may be slow or gone. */
const ratingOf = (url: string) =>
  Promise.race([originRating(url).catch(() => null), new Promise<null>((r) => setTimeout(r, 5000, null))])

export async function originalOf(from: AiAsk['from']): Promise<{ title: string; original: Original; origin: Recipe['origin'] }> {
  if ('slug' in from) {
    const r = await getRecipe(from.slug)
    const own = isWritten(from.slug)
    const origin: Recipe['origin'] = r.source && {
      name: r.source.name,
      url: r.source.url,
      rating: own ? readWritten(from.slug).rating : await ratingOf(r.source.url),
      ...(own ? { via: null, viaUrl: null } : { via: 'ReceptAPI', viaUrl: `https://receptapi.se/recept/${from.slug}` }),
    }
    return { title: r.title, original: { text: asText(r) }, origin }
  }
  if ('url' in from) {
    const address = addressOf(from.url)
    if (!address) throw new AiError(say('Det där är ingen webbadress.'))
    const { html } = await fetchPage(address)
    const text = pageText(html).slice(0, MOST_TEXT)
    if (!text) throw new AiError(say('Sidan har ingen text som går att läsa.'))
    return { title: '', original: { text }, origin: { name: new URL(address).hostname.replace(/^www\./, ''), url: address, rating: null, via: null, viaUrl: null } }
  }
  const text = from.text.trim()
  if (!text && from.pictures.length === 0) throw new AiError(say('Skriv in receptet eller välj en bild.'))
  return { title: '', original: { text, pictures: from.pictures }, origin: null }
}
