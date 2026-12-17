/**
 * Citygross from the command line — the reserve store, for what Willys does not sell.
 *
 *   npx tsx scripts/citygross.ts search "<ord>"   products and their codes
 *   npx tsx scripts/citygross.ts show <kod>       the label per 100 g
 *
 * A draft names a Citygross product with `citygrossId: "101274037_ST"`. Look at Willys first:
 * the codes are shared, and a product Willys sells is saved from Willys.
 */
import { getProduct, searchProducts } from './lib/citygross.ts'

const [command, ...rest] = process.argv.slice(2)
const arg = rest.join(' ')

if (command === 'search' && arg) {
  const hits = await searchProducts(arg, 25)
  console.log(`\n${hits.length} träffar för "${arg}"\n`)
  for (const h of hits) {
    console.log(`  ${h.code.padEnd(14)}${`${h.name}`.slice(0, 40).padEnd(42)}${`${h.brand}, ${h.size}`.slice(0, 26).padEnd(28)}${h.category}`)
  }
} else if (command === 'show' && arg) {
  const p = await getProduct(arg)
  console.log(`\n${p.description}\n  kod ${p.code} · per 100 g\n`)
  for (const [key, value] of Object.entries(p.per100g)) console.log(`    ${key.padEnd(8)} ${value ?? '— (ej på etiketten)'}`)
  if (p.basisNote) console.log(`\n  ${p.basisNote}`)
  console.log(p.imageUrl ? `\n  bild: ${p.imageUrl}` : '\n  ingen bild')
} else {
  console.log('Användning: npx tsx scripts/citygross.ts search "<ord>" | show <kod>')
  process.exit(1)
}
