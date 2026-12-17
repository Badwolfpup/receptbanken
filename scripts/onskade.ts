/**
 * What the user has typed in by hand on the shopping list: what to fetch products for.
 *
 *   npx tsx scripts/onskade.ts                              # still open, with what the search finds already
 *   npx tsx scripts/onskade.ts klar "<namn>" "<vad det blev>"   # fetched, already there, or not wanted
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CatalogShelfSchema, GoodsSchema, PantryIngredientSchema } from '../src/schema.ts'
import { foodItems, goodsItems, ingredientItems, searchItems } from '../src/sortiment.ts'
import { openWanted, withDone } from '../src/wanted.ts'
import { DATA_DIR, GOODS_PATH, KATALOG_DIR } from './lib/paths.ts'
import { readWanted, writeWanted } from './lib/wanted.ts'

const json = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))
const jsonIn = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => json(join(dir, f)))

const [command, name, note] = process.argv.slice(2)
const wanted = readWanted()

if (command === 'klar') {
  if (!name || !note) throw new Error('Skriv: klar "<namn>" "<vad det blev>"')
  if (!openWanted(wanted).some((w) => w.name.toLowerCase() === name.trim().toLowerCase())) throw new Error(`"${name}" står inte på listan`)
  writeWanted(withDone(wanted, name.trim(), note, new Date().toLocaleDateString('sv-SE')))
  console.log(`${name}: ${note}`)
} else {
  const pantry = jsonIn(join(DATA_DIR, 'ingredients')).map((x) => PantryIngredientSchema.parse(x))
  const shelves = jsonIn(KATALOG_DIR).map((x) => CatalogShelfSchema.parse(x))
  const items = [...ingredientItems(pantry, shelves), ...goodsItems(GoodsSchema.parse(json(GOODS_PATH)).goods), ...foodItems(shelves, pantry)]
  const open = openWanted(wanted)
  if (open.length === 0) console.log('Inget nytt på listan.')
  for (const w of open) {
    const found = searchItems(items, w.name).map((g) => `${g.group} (${g.items.length})`)
    console.log(`${w.times} ggr  ${w.last}  ${w.name}${found.length > 0 ? `  — finns redan? ${found.join(', ')}` : ''}`)
  }
}
