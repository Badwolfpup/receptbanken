/**
 * Consum in Spain and Tigros in Italy (2026-12-31): ordinary shops that answer a plain question about what they sell, but
 * say nothing of what is on the label. The number under the bars leads to that very packet at Open Food Facts, which has it.
 */
import { say } from '../../src/language.ts'
import { asker, plainText, type ShopHit, type ShopProduct } from './foodLabel.ts'
import { home } from './net.ts'
import { getProduct as packet } from './openfoodfacts.ts'

type Sold = { ean: string; name: string; size: string; picture: string | null }

function shopByEan(name: string, search: (query: string) => Promise<(Sold & { code: string })[]>) {
  /** What it has said it sells, by its own number. */
  const sold = new Map<string, Sold>()
  return {
    async searchProducts(query: string): Promise<ShopHit[]> {
      const hits = (await search(query)).filter((h) => /^\d+$/.test(h.code) && /^\d{8,14}$/.test(h.ean) && !/^2/.test(h.ean.padStart(13, '0')))
      for (const h of hits) sold.set(h.code, h)
      return hits.map((h) => ({ code: h.code, name: h.name, detail: h.size }))
    },
    async getProduct(code: string, options: { density?: number | null } = {}): Promise<ShopProduct> {
      const mine = sold.get(code)
      if (!mine) throw new Error(`${code}: search for it again at ${name}`)
      const label = await packet(mine.ean, options)
      return {
        ...label,
        id: Number(code),
        name: mine.name,
        description: [mine.name, mine.size].filter(Boolean).join(' '),
        basisNote: [say('Näringsvärdena är från Open Food Facts.'), label.basisNote].filter(Boolean).join(' '),
        imageUrl: mine.picture ?? label.imageUrl,
      }
    },
  }
}

const askConsum = asker('Consum', 2000)
type ConsumRaw = { code: string; ean?: string; productData: { name: string; brand?: { name?: string }; description?: string } }
export const consum = shopByEan('Consum', async (query) => {
  const params = new URLSearchParams({ q: query, limit: '20' })
  const answer = (await askConsum(`${home('consum', 'https://tienda.consum.es')}/api/rest/V1.0/catalog/searcher/products?${params}`)) as { catalog?: { products?: ConsumRaw[] } }
  return (answer.catalog?.products ?? []).map(({ code, ean = '', productData: p }) => ({
    code,
    ean,
    name: p.name,
    // "Requesón 200 Gr": the size is what it says after the name.
    size: [p.brand?.name, /\d[\d.,]*\s*(?:kg|gr?|ml|cl|l|litros?|unidades|u)\b.*$/i.exec(p.description ?? '')?.[0]].filter(Boolean).join(', '),
    // Its own pictures are not to be had by others.
    picture: null,
  }))
})

const askTigros = asker('Tigros', 2000)
type TigrosRaw = { productId: number; barcode?: string; name: string; shortDescr?: string; description?: string; mediaURLMedium?: string }
/** Written in capitals: "RICOTTA DI PECORA FRESCA". */
const spoken = (s: string): string => (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s)
export const tigros = shopByEan('Tigros', async (query) => {
  const params = new URLSearchParams({ q: query, page: '1', page_size: '20' })
  const answer = (await askTigros(`${home('tigros', 'https://www.tigros.it')}/ebsn/api/products?${params}`)) as { data?: { products?: TigrosRaw[] } }
  return (answer.data?.products ?? []).map((p) => ({
    code: String(p.productId),
    ean: p.barcode ?? '',
    name: spoken(plainText(p.name)),
    size: [p.shortDescr && spoken(plainText(p.shortDescr)), p.description && plainText(p.description)].filter(Boolean).join(', '),
    picture: p.mediaURLMedium ?? null,
  }))
})
