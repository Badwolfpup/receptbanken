/**
 * Utbytbara delar — marinader (data/marinader/) och såser (data/saser/); see src/parts.ts.
 *
 *   npx tsx scripts/delar.ts marinader|saser lista          every one, its rows and kcal for its own amount
 *   npx tsx scripts/delar.ts marinader|saser bilder         a Pexels photo for each without one
 *   npx tsx scripts/delar.ts marinader|saser bild <id> [n]  (re)fetch one, the nth hit when the first is wrong
 *
 * The photo is an example of the dish served that way (`photoQuery`, English).
 */

import { fetchPhotoFor } from './lib/pexels.ts'
import { loadParts, partImageSubdir, savePart } from './lib/parts.ts'
import { loadPantry } from './lib/pantry.ts'
import { partRows, type PartFile, type PartKind } from '../src/parts.ts'
import type { Marinade, Sauce } from '../src/schema.ts'

const [which, command, id, nth] = process.argv.slice(2)
const kind: PartKind | null = which === 'marinader' ? 'marinade' : which === 'saser' ? 'sauce' : null

const ownAmount = (file: PartFile): number =>
  kind === 'marinade' ? (file as Marinade).forGrams : (file as Sauce).forPortions

async function photo(k: PartKind, file: PartFile, index: number): Promise<void> {
  if (!file.photoQuery) return console.log(`  ${file.id}: ingen photoQuery`)
  const image = await fetchPhotoFor(file.photoQuery, file.id, `Exempelbild: ${file.name}`, index, {
    subdir: partImageSubdir(k),
    size: 'medium',
  })
  if (!image) return console.log(`  ${file.id}: ingen bild för "${file.photoQuery}"`)
  savePart(k, { ...file, image } as never)
  console.log(`  ${file.id}: ${image.file} (© ${image.photographer}, Pexels)`)
}

async function main(): Promise<void> {
  if (!kind) return console.log('Användning: npx tsx scripts/delar.ts marinader|saser lista | bilder | bild <id> [n]')
  const files: PartFile[] = loadParts(kind)
  if (command === 'lista') {
    const pantry = loadPantry()
    for (const f of files) {
      const rows = partRows(kind, f, ownAmount(f), pantry)
      const kcal = rows.reduce((sum, r) => sum + r.computed.kcal, 0)
      const per = kind === 'marinade' ? `${ownAmount(f)} g kött` : `${ownAmount(f)} portioner (${Math.round(kcal / ownAmount(f))} per portion)`
      console.log(`\n${f.name} (${f.id}) — ${Math.round(kcal)} kcal för ${per}`)
      for (const r of rows) console.log(`  ${String(r.quantity).padStart(5)} ${r.unit.padEnd(7)} ${r.name.padEnd(36)} ${Math.round(r.computed.kcal)} kcal`)
    }
    return
  }
  if (command === 'bilder') {
    for (const f of files.filter((f) => !f.image)) await photo(kind, f, 0)
    return
  }
  if (command === 'bild' && id) {
    const f = files.find((f) => f.id === id)
    if (!f) throw new Error(`Ingen ${kind === 'marinade' ? 'marinad' : 'sås'} "${id}"`)
    return photo(kind, f, Number(nth ?? 0))
  }
  console.log('Användning: npx tsx scripts/delar.ts marinader|saser lista | bilder | bild <id> [n]')
}

main().catch((e) => {
  console.error(`\nFel: ${(e as Error).message}\n`)
  process.exit(1)
})
