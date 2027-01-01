/**
 * The country's shops, Willys and Citygross in Sweden, for the AI (server/ai/goods.ts) and for the one who looks for a
 * vara by hand. Their addresses are not official: one search at a time in each, spaced by their clients, and a shop that
 * says no is let be. Outside Sweden Open Food Facts is asked in its place.
 */
import { join } from 'node:path'
import * as auchan from '../scripts/lib/auchan.ts'
import { consum, tigros } from '../scripts/lib/byEan.ts'
import * as citygross from '../scripts/lib/citygross.ts'
import { writeAtomic } from '../scripts/lib/files.ts'
import { ShopBlockedError } from '../scripts/lib/foodLabel.ts'
import * as knuspr from '../scripts/lib/knuspr.ts'
import * as morrisons from '../scripts/lib/morrisons.ts'
import * as openfoodfacts from '../scripts/lib/openfoodfacts.ts'
import { IMAGES_DIR } from '../scripts/lib/paths.ts'
import * as willys from '../scripts/lib/willys.ts'
import { kindPhoto } from '../src/bankFiles.ts'
import type { PantryIngredient } from '../src/schema.ts'
import { language, type Language } from '../src/language.ts'
import { reserveHere, shopsHere, type InShop, type Shop, type ShopAnswer, type ShopHit } from '../src/shops.ts'

/** Until the program is started again: asking on is how one gets blocked. */
const closed = new Set<Shop>()
export const isClosed = (shop: Shop): boolean => closed.has(shop)

/** What a shop answers, or its error; a no closes it. */
async function asking<T>(shop: Shop, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof willys.WillysBlockedError || error instanceof citygross.CitygrossBlockedError || error instanceof ShopBlockedError) closed.add(shop)
    throw error
  }
}

/** As Open Food Facts writes the country. */
const COUNTRY: Readonly<Record<Language, string>> = { sv: 'sweden', en: 'united-kingdom', de: 'germany', fr: 'france', es: 'spain', it: 'italy' }
type Found = Omit<ShopHit, 'shop'>
const SEARCH: Readonly<Record<Shop, (query: string) => Promise<Found[]>>> = {
  Willys: async (query) => (await willys.searchProducts(query)).map((h) => ({ code: h.code, name: h.name, detail: h.line })),
  Citygross: async (query) => (await citygross.searchProducts(query)).map((h) => ({ code: h.code, name: h.name, detail: [h.brand, h.size].filter(Boolean).join(', ') })),
  Morrisons: morrisons.searchProducts,
  Knuspr: knuspr.searchProducts,
  Auchan: auchan.searchProducts,
  Consum: consum.searchProducts,
  Tigros: tigros.searchProducts,
  'Open Food Facts': (query) => openfoodfacts.searchProducts(query, COUNTRY[language()], language()),
}

export const hitsIn = (shop: Shop, query: string): Promise<ShopHit[]> =>
  asking(shop, async () => (await SEARCH[shop](query)).filter((h) => h.code).map((h) => ({ shop, ...h })))

/** The first hits of each, in their order, and the shops that did not answer; the reserve's when none did. */
export async function searchShops(query: string, most = 8): Promise<ShopAnswer> {
  const ask = (shop: Shop) => (closed.has(shop) ? null : hitsIn(shop, query).catch(() => null))
  const shops = shopsHere()
  const answers = await Promise.all(shops.map(ask))
  const silent = shops.filter((_, i) => answers[i] === null)
  const reserve = silent.length === shops.length ? reserveHere() : null
  if (reserve) answers.push(await ask(reserve))
  return { hits: answers.flatMap((a) => (a ?? []).slice(0, most)), silent }
}

export type Product = Pick<PantryIngredient, 'fdcId' | 'fdcDataType' | 'fdcDescription' | 'per100g'> & { name: string; note: string; picture: string | null }

/** `density` for a label per 100 ml of something the density table does not know. */
export const productIn = ({ shop, code }: InShop, options: { density?: number | null; nameHint?: string } = {}): Promise<Product> =>
  asking(shop, async () => {
    const from = { Willys: willys, Citygross: citygross, Morrisons: morrisons, Knuspr: knuspr, Auchan: auchan, Consum: consum, Tigros: tigros, 'Open Food Facts': openfoodfacts }[shop]
    const p = await from.getProduct(code, options)
    return { name: p.name, fdcId: p.id, fdcDataType: shop, fdcDescription: p.description, per100g: p.per100g, note: p.basisNote ?? '', picture: p.imageUrl }
  })

/** As productIn, but a label per 100 ml is read as if a decilitre weighed 100 g, where nothing better is known. */
export async function labelIn(from: InShop): Promise<{ product: Product; perVolume: boolean }> {
  try {
    return { product: await productIn(from), perVolume: false }
  } catch (error) {
    if (!/per 100 ml/.test((error as Error).message)) throw error
    return { product: await productIn(from, { density: 1 }), perVolume: true }
  }
}

/** The shop's own photo, as the vara's `kind`; null when there is none to be had. */
export async function keepPicture(kind: string, address: string): Promise<string | null> {
  try {
    const answer = await fetch(address, { headers: { Accept: 'image/jpeg' }, signal: AbortSignal.timeout(20_000) })
    const bytes = Buffer.from(await answer.arrayBuffer())
    // The bank's pictures of goods are JPEG.
    if (!answer.ok || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
    writeAtomic(join(IMAGES_DIR, kindPhoto(kind)!), bytes)
    return kind
  } catch {
    return null
  }
}
