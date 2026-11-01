/**
 * USDA lookup CLI — used while building a recipe draft, to pick ingredient matches
 * deliberately rather than letting a script auto-choose the first search hit.
 *
 *   npx tsx scripts/usda.ts search "chicken thigh, boneless"
 *   npx tsx scripts/usda.ts search "cheddar" --branded
 *   npx tsx scripts/usda.ts show 171477
 */

import { searchFoods, getFood, DEFAULT_SEARCH_TYPES } from './lib/usda.ts'
import { NUTRIENT_KEYS } from '../src/schema.ts'

const [command, ...rest] = process.argv.slice(2)
const flags = new Set(rest.filter((a) => a.startsWith('--')))
const args = rest.filter((a) => !a.startsWith('--'))

const pad = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n))

async function search(query: string): Promise<void> {
  // Foundation + SR Legacy by default. Branded drowns out the curated datasets for
  // any generic ingredient; Survey makes the request itself flaky (see lib/usda.ts).
  const dataTypes = [
    ...DEFAULT_SEARCH_TYPES,
    ...(flags.has('--survey') ? ['Survey (FNDDS)' as const] : []),
    ...(flags.has('--branded') ? ['Branded' as const] : []),
  ]

  const hits = await searchFoods(query, { dataTypes, pageSize: 25 })
  if (hits.length === 0) {
    console.log(`No results for "${query}".`)
    return
  }

  console.log(`\n${hits.length} results for "${query}"  [searched: ${dataTypes.join(', ')}]\n`)
  console.log(`  ${pad('FDC ID', 9)}${pad('DATASET', 16)}${pad('KCAL', 7)}DESCRIPTION`)
  console.log(`  ${'-'.repeat(9)}${'-'.repeat(16)}${'-'.repeat(7)}${'-'.repeat(46)}`)

  for (const hit of hits) {
    const kcal = hit.kcal === null ? '—' : String(Math.round(hit.kcal))
    const brand = hit.brandOwner ? ` [${hit.brandOwner}]` : ''
    console.log(
      `  ${pad(String(hit.fdcId), 9)}${pad(hit.dataType ?? '?', 16)}${pad(kcal, 7)}${hit.description}${brand}`,
    )
  }
  console.log('\nkcal is per 100 g. Pick an fdcId and run `show <id>` to see its portions.\n')
}

async function show(fdcId: number): Promise<void> {
  const food = await getFood(fdcId)

  console.log(`\n${food.description}`)
  console.log(`  fdcId ${food.fdcId} · ${food.dataType}${food.brandOwner ? ` · ${food.brandOwner}` : ''}\n`)

  console.log('  Per 100 g')
  for (const key of NUTRIENT_KEYS) {
    const value = food.per100g[key]
    const unit = key === 'kcal' ? 'kcal' : key === 'sodium' ? 'mg' : 'g'
    console.log(`    ${pad(key, 10)}${value === null ? '— (not reported)' : `${value} ${unit}`}`)
  }

  if (food.portions.length === 0) {
    console.log('\n  No foodPortions — this food can only be measured by weight.\n')
    return
  }

  console.log(`\n  Portions (${food.portions.length})`)
  for (const portion of food.portions) {
    const label = portion.modifier || portion.portionDescription || portion.measureUnitName || '?'
    console.log(`    ${pad(`${portion.amount} ${label}`, 44)}${portion.gramWeight} g`)
  }
  console.log()
}

const usage = `Usage:
  npx tsx scripts/usda.ts search "<query>" [--survey] [--branded]
  npx tsx scripts/usda.ts show <fdcId>`

try {
  if (command === 'search' && args[0]) {
    await search(args.join(' '))
  } else if (command === 'show' && args[0]) {
    const id = Number(args[0])
    if (!Number.isInteger(id)) throw new Error(`"${args[0]}" is not an fdcId`)
    await show(id)
  } else {
    console.log(usage)
    process.exit(1)
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
}
