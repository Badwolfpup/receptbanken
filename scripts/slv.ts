/**
 * Livsmedelsverket lookup CLI — the Swedish counterpart to scripts/usda.ts.
 *
 *   npx tsx scripts/slv.ts search "falukorv"
 *   npx tsx scripts/slv.ts show 1487
 *
 * Search is a local filter over the cached food list, so it is instant and
 * every word must match. Analysed records sort before calculated ones.
 */

import { searchFoods, getFood } from './lib/slv.ts'
import { NUTRIENT_KEYS } from '../src/schema.ts'

const [command, ...args] = process.argv.slice(2).filter((a) => !a.startsWith('--'))

const pad = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n))

async function search(query: string): Promise<void> {
  const hits = await searchFoods(query)
  if (hits.length === 0) {
    console.log(`Inga träffar för "${query}".`)
    return
  }
  console.log(`\n${hits.length} träffar för "${query}"\n`)
  console.log(`  ${pad('NUMMER', 8)}${pad('TYP', 12)}NAMN`)
  console.log(`  ${'-'.repeat(8)}${'-'.repeat(12)}${'-'.repeat(50)}`)
  for (const hit of hits.slice(0, 40)) {
    console.log(`  ${pad(String(hit.nummer), 8)}${pad(hit.livsmedelsTyp, 12)}${hit.namn}`)
  }
  if (hits.length > 40) console.log(`  … och ${hits.length - 40} till. Precisera sökningen.`)
  console.log('\nKör `show <nummer>` för näringsvärden per 100 g.\n')
}

async function show(nummer: number): Promise<void> {
  const food = await getFood(nummer)
  console.log(`\n${food.namn}`)
  console.log(`  livsmedelsnummer ${food.nummer} · ${food.livsmedelsTyp}\n`)
  console.log('  Per 100 g')
  for (const key of NUTRIENT_KEYS) {
    const value = food.per100g[key]
    const unit = key === 'kcal' ? 'kcal' : key === 'sodium' ? 'mg' : 'g'
    console.log(`    ${pad(key, 10)}${value === null ? '— (ej rapporterat)' : `${value} ${unit}`}`)
  }
  console.log(
    '\n  Livsmedelsverket anger inga portionsvikter; styck och volym kräver pieceGrams/density på ingrediensen.\n',
  )
}

const usage = `Usage:
  npx tsx scripts/slv.ts search "<ord ord>"
  npx tsx scripts/slv.ts show <livsmedelsnummer>`

try {
  if (command === 'search' && args[0]) {
    await search(args.join(' '))
  } else if (command === 'show' && args[0]) {
    const id = Number(args[0])
    if (!Number.isInteger(id)) throw new Error(`"${args[0]}" är inte ett livsmedelsnummer`)
    await show(id)
  } else {
    console.log(usage)
    process.exit(1)
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
}
