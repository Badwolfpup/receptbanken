/**
 * Knuspr (2026-12-31): the German version's shop. Unofficial, no key, no login:
 *
 *   GET /services/frontend-service/search-metadata?search=   the hits
 *   GET /api/v1/products/<id>                                name, size and picture
 *   GET /api/v1/products/<id>/composition                    the label
 */
import { asker, kept, nutrientsOf, type ShopHit, type ShopProduct } from './foodLabel.ts'
import { home } from './net.ts'

const SITE = home('knuspr', 'https://www.knuspr.de')
const ask = asker('Knuspr', 2000)

type Raw = { name: string; textualAmount?: string; images?: string[] }
type Amount = { amount: number | null } | undefined
type Values = Partial<Record<'energyKCal' | 'fats' | 'saturatedFats' | 'carbohydrates' | 'sugars' | 'protein' | 'salt' | 'fiber', Amount>>

export async function searchProducts(query: string): Promise<ShopHit[]> {
  const params = new URLSearchParams({ search: query, offset: '0', limit: '20', companyId: '1' })
  const answer = (await ask(`${SITE}/services/frontend-service/search-metadata?${params}`)) as { data?: { productList?: { productId: number; productName: string; textualAmount?: string }[] } }
  return (answer.data?.productList ?? []).map((p) => ({ code: String(p.productId), name: p.productName, detail: p.textualAmount ?? '' }))
}

export async function getProduct(code: string, options: { density?: number | null } = {}): Promise<ShopProduct> {
  const raw = (await kept('knuspr', code, () => ask(`${SITE}/api/v1/products/${encodeURIComponent(code)}`))) as Raw
  const read = (await kept('knuspr', `${code}-label`, () => ask(`${SITE}/api/v1/products/${encodeURIComponent(code)}/composition`))) as { nutritionalValues?: { portion?: string; values?: Values }[] }
  const table = read.nutritionalValues?.find((t) => /^100\s*(g|ml)/i.test(t.portion ?? ''))
  if (!table?.values) throw new Error(`${raw.name}: no label at Knuspr`)
  const v = table.values
  const said = (a: Amount) => a?.amount ?? null
  return {
    id: Number(code),
    name: raw.name,
    description: [raw.name, raw.textualAmount].filter(Boolean).join(' '),
    ...nutrientsOf(
      { kcal: said(v.energyKCal), fat: said(v.fats), satFat: said(v.saturatedFats), carbs: said(v.carbohydrates), sugar: said(v.sugars), fiber: said(v.fiber), protein: said(v.protein), salt: said(v.salt) },
      raw.name,
      /ml/i.test(table.portion!),
      options.density,
    ),
    imageUrl: raw.images?.[0] ?? null,
  }
}
