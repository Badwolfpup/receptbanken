/**
 * Give every saved Willys ingredient the store's packshot instead of a stock photo.
 *
 *   npx tsx scripts/willys-bilder.ts [--dry-run]
 *
 * A Pexels photo of "yoghurt" is a bowl of somebody's yoghurt; the packshot is
 * the carton the user picks off the shelf, which is what the product picker
 * needs. Entries that already carry a Willys image are skipped. The product
 * JSON comes from the Willys cache, so only the images are downloaded.
 */

import { loadPantry, savePantryEntry, savePackshot } from './lib/pantry.ts'
import { getProduct } from './lib/willys.ts'

const dryRun = process.argv.includes('--dry-run')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let changed = 0
for (const entry of loadPantry()) {
  if (entry.fdcDataType !== 'Willys' || entry.image?.source === 'willys') continue
  const product = await getProduct(String(entry.fdcId), { density: entry.density, nameHint: entry.name })
  if (!product.imageUrl) {
    console.log(`  - ${entry.id}: ingen bild hos Willys, behåller ${entry.image?.source ?? 'ingen'}`)
    continue
  }
  if (dryRun) {
    console.log(`  ~ ${entry.id}: ${entry.image?.source ?? 'ingen'} → willys`)
    continue
  }
  const image = await savePackshot(product.imageUrl, entry.id, entry.name, entry.fdcId)
  if (!image) {
    console.log(`  ! ${entry.id}: bildservern svarade inte, behåller ${entry.image?.source ?? 'ingen'}`)
    continue
  }
  savePantryEntry({ ...entry, image })
  changed += 1
  console.log(`  + ${entry.id}`)
  await sleep(500)
}
console.log(`\n  ${changed} bilder bytta`)
