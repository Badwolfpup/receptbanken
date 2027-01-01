/** The shops of the country as the page asks them (server/shops.ts): a vara by its name, and what its label says. */
import { z } from 'zod'
import { language, say, type Language } from './language.ts'
import type { FoodTable } from './schema.ts'

const SHOPS = ['Willys', 'Citygross', 'Morrisons', 'Knuspr', 'Auchan', 'Consum', 'Tigros', 'Open Food Facts'] as const
export type Shop = (typeof SHOPS)[number]

/** One or two ordinary shops in each country (2026-12-31, the user), found in CLAUDE.md. */
const HERE: Readonly<Record<Language, readonly Shop[]>> = { sv: ['Willys', 'Citygross'], en: ['Morrisons'], de: ['Knuspr'], fr: ['Auchan'], es: ['Consum'], it: ['Tigros'] }
export const shopsHere = (): readonly Shop[] => HERE[language()]
/** Asked only when none of the shops answers. */
export const reserveHere = (): Shop | null => (language() === 'sv' ? null : 'Open Food Facts')
const TABLE: Readonly<Record<Language, 'Livsmedelsverket' | FoodTable>> = { sv: 'Livsmedelsverket', en: 'CoFID', de: 'BLS', fr: 'Ciqual', es: 'BEDCA', it: 'BDA' }
/** The food table of the country. */
export const tableNamed = (): string => TABLE[language()]
/** Where the figures come from: the everyday goods of another country lean on two more (src/sprak/varor/). */
export const tablesNamed = (): string => (language() === 'sv' ? [tableNamed()] : [...new Set([tableNamed(), 'CoFID', 'USDA'])]).join(', ')
const listed = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : say('{0} och {1}', names.slice(0, -1).join(', '), names.at(-1)))
/** "Willys och Citygross". */
export const shopsNamed = (): string => listed(shopsHere())
/** "Livsmedelsverket, Willys och Citygross". */
export const sourcesNamed = (): string => listed([tableNamed(), ...shopsHere()])

export const InShopSchema = z.object({ shop: z.enum(SHOPS), code: z.string().regex(/^\d+(_[A-Z]+)?$/) })
export type InShop = z.infer<typeof InShopSchema>

export type ShopHit = InShop & { name: string; detail: string }
/** `silent`: the shops that did not answer. */
export type ShopAnswer = { hits: ShopHit[]; silent: Shop[] }

/** `kcal` per 100 g. `perVolume`: the label counts 100 ml, and a decilitre was taken to weigh 100 g. */
export type ShopLabel = InShop & { name: string; description: string; kcal: number; perVolume: boolean }

async function get<T>(path: string): Promise<T> {
  const response = await fetch(path)
  const body = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(body.error ?? String(response.status))
  return body
}
export const searchShops = (query: string): Promise<ShopAnswer> => get(`/api/butiker?${new URLSearchParams({ q: query })}`)
export const readLabel = ({ shop, code }: InShop): Promise<ShopLabel> => get(`/api/butiker/${shop}/${code}`)
