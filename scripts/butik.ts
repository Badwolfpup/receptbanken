/**
 * Which shelf products and saved ingredients the user's own Willys does not sell.
 *
 *   npx tsx scripts/butik.ts --butik <id> "<namn>"   # the first time: which Willys
 *   npx tsx scripts/butik.ts            # check, resuming where a stopped run left off
 *   npx tsx scripts/butik.ts --om       # start over (a new month, a new assortment)
 *
 * Part of willys.se's assortment is not sold in any one store (2026-10-30). The store
 * is the user's own, named once with --butik (its id is in the address of the store's
 * page on willys.se) and kept in data/butik.json after that. The store lives in the
 * session (`StoreSession` in scripts/lib/willys.ts): with it chosen, search lists only
 * what it sells and a product page answers 404 for what it does not. So: search every
 * shelf's own queries — what they find is sold there — then check the rest one product
 * at a time. Result in data/butik.json; the shelf files are not touched.
 *
 * Several hundred requests, 2–3 s apart, about half an hour. Progress is kept in
 * data/.cache/butik/ so a stopped run resumes. Never run beside another Willys process.
 * The session is checked every few dozen requests; if it lost the store (it would then
 * answer for the default store), the answers since the last check are thrown away.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR, RECIPES_DIR, STORE_PATH } from './lib/paths.ts'
import { loadShelves } from './lib/katalog.ts'
import { loadPantry } from './lib/pantry.ts'
import { StoreSession, WillysBlockedError, numericId } from './lib/willys.ts'
import { StoreAssortmentSchema, type StoreAssortment } from '../src/schema.ts'

/** The user's store: --butik <id> "<namn>", else the one data/butik.json was made for. */
function chosenStore(): { id: string; name: string } {
  const at = process.argv.indexOf('--butik')
  if (at !== -1) {
    const id = process.argv[at + 1]
    const name = process.argv[at + 2]
    if (!id || !name) throw new Error('Ange butiken som --butik <id> "<namn>", t.ex. --butik 2110 "Willys Hemma"')
    return { id, name }
  }
  if (existsSync(STORE_PATH)) {
    const saved = StoreAssortmentSchema.parse(JSON.parse(readFileSync(STORE_PATH, 'utf8')))
    return { id: saved.storeId, name: saved.storeName }
  }
  throw new Error('Ingen butik vald än: kör med --butik <id> "<namn>" första gången.')
}
const STORE = chosenStore()
const CACHE_DIR = join(DATA_DIR, '.cache', 'butik')
const PROGRESS_PATH = join(CACHE_DIR, `${STORE.id}.json`)
/** Requests between checks that the session still has the store. */
const VERIFY_EVERY = 30

type Progress = {
  /** Queries searched with the store chosen. */
  searched: string[]
  /** Numeric ids those searches found: sold in the store. */
  found: string[]
  /** Codes checked one at a time: true if sold. */
  checked: Record<string, boolean>
}

const today = (): string => new Date().toISOString().slice(0, 10)

function loadProgress(fresh: boolean): Progress {
  if (fresh || !existsSync(PROGRESS_PATH)) return { searched: [], found: [], checked: {} }
  return JSON.parse(readFileSync(PROGRESS_PATH, 'utf8')) as Progress
}

function saveProgress(progress: Progress): void {
  mkdirSync(CACHE_DIR, { recursive: true })
  writeFileSync(PROGRESS_PATH, JSON.stringify(progress, null, 2))
}

/** Every product to check: shelf products, and saved Willys ingredients on no shelf. */
function targets(): { code: string; name: string; shelves: string[] }[] {
  const byId = new Map<string, { code: string; name: string; shelves: string[] }>()
  for (const shelf of loadShelves()) {
    for (const p of shelf.products) {
      const id = String(numericId(p.code))
      const known = byId.get(id)
      if (known) known.shelves.push(shelf.id)
      else byId.set(id, { code: p.code, name: [p.name, p.brand].filter(Boolean).join(' ') || p.code, shelves: [shelf.id] })
    }
  }
  for (const ing of loadPantry()) {
    if (ing.fdcDataType !== 'Willys') continue
    const id = String(ing.fdcId)
    if (byId.has(id)) continue
    // The suffix from the cached product, else the usual one.
    const cached = join(DATA_DIR, '.cache', 'willys', `${id}.json`)
    const code = existsSync(cached) ? String(JSON.parse(readFileSync(cached, 'utf8')).code ?? `${id}_ST`) : `${id}_ST`
    byId.set(id, { code, name: ing.name, shelves: [] })
  }
  return [...byId.values()]
}

async function main(): Promise<void> {
  const progress = loadProgress(process.argv.includes('--om'))
  const queries = [...new Set(loadShelves().flatMap((s) => s.queries))]
  const all = targets()
  console.error(`${STORE.name}: ${queries.length} sökningar, ${all.length} produkter att avgöra.`)

  const session = await StoreSession.open(STORE.id)
  // Answers since the last check that the session still has the store; kept only if it does.
  let pending: { query?: string; found?: string[]; code?: string; sold?: boolean }[] = []
  let sinceVerify = 0
  const commit = async (force = false): Promise<void> => {
    if (!force && sinceVerify < VERIFY_EVERY) return
    sinceVerify = 0
    if (await session.isActive()) {
      for (const p of pending) {
        if (p.query !== undefined) progress.searched.push(p.query)
        if (p.found) progress.found = [...new Set([...progress.found, ...p.found])]
        if (p.code !== undefined) progress.checked[p.code] = p.sold!
      }
      saveProgress(progress)
    } else {
      console.error(`  sessionen tappade butiken — ${pending.length} svar kastas, väljer ${STORE.name} igen`)
      await session.reopen()
    }
    pending = []
  }

  // Answers thrown away with a lost session are asked again on the next pass.
  for (let pass = 0; pass < 3; pass++) {
    const searches = queries.filter((q) => !progress.searched.includes(q))
    for (const query of searches) {
      const hits = await session.search(query)
      sinceVerify += Math.max(1, Math.ceil(hits.length / 50))
      pending.push({ query, found: hits.map((h) => String(numericId(h.code))) })
      console.error(`  sök "${query}": ${hits.length}`)
      await commit()
    }
    await commit(true)

    const known = new Set(progress.found)
    const rest = all.filter((t) => !known.has(String(numericId(t.code))) && !(t.code in progress.checked))
    if (searches.length === 0 && rest.length === 0) break
    console.error(`\n${all.length - rest.length} avgjorda, ${rest.length} kontrolleras en i taget.`)
    for (const [i, t] of rest.entries()) {
      let sold = await session.carries(t.code)
      // A saved ingredient's suffix may be a guess; a weighed product is "_KG".
      if (!sold && t.shelves.length === 0 && t.code.endsWith('_ST')) sold = await session.carries(t.code.replace(/_ST$/, '_KG'))
      pending.push({ code: t.code, sold })
      sinceVerify++
      console.error(`  ${String(i + 1).padStart(4)}/${rest.length} ${sold ? 'finns  ' : 'SAKNAS '} ${t.name}`)
      await commit()
    }
    await commit(true)
  }

  const found = new Set(progress.found)
  // Spot check: a few the search found must also answer 200 one at a time.
  const sample = all.filter((t) => found.has(String(numericId(t.code)))).sort(() => Math.random() - 0.5).slice(0, 5)
  for (const t of sample) {
    if (!(await session.carries(t.code))) console.error(`  VARNING: sökningen hittade ${t.name} men produktsidan säger 404`)
  }

  const notCarried = all
    .filter((t) => !found.has(String(numericId(t.code))) && progress.checked[t.code] === false)
    .sort((a, b) => a.name.localeCompare(b.name, 'sv'))
  const result: StoreAssortment = StoreAssortmentSchema.parse({
    schemaVersion: 1,
    storeId: STORE.id,
    storeName: STORE.name,
    checkedAt: today(),
    checked: all.length,
    notCarried,
  })
  writeFileSync(STORE_PATH, `${JSON.stringify(result, null, 2)}\n`)
  console.error(`\n${notCarried.length} av ${all.length} finns inte på ${STORE.name} → data/butik.json`)
  report(notCarried.map((t) => String(numericId(t.code))))
}

/** Saved ingredients the store lacks, and the recipes that use them. */
function report(missing: string[]): void {
  const lacking = loadPantry().filter((i) => i.fdcDataType === 'Willys' && missing.includes(String(i.fdcId)))
  if (lacking.length === 0) return console.log('\nAlla sparade ingredienser finns i butiken.')
  const recipes = readdirSync(RECIPES_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(RECIPES_DIR, f), 'utf8')) as {
      title: string
      meta?: { archived?: boolean }
      ingredients: { fdcDataType?: string; fdcId?: number }[]
    })
  console.log('\nSparade ingredienser som butiken inte har:')
  for (const ing of lacking) {
    const usedIn = recipes
      .filter((r) => r.ingredients.some((row) => row.fdcDataType === 'Willys' && row.fdcId === ing.fdcId))
      .map((r) => r.title + (r.meta?.archived ? ' (arkiverat)' : ''))
    console.log(`  ${ing.name} (${ing.id}, ${ing.fdcId})${usedIn.length ? ` — ${usedIn.join(', ')}` : ' — inget recept'}`)
  }
}

main().catch((error) => {
  console.error(error instanceof WillysBlockedError ? error.message : error)
  process.exit(1)
})
