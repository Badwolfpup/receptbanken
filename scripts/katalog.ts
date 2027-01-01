/**
 * The katalog: a curated slice of the Willys assortment, one shelf at a time.
 *
 *   npx tsx scripts/katalog.ts sok "<fråga>" [<fråga> …]   collect every hit, for review
 *   npx tsx scripts/katalog.ts bygg <hylla>                 fetch details for listed products
 *   npx tsx scripts/katalog.ts spara <hylla>                what was fetched becomes ingredients of the category
 *   npx tsx scripts/katalog.ts visa <hylla>                 print the shelf
 *   npx tsx scripts/katalog.ts tider <hylla>                cooking times from the packets (pasta, ris, matbrod)
 *
 * The workflow is deliberately two-step, with judgement in between:
 *
 *   1. `sok` gathers Willys' full hit list for one or more queries into
 *      data/.cache/katalog/sok-<slug>.json and prints it. Willys' search is
 *      broad, so this list has drinks, müsli cups and kvarg in it.
 *   2. Claude reads the list and decides which sorts there are (2026-12-29, the user: sorts,
 *      never brands), and writes data/katalog/<hylla>.json with one ordinary product per
 *      sort: its code, the sort's `name`, `aliases` to search by, the usual pack `sizes`
 *      and the shelf's `kind` (its picture).
 *   3. `bygg` fills in the pack and the nutrition for every one not fetched yet, and notes
 *      in `label` which product the figures are read off — one product at a time,
 *      a second apart. Re-running it is cheap: fetched products are skipped.
 *
 *   4. `spara` makes each of them an ingredient (data/ingredients/) with the category as its
 *      `shelf`, and empties `products`: in the bank every vara is an ingredient, and the
 *      category only says what belongs together (2026-12-30).
 *
 * Nothing here bulk-downloads the store. A shelf is only as big as its queries.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR, KATALOG_DIR } from './lib/paths.ts'
import { searchAll, getProduct, getListing, WillysBlockedError } from './lib/willys.ts'
import { promoteFromShelf } from './lib/katalog.ts'
import { loadPantry } from './lib/pantry.ts'
import { CatalogShelfSchema, type CatalogShelf } from '../src/schema.ts'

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

async function bygg(id: string): Promise<void> {
  const shelf = loadShelf(id)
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
      // keep the product with its name and price, and mark it. Anything
      // else (network, a per-100-ml label with no known density) is left
      // unfetched so the next run retries it.
      if (/energi/.test(message)) {
        const listing = await getListing(product.code)
        product.name ??= listing.name
        product.label = [listing.manufacturer, listing.name, listing.displayVolume].filter(Boolean).join(' ')
        product.size = listing.displayVolume
        product.per100g = null
        product.fetchedAt = today()
        saveShelf(shelf)
      }
      continue
    }
    product.name ??= p.name
    product.label = [p.manufacturer, p.name, p.displayVolume].filter(Boolean).join(' ')
    product.size = p.displayVolume
    product.per100g = p.per100g
    product.portionGrams = p.portionGrams
    if (p.cookMinutes && COOKED.includes(shelf.id)) product.cookMinutes = p.cookMinutes
    product.fetchedAt = today()

    fetched += 1
    console.log(`  + ${p.manufacturer} ${p.name} ${p.displayVolume} — ${p.per100g.kcal} kcal/100 g`)
    saveShelf(shelf) // after each product, so an interrupted run loses nothing
    await sleep(1000)
  }
  saveShelf(shelf)
  console.log(`\n  ${fetched} hämtade, ${skipped} fanns redan · ${shelf.products.length} på hyllan "${shelf.name}"`)
}

/** Shelves whose products are cooked for as long as their packet says (src/stepPlan.ts). */
const COOKED = ['pasta', 'ris', 'matbrod']

/** The cooking times read again from the packets, for products fetched before they were kept. */
async function tider(id: string): Promise<void> {
  if (!COOKED.includes(id)) throw new Error(`Koktider finns bara på hyllorna ${COOKED.join(', ')}.`)
  const shelf = loadShelf(id)
  for (const product of shelf.products) {
    const time = (await getListing(product.code)).cookMinutes
    if (time) product.cookMinutes = time
    else delete product.cookMinutes
    console.log(`  ${(time?.join('–') ?? '—').padStart(6)}  ${product.name ?? product.code}`)
  }
  saveShelf(shelf)
}

/** What `bygg` fetched, as ingredients: the category keeps its name and rules, never the products. */
function spara(id: string): void {
  const shelf = loadShelf(id)
  const missing = shelf.products.filter((p) => !p.per100g)
  if (missing.length) throw new Error(`Hämta först med bygg: ${missing.map((p) => p.name ?? p.code).join(', ')}`)
  for (const product of shelf.products) {
    const { entry, created } = promoteFromShelf(id, product.code)
    console.log(`  ${created ? 'ny     ' : 'fanns  '}  ${entry.name} (${entry.id}), ${entry.per100g.kcal} kcal`)
  }
  saveShelf({ ...shelf, products: [] })
}

function visa(id: string): void {
  const shelf = loadShelf(id)
  const saved = loadPantry().filter((e) => e.shelf === id).sort((a, b) => a.name.localeCompare(b.name, 'sv'))
  if (saved.length) console.log(`\n${shelf.name}: ${saved.length} varor\n${saved.map((e) => `  ${String(e.per100g.kcal).padStart(5)} kcal  ${e.name.padEnd(42)} ${e.fdcDescription ?? ''}`).join('\n')}`)
  if (!shelf.products.length) return
  console.log(`\n${shelf.name} — ${shelf.products.length} produkter\n`)
  const rows = [...shelf.products].sort((a, b) => (a.per100g?.kcal ?? 0) - (b.per100g?.kcal ?? 0))
  for (const p of rows) {
    console.log(`  ${String(p.per100g?.kcal ?? '—').padStart(5)} kcal  ${(p.name ?? p.code).padEnd(42)} ${p.label ?? ''}`)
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
  else if (command === 'spara' && args[0]) spara(args[0])
  else if (command === 'visa' && args[0]) visa(args[0])
  else if (command === 'tider' && args[0]) await tider(args[0])
  else {
    console.log('Usage:\n  npx tsx scripts/katalog.ts sok "<fråga>" […]\n  npx tsx scripts/katalog.ts bygg <hylla>\n  npx tsx scripts/katalog.ts spara <hylla>\n  npx tsx scripts/katalog.ts visa <hylla>\n  npx tsx scripts/katalog.ts tider <hylla>')
    process.exit(1)
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
}
