/**
 * Builds a recipe file from a short draft.
 *
 *   npx tsx scripts/add-recipe.ts drafts/chicken-tikka.json
 *   npx tsx scripts/add-recipe.ts drafts/chicken-tikka.json --dry-run
 *   npx tsx scripts/add-recipe.ts drafts/chicken-tikka.json --no-photo
 *
 * The draft names ingredients, quantities and either a pantryId or an fdcId;
 * everything else is
 * resolved here — gram weights, nutrition, totals, the photo. The arithmetic
 * belongs in code rather than in anyone's head: a fifteen-ingredient recipe is
 * roughly seventy-five multiplications and eight column sums, and doing that by
 * hand is a quiet, plausible-looking source of wrong calorie counts.
 */

import { tied } from '../src/stepEdit.ts'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { recipePath } from './lib/paths.ts'
import { getFood as getUsdaFood } from './lib/usda.ts'
import { getFood as getSlvFood, SLV_DATA_TYPE } from './lib/slv.ts'
import { getProduct as getWillysProduct, WILLYS_DATA_TYPE } from './lib/willys.ts'
import { getProduct as getCitygrossProduct, CITYGROSS_DATA_TYPE } from './lib/citygross.ts'
import { loadPantry, resolveIntoPantry, savePantryEntry, slugifySwedish } from './lib/pantry.ts'
import { withGoods } from '../src/goods.ts'
import { setLanguage } from '../src/language.ts'
import { readSettings } from '../server/settings.ts'
import { existsSync as entryExists } from 'node:fs'
import { pantryPath, type ResolveOptions } from './lib/pantry.ts'
import { blendParts, withBeefPercent } from '../src/blend.ts'
import { PARTS, marinadeCopy, noSauce, partAmounts, partIndex, sauceCopy, type PartKind } from '../src/parts.ts'
import { loadPart } from './lib/parts.ts'

/**
 * File a newly resolved ingredient under data/ingredients/ — unless an entry
 * with that slug already exists. A draft row that names a source id directly
 * ("Tomatpuré", fdcId 2685580) slugifies to the same id as the saved entry
 * even after that entry moved to another source; filing it would rewrite the
 * entry's category to "okategoriserad" on every rebuild. The row should point
 * at the saved entry with pantryId instead, so say so.
 */
async function fileNew(options: ResolveOptions): Promise<void> {
  if (entryExists(pantryPath(options.id))) {
    console.warn(
      `  warn  "${options.name}" anges med käll-id men data/ingredients/${options.id}.json finns redan ` +
        `(annan källa). Den sparade posten lämnas orörd — byt raden till "pantryId": "${options.id}".`,
    )
    return
  }
  await resolveIntoPantry(options)
}
import { fetchPhotoFor } from './lib/pexels.ts'
import { resolveGrams, overridesFor, type ResolveOverrides } from '../src/units.ts'
import { numericId as numericWillysId } from './lib/willys.ts'
import {
  RecipeSchema,
  SCHEMA_VERSION,
  SlugSchema,
  scaleToGrams,
  deriveNutrition,
  type Ingredient,
  type Moment,
  type Recipe,
  type Step,
} from '../src/schema.ts'

/** Which step of the text each small step is a part of, so the text follows when the user changes it: read off the words where the draft does not say. */
const withPlaces = (moments: Moment[], steps: Step[]): Moment[] => {
  const places = tied(moments, steps)
  return moments.map((m, i) => (m.of || !places[i] ? m : { ...m, of: places[i] }))
}

// ---------------------------------------------------------------------------
// Draft format
// ---------------------------------------------------------------------------

const DraftIngredientSchema = z
  .object({
    /** Optional when `pantryId` is given — the pantry already knows the Swedish name. */
    name: z.string().min(1).optional(),
    quantity: z.number().positive(),
    unit: z.string().min(1),
    /** Preferred: an id from data/ingredients/. No API call, no decision to remake. */
    pantryId: z.string().min(1).optional(),
    /** For something not saved yet: a Livsmedelsverket livsmedelsnummer (`scripts/slv.ts search`), preferred for raw food… */
    slvId: z.number().int().positive().optional(),
    /** …a Willys product code (`scripts/willys.ts search`) for a branded product's own label… */
    willysId: z.string().min(1).optional(),
    /** …a Citygross product code (`scripts/citygross.ts search`) for what Willys does not sell… */
    citygrossId: z.string().min(1).optional(),
    /** …or a USDA fdcId (`scripts/usda.ts search`) where Livsmedelsverket has nothing. */
    fdcId: z.number().int().positive().optional(),
    /** Override when USDA has no usable portion for the unit. Requires gramsNote. */
    grams: z.number().positive().optional(),
    gramsNote: z.string().min(1).optional(),
    optional: z.boolean().optional(),
    /** Pantry ids the UI may swap this row for, calories held constant. */
    alternatives: z.array(z.string().min(1)).optional(),
    /** Köttfärs (pantryId "kottfars"): the share of nötfärs, 0–100; absent is 50. */
    beefPercent: z.number().int().min(0).max(100).optional(),
    /** Heading over this row's part of the dish ("Gryta", "Marinad"); all rows or none. */
    section: z
      .string()
      .min(1)
      .refine((v) => v !== 'ATT NAMNGE', 'ge delen ett namn (receptapi.ts importera lämnade "ATT NAMNGE")')
      .optional(),
  })
  .refine((v) => [v.pantryId, v.slvId, v.willysId, v.citygrossId, v.fdcId].filter(Boolean).length === 1, {
    message: 'ange exakt ett av "pantryId", "slvId", "willysId", "citygrossId" och "fdcId"',
  })
  .refine((v) => Boolean(v.pantryId) || Boolean(v.name), {
    message: '"name" krävs när ingrediensen anges med slvId, willysId, citygrossId eller fdcId',
  })

const DraftSchema = z.object({
  id: SlugSchema,
  title: z.string().min(1),
  description: z.string().optional(),
  /** What it is written in; absent is the bank's own language. */
  language: RecipeSchema.shape.language,
  servings: z.number().int().positive(),
  /** Baking or a dessert, and what `servings` counts (see RecipeSchema.makes). */
  makes: RecipeSchema.shape.makes,
  batch: RecipeSchema.shape.batch,
  choices: RecipeSchema.shape.choices,
  prepMinutes: z.number().int().min(0).optional(),
  cookMinutes: z.number().int().min(0).optional(),
  tags: z.array(z.string()).optional(),
  cuisine: z.string().nullable().optional(),
  /** An imported recipe's original and the service it came through (see RecipeSchema.origin). */
  origin: RecipeSchema.shape.origin.optional(),
  ingredients: z.array(DraftIngredientSchema).min(1),
  steps: RecipeSchema.shape.steps,
  /** The air fryer's step list, when the dish can be made there (see RecipeSchema.airfryerSteps). */
  airfryerSteps: RecipeSchema.shape.airfryerSteps,
  /** Laga-läget's small steps with their clips (see RecipeSchema.moments). */
  moments: RecipeSchema.shape.moments,
  /** How they end, laid up with what is chosen (see RecipeSchema.serve). */
  serve: RecipeSchema.shape.serve,
  /** The meat can be another kind (see RecipeSchema.swapMeat). */
  swapMeat: RecipeSchema.shape.swapMeat,
  follows: RecipeSchema.shape.follows,
  notes: z.string().optional(),
  /** Quick-pick toppings on the recipe page, amount per portion (see RecipeSchema.toppings). */
  toppings: RecipeSchema.shape.toppings.optional(),
  /**
   * A swappable marinade (data/marinader/<id>.json) for `forGrams` of meat as bought. Without
   * rows under "Marinad" the marinade's own are put in, scaled; with them (a draft synced
   * from the app) they are used as written. Name and steps are copied from the file.
   */
  marinade: z.object({ id: SlugSchema, forGrams: z.number().positive() }).optional(),
  /** A swappable sauce (data/saser/<id>.json) for `forPortions` portions, the same way; id null is "Ingen sås". */
  sauce: z.object({ id: SlugSchema.nullable(), forPortions: z.number().positive() }).optional(),
  /** Pexels search terms. Omit to leave the recipe without a photo. */
  photoQuery: z.string().optional(),
  /** Nth search result, when the first one is wrong. */
  photoIndex: z.number().int().min(0).optional(),
})

type Draft = z.infer<typeof DraftSchema>

// ---------------------------------------------------------------------------

const argv = process.argv.slice(2)
const flags = new Set(argv.filter((a) => a.startsWith('--')))
const draftPath = argv.find((a) => !a.startsWith('--'))

const dryRun = flags.has('--dry-run')
const skipPhoto = flags.has('--no-photo')
const force = flags.has('--force')

const today = (): string => new Date().toISOString().slice(0, 10)

async function buildIngredients(draft: Draft): Promise<Ingredient[]> {
  const out: Ingredient[] = []
  const saved = loadPantry()
  // In another language its country's everyday goods can be named too: one that is used is saved.
  const pantry = withGoods(saved)
  const offered = new Set(pantry.slice(saved.length))
  let fromPantry = 0

  for (const item of draft.ingredients) {
    // Prefer the pantry. It is not about saving a request — it is that choosing
    // between twenty-five USDA candidates was already done once for this food.
    let source: {
      name: string
      fdcId: number
      dataType: Ingredient['fdcDataType']
      description: string
      per100g: Ingredient['per100g']
      portions: { gramWeight: number; amount: number; modifier: string | null; measureUnitName: string | null; portionDescription: string | null }[]
      overrides: ResolveOverrides
      cached: boolean
    }

    const entry = item.pantryId
      ? pantry.find((p) => p.id === item.pantryId)
      : item.slvId
        ? pantry.find((p) => p.fdcId === item.slvId && p.fdcDataType === SLV_DATA_TYPE)
        : item.willysId
          ? pantry.find((p) => p.fdcId === numericWillysId(item.willysId!) && p.fdcDataType === WILLYS_DATA_TYPE)
          : item.citygrossId
            ? pantry.find((p) => p.fdcId === numericWillysId(item.citygrossId!) && p.fdcDataType === CITYGROSS_DATA_TYPE)
            : pantry.find(
                (p) =>
                  p.fdcId === item.fdcId &&
                  p.fdcDataType !== SLV_DATA_TYPE &&
                  p.fdcDataType !== WILLYS_DATA_TYPE &&
                  p.fdcDataType !== CITYGROSS_DATA_TYPE,
              )

    for (const alt of item.alternatives ?? []) {
      if (!pantry.some((p) => p.id === alt)) {
        throw new Error(`"alternatives" pekar på "${alt}", som inte finns i data/ingredients/.`)
      }
    }

    if (item.pantryId && !entry) {
      throw new Error(
        `Ingen ingrediens med id "${item.pantryId}" i data/ingredients/. ` +
          `Kör "npx tsx scripts/pantry.ts list" för att se vad som finns.`,
      )
    }

    if (entry) {
      if (!dryRun && offered.delete(entry)) savePantryEntry(entry)
      source = {
        name: item.name ?? entry.name,
        fdcId: entry.fdcId,
        dataType: entry.fdcDataType,
        description: entry.fdcDescription,
        per100g: entry.per100g,
        portions: entry.portions,
        overrides: overridesFor(entry),
        cached: true,
      }
      fromPantry += 1
    } else if (item.willysId) {
      const product = await getWillysProduct(item.willysId, { nameHint: item.name }).catch((error: Error) => {
        throw new Error(`"${item.name}" (willysId ${item.willysId}): ${error.message}`)
      })
      source = {
        name: item.name!,
        fdcId: product.id,
        dataType: WILLYS_DATA_TYPE,
        description: product.description,
        per100g: product.per100g,
        portions: [],
        overrides: {},
        cached: false,
      }
      if (!dryRun) {
        await fileNew({
          id: slugifySwedish(item.name!),
          name: item.name!,
          category: 'okategoriserad',
          willysId: product.code,
        })
      }
    } else if (item.citygrossId) {
      const product = await getCitygrossProduct(item.citygrossId, { nameHint: item.name }).catch((error: Error) => {
        throw new Error(`"${item.name}" (citygrossId ${item.citygrossId}): ${error.message}`)
      })
      source = {
        name: item.name!,
        fdcId: product.id,
        dataType: CITYGROSS_DATA_TYPE,
        description: product.description,
        per100g: product.per100g,
        portions: [],
        overrides: {},
        cached: false,
      }
      if (!dryRun) {
        await fileNew({
          id: slugifySwedish(item.name!),
          name: item.name!,
          category: 'okategoriserad',
          citygrossId: product.code,
        })
      }
    } else if (item.slvId) {
      const food = await getSlvFood(item.slvId).catch((error: Error) => {
        throw new Error(`"${item.name}" (slvId ${item.slvId}): ${error.message}`)
      })
      source = {
        name: item.name!,
        fdcId: food.nummer,
        dataType: SLV_DATA_TYPE,
        description: food.namn,
        per100g: food.per100g,
        portions: [],
        overrides: {},
        cached: false,
      }
      if (!dryRun) {
        await fileNew({
          id: slugifySwedish(item.name!),
          name: item.name!,
          category: 'okategoriserad',
          slvId: food.nummer,
        })
      }
    } else {
      const food = await getUsdaFood(item.fdcId!).catch((error: Error) => {
        throw new Error(`"${item.name}" (fdcId ${item.fdcId}): ${error.message}`)
      })
      source = {
        name: item.name!,
        fdcId: food.fdcId,
        dataType: food.dataType,
        description: food.description,
        per100g: food.per100g,
        portions: food.portions,
        overrides: {},
        cached: false,
      }

      // Anything new is saved, so the next recipe gets it free. Category is
      // left for later rather than guessed.
      if (!dryRun) {
        await fileNew({
          id: slugifySwedish(item.name!),
          name: item.name!,
          category: 'okategoriserad',
          fdcId: food.fdcId,
        })
      }
    }

    let grams: number
    let conversionNote: string

    if (item.grams !== undefined) {
      if (!item.gramsNote) {
        throw new Error(
          `"${source.name}": en explicit "grams" måste följas av "gramsNote" som säger ` +
            `var vikten kommer ifrån.`,
        )
      }
      grams = item.grams
      conversionNote = `${item.quantity} ${item.unit} = ${grams} g (manuellt: ${item.gramsNote})`
    } else {
      const resolved = resolveGrams(item.quantity, item.unit, source.name, source.portions, source.overrides)
      grams = resolved.grams
      conversionNote = resolved.note
    }

    // Köttfärs is a blend: its figures follow the share of nötfärs (src/blend.ts).
    const parts = blendParts(entry, pantry)
    if (item.beefPercent !== undefined && !parts) {
      throw new Error(`"${source.name}": "beefPercent" gäller bara köttfärs (en ingrediens med "blend").`)
    }
    const computed = scaleToGrams(source.per100g, grams)

    const row: Ingredient = {
      name: source.name,
      quantity: item.quantity,
      unit: item.unit,
      grams,
      conversionNote,
      fdcId: source.fdcId,
      fdcDataType: source.dataType,
      fdcDescription: source.description,
      per100g: source.per100g,
      computed,
      optional: item.optional ?? false,
      alternatives: item.alternatives ?? [],
      ...(item.section ? { section: item.section } : {}),
    }
    out.push(parts ? withBeefPercent(row, item.beefPercent ?? 50, parts) : row)

    const marker = source.cached
      ? 'sparad'
      : source.dataType === SLV_DATA_TYPE
        ? 'SLV'
        : source.dataType === WILLYS_DATA_TYPE
          ? 'Willys'
          : source.dataType === CITYGROSS_DATA_TYPE
            ? 'Citygross'
            : 'USDA'
    const flag = source.dataType === 'Branded' ? '  [branded]' : ''
    console.log(
      `  ${source.name} → ${grams} g → ${computed.kcal} kcal  [${marker}] ${source.description}${flag}`,
    )
  }

  console.log(
    `
  ${fromPantry} av ${draft.ingredients.length} var redan sparade i data/ingredients/.`,
  )
  return out
}

function summarise(recipe: Recipe): void {
  const { total, perServing } = recipe.nutrition
  const fmt = (v: number | null, unit: string) => (v === null ? '—' : `${v} ${unit}`)

  console.log(`\n  ${recipe.title}  ·  ${recipe.servings} servings`)
  console.log(`  ${'-'.repeat(56)}`)
  console.log(`  per serving   ${fmt(perServing.kcal, 'kcal')}   ` +
    `P ${fmt(perServing.protein, 'g')}  C ${fmt(perServing.carbs, 'g')}  F ${fmt(perServing.fat, 'g')}`)
  console.log(`  whole recipe  ${fmt(total.kcal, 'kcal')}   ` +
    `P ${fmt(total.protein, 'g')}  C ${fmt(total.carbs, 'g')}  F ${fmt(total.fat, 'g')}`)
  console.log(`  fibre ${fmt(perServing.fiber, 'g')}/serving   sodium ${fmt(perServing.sodium, 'mg')}/serving`)

  const branded = recipe.ingredients.filter((i) => i.fdcDataType === 'Branded')
  if (branded.length > 0) {
    console.log(
      `\n  warn  ${branded.length} ingredient(s) matched against the Branded dataset, ` +
        `which is manufacturer-submitted and unreviewed:`,
    )
    for (const i of branded) console.log(`          ${i.name} → ${i.fdcDescription}`)
  }
}

async function main(): Promise<void> {
  if (!draftPath) {
    console.log('Usage: npx tsx scripts/add-recipe.ts <draft.json> [--dry-run] [--no-photo] [--force]')
    process.exit(1)
  }

  const full = resolve(draftPath)
  if (!existsSync(full)) throw new Error(`Draft not found: ${full}`)

  const draft = DraftSchema.parse(JSON.parse(readFileSync(full, 'utf8')))
  const spoken = draft.language ?? readSettings().language
  setLanguage(spoken)
  const target = recipePath(draft.id)
  const existing = existsSync(target)
    ? RecipeSchema.parse(JSON.parse(readFileSync(target, 'utf8')))
    : null

  // Swappable parts: the file must exist; a draft with no rows under the part gets the file's, scaled.
  const marinade = draft.marinade ? loadPart('marinade', draft.marinade.id) : null
  if (draft.marinade && !marinade) throw new Error(`Ingen marinad "${draft.marinade.id}" i data/marinader/.`)
  const sauce = draft.sauce?.id ? loadPart('sauce', draft.sauce.id) : null
  if (draft.sauce?.id && !sauce) throw new Error(`Ingen sås "${draft.sauce.id}" i data/saser/.`)
  const fill = (kind: PartKind, file: NonNullable<typeof marinade> | NonNullable<typeof sauce>, amount: number) => {
    const section = PARTS[kind].section
    if (draft.ingredients.some((r) => r.section === section)) return
    const rows = partAmounts(kind, file, amount).map((r) => ({ ...r, section }))
    draft.ingredients.splice(partIndex(draft.ingredients, (r) => r.section, kind), 0, ...rows)
  }
  if (marinade && draft.marinade) fill('marinade', marinade, draft.marinade.forGrams)
  if (sauce && draft.sauce) fill('sauce', sauce, draft.sauce.forPortions)

  console.log(`\nResolving ${draft.ingredients.length} ingredients...\n`)
  const ingredients = await buildIngredients(draft)

  // The UI writes the recipe file directly and syncs the draft afterwards. If a
  // user-edited recipe still differs from what this draft would produce, the
  // draft is stale and overwriting would silently roll the user's edits back.
  if (existing?.meta.source === 'user-edited' && !force) {
    const shape = (list: readonly Ingredient[]) =>
      list.map((i) => `${i.section ? `[${i.section}] ` : ''}${i.name}: ${i.quantity} ${i.unit} (${i.grams} g)`)
    const before = [...shape(existing.ingredients), `marinad: ${existing.marinade?.id ?? 'ingen'}`, `sås: ${existing.sauce?.id ?? 'ingen'}`]
    const after = [...shape(ingredients), `marinad: ${draft.marinade?.id ?? 'ingen'}`, `sås: ${draft.sauce?.id ?? 'ingen'}`]
    if (before.length !== after.length || before.some((row, i) => row !== after[i])) {
      const diff = [
        ...before.filter((row) => !after.includes(row)).map((row) => `  receptet har: ${row}`),
        ...after.filter((row) => !before.includes(row)).map((row) => `  utkastet ger: ${row}`),
      ].join('\n')
      throw new Error(
        `Receptet är ändrat i appen (meta.source: "user-edited") och utkastet skulle skriva över det:\n${diff}\n` +
          `Uppdatera utkastet, eller kör om med --force för att medvetet kasta app-ändringarna.`,
      )
    }
  }

  // Keep a photo the user already replaced by hand; only fetch when there isn't one.
  let image = existing?.image ?? null
  if (image?.source === 'user') {
    console.log(`\n  keeping your own photo (${image.file})`)
  } else if (draft.photoQuery && !skipPhoto && !dryRun) {
    console.log(`\n  fetching photo for "${draft.photoQuery}"...`)
    try {
      image = await fetchPhotoFor(draft.photoQuery, draft.id, draft.title, draft.photoIndex ?? 0)
      console.log(image ? `  saved ${image.file} (© ${image.photographer}, Pexels)` : '  no photo found')
    } catch (e) {
      // No PEXELS_API_KEY (it is optional) or Pexels unreachable: the recipe is saved without a photo.
      console.log(`  no photo: ${(e as Error).message}`)
    }
  }

  const recipe = RecipeSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: draft.id,
    ...(spoken === 'sv' ? {} : { language: spoken }),
    title: draft.title,
    description: draft.description ?? '',
    servings: draft.servings,
    ...(draft.makes ? { makes: draft.makes } : {}),
    ...(draft.makes && draft.batch ? { batch: draft.batch } : {}),
    ...(draft.choices ? { choices: draft.choices } : {}),
    prepMinutes: draft.prepMinutes ?? 0,
    cookMinutes: draft.cookMinutes ?? 0,
    tags: draft.tags ?? [],
    cuisine: draft.cuisine ?? null,
    image,
    origin: draft.origin ?? existing?.origin ?? null,
    ingredients,
    steps: draft.steps,
    ...(draft.airfryerSteps ? { airfryerSteps: draft.airfryerSteps } : {}),
    ...(draft.moments ? { moments: withPlaces(draft.moments, draft.steps) } : {}),
    ...(draft.serve ? { serve: draft.serve } : {}),
    ...(draft.swapMeat ? { swapMeat: draft.swapMeat } : {}),
    ...(draft.follows ? { follows: draft.follows } : {}),
    notes: draft.notes ?? '',
    toppings: draft.toppings ?? [],
    marinade: marinade && draft.marinade ? marinadeCopy(marinade, draft.marinade.forGrams) : null,
    sauce: draft.sauce ? (sauce ? sauceCopy(sauce, draft.sauce.forPortions) : noSauce(draft.sauce.forPortions)) : null,
    nutrition: deriveNutrition(ingredients, draft.servings),
    meta: {
      createdAt: existing?.meta.createdAt ?? today(),
      updatedAt: today(),
      // Re-resolving the numbers invalidates any previous eyeball check.
      verified: false,
      // But not the verdict on the dish: the rating is about taste, not arithmetic.
      rating: existing?.meta.rating ?? null,
      source: 'claude+usda',
      // Nor the user's decision to put it away: a rebuild must not bring it back.
      archived: existing?.meta.archived ?? false,
      archivedAt: existing?.meta.archivedAt ?? null,
    },
  } satisfies Recipe)

  summarise(recipe)

  if (dryRun) {
    console.log('\n  --dry-run: nothing written.\n')
    return
  }

  writeFileSync(target, `${JSON.stringify(recipe, null, 2)}\n`)
  console.log(`\n  ${existing ? 'updated' : 'wrote'} data/recipes/${draft.id}.json\n`)
}

main().catch((error) => {
  console.error(`\nError: ${(error as Error).message}\n`)
  process.exit(1)
})
