/**
 * Morrisons (2026-12-31): in the English version what Willys is in the Swedish, an ordinary shop whose web page answers a
 * plain question, with the label on nearly everything. Unofficial, no key, no login:
 *
 *   GET …/v6/product-pages/search?q=              the hits
 *   GET …/v5/products/bop?retailerProductId=<id>  one product; the label is a table among `bopData.fields`
 */
import { asker, kept, nutrientsOf, readTable, type LabelWords, type ShopProduct } from './foodLabel.ts'
import { home } from './net.ts'

const API = `${home('morrisons', 'https://groceries.morrisons.com')}/api/webproductpagews`
const ask = asker('Morrisons', 2000)
const WORDS: LabelWords = { fat: /^fat/i, satFat: /saturate/i, carbs: /^carbohydrate/i, sugar: /sugars/i, fiber: /^fibre|^fiber/i, protein: /^protein/i, salt: /^salt/i }

type Raw = { retailerProductId: string; name: string; brand?: string; packSizeDescription?: string; image?: { src?: string } }
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

export async function searchProducts(query: string): Promise<{ code: string; name: string; detail: string }[]> {
  const params = new URLSearchParams({ q: query, maxPageSize: '30', maxProductsToDecorate: '30' })
  const answer = (await ask(`${API}/v6/product-pages/search?${params}`)) as { productGroups?: { decoratedProducts?: Raw[] }[] }
  return (answer.productGroups ?? []).flatMap((g) => g.decoratedProducts ?? []).map((p) => ({ code: p.retailerProductId, name: tidy(p.name), detail: p.packSizeDescription ?? '' }))
}

export async function getProduct(code: string, options: { density?: number | null } = {}): Promise<ShopProduct> {
  const raw = (await kept('morrisons', code, () => ask(`${API}/v5/products/bop?retailerProductId=${encodeURIComponent(code)}`))) as {
    product: Raw
    bopData?: { fields?: { title: string; content: string }[] }
  }
  const [name, size] = [tidy(raw.product.name), raw.product.packSizeDescription ?? '']
  const table = raw.bopData?.fields?.find((f) => f.title === 'nutritionalData')?.content
  const read = table ? readTable(table, WORDS) : null
  if (!read) throw new Error(`${name}: no label at Morrisons`)
  return {
    id: Number(code),
    // The size is at the end of some names and beside others.
    name: size && name.endsWith(size) ? name.slice(0, -size.length).trim() : name,
    description: size && !name.endsWith(size) ? `${name} ${size}` : name,
    ...nutrientsOf(read.label, name, read.perVolume, options.density),
    imageUrl: raw.product.image?.src?.replace(/\/\d+x\d+\.(?:jpg|webp)$/, '/500x500.jpg') ?? null,
  }
}
