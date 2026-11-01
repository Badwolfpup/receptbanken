/**
 * Give a saved table ingredient with no photo an example packshot from a shelf.
 *
 *   npx tsx scripts/exempelbilder.ts [--dry-run]
 *
 * Livsmedelsverket's "Strösocker" is no particular product, so it has no
 * packshot of its own; a picture of a bag of sugar still helps on a card. The
 * shelf that names the entry in `appliesTo` supplies one — a product with the
 * same name first, Garant (the user's usual brand) next. Only the picture
 * changes: the numbers stay the table's, and the alt text says "exempel".
 * Needs the shelf's packshots on disk (`katalog.ts bygg`); no network.
 */

import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { IMAGES_DIR } from './lib/paths.ts'
import { INGREDIENT_IMAGE_SUBDIR, loadPantry, savePantryEntry } from './lib/pantry.ts'
import { loadShelves } from './lib/katalog.ts'
import { productUrl } from './lib/willys.ts'

const dryRun = process.argv.includes('--dry-run')
const shelves = loadShelves()
const fold = (s: string) => s.toLowerCase().replace(/[^a-zåäö0-9 ]/g, ' ').trim()

for (const entry of loadPantry()) {
  if (entry.image) continue
  const shelf = shelves.find((s) => s.appliesTo.includes(entry.id))
  if (!shelf) continue
  const candidates = shelf.products.filter((p) => p.image && existsSync(join(IMAGES_DIR, p.image)))
  // Words in common with the entry's name count most ("Blandfärs 50/50" → a 50 % blandfärs).
  const words = new Set(fold(entry.name).split(/\s+/))
  const score = (p: (typeof candidates)[number]) =>
    fold(p.name ?? '').split(/\s+/).filter((w) => words.has(w)).length * 2 + (/^garant$/i.test(p.brand ?? '') ? 1 : 0)
  const pick = [...candidates].sort((a, b) => score(b) - score(a))[0]
  if (!pick) continue
  const label = [pick.brand, pick.name].filter(Boolean).join(' ')
  console.log(`  ${dryRun ? '~' : '+'} ${entry.id}: ${label}`)
  if (dryRun) continue
  const file = `${INGREDIENT_IMAGE_SUBDIR}/${entry.id}.jpg`
  mkdirSync(join(IMAGES_DIR, INGREDIENT_IMAGE_SUBDIR), { recursive: true })
  copyFileSync(join(IMAGES_DIR, pick.image!), join(IMAGES_DIR, file))
  savePantryEntry({
    ...entry,
    image: {
      file,
      source: 'willys',
      alt: `Exempelförpackning: ${label}`,
      photographer: null,
      photographerUrl: null,
      sourceUrl: productUrl(pick.code),
    },
  })
}
