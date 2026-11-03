/**
 * Re-sync drafts from their recipe files (scripts/lib/draft-sync.ts), as the app does on save.
 *
 *   npx tsx scripts/sync-drafts.ts <id> [<id> …]
 */
import { readFileSync } from 'node:fs'
import { RecipeSchema } from '../src/schema.ts'
import { recipePath } from './lib/paths.ts'
import { syncDraftFromRecipe } from './lib/draft-sync.ts'

for (const id of process.argv.slice(2)) {
  const recipe = RecipeSchema.parse(JSON.parse(readFileSync(recipePath(id), 'utf8')))
  console.log(`${id}: ${syncDraftFromRecipe(recipe) ? 'utkastet uppdaterat' : 'redan i takt'}`)
}
