/**
 * A new bank has no varor, but it has the categories they go in (2026-12-31): what is pasta, rice or meat, and where it
 * stands in the shop, is how the program knows what is to be cooked and what can take whose place. Empty ones are not shown.
 * With them comes an ordinary shop's order, so that the shopping list has aisles from the start; "Gång" on a row moves it.
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic, writeJson } from '../scripts/lib/files.ts'
import { AISLES_PATH, KATALOG_DIR } from '../scripts/lib/paths.ts'
import { AislesSchema } from '../src/schema.ts'
import categories from './kategorier.json'

/** An aisle, the headings that stand there (`department`), and what an ingredient in no category is said to be. */
const AISLES: readonly (readonly [id: string, name: string, departments: readonly string[], kinds: readonly string[]])[] = [
  ['gronsaker', 'Frukt och grönt', ['Frukt och grönt'], ['grönsaker', 'frukt']],
  ['brod', 'Bröd och kakor', ['Bröd', 'Kakor och fikabröd'], []],
  ['kott', 'Kött, fisk och pålägg', ['Kött och korv', 'Fisk och skaldjur', 'Pålägg'], ['kött', 'fisk']],
  ['mejeri', 'Mejeri, ost och ägg', ['Mejeri och ägg', 'Ost'], ['mejeri', 'ägg']],
  ['torrvaror', 'Pasta, ris och torrvaror', ['Torrvaror'], ['spannmål', 'baljväxter', 'nötter och frön']],
  ['konserver', 'Konserver', ['Konserver'], []],
  ['saser', 'Såser, olja och kryddor', ['Såser', 'Kryddor och smaksättning', 'Taco och tex-mex'], ['kryddor', 'fett och olja']],
  ['bakning', 'Bakning', ['Bakning'], []],
  ['dryck', 'Dryck, snacks och godis', ['Dryck', 'Snacks och godis'], []],
  ['hem', 'Hem och hygien', ['Hem och hygien'], []],
  ['frys', 'Frysdisken', ['Fryst'], []],
  ['resten', 'Resten', [], ['skafferi', 'okategoriserad']],
]

const ORDER = AislesSchema.parse({
  schemaVersion: 1,
  store: 'Din butik',
  aisles: AISLES.map(([id, name]) => ({ id, name })),
  byCategory: Object.fromEntries(AISLES.flatMap(([id, , , kinds]) => kinds.map((k) => [k, id]))),
  byIngredient: {},
  byShelf: Object.fromEntries(categories.map((c) => [c.id, AISLES.find(([, , departments]) => departments.includes(c.department))?.[0] ?? 'resten'])),
})

/** Once, when the first page is answered; a bank that has any is left as it is. */
export function beginCategories(): void {
  if (existsSync(KATALOG_DIR) && readdirSync(KATALOG_DIR).some((f) => f.endsWith('.json'))) return
  mkdirSync(KATALOG_DIR, { recursive: true })
  for (const category of categories) writeAtomic(join(KATALOG_DIR, `${category.id}.json`), `${JSON.stringify(category, null, 2)}\n`)
  if (!existsSync(AISLES_PATH)) writeJson(AISLES_PATH, ORDER)
}
