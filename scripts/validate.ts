/**
 * Checks every recipe file on disk. Run with `npm run validate`.
 *
 * This is the safety net for both write paths — the CLI scripts and the UI's
 * write API produce the same files, and this catches anything either got wrong:
 * schema violations, an id that doesn't match its filename, a missing image, or
 * stored nutrition totals that no longer agree with the ingredient list.
 *
 * Exits non-zero if anything fails, so it works as a pre-commit or CI check.
 */

import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import { RECIPES_DIR, IMAGES_DIR, FRUKOST_PATH, KATALOG_DIR, AISLES_PATH, CITYGROSS_AISLES_PATH, GOODS_PATH, STORE_PATH } from './lib/paths.ts'
import { PANTRY_DIR } from './lib/pantry.ts'
import { JARS, allFrukostLinks, allFrukostLists } from './lib/katalog.ts'
import {
  RecipeSchema,
  PantryIngredientSchema,
  BreakfastConfigSchema,
  CatalogShelfSchema,
  AislesSchema,
  GoodsSchema,
  StoreAssortmentSchema,
  MarinadeSchema,
  SauceSchema,
  INGREDIENT_CATEGORIES,
  findNutritionDrift,
} from '../src/schema.ts'
import { resolveGrams, overridesFor } from '../src/units.ts'
import { PARTS, type PartKind } from '../src/parts.ts'
import { partDir, partPath } from './lib/parts.ts'

type Problem = { file: string; message: string }

const problems: Problem[] = []
const warnings: Problem[] = []

const files = existsSync(RECIPES_DIR)
  ? readdirSync(RECIPES_DIR).filter((f) => f.endsWith('.json')).sort()
  : []

for (const file of files) {
  const path = join(RECIPES_DIR, file)
  const stem = basename(file, '.json')

  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch (err) {
    problems.push({ file, message: `not valid JSON — ${(err as Error).message}` })
    continue
  }

  const parsed = RecipeSchema.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const where = issue.path.join('.') || '(root)'
      problems.push({ file, message: `${where}: ${issue.message}` })
    }
    continue
  }

  const recipe = parsed.data

  if (recipe.id !== stem) {
    problems.push({ file, message: `id "${recipe.id}" does not match filename "${stem}"` })
  }

  const drift = findNutritionDrift(recipe)
  if (drift.length > 0) {
    problems.push({
      file,
      message: `stored nutrition disagrees with the ingredient list — ${drift.join(', ')}`,
    })
  }

  if (recipe.image && !existsSync(join(IMAGES_DIR, recipe.image.file))) {
    problems.push({ file, message: `image "${recipe.image.file}" is missing from data/images/` })
  }

  if (recipe.meta.updatedAt < recipe.meta.createdAt) {
    problems.push({ file, message: 'updatedAt is earlier than createdAt' })
  }

  // Quick-pick toppings name saved ingredients by id; a missing one would just vanish from the page.
  for (const pick of recipe.toppings) {
    const entryPath = join(PANTRY_DIR, `${pick.pantryId}.json`)
    if (!existsSync(entryPath)) {
      problems.push({ file, message: `toppings: "${pick.pantryId}" finns inte i data/ingredients/` })
      continue
    }
    const entry = PantryIngredientSchema.parse(JSON.parse(readFileSync(entryPath, 'utf8')))
    try {
      resolveGrams(pick.quantity, pick.unit, entry.name, entry.portions, overridesFor(entry))
    } catch (error) {
      problems.push({ file, message: `toppings: ${pick.pantryId}: ${(error as Error).message.slice(0, 110)}` })
    }
  }

  // A swappable marinade or sauce: its file exists and its rows are under its part — none for "Ingen sås".
  for (const kind of ['marinade', 'sauce'] as const satisfies readonly PartKind[]) {
    const copy = recipe[kind]
    if (!copy) continue
    const { section, dir } = PARTS[kind]
    const rows = recipe.ingredients.some((i) => i.section === section)
    if (copy.id !== null && !existsSync(partPath(kind, copy.id))) {
      problems.push({ file, message: `${kind}: "${copy.id}" finns inte i data/${dir}/` })
    }
    if (copy.id !== null && !rows) problems.push({ file, message: `${kind} är satt men inga rader står under "${section}"` })
    if (copy.id === null && rows) problems.push({ file, message: `${copy.name}, men det står rader under "${section}"` })
  }

  // Not failures — just things worth knowing about the state of the bank.
  const unresolved = recipe.ingredients.filter((i) => i.fdcId === null).length
  if (unresolved > 0) {
    warnings.push({
      file,
      message: `${unresolved}/${recipe.ingredients.length} ingredients are not linked to a source record`,
    })
  }
}

// ---------------------------------------------------------------------------
// Pantry
// ---------------------------------------------------------------------------

const pantryFiles = existsSync(PANTRY_DIR)
  ? readdirSync(PANTRY_DIR).filter((f) => f.endsWith('.json')).sort()
  : []

/** Keyed on (source, id) — the identity the schema promises. */
const seenSources = new Map<string, string>()

for (const file of pantryFiles) {
  const stem = basename(file, '.json')
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(join(PANTRY_DIR, file), 'utf8'))
  } catch (err) {
    problems.push({ file: `ingredients/${file}`, message: `not valid JSON — ${(err as Error).message}` })
    continue
  }

  const parsed = PantryIngredientSchema.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({
        file: `ingredients/${file}`,
        message: `${issue.path.join('.') || '(root)'}: ${issue.message}`,
      })
    }
    continue
  }

  const entry = parsed.data
  if (entry.id !== stem) {
    problems.push({ file: `ingredients/${file}`, message: `id "${entry.id}" does not match filename "${stem}"` })
  }

  // Two entries against the same source record means the same food twice, which
  // defeats the point of the saved ingredients: the second one will not be found by lookup.
  const sourceKey = `${entry.fdcDataType}:${entry.fdcId}`
  const duplicate = seenSources.get(sourceKey)
  if (duplicate) {
    problems.push({
      file: `ingredients/${file}`,
      message: `${sourceKey} is already used by ${duplicate}`,
    })
  } else {
    seenSources.set(sourceKey, file)
  }

  if (entry.image && !existsSync(join(IMAGES_DIR, entry.image.file))) {
    problems.push({ file: `ingredients/${file}`, message: `image "${entry.image.file}" is missing` })
  }

  // Which units suit a food is a judgement; whether they can be converted is not.
  // Declaring "st" for olive oil or "dl" for mince would put a unit in the app's
  // dropdown that throws the moment it is chosen, so every one is tried here.
  if (entry.units.length === 0) {
    warnings.push({ file: `ingredients/${file}`, message: 'no units chosen yet' })
  }
  for (const unit of entry.units) {
    try {
      resolveGrams(1, unit, entry.name, entry.portions, overridesFor(entry))
    } catch (error) {
      problems.push({
        file: `ingredients/${file}`,
        message: `unit "${unit}" cannot be resolved — ${(error as Error).message.slice(0, 110)}`,
      })
    }
  }
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Frukost builders
// ---------------------------------------------------------------------------

// data/frukost.json names saved ingredients by id. A renamed or deleted entry
// would only show up as a missing row in the Frukost tab, so check it here.
if (existsSync(FRUKOST_PATH)) {
  const parsed = BreakfastConfigSchema.safeParse(JSON.parse(readFileSync(FRUKOST_PATH, 'utf8')))
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file: 'frukost.json', message: `${issue.path.join('.') || '(root)'}: ${issue.message}` })
    }
  } else {
    const items = allFrukostLists(parsed.data).flat()
    for (const item of items) {
      const path = join(PANTRY_DIR, `${item.pantryId}.json`)
      if (!existsSync(path)) {
        problems.push({ file: 'frukost.json', message: `"${item.pantryId}" finns inte i data/ingredients/` })
        continue
      }
      const entry = PantryIngredientSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
      try {
        resolveGrams(item.quantity, item.unit, entry.name, entry.portions, overridesFor(entry))
      } catch (error) {
        problems.push({ file: 'frukost.json', message: `${item.pantryId}: ${(error as Error).message.slice(0, 110)}` })
      }
    }
    // A slot's shelf must exist and say how its products become ingredients,
    // or the picker shows cards nobody can choose.
    const links = allFrukostLinks(parsed.data)
    // A preset may only name items its jar offers, or the press does nothing.
    for (const jar of JARS) {
      const offer = parsed.data[jar]
      const has = (list: { pantryId: string }[], id: string) => list.some((i) => i.pantryId === id)
      for (const preset of offer.presets) {
        const missing = [
          ...(preset.liquid && !has(offer.liquids, preset.liquid) ? [preset.liquid] : []),
          ...preset.mixins.filter((id) => !has(offer.mixins, id)),
          ...preset.toppings.filter((id) => !has(offer.toppings, id)),
        ]
        if (missing.length) problems.push({ file: 'frukost.json', message: `${jar}, "${preset.name}": ${missing.join(', ')} finns inte bland valen` })
      }
    }
    const grot = parsed.data.grot
    for (const preset of grot.presets) {
      const missing = preset.toppings.filter((id) => !grot.toppings.some((t) => t.pantryId === id))
      if (missing.length) problems.push({ file: 'frukost.json', message: `grot, "${preset.name}": ${missing.join(', ')} finns inte bland valen` })
    }
    if (!existsSync(join(PANTRY_DIR, `${grot.water}.json`))) {
      problems.push({ file: 'frukost.json', message: `grot.water "${grot.water}" finns inte i data/ingredients/` })
    }
    for (const link of links) {
      const path = join(KATALOG_DIR, `${link.shelf}.json`)
      if (!existsSync(path)) {
        problems.push({ file: 'frukost.json', message: `hyllan "${link.shelf}" finns inte i data/katalog/` })
        continue
      }
      const shelf = CatalogShelfSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
      if (shelf.success && !shelf.data.ingredient) {
        problems.push({ file: 'frukost.json', message: `hyllan "${link.shelf}" saknar "ingredient" och går inte att välja från` })
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Katalog shelves
// ---------------------------------------------------------------------------

// Images under data/images/katalog/ are gitignored (re-downloadable), so a
// missing one is a warning, not a failure.
for (const file of existsSync(KATALOG_DIR) ? readdirSync(KATALOG_DIR).filter((f) => f.endsWith('.json')) : []) {
  const parsed = CatalogShelfSchema.safeParse(JSON.parse(readFileSync(join(KATALOG_DIR, file), 'utf8')))
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file: `katalog/${file}`, message: `${issue.path.join('.') || '(root)'}: ${issue.message}` })
    }
    continue
  }
  const shelf = parsed.data
  if (`${shelf.id}.json` !== file) problems.push({ file: `katalog/${file}`, message: `id "${shelf.id}" matchar inte filnamnet` })
  for (const id of shelf.appliesTo) {
    if (!existsSync(join(PANTRY_DIR, `${id}.json`))) {
      problems.push({ file: `katalog/${file}`, message: `appliesTo: "${id}" finns inte i data/ingredients/` })
    }
  }
  const codes = new Set<string>()
  for (const p of shelf.products) {
    if (codes.has(p.code)) problems.push({ file: `katalog/${file}`, message: `${p.code} finns två gånger` })
    codes.add(p.code)
    if (!p.fetchedAt) warnings.push({ file: `katalog/${file}`, message: `${p.code} är inte hämtad än (kör katalog.ts bygg)` })
    else if (p.image && !existsSync(join(IMAGES_DIR, p.image))) {
      warnings.push({ file: `katalog/${file}`, message: `${p.code}: bilden saknas lokalt (kör katalog.ts bygg igen)` })
    }
  }
}

// ---------------------------------------------------------------------------
// Aisles (data/gangar.json): the phone's shop order
// ---------------------------------------------------------------------------

if (existsSync(AISLES_PATH)) {
  const parsed = AislesSchema.safeParse(JSON.parse(readFileSync(AISLES_PATH, 'utf8')))
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file: 'gangar.json', message: `${issue.path.join('.') || '(root)'}: ${issue.message}` })
    }
  } else {
    const aisles = new Set(parsed.data.aisles.map((a) => a.id))
    const check = (where: string, aisle: string) => {
      if (!aisles.has(aisle)) problems.push({ file: 'gangar.json', message: `${where}: gången "${aisle}" finns inte` })
    }
    for (const [category, aisle] of Object.entries(parsed.data.byCategory)) check(category, aisle)
    for (const [id, aisle] of Object.entries(parsed.data.byIngredient)) {
      check(id, aisle)
      if (!existsSync(join(PANTRY_DIR, `${id}.json`))) {
        problems.push({ file: 'gangar.json', message: `"${id}" finns inte i data/ingredients/` })
      }
    }
    for (const [shelf, aisle] of Object.entries(parsed.data.byShelf)) {
      check(shelf, aisle)
      if (!existsSync(join(KATALOG_DIR, `${shelf}.json`))) {
        problems.push({ file: 'gangar.json', message: `hyllan "${shelf}" finns inte i data/katalog/` })
      }
    }
    if (existsSync(GOODS_PATH)) {
      const goods = GoodsSchema.safeParse(JSON.parse(readFileSync(GOODS_PATH, 'utf8')))
      if (!goods.success) {
        for (const issue of goods.error.issues) {
          problems.push({ file: 'varor.json', message: `${issue.path.join('.') || '(root)'}: ${issue.message}` })
        }
      } else {
        const ids = new Set<string>()
        for (const item of goods.data.goods) {
          if (ids.has(item.id)) problems.push({ file: 'varor.json', message: `"${item.id}" finns två gånger` })
          ids.add(item.id)
          if (!aisles.has(item.aisle)) problems.push({ file: 'varor.json', message: `${item.id}: gången "${item.aisle}" finns inte` })
          if (!item.image) warnings.push({ file: 'varor.json', message: `${item.id} har ingen bild (kör varor.ts bilder)` })
          else if (!existsSync(join(IMAGES_DIR, item.image))) {
            problems.push({ file: 'varor.json', message: `${item.id}: bilden ${item.image} saknas` })
          }
        }
      }
    }
    for (const category of INGREDIENT_CATEGORIES) {
      if (!(category in parsed.data.byCategory)) {
        warnings.push({ file: 'gangar.json', message: `kategorin "${category}" har ingen gång (hamnar i Resten)` })
      }
    }
  }
}

// Citygross' walking order (data/gangar-citygross.json, 2026-11-28): the same checks, no varor
// (they take the category's aisle there).
if (existsSync(CITYGROSS_AISLES_PATH)) {
  const file = 'gangar-citygross.json'
  const parsed = AislesSchema.safeParse(JSON.parse(readFileSync(CITYGROSS_AISLES_PATH, 'utf8')))
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file, message: `${issue.path.join('.') || '(root)'}: ${issue.message}` })
    }
  } else {
    const aisles = new Set(parsed.data.aisles.map((a) => a.id))
    const check = (where: string, aisle: string) => {
      if (!aisles.has(aisle)) problems.push({ file, message: `${where}: gången "${aisle}" finns inte` })
    }
    for (const [category, aisle] of Object.entries(parsed.data.byCategory)) check(category, aisle)
    for (const [id, aisle] of Object.entries(parsed.data.byIngredient)) {
      check(id, aisle)
      if (!existsSync(join(PANTRY_DIR, `${id}.json`))) problems.push({ file, message: `"${id}" finns inte i data/ingredients/` })
    }
    for (const [shelf, aisle] of Object.entries(parsed.data.byShelf)) {
      check(shelf, aisle)
      if (!existsSync(join(KATALOG_DIR, `${shelf}.json`))) problems.push({ file, message: `hyllan "${shelf}" finns inte i data/katalog/` })
    }
    for (const category of INGREDIENT_CATEGORIES) {
      if (!(category in parsed.data.byCategory)) warnings.push({ file, message: `kategorin "${category}" har ingen gång (hamnar sist)` })
    }
  }
}

// ---------------------------------------------------------------------------
// Marinader och såser — every row names a saved ingredient in a unit it resolves in
// ---------------------------------------------------------------------------

for (const [kind, schema] of [['marinade', MarinadeSchema], ['sauce', SauceSchema]] as const) {
const dir = partDir(kind)
const partFiles = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []
for (const name of partFiles) {
  const file = `${PARTS[kind].dir}/${name}`
  const parsed = schema.safeParse(JSON.parse(readFileSync(join(dir, name), 'utf8')))
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file, message: `${issue.path.join('.') || '(root)'}: ${issue.message}` })
    }
    continue
  }
  const marinade = parsed.data
  if (marinade.id !== basename(name, '.json')) {
    problems.push({ file, message: `id "${marinade.id}" stämmer inte med filnamnet` })
  }
  if (marinade.image && !existsSync(join(IMAGES_DIR, marinade.image.file))) {
    warnings.push({ file, message: `bilden "${marinade.image.file}" saknas i data/images/` })
  }
  for (const row of marinade.ingredients) {
    const entryPath = join(PANTRY_DIR, `${row.pantryId}.json`)
    if (!existsSync(entryPath)) {
      problems.push({ file, message: `"${row.pantryId}" finns inte i data/ingredients/` })
      continue
    }
    const entry = PantryIngredientSchema.parse(JSON.parse(readFileSync(entryPath, 'utf8')))
    try {
      resolveGrams(row.quantity, row.unit, entry.name, entry.portions, overridesFor(entry))
    } catch (error) {
      problems.push({ file, message: `${row.pantryId}: ${(error as Error).message.slice(0, 110)}` })
    }
  }
}
}

// What the user's Willys does not sell (scripts/butik.ts).
if (existsSync(STORE_PATH)) {
  const store = StoreAssortmentSchema.safeParse(JSON.parse(readFileSync(STORE_PATH, 'utf8')))
  if (!store.success) {
    for (const issue of store.error.issues) {
      problems.push({ file: 'butik.json', message: `${issue.path.join('.') || '(root)'}: ${issue.message}` })
    }
  }
}

/** Swedish plurals are irregular enough that both forms are just given. */
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

if (files.length === 0 && pantryFiles.length === 0) {
  console.log('Inga recept och inga ingredienser att kontrollera.')
  process.exit(0)
}

for (const { file, message } of warnings) {
  console.log(`  warn  ${file}: ${message}`)
}

if (problems.length === 0) {
  console.log(
    `\nOK — ${count(files.length, 'recept', 'recept')} och ` +
      `${count(pantryFiles.length, 'ingrediens', 'ingredienser')} giltiga.`,
  )
  process.exit(0)
}

console.error(
  `\nFEL — ${count(problems.length, 'problem', 'problem')} i ` +
    `${count(files.length, 'recept', 'recept')} och ` +
    `${count(pantryFiles.length, 'ingrediens', 'ingredienser')}:\n`,
)
for (const { file, message } of problems) {
  console.error(`  ${file}: ${message}`)
}
process.exit(1)
