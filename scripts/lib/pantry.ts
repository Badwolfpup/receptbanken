/**
 * The pantry: every ingredient we have ever resolved, kept so the decision never
 * has to be made twice.
 *
 * The point is not saving API calls — those are free. It is that choosing between
 * twenty-five USDA candidates and translating the name is real work, and a recipe
 * that reaches for "gul lök" should inherit that judgement rather than repeat it.
 *
 * Entries are keyed by fdcId, because that is the identity of the nutrition data.
 * Two recipes naming the same USDA record differently share one entry; genuinely
 * different records stay separate even if the Swedish name is similar.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR, IMAGES_DIR } from './paths.ts'
import { getFood as getUsdaFood } from './usda.ts'
import { getFood as getSlvFood, SLV_DATA_TYPE } from './slv.ts'
import { getProduct as getWillysProduct, downloadImage, productUrl, WILLYS_DATA_TYPE } from './willys.ts'
import { getProduct as getCitygrossProduct, CITYGROSS_DATA_TYPE } from './citygross.ts'
import { fetchPhotoFor } from './pexels.ts'
import {
  PantryIngredientSchema,
  SCHEMA_VERSION,
  scaleToGrams,
  sourceUrl,
  type PantryIngredient,
  type Portion,
} from '../../src/schema.ts'

export const PANTRY_DIR = join(DATA_DIR, 'ingredients')
export const INGREDIENT_IMAGE_SUBDIR = 'ingredienser'

export const pantryPath = (id: string) => join(PANTRY_DIR, `${id}.json`)

const today = (): string => new Date().toISOString().slice(0, 10)

/** Atomic, like the recipe writes — a half-written pantry entry helps nobody. */
function writeAtomic(path: string, contents: string): void {
  const temp = `${path}.tmp`
  writeFileSync(temp, contents)
  renameSync(temp, path)
}

export function loadPantry(): PantryIngredient[] {
  if (!existsSync(PANTRY_DIR)) return []
  const out: PantryIngredient[] = []

  for (const file of readdirSync(PANTRY_DIR).filter((f) => f.endsWith('.json'))) {
    const parsed = PantryIngredientSchema.safeParse(
      JSON.parse(readFileSync(join(PANTRY_DIR, file), 'utf8')),
    )
    if (parsed.success) out.push(parsed.data)
    else console.error(`  warn  data/ingredients/${file} is invalid and was skipped`)
  }

  return out.sort((a, b) => a.name.localeCompare(b.name, 'sv'))
}

/** Look an ingredient up by the source record it was resolved against. */
export function findBySource(dataType: PantryIngredient['fdcDataType'], id: number): PantryIngredient | null {
  return loadPantry().find((i) => i.fdcId === id && i.fdcDataType === dataType) ?? null
}

export function savePantryEntry(entry: PantryIngredient): PantryIngredient {
  mkdirSync(PANTRY_DIR, { recursive: true })
  const validated = PantryIngredientSchema.parse(entry)
  writeAtomic(pantryPath(validated.id), `${JSON.stringify(validated, null, 2)}\n`)
  return validated
}

export type ResolveOptions = {
  id: string
  name: string
  category: string
  /** Exactly one of these: a USDA FoodData Central id, a Livsmedelsverket livsmedelsnummer, or a Willys product code. */
  fdcId?: number
  slvId?: number
  willysId?: string
  /** A Citygross product code, for what Willys does not sell (scripts/lib/citygross.ts). */
  citygrossId?: string
  aliases?: string[]
  notes?: string
  /** Units that suit this food, most natural first. See the schema for why. */
  units?: string[]
  defaultQuantity?: number
  /** Weight of one piece, where USDA's sizes are not Swedish ones. Needs a note. */
  pieceGrams?: number
  pieceGramsNote?: string
  /** g/ml for volume units where the source has no portion table (Livsmedelsverket). Needs a note. */
  density?: number
  densityNote?: string
  /** English — Pexels indexes English and Swedish queries return worse photography. */
  photoQuery?: string
  /** Re-pull from the source even if the entry already exists. */
  refresh?: boolean
}

type SourceFood = {
  fdcId: number
  dataType: PantryIngredient['fdcDataType']
  description: string
  per100g: PantryIngredient['per100g']
  portions: Portion[]
  /** A conversion the source needed (Willys per-100-ml labels), appended to notes. */
  note?: string | null
  /** The store's packshot, for a Willys product. */
  imageUrl?: string | null
}

/** Fetch from whichever source the options name. */
async function fetchSource(options: ResolveOptions): Promise<SourceFood> {
  if ([options.fdcId, options.slvId, options.willysId, options.citygrossId].filter(Boolean).length !== 1) {
    throw new Error(`"${options.id}": ange exakt ett av fdcId, slvId, willysId och citygrossId.`)
  }
  if (options.citygrossId) {
    const product = await getCitygrossProduct(options.citygrossId, {
      refresh: options.refresh ?? false,
      density: options.density ?? null,
      nameHint: options.name,
    })
    return {
      fdcId: product.id,
      dataType: CITYGROSS_DATA_TYPE,
      description: product.description,
      per100g: product.per100g,
      portions: [],
      note: product.basisNote,
      imageUrl: product.imageUrl,
    }
  }
  if (options.willysId) {
    const product = await getWillysProduct(options.willysId, {
      refresh: options.refresh ?? false,
      density: options.density ?? null,
      nameHint: options.name,
    })
    return {
      fdcId: product.id,
      dataType: WILLYS_DATA_TYPE,
      description: product.description,
      per100g: product.per100g,
      portions: [],
      note: product.basisNote,
      imageUrl: product.imageUrl,
    }
  }
  if (options.slvId) {
    const food = await getSlvFood(options.slvId, { refresh: options.refresh ?? false })
    return {
      fdcId: food.nummer,
      dataType: SLV_DATA_TYPE,
      description: food.namn,
      per100g: food.per100g,
      portions: [],
    }
  }
  const food = await getUsdaFood(options.fdcId!, { refresh: options.refresh ?? false })
  return {
    fdcId: food.fdcId,
    dataType: food.dataType,
    description: food.description,
    per100g: food.per100g,
    portions: food.portions.map((p) => ({
      gramWeight: p.gramWeight,
      amount: p.amount,
      modifier: p.modifier,
      measureUnitName: p.measureUnitName,
      portionDescription: p.portionDescription,
    })),
  }
}

/**
 * Resolve one ingredient against USDA and store it.
 *
 * USDA is only contacted when the entry is missing or `refresh` is set — those
 * numbers barely change and cost a request. The editorial fields (name, aliases,
 * category, units, notes) are rewritten from the caller every run, because those
 * are judgements and the seed file is where they are recorded and version
 * controlled. Correct them there, not in the generated JSON.
 */
export async function resolveIntoPantry(
  options: ResolveOptions,
): Promise<{ entry: PantryIngredient; created: boolean }> {
  const existing = existsSync(pantryPath(options.id))
    ? PantryIngredientSchema.parse(JSON.parse(readFileSync(pantryPath(options.id), 'utf8')))
    : null

  // Re-apply editorial fields without touching USDA when nothing else changed.
  if (existing && !options.refresh) {
    const updated = savePantryEntry({
      ...existing,
      name: options.name,
      aliases: options.aliases ?? existing.aliases,
      category: options.category,
      units: options.units ?? existing.units,
      defaultQuantity: options.defaultQuantity ?? existing.defaultQuantity,
      pieceGrams: options.pieceGrams ?? existing.pieceGrams,
      pieceGramsNote: options.pieceGramsNote ?? existing.pieceGramsNote,
      density: options.density ?? existing.density,
      densityNote: options.densityNote ?? existing.densityNote,
      notes: options.notes ?? existing.notes,
    })
    return { entry: updated, created: false }
  }

  // An entry switched to its Willys product (migrate-to-willys.ts, the picker)
  // refreshes from that product, whatever source a seed or draft still names —
  // otherwise a --refresh would quietly move it back to the table record.
  if (existing?.fdcDataType === CITYGROSS_DATA_TYPE && !options.citygrossId) {
    options = { ...options, citygrossId: String(existing.fdcId), willysId: undefined, slvId: undefined, fdcId: undefined }
  }
  if (existing?.fdcDataType === WILLYS_DATA_TYPE && !options.willysId) {
    console.warn(`  ${options.id}: sparad som Willys ${existing.fdcId} — uppdateras därifrån, inte från ${options.slvId ? `Livsmedelsverket ${options.slvId}` : `USDA ${options.fdcId}`}`)
    options = {
      ...options,
      willysId: String(existing.fdcId),
      slvId: undefined,
      fdcId: undefined,
      density: options.density ?? existing.density ?? undefined,
    }
  }

  const food = await fetchSource(options)
  const portions = food.portions

  // Keep an image we already have; a refresh is about the numbers, not the photo.
  // A branded product gets its own packshot — it is what the user looks for on the shelf.
  let image = existing?.image ?? null
  if (!image && food.dataType === WILLYS_DATA_TYPE && food.imageUrl) {
    image = await savePackshot(food.imageUrl, options.id, options.name, food.fdcId)
  }
  if (!image && food.dataType === CITYGROSS_DATA_TYPE && food.imageUrl) {
    image = await savePackshot(food.imageUrl, options.id, options.name, food.fdcId, citygrossUrl(food.fdcId))
  }
  if (!image && options.photoQuery) {
    // Optional: without PEXELS_API_KEY the ingredient is saved without a photo.
    image = await fetchPhotoFor(options.photoQuery, options.id, options.name, 0, {
      subdir: INGREDIENT_IMAGE_SUBDIR,
      size: 'medium',
    }).catch(() => null)
  }

  const entry = savePantryEntry({
    schemaVersion: SCHEMA_VERSION,
    id: options.id,
    name: options.name,
    aliases: options.aliases ?? existing?.aliases ?? [],
    category: options.category,
    fdcId: food.fdcId,
    fdcDataType: food.dataType,
    fdcDescription: food.description,
    // Meat on the bone is counted by the weight with the bone: the new label is scaled by the same eaten share.
    per100g: existing?.edibleShare ? scaleToGrams(food.per100g, existing.edibleShare * 100) : food.per100g,
    ...(existing?.edibleShare ? { edibleShare: existing.edibleShare } : {}),
    ...(existing?.unitGrams ? { unitGrams: existing.unitGrams } : {}),
    ...(existing?.titleName ? { titleName: existing.titleName } : {}),
    ...(existing?.department ? { department: existing.department } : {}),
    portions,
    units: options.units ?? existing?.units ?? [],
    defaultQuantity: options.defaultQuantity ?? existing?.defaultQuantity ?? 100,
    pieceGrams: options.pieceGrams ?? existing?.pieceGrams ?? null,
    pieceGramsNote: options.pieceGramsNote ?? existing?.pieceGramsNote ?? '',
    density: options.density ?? existing?.density ?? null,
    densityNote: options.densityNote ?? existing?.densityNote ?? '',
    image,
    notes: [
      options.notes ?? existing?.notes ?? '',
      food.note && !(options.notes ?? existing?.notes ?? '').includes(food.note) ? food.note : '',
    ]
      .filter(Boolean)
      .join(' '),
    resolvedAt: today(),
  })

  return { entry, created: existing === null }
}

/**
 * Download a Willys packshot into data/images/ingredienser/<id>.jpg.
 *
 * Copied rather than pointed at data/images/katalog/: the katalog folder is
 * gitignored and re-downloadable, while a saved ingredient's photo is part of
 * the record. Null if the image server refuses.
 */
export async function savePackshot(
  url: string,
  id: string,
  name: string,
  willysId: number,
  /** The product page, when the packshot is not Willys' (a Citygross product). */
  pageUrl: string = productUrl(willysId),
): Promise<PantryIngredient['image']> {
  // t_1000 is refused by the image server; 500 px is plenty for a card.
  const bytes = await downloadImage(url.replace(/t_\d+/, 't_500'))
  if (!bytes) return null
  const file = `${INGREDIENT_IMAGE_SUBDIR}/${id}.jpg`
  mkdirSync(join(IMAGES_DIR, INGREDIENT_IMAGE_SUBDIR), { recursive: true })
  writeFileSync(join(IMAGES_DIR, file), bytes)
  return {
    file,
    source: 'willys',
    alt: name,
    photographer: null,
    photographerUrl: null,
    sourceUrl: pageUrl,
  }
}

const citygrossUrl = (id: number) => sourceUrl(CITYGROSS_DATA_TYPE, id)

/**
 * Swedish name to an ASCII slug: "Färsk ingefära" -> "farsk-ingefara".
 *
 * å and ä become a, ö becomes o. That is not how the Swedish alphabet works —
 * they are distinct letters, not accented vowels — but slugs are filenames and
 * URLs, so ASCII wins here.
 */
export function slugifySwedish(name: string): string {
  return name
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/é/g, 'e')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
