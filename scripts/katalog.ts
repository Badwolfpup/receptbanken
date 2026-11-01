/**
 * The katalog: a curated slice of the Willys assortment, one shelf at a time.
 *
 *   npx tsx scripts/katalog.ts sok "<fråga>" [<fråga> …]   collect every hit, for review
 *   npx tsx scripts/katalog.ts bygg <hylla>                 fetch details + image for listed products
 *   npx tsx scripts/katalog.ts visa <hylla>                 print the shelf
 *
 * The workflow is deliberately two-step, with judgement in between:
 *
 *   1. `sok` gathers Willys' full hit list for one or more queries into
 *      data/.cache/katalog/sok-<slug>.json and prints it. Willys' search is
 *      broad, so this list has drinks, müsli cups and kvarg in it.
 *   2. Claude reads the list, decides what belongs on the shelf (recording the
 *      definition, the rejects with reasons and anything borderline), and writes
 *      data/katalog/<hylla>.json with just codes and labels.
 *   3. `bygg` fills in name, brand, size, category, nutrition, ingredients and
 *      the packshot for every product not fetched yet — one product at a time,
 *      a second apart. Re-running it is cheap: fetched products are skipped.
 *
 * Nothing here bulk-downloads the store. A shelf is only as big as its queries.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR, IMAGES_DIR, KATALOG_DIR } from './lib/paths.ts'
import { searchAll, getProduct, getListing, downloadImage, numericId, WillysBlockedError } from './lib/willys.ts'
import { CatalogShelfSchema, type CatalogShelf } from '../src/schema.ts'

const IMAGE_DIR = join(IMAGES_DIR, 'katalog')
const CACHE_DIR = join(DATA_DIR, '.cache', 'katalog')

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const today = (): string => new Date().toISOString().slice(0, 10)
const slug = (s: string) =>
  s.toLowerCase().replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const shelfPath = (id: string) => join(KATALOG_DIR, `${id}.json`)

function loadShelf(id: string): CatalogShelf {
  if (!existsSync(shelfPath(id))) throw new Error(`Ingen hylla data/katalog/${id}.json`)
  return CatalogShelfSchema.parse(JSON.parse(readFileSync(shelfPath(id), 'utf8')))
}

function saveShelf(shelf: CatalogShelf): void {
  mkdirSync(KATALOG_DIR, { recursive: true })
  const valid = CatalogShelfSchema.parse(shelf)
  writeFileSync(shelfPath(valid.id), `${JSON.stringify(valid, null, 2)}\n`)
}

async function sok(queries: string[]): Promise<void> {
  mkdirSync(CACHE_DIR, { recursive: true })
  const all = new Map<string, Awaited<ReturnType<typeof searchAll>>[number] & { queries: string[] }>()
  for (const q of queries) {
    const hits = await searchAll(q)
    for (const h of hits) {
      const prev = all.get(h.code)
      all.set(h.code, { ...h, queries: [...(prev?.queries ?? []), q] })
    }
    console.error(`  "${q}": ${hits.length} träffar`)
    await sleep(1000)
  }
  const list = [...all.values()].sort((a, b) => a.name.localeCompare(b.name, 'sv'))
  const out = join(CACHE_DIR, `sok-${slug(queries.join('-'))}.json`)
  writeFileSync(out, JSON.stringify(list, null, 2))
  for (const h of list) console.log(`${h.code.padEnd(14)} ${h.name} | ${h.line}`)
  console.error(`\n  ${list.length} unika produkter → ${out}`)
}

/** Download the packshot once; the path under data/images/, or null when Willys has none. */
async function packshot(p: { code: string; imageUrl: string | null }): Promise<string | null> {
  if (!p.imageUrl) return null
  const file = `${numericId(p.code)}.jpg`
  if (!existsSync(join(IMAGE_DIR, file))) {
    await sleep(500)
    const bytes = await downloadImage(p.imageUrl)
    if (bytes) writeFileSync(join(IMAGE_DIR, file), bytes)
  }
  return existsSync(join(IMAGE_DIR, file)) ? `katalog/${file}` : null
}

async function bygg(id: string): Promise<void> {
  const shelf = loadShelf(id)
  mkdirSync(IMAGE_DIR, { recursive: true })
  let fetched = 0
  let skipped = 0
  for (const product of shelf.products) {
    if (product.fetchedAt) {
      skipped += 1
      continue
    }
    let p
    try {
      // A per-100-ml label needs a density; the shelf's own fallback covers
      // products the table does not know by name.
      p = await getProduct(product.code, { density: shelf.ingredient?.density ?? null })
    } catch (error) {
      if (error instanceof WillysBlockedError) throw error
      const message = (error as Error).message
      console.warn(`  ! ${product.code}: ${message.slice(0, 110)}`)
      // No nutrition declaration at all (some fresh goods) is a settled answer:
      // keep the product with its name, picture and price, and mark it. Anything
      // else (network, a per-100-ml label with no known density) is left
      // unfetched so the next run retries it.
      if (/energi/.test(message)) {
        const listing = await getListing(product.code)
        product.name = listing.name
        product.brand = listing.manufacturer
        product.size = listing.displayVolume
        product.categoryPath = listing.categoryPath
        product.price = listing.price
        product.per100g = null
        product.image = await packshot(listing)
        product.fetchedAt = today()
        saveShelf(shelf)
      }
      continue
    }
    product.name = p.name
    product.brand = p.manufacturer
    product.size = p.displayVolume
    product.categoryPath = p.categoryPath
    product.per100g = p.per100g
    product.ingredients = p.ingredients
    product.portionGrams = p.portionGrams
    product.price = p.price
    product.fetchedAt = today()

    product.image = await packshot(p)

    fetched += 1
    console.log(`  + ${p.manufacturer} ${p.name} ${p.displayVolume} — ${p.per100g.kcal} kcal/100 g`)
    saveShelf(shelf) // after each product, so an interrupted run loses nothing
    await sleep(1000)
  }
  saveShelf(shelf)
  console.log(`\n  ${fetched} hämtade, ${skipped} fanns redan · ${shelf.products.length} på hyllan "${shelf.name}"`)
}

function visa(id: string): void {
  const shelf = loadShelf(id)
  console.log(`\n${shelf.name} — ${shelf.products.length} produkter\n`)
  const rows = [...shelf.products].sort((a, b) => (a.per100g?.kcal ?? 0) - (b.per100g?.kcal ?? 0))
  for (const p of rows) {
    const labels = Object.entries(p.labels).map(([k, v]) => `${k}=${v}`).join(' ')
    console.log(`  ${String(p.per100g?.kcal ?? '—').padStart(5)} kcal  ${(p.brand ?? '').padEnd(14)} ${(p.name ?? p.code).padEnd(42)} ${p.size ?? ''}  [${labels}]`)
  }
  if (shelf.undecided.length) {
    console.log('\n  Att avgöra:')
    for (const u of shelf.undecided) console.log(`    ${u.name} — ${u.question}`)
  }
}

const [command, ...args] = process.argv.slice(2)
try {
  if (command === 'sok' && args.length) await sok(args)
  else if (command === 'bygg' && args[0]) await bygg(args[0])
  else if (command === 'visa' && args[0]) visa(args[0])
  else {
    console.log('Usage:\n  npx tsx scripts/katalog.ts sok "<fråga>" […]\n  npx tsx scripts/katalog.ts bygg <hylla>\n  npx tsx scripts/katalog.ts visa <hylla>')
    process.exit(1)
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
}
