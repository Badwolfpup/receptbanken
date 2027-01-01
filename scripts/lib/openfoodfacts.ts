/**
 * Open Food Facts (2026-12-31): what a packet says, filled in by whoever has bought it. The reserve where a country's
 * shop does not answer, and by EAN where the shop itself has no label. Free to use when it is named (ODbL); it asks for at
 * most 10 searches and 15 products a minute.
 */
import { asker, kept, nutrientsOf, type ShopProduct } from './foodLabel.ts'
import { home } from './net.ts'

const SEARCH = home('off-sok', 'https://search.openfoodfacts.org')
const API = home('off', 'https://world.openfoodfacts.org')
const askSearch = asker('Open Food Facts', 6200)
const askProduct = asker('Open Food Facts', 4200)

type Raw = { code: string; product_name?: string; brands?: string | string[]; quantity?: string | null; nutriments?: Record<string, number | string>; image_front_url?: string | null; product_quantity_unit?: string | null }
const FIELDS = 'code,product_name,brands,quantity,nutriments,image_front_url,product_quantity_unit'
/** "xx:sainsbury-s" is how the search writes a brand nobody has tidied. */
const brandOf = (b: Raw['brands']): string => (Array.isArray(b) ? (b[0] ?? '') : (b ?? '').split(',')[0]!).replace(/^\w\w:/, '').trim()
const kcalOf = (p: Raw): number | null => (Number.isFinite(Number(p.nutriments?.['energy-kcal_100g'] ?? NaN)) ? Number(p.nutriments!['energy-kcal_100g']) : null)

/** `country` as they write it: "united-kingdom". Those without calories are left out. */
export async function searchProducts(query: string, country: string, lang: string): Promise<{ code: string; name: string; detail: string }[]> {
  const words = query.replace(/["():\\]/g, ' ').trim()
  const params = new URLSearchParams({ q: `${words} countries:"en:${country}"`, langs: lang, page_size: '20' })
  const answer = (await askSearch(`${SEARCH}/search?${params}`)) as { hits?: Raw[] }
  return (answer.hits ?? [])
    .filter((p) => p.product_name && /^\d{8,14}$/.test(p.code) && kcalOf(p) !== null)
    .map((p) => ({ code: p.code, name: p.product_name!, detail: [brandOf(p.brands), p.quantity].filter(Boolean).join(', ') }))
}

export async function getProduct(ean: string, options: { density?: number | null } = {}): Promise<ShopProduct> {
  const answer = (await kept('openfoodfacts', ean, () => askProduct(`${API}/api/v2/product/${encodeURIComponent(ean)}?fields=${FIELDS}`))) as { product?: Raw }
  const p = answer.product
  const name = p?.product_name?.trim()
  if (!p || !name) throw new Error(`${ean}: not at Open Food Facts`)
  const per = (key: string): number | null => (p.nutriments?.[`${key}_100g`] === undefined || !Number.isFinite(Number(p.nutriments[`${key}_100g`])) ? null : Number(p.nutriments[`${key}_100g`]))
  const label = { kcal: kcalOf(p), protein: per('proteins'), carbs: per('carbohydrates'), fat: per('fat'), fiber: per('fiber'), sugar: per('sugars'), satFat: per('saturated-fat'), salt: per('salt') }
  return {
    id: Number(ean),
    name,
    description: [brandOf(p.brands), name, p.quantity].filter(Boolean).join(' '),
    ...nutrientsOf(label, name, p.product_quantity_unit === 'ml', options.density),
    imageUrl: p.image_front_url ?? null,
  }
}
