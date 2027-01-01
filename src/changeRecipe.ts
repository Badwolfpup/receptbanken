/**
 * "Ändra receptet" (2026-12-31, the user, from a sketch): what can be asked of a recipe with one press, and what a
 * proposal has changed. The asking is server/ai/change.ts; the box is components/ChangeRecipe.tsx.
 */
import { goodCalled, goodFrom, withGoods } from './goods.ts'
import { kitchenOf } from './kitchen.ts'
import { isSwedish, language, say } from './language.ts'
import { cutOf } from './meat.ts'
import type { Method } from './method.ts'
import type { CatalogShelf, Ingredient, PantryIngredient, Recipe } from './schema.ts'
import { plannedSteps } from './stepPlan.ts'

type Goods = readonly PantryIngredient[]
type Data = { pantry: Goods; shelves: readonly CatalogShelf[] }

export const entryOfRow = (row: Ingredient, pantry: Goods): PantryIngredient | undefined =>
  row.fdcId === null ? undefined : pantry.find((p) => p.fdcId === row.fdcId && p.fdcDataType === row.fdcDataType)

// --- the buttons ----------------------------------------------------------------------

export type MeatChoice = { id: string; label: string; /** Köttfärs: how much of it is nötfärs. */ beefPercent: number | null }

const mince = (label: string, beefPercent: number): MeatChoice => ({ id: 'kottfars', label, beefPercent })
const cut = (id: string, label: string): MeatChoice => ({ id, label, beefPercent: null })
const CHICKEN = [cut('kycklingfile', say('Kycklingfilé')), cut('kycklinglarfile', say('Kycklinglårfilé'))], PORK = cut('flaskfile', say('Fläskfilé'))
const MINCE = [cut('kycklingfars', say('Kycklingfärs')), mince(say('Nötfärs'), 100), mince(say('Fläskfärs'), 0), mince(say('Blandfärs'), 50)]
const QUICK = [...CHICKEN, PORK, cut('ryggbiff', say('Ryggbiff'))]
const SLOW = [cut('hogrev', say('Högrev')), cut('grytbitar-flask', say('Grytbitar av fläsk')), cut('lammgrytbitar', say('Grytbitar av lamm')), CHICKEN[1]!]
/** The categories a dish's meat lies in; bacon and cold cuts only flavour one. */
const MEAT = ['kottfars', 'kyckling', 'kyckling-ben', 'not', 'flask', 'lamm', 'vilt', 'tjockkorv']

/** The row that is the dish's meat, färs and korv too; undefined when it has none. */
export function mainMeat(recipe: Pick<Recipe, 'ingredients'>, pantry: Goods): { row: Ingredient; entry: PantryIngredient } | undefined {
  return recipe.ingredients
    .flatMap((row) => {
      const entry = entryOfRow(row, pantry)
      return entry && MEAT.includes(entry.shelf ?? '') ? [{ row, entry }] : []
    })
    .sort((a, b) => b.row.grams - a.row.grams)[0]
}

/** What the meat can be exchanged for, without what it is already; empty where there is none. */
export function meatChoices(recipe: Pick<Recipe, 'ingredients'>, pantry: Goods): MeatChoice[] {
  const meat = mainMeat(recipe, pantry)
  if (!meat) return []
  const { row, entry } = meat
  if (!isSwedish()) {
    const all = withGoods(pantry)
    // The country's own (src/goods.ts), by their names there; each is saved when a recipe has it.
    const { MINCE, QUICK, SLOW } = kitchenOf(language())!.change
    const names = entry.shelf === 'kottfars' ? MINCE : cutOf(row.name)?.pace === 'langkok' ? SLOW : QUICK
    return names.flatMap((name) => {
      const good = goodCalled(name)
      const own = good && all.find((p) => `${p.fdcDataType}-${p.fdcId}` === goodFrom(good).good)
      return own && own.id !== entry.id ? [cut(own.id, own.name)] : []
    })
  }
  const list =
    entry.shelf === 'kottfars' ? MINCE
    : entry.shelf === 'tjockkorv' ? [...CHICKEN, PORK, mince(say('Köttfärs'), 50)]
    : cutOf(row.name)?.pace === 'langkok' ? SLOW
    : QUICK
  return list.filter((c) => pantry.some((p) => p.id === c.id) && !(c.id === entry.id && (c.beefPercent === null || c.beefPercent === (row.beefPercent ?? 50))))
}

const STEW = /gryta|färssås|soppa|(^|\s)chili($|\s)|gulasch|stroganoff|kalops|bourguignon|curry|butter chicken|tomatsås|ragu/i

/** A stew, a soup or a mince sauce, and nothing that dries out or falls apart in it. */
export function suitsSlowCooker(recipe: Recipe, pantry: Goods): boolean {
  if (recipe.makes || recipe.tags.includes('slow cooker')) return false
  if (!STEW.test(recipe.title) && !kitchenOf(language())?.stew.test(recipe.title) && !recipe.tags.some((t) => /^(gryta|soppa|curry)$/.test(t))) return false
  const meat = mainMeat(recipe, pantry)
  return !meat || (meat.entry.shelf !== 'tjockkorv' && !/^(fläskfilé|ryggbiff|entrecote|oxfilé|lövbiff|flankstek)/i.test(meat.row.name))
}

// --- what is different ----------------------------------------------------------------

export type RowChange = { was?: Ingredient; now?: Ingredient; /** Per portion. */ kcal: number }
export type StepChange = { text: string; /** Taken away, with nothing in its place. */ gone?: true }
export type Differences = { rows: RowChange[]; same: number; steps: StepChange[]; airfryer: StepChange[] }

const isSame = (a: Ingredient, b: Ingredient) => a.name.toLowerCase() === b.name.toLowerCase() || (a.fdcId !== null && a.fdcId === b.fdcId && a.fdcDataType === b.fdcDataType)

/** The steps of one list that are not in the other, in their order. */
function stepsBetween(was: readonly string[], now: readonly string[]): StepChange[] {
  // The longest run of steps they have in common, so that one put first does not make all the others look new.
  const common = Array.from({ length: was.length + 1 }, () => new Array<number>(now.length + 1).fill(0))
  for (let i = was.length - 1; i >= 0; i--) for (let j = now.length - 1; j >= 0; j--) common[i]![j] = was[i] === now[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!)
  const out: StepChange[] = []
  let gone: string[] = [], fresh: string[] = []
  const flush = () => {
    out.push(...(fresh.length > 0 ? fresh.map((text) => ({ text })) : gone.map((text) => ({ text, gone: true as const }))))
    gone = []
    fresh = []
  }
  for (let i = 0, j = 0; i < was.length || j < now.length; ) {
    if (i < was.length && j < now.length && was[i] === now[j]) {
      flush()
      i++
      j++
    } else if (j >= now.length || (i < was.length && common[i + 1]![j]! >= common[i]![j + 1]!)) gone.push(was[i++]!)
    else fresh.push(now[j++]!)
  }
  flush()
  return out
}

/** What `after` has changed, each amount for one portion's share; `pantry` has what was fetched for it too. */
export function differences(before: Recipe, after: Recipe, data: Data): Differences {
  const per = (r: Ingredient, recipe: Recipe) => r.computed.kcal / recipe.servings
  const alike = (a: Ingredient, b: Ingredient) =>
    isSame(a, b) && a.unit === b.unit && Math.abs(a.quantity / before.servings - b.quantity / after.servings) < 0.001 && (a.beefPercent ?? 50) === (b.beefPercent ?? 50)
  const left = [...before.ingredients], fresh: Ingredient[] = []
  const take = (test: (r: Ingredient) => boolean): Ingredient | undefined => {
    const at = left.findIndex(test)
    return at < 0 ? undefined : left.splice(at, 1)[0]
  }
  let same = 0
  for (const now of after.ingredients) if (take((r) => alike(r, now) && r.section === now.section) ?? take((r) => alike(r, now))) same++; else fresh.push(now)
  // The same vara in another amount first, then what has come in its place: of the same category, or the same sort of food.
  const pairs = new Map<Ingredient, Ingredient>()
  const pair = (test: (was: Ingredient, now: Ingredient) => boolean) => {
    for (const now of fresh) {
      const was = pairs.has(now) ? undefined : (take((r) => test(r, now) && r.section === now.section) ?? take((r) => test(r, now)))
      if (was) pairs.set(now, was)
    }
  }
  const entry = (r: Ingredient) => entryOfRow(r, data.pantry)
  pair(isSame)
  pair((a, b) => entry(a)?.shelf !== undefined && entry(a)?.shelf === entry(b)?.shelf)
  pair((a, b) => entry(a) !== undefined && entry(a)?.category === entry(b)?.category && !/^(skafferi|kryddor|grönsaker)$/.test(entry(a)!.category))
  const rows: RowChange[] = [
    ...fresh.map((now) => {
      const was = pairs.get(now)
      return { ...(was ? { was } : {}), now, kcal: per(now, after) - (was ? per(was, before) : 0) }
    }),
    ...left.map((was) => ({ was, kcal: -per(was, before) })),
  ]
  const texts = (r: Recipe, method: Method) => (method === 'airfryer' && !r.airfryerSteps ? [] : plannedSteps(r, method, data).map((s) => s.text))
  const between = (method: Method) => stepsBetween(texts(before, method), texts(after, method))
  // A list for the air fryer that is no longer there is told of as a whole, not step by step.
  return { rows, same, steps: between('ugn'), airfryer: after.airfryerSteps ? between('airfryer') : [] }
}

// --- the box --------------------------------------------------------------------------

let show: ((recipeId: string) => void) | null = null
/** The host (components/ChangeRecipe.tsx) says where it is shown; the returned function takes it back. */
export function hostChange(listener: (recipeId: string) => void): () => void {
  show = listener
  return () => void (show === listener && (show = null))
}
export const openChange = (recipeId: string): void => show?.(recipeId)
