/**
 * Move saved ingredients from USDA to Livsmedelsverket, keeping every unit resolving.
 *
 *   npx tsx scripts/migrate-to-slv.ts            # apply
 *   npx tsx scripts/migrate-to-slv.ts --dry-run  # show what would change
 *
 * The mapping below was chosen by hand on 2026-09-10 (see the notes on each
 * row for the judgement calls). Entries not listed stay on USDA on purpose:
 * Livsmedelsverket has no plain spice records (svartpeppar, cayenne,
 * paprikapulver), no jalapeño, no American burger cheese or thousand-island
 * dressing, no fat-free Greek yoghurt, and the burger mince and brioche are
 * the user's own labels.
 *
 * Livsmedelsverket has no portion table, so before switching, whatever the
 * USDA portions were implying is written onto the entry explicitly:
 *   - a piece unit (st, klyfta) that resolved through a USDA portion becomes
 *     `pieceGrams`, with the USDA portion cited in `pieceGramsNote`;
 *   - a volume unit (dl, msk, tsk) that resolved through a USDA-implied density
 *     becomes `density`, cited the same way. Units that already used the
 *     density table in src/units.ts keep using it.
 * So every unit resolves to exactly the grams it did before; only the
 * per-100 g numbers change. The old record is named in `notes` for the audit.
 *
 * Safe to re-run: an entry already on Livsmedelsverket is skipped.
 */

import { existsSync, readFileSync } from 'node:fs'
import { pantryPath, resolveIntoPantry } from './lib/pantry.ts'
import { SLV_DATA_TYPE } from './lib/slv.ts'
import { PantryIngredientSchema } from '../src/schema.ts'
import {
  resolveGrams,
  impliedDensity,
  normalizeUnit,
  MASS_TO_GRAMS,
  METRIC_VOLUME_TO_ML,
  PIECE_UNITS,
} from '../src/units.ts'

type Mapping = { id: string; slvId: number; name?: string; note?: string }

const MAPPINGS: Mapping[] = [
  { id: 'agg', slvId: 1225 },
  { id: 'apple', slvId: 588 },
  { id: 'avokado', slvId: 320 },
  { id: 'bacon', slvId: 1003 },
  { id: 'banan', slvId: 553 },
  { id: 'blabar', slvId: 555 },
  { id: 'blandfars', slvId: 2499, note: 'Livsmedelsverkets beräknade blandfärs 50/50 rå. Standardfärsen i banken — användaren köper alltid blandfärs.' },
  { id: 'broccoli', slvId: 325 },
  { id: 'champinjoner', slvId: 333 },
  { id: 'chilisas', slvId: 1968 },
  { id: 'citronsaft', slvId: 645 },
  { id: 'dill', slvId: 377 },
  { id: 'falukorv', slvId: 1488, note: 'Livsmedelsverkets falukorv kött 58 % (240 kcal/100 g), vilket är den vanliga butiksfalukorven.' },
  { id: 'farsk-ingefara', slvId: 2269 },
  { id: 'farsk-koriander', slvId: 7193 },
  { id: 'fetaost', slvId: 94, note: 'Livsmedelsverket har ingen fetaost; salladsost 22 % är samma vara i svensk butik.' },
  { id: 'graddfil', slvId: 1713 },
  { id: 'gul-lok', slvId: 344 },
  { id: 'gurka', slvId: 339 },
  { id: 'gurkmeja', slvId: 7198 },
  { id: 'hamburgerbrod', slvId: 3818 },
  { id: 'hardost', slvId: 79, note: 'Hårdost 26 % — hushållsost, det vanligaste rivosten. Tidigare USDA gouda.' },
  { id: 'havregryn', slvId: 702 },
  { id: 'honung', slvId: 1896 },
  { id: 'isbergssallad', slvId: 340 },
  { id: 'jordgubbar', slvId: 526 },
  { id: 'jordnotter', slvId: 1562 },
  { id: 'kanel', slvId: 2306 },
  { id: 'keso', slvId: 70 },
  { id: 'ketchup', slvId: 1969 },
  { id: 'kikartor', slvId: 3815 },
  { id: 'kokosmjolk', slvId: 1590 },
  { id: 'krossade-tomater', slvId: 422 },
  { id: 'kycklingfile', slvId: 1173 },
  { id: 'kycklinglarfile', slvId: 1174 },
  { id: 'lax', slvId: 1255 },
  { id: 'majonnas', slvId: 50 },
  { id: 'majs', slvId: 400 },
  { id: 'malen-koriander', slvId: 7197 },
  { id: 'mandel', slvId: 1575 },
  { id: 'morot', slvId: 289 },
  { id: 'nachochips', slvId: 1581 },
  { id: 'notfars', slvId: 951 },
  { id: 'olivolja', slvId: 35 },
  { id: 'pasta', slvId: 845 },
  { id: 'potatis', slvId: 4457 },
  { id: 'purjolok', slvId: 354 },
  { id: 'rapsolja', slvId: 2189 },
  { id: 'ris', slvId: 2481 },
  { id: 'rod-paprika', slvId: 351 },
  { id: 'roda-linser', slvId: 884, note: 'Livsmedelsverket skiljer inte på röda och gröna torkade linser.' },
  { id: 'rodlok', slvId: 4947 },
  { id: 'salt', slvId: 1975 },
  { id: 'smor', slvId: 29 },
  { id: 'spenat', slvId: 4941 },
  { id: 'spiskummin', slvId: 7199 },
  { id: 'standardmjolk', slvId: 123 },
  { id: 'tacokrydda', slvId: 5973 },
  { id: 'tacosas', slvId: 5916 },
  { id: 'tomat', slvId: 364 },
  { id: 'tomatpure', slvId: 410 },
  { id: 'tonfisk-i-vatten', slvId: 1278 },
  { id: 'tortilla', slvId: 5974 },
  { id: 'vatten', slvId: 1953 },
  { id: 'vetemjol', slvId: 1941 },
  { id: 'vispgradde', slvId: 1715 },
  { id: 'vitlok', slvId: 371 },
  { id: 'zucchini', slvId: 362 },
]

const dryRun = process.argv.includes('--dry-run')
const today = new Date().toISOString().slice(0, 10)

let done = 0
const failed: string[] = []

for (const mapping of MAPPINGS) {
  const path = pantryPath(mapping.id)
  if (!existsSync(path)) {
    failed.push(`${mapping.id}: finns inte`)
    continue
  }
  const existing = PantryIngredientSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
  if (existing.fdcDataType === SLV_DATA_TYPE) {
    console.log(`  = ${existing.name} är redan på Livsmedelsverket`)
    continue
  }

  // Carry over what the USDA portions implied, unit by unit.
  let pieceGrams = existing.pieceGrams ?? undefined
  let pieceGramsNote = existing.pieceGramsNote || undefined
  let density: number | undefined
  let densityNote: string | undefined
  const carried: string[] = []

  for (const rawUnit of existing.units) {
    const unit = normalizeUnit(rawUnit)
    if (MASS_TO_GRAMS[unit] !== undefined) continue

    if (PIECE_UNITS.has(unit) && pieceGrams === undefined) {
      const r = resolveGrams(1, rawUnit, existing.name, existing.portions, {})
      pieceGrams = r.grams
      pieceGramsNote = `från USDA ${existing.fdcDataType} ${existing.fdcId}: ${r.note}`
      carried.push(`${rawUnit} = ${r.grams} g`)
    }

    if (METRIC_VOLUME_TO_ML[unit] !== undefined && density === undefined) {
      const implied = impliedDensity(existing.portions)
      if (implied) {
        density = implied.density
        densityNote = `täthet härledd ur USDA ${existing.fdcDataType} ${existing.fdcId}, ${implied.source}`
        carried.push(`${implied.density} g/ml`)
      }
    }
  }

  const provenance = `Tidigare USDA ${existing.fdcDataType} ${existing.fdcId} "${existing.fdcDescription}" (${existing.per100g.kcal} kcal/100 g); bytt till Livsmedelsverket ${today}.`
  const notes = [mapping.note ?? existing.notes, provenance].filter(Boolean).join(' ')

  if (dryRun) {
    console.log(`  ~ ${existing.name} → SLV ${mapping.slvId}${carried.length ? `  [${carried.join(', ')}]` : ''}`)
    done += 1
    continue
  }

  try {
    const { entry } = await resolveIntoPantry({
      id: existing.id,
      name: mapping.name ?? existing.name,
      category: existing.category,
      slvId: mapping.slvId,
      aliases: existing.aliases,
      units: existing.units,
      defaultQuantity: existing.defaultQuantity,
      pieceGrams,
      pieceGramsNote,
      density,
      densityNote,
      notes,
      refresh: true,
    })
    // Every declared unit must still resolve, or the entry is worse than before.
    for (const unit of entry.units) {
      resolveGrams(1, unit, entry.name, entry.portions, {
        pieceGrams: entry.pieceGrams,
        pieceGramsNote: entry.pieceGramsNote,
        density: entry.density,
        densityNote: entry.densityNote,
      })
    }
    console.log(
      `  ~ ${entry.name.padEnd(26)} ${String(existing.per100g.kcal).padStart(7)} → ${String(entry.per100g.kcal).padStart(5)} kcal/100 g  ${entry.fdcDescription}${carried.length ? `  [${carried.join(', ')}]` : ''}`,
    )
    done += 1
  } catch (error) {
    failed.push(`${mapping.id}: ${(error as Error).message.slice(0, 120)}`)
  }
}

console.log(`\n  ${done} flyttade, ${failed.length} misslyckades${dryRun ? ' (--dry-run)' : ''}\n`)
for (const f of failed) console.error(`  ! ${f}`)
if (failed.length > 0) process.exit(1)
