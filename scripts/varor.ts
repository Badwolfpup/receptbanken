/**
 * Varor without a brand that matters (data/varor.json): tandkräm, toapapper.
 *
 *   npx tsx scripts/varor.ts bilder            # an example packshot for every vara without one
 *   npx tsx scripts/varor.ts byt <id> [sökord]  # fetch it again, from another search
 *
 * The picture only shows what kind of thing it is (the user, 2026-10-30: "Pepsodent
 * eller Colgate spelar ingen roll"), so the first hit is taken. Three requests per
 * vara — search, product, image — through scripts/lib/willys.ts, which spaces them
 * and stops at the first refusal. Never run beside another Willys process.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { IMAGES_DIR, GOODS_PATH } from './lib/paths.ts'
import { searchProducts, getListing, downloadImage, WillysBlockedError } from './lib/willys.ts'
import { GoodsSchema, type Goods } from '../src/schema.ts'

const IMAGE_DIR = join(IMAGES_DIR, 'varor')

const load = (): Goods => GoodsSchema.parse(JSON.parse(readFileSync(GOODS_PATH, 'utf8')))
const save = (goods: Goods) => writeFileSync(GOODS_PATH, `${JSON.stringify(goods, null, 2)}\n`)

/** Fetch one vara's picture; false if Willys had nothing for the search. */
async function fetchImage(goods: Goods, id: string, query?: string): Promise<boolean> {
  const item = goods.goods.find((g) => g.id === id)
  if (!item) throw new Error(`Ingen vara "${id}" i data/varor.json`)
  const hit = (await searchProducts(query ?? item.query ?? item.name, 5))[0]
  if (!hit) return false
  const listing = await getListing(hit.code)
  if (!listing.imageUrl) return false
  const bytes = await downloadImage(listing.imageUrl)
  if (!bytes) return false
  writeFileSync(join(IMAGE_DIR, `${id}.jpg`), bytes)
  item.image = `varor/${id}.jpg`
  item.example = `${listing.manufacturer} ${listing.name}`.trim()
  if (query) item.query = query
  save(goods)
  console.log(`  ${id.padEnd(20)} ${item.example}`)
  return true
}

async function main() {
  const [command, id, query] = process.argv.slice(2)
  mkdirSync(IMAGE_DIR, { recursive: true })
  const goods = load()
  try {
    if (command === 'bilder') {
      const missing = goods.goods.filter((g) => !g.image || !existsSync(join(IMAGES_DIR, g.image)))
      console.error(`${missing.length} varor utan bild`)
      for (const item of missing) {
        if (!(await fetchImage(goods, item.id))) console.log(`  ${item.id.padEnd(20)} — ingen träff, prova: byt ${item.id} <sökord>`)
      }
    } else if (command === 'byt' && id) {
      if (!(await fetchImage(goods, id, query))) console.log(`${id}: ingen träff`)
    } else {
      console.error('Användning: varor.ts bilder | byt <id> [sökord]')
      process.exit(1)
    }
  } catch (error) {
    if (error instanceof WillysBlockedError) {
      console.error(`\nWillys sa nej (${error.message}). Det som hunnits är sparat; vänta innan nästa försök.`)
      process.exit(2)
    }
    throw error
  }
}

await main()
