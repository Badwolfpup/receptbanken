/**
 * Recipes from ReceptAPI (receptapi.se), into a draft for add-recipe.ts.
 *
 *   npx tsx scripts/receptapi.ts sok "<fråga>"           search, 20 hits
 *   npx tsx scripts/receptapi.ts visa <slug>             the recipe as ReceptAPI has it
 *   npx tsx scripts/receptapi.ts importera <slug> [id]   write drafts/<id>.json
 *
 * Importing maps each ingredient line to a saved ingredient — ReceptAPI's
 * normalised slugs are often exactly our ids (falukorv, purjolok, smor) — and
 * prints the lines it could not place. Those are left in the draft without an
 * id, so add-recipe.ts refuses it until Claude has decided each one, as with
 * any recipe. Lines without an amount ("salt", "saltgurka") go into the notes
 * as "efter smak". The original's rating is fetched from its own page.
 *
 * Keyless use: 50 requests a day; every response is cached.
 */

import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './lib/paths.ts'
import { loadPantry, slugifySwedish } from './lib/pantry.ts'
import { getRecipe, originRating, requestsLeft, searchRecipes, type RapiIngredient } from './lib/receptapi.ts'
import { fold } from '../src/filtering.ts'
import { isWritten } from './lib/written.ts'

const DRAFTS_DIR = join(ROOT, 'drafts')

/** ReceptAPI unit → ours. Metric volumes and weights convert; anything else is kept and flagged. */
function unitOf(row: RapiIngredient): { quantity: number; unit: string } | null {
  const amount = row.amount
  if (amount === null) return null
  switch (row.unit) {
    case null:
    case undefined:
      return { quantity: amount, unit: 'st' }
    case 'kg':
      return { quantity: amount * 1000, unit: 'g' }
    case 'l':
      return { quantity: amount * 10, unit: 'dl' }
    case 'ml':
      return { quantity: amount / 100, unit: 'dl' }
    case 'cl':
      return { quantity: amount / 10, unit: 'dl' }
    default:
      return { quantity: amount, unit: row.unit }
  }
}

async function sok(query: string): Promise<void> {
  const hits = await searchRecipes(query)
  for (const h of hits) {
    const time = h.total_minutes ? `${h.total_minutes} min` : ''
    console.log(`  ${h.slug.padEnd(52)} ${String(h.servings ?? '?').padStart(2)} port ${time.padStart(7)}  ${h.difficulty ?? ''}`)
  }
  console.log(`\n  ${hits.length} träffar · anrop kvar i dag: ${requestsLeft() ?? '(cachat)'}`)
}

async function visa(slug: string): Promise<void> {
  const r = await getRecipe(slug)
  console.log(`\n${r.title} — ${r.servings ?? '?'} portioner, ${r.total_minutes ?? '?'} min (${r.active_minutes ?? '?'} aktiv), ${r.difficulty ?? ''}`)
  console.log(`  ${r.category ?? ''} · ${r.cuisine ?? ''} · ${r.tags.join(', ')}`)
  console.log(`  original: ${r.source?.name ?? '?'} ${r.source?.url ?? ''} · text: ${r.text_status} · verifierad: ${r.verified}`)
  if (r.description) console.log(`\n  ${r.description}`)
  console.log('')
  for (const i of r.ingredients) {
    console.log(`  ${i.group ? `[${i.group}] ` : ''}${i.raw_text.padEnd(46)} → ${i.amount ?? '–'} ${i.unit ?? ''} ${i.ingredient?.slug ?? '?'}${i.note ? ` (${i.note})` : ''}`)
  }
  console.log('')
  for (const s of r.steps) console.log(`  ${s.position + 1}. ${s.text}`)
  console.log(`\n  anrop kvar i dag: ${requestsLeft() ?? '(cachat)'}`)
}

async function importera(slug: string, id?: string): Promise<void> {
  const r = await getRecipe(slug)
  const draftId = id ?? slugifySwedish(r.title)
  const path = join(DRAFTS_DIR, `${draftId}.json`)
  if (existsSync(path)) throw new Error(`drafts/${draftId}.json finns redan — välj ett annat id.`)

  const pantry = loadPantry()
  const byId = new Map(pantry.map((e) => [e.id, e]))
  const byName = new Map(pantry.flatMap((e) => [e.name, ...e.aliases].map((n) => [fold(n), e] as const)))

  const ingredients: Record<string, unknown>[] = []
  const toTaste: string[] = []
  const notes: string[] = []
  const open: string[] = []
  // The original's own parts ("Marinad", "Sås") become sections — only when there
  // is more than one. A part without a name beside named ones is left for Claude.
  const parts = new Set(r.ingredients.map((row) => row.group))
  const sectioned = parts.size > 1
  if (sectioned && parts.has(null)) open.push('rader utan grupp i originalet har section "ATT NAMNGE" — ge delen ett namn')
  const section = (row: (typeof r.ingredients)[number]) => (sectioned ? { section: row.group ?? 'ATT NAMNGE' } : {})
  for (const row of r.ingredients) {
    const amount = unitOf(row)
    if (!amount) {
      toTaste.push(row.ingredient?.name_sv.toLowerCase() ?? row.raw_text)
      continue
    }
    if (row.note) notes.push(`${row.ingredient?.name_sv ?? row.raw_text}: ${row.note}`)
    const entry =
      (row.ingredient && byId.get(row.ingredient.slug)) ?? (row.ingredient && byName.get(fold(row.ingredient.name_sv)))
    if (entry) {
      const unitOk = entry.units.includes(amount.unit)
      if (!unitOk) open.push(`${row.raw_text} → ${entry.id}: enheten "${amount.unit}" finns inte bland ${entry.units.join('/')}`)
      ingredients.push({ pantryId: entry.id, quantity: amount.quantity, unit: amount.unit, ...section(row) })
    } else {
      open.push(`${row.raw_text} → ingen sparad ingrediens (${row.ingredient?.slug ?? '?'})`)
      ingredients.push({ name: row.ingredient?.name_sv ?? row.raw_text, quantity: amount.quantity, unit: amount.unit, att_lösa: row.raw_text, ...section(row) })
    }
  }

  const rating = r.source?.url ? await originRating(r.source.url) : null
  const active = r.active_minutes ?? 0
  const draft = {
    id: draftId,
    title: r.title,
    description: r.description ?? '',
    servings: r.servings ?? 4,
    prepMinutes: active,
    cookMinutes: Math.max(0, (r.total_minutes ?? active) - active),
    tags: [] as string[],
    cuisine: r.cuisine,
    origin: r.source
      ? { name: r.source.name, url: r.source.url, rating, ...(isWritten(slug) ? {} : { via: 'ReceptAPI', viaUrl: r.url }) }
      : null,
    ingredients,
    steps: r.steps.map((s) => s.text),
    notes: [
      toTaste.length ? `Efter smak: ${toTaste.join(', ')}.` : '',
      notes.length ? `Originalet: ${notes.join('; ')}.` : '',
    ].filter(Boolean).join(' '),
  }
  writeFileSync(path, `${JSON.stringify(draft, null, 2)}\n`)

  console.log(`\n  drafts/${draftId}.json — ${r.title}, ${draft.servings} portioner`)
  console.log(`  original: ${r.source?.name ?? '?'}${rating ? `, ${String(rating.value).replace('.', ',')} av 5 (${rating.count} röster)` : ', inget betyg'}`)
  console.log(`  ${ingredients.length - open.filter((o) => o.includes('ingen sparad')).length} av ${ingredients.length} rader kopplade direkt`)
  if (open.length) {
    console.log('\n  Att lösa innan add-recipe.ts:')
    for (const o of open) console.log(`    - ${o}`)
  }
  console.log(`\n  anrop kvar i dag: ${requestsLeft() ?? '(cachat)'}`)
}

const [command, arg, extra] = process.argv.slice(2)
try {
  if (command === 'sok' && arg) await sok(arg)
  else if (command === 'visa' && arg) await visa(arg)
  else if (command === 'importera' && arg) await importera(arg, extra)
  else {
    console.log('Usage:\n  npx tsx scripts/receptapi.ts sok "<fråga>"\n  npx tsx scripts/receptapi.ts visa <slug>\n  npx tsx scripts/receptapi.ts importera <slug> [id]')
    process.exit(1)
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
}
