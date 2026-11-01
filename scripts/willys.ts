/**
 * Willys lookup CLI — the label on the product the user buys.
 *
 *   npx tsx scripts/willys.ts search "chilibearnaise"
 *   npx tsx scripts/willys.ts show 101283477_ST
 */

import { searchProducts, getProduct } from './lib/willys.ts'
import { NUTRIENT_KEYS } from '../src/schema.ts'

const [command, ...args] = process.argv.slice(2).filter((a) => !a.startsWith('--'))

const pad = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n))

async function search(query: string): Promise<void> {
  const hits = await searchProducts(query, 25)
  if (hits.length === 0) {
    console.log(`Inga träffar för "${query}" hos Willys.`)
    return
  }
  console.log(`\n${hits.length} träffar för "${query}"\n`)
  console.log(`  ${pad('KOD', 14)}${pad('PRODUKT', 40)}${pad('MÄRKE, STORLEK', 28)}PRIS`)
  console.log(`  ${'-'.repeat(14)}${'-'.repeat(40)}${'-'.repeat(28)}${'-'.repeat(12)}`)
  for (const hit of hits) {
    console.log(`  ${pad(hit.code, 14)}${pad(hit.name, 40)}${pad(hit.line, 28)}${hit.price}`)
  }
  console.log('\nKör `show <kod>` för näringsdeklarationen per 100 g.\n')
}

async function show(code: string): Promise<void> {
  const p = await getProduct(code)
  console.log(`\n${p.description}`)
  console.log(`  kod ${p.code} · per 100 ${p.basisUnit}\n`)
  console.log('  Per 100 g')
  for (const key of NUTRIENT_KEYS) {
    const value = p.per100g[key]
    const unit = key === 'kcal' ? 'kcal' : key === 'sodium' ? 'mg' : 'g'
    console.log(`    ${pad(key, 10)}${value === null ? '— (ej på etiketten)' : `${value} ${unit}`}`)
  }
  if (p.ingredients) console.log(`\n  ${p.ingredients}`)
  console.log('\n  Inga portionsvikter; styck och volym kräver pieceGrams/density på ingrediensen.\n')
}

const usage = `Usage:
  npx tsx scripts/willys.ts search "<ord>"
  npx tsx scripts/willys.ts show <kod>`

try {
  if (command === 'search' && args[0]) {
    await search(args.join(' '))
  } else if (command === 'show' && args[0]) {
    await show(args[0])
  } else {
    console.log(usage)
    process.exit(1)
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
}
