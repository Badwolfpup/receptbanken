/**
 * Auchan (2026-12-31): the French version's shop. It has no questions of its own to ask, so its web pages are read:
 * the search (/recherche?text=) and the product's page (/<name>/pr-C<number>), where the label is a table.
 */
import { asker, kept, nutrientsOf, plainText, readTable, ShopBlockedError, type LabelWords, type ShopHit, type ShopProduct } from './foodLabel.ts'
import { home } from './net.ts'

const SITE = home('auchan', 'https://www.auchan.fr')
const ask = asker('Auchan', 2500, { headers: { Accept: 'text/html' }, page: true })
const WORDS: LabelWords = { fat: /^mati[eè]res? grasses?/i, satFat: /satur/i, carbs: /^glucides/i, sugar: /sucres/i, fiber: /^fibres/i, protein: /^prot[eé]ines/i, salt: /^sel/i }

/** The page's address by number, as the search gave it: the number alone leads nowhere. */
const pages = new Map<string, string>()

async function page(path: string): Promise<string> {
  const html = (await ask(`${SITE}${path}`)) as string
  // A question whether one is a robot, and not the shop.
  if (!/product-thumbnail|product-description|noResult|no-result/i.test(html) && /captcha|datadome|access denied/i.test(html)) throw new ShopBlockedError('Auchan: asks whether we are a robot')
  return html
}

export async function searchProducts(query: string): Promise<ShopHit[]> {
  const html = await page(`/recherche?${new URLSearchParams({ text: query })}`)
  const found = new Map<string, ShopHit>()
  for (const [article] of html.matchAll(/<article\b[\s\S]*?<\/article>/g)) {
    const [, path, code] = /href="(\/[^"]*\/pr-C(\d+))"/.exec(article) ?? []
    // Said whole beside its picture: "GALBANI Ricotta texture onctueuse 250g".
    const alt = /<source alt="([^"]+)"/.exec(article)?.[1] ?? /itemprop="name"[^>]*>([\s\S]*?)<\//.exec(article)?.[1]
    if (!path || !code || !alt || found.has(code)) continue
    pages.set(code, path)
    found.set(code, { code, name: plainText(alt), detail: '' })
  }
  return [...found.values()]
}

export async function getProduct(code: string, options: { density?: number | null } = {}): Promise<ShopProduct> {
  const raw = (await kept('auchan', code, async () => {
    const path = pages.get(code)
    if (!path) throw new Error(`${code}: search for it again at Auchan`)
    const html = await page(path)
    const cut = (re: RegExp) => re.exec(html)?.[1] ?? ''
    return {
      name: plainText(cut(/<h1[^>]*>([\s\S]*?)<\/h1>/)),
      picture: cut(/og:image"\s+content="([^"]+)"/).replace(/&amp;/g, '&'),
      table: cut(/(<table[^>]*nutritionals__table[\s\S]*?<\/table>)/),
      whole: plainText(cut(/<title>([\s\S]*?)<\/title>/)).split(/ (?:pas cher|- Auchan|\| Auchan)/i)[0]!,
    }
  })) as { name: string; picture: string; table: string; whole: string }
  const read = raw.table ? readTable(raw.table, WORDS) : null
  if (!read) throw new Error(`${raw.name}: no label at Auchan`)
  const name = raw.name || raw.whole
  // "Pour 100 g|ml" is said of everything: what is poured is told by its size.
  const poured = /\d\s*(?:ml|cl|l|litres?)\b/i.test(raw.whole) && !/\d\s*k?g\b/i.test(raw.whole)
  return {
    id: Number(code),
    name,
    description: raw.whole || name,
    ...nutrientsOf(read.label, name, poured, options.density),
    imageUrl: raw.picture ? raw.picture.replace(/\?.*$/, '?width=500&height=500&fit=pad&format=jpg&quality=75') : null,
  }
}
