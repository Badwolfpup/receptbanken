/** What src/stepPlan.ts puts a recipe's steps together from, read from data/. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CatalogShelfSchema } from '../../src/schema.ts'
import { loadPantry } from './pantry.ts'
import { KATALOG_DIR } from './paths.ts'

export const stepData = {
  pantry: loadPantry(),
  shelves: (existsSync(KATALOG_DIR) ? readdirSync(KATALOG_DIR) : [])
    .filter((f) => f.endsWith('.json'))
    .flatMap((f) => {
      // A broken shelf is validate's to report.
      const shelf = CatalogShelfSchema.safeParse(JSON.parse(readFileSync(join(KATALOG_DIR, f), 'utf8')))
      return shelf.success ? [shelf.data] : []
    }),
}
