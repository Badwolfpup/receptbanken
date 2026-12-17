import { hasMethods, stepsFor, type Method } from '../src/method.ts'
import type { CatalogShelf, PantryIngredient, Recipe } from '../src/schema.ts'
import { totalMinutes } from '../src/schema.ts'
import { formatQuantity } from '../src/format.ts'
import { roundForUnit } from '../src/breakfast.ts'
import { entryFor, goesLast, lastWithinSections } from '../src/pickerOptions.ts'
import { withSide } from '../src/serving.ts'
import { MARINADE_SECTION, SAUCE_SECTION } from '../src/parts.ts'
import { titleNameOf } from '../src/title.ts'

/**
 * Laga-läget (2026-11-20, the user): a recipe cooked on the phone, one screen per
 * step. "Ta fram" first, then the steps to swipe between; a home button back to the
 * recipe, timers the steps name, and the session ends by itself once the recipe's
 * own time plus an hour has passed, so it is never left running for days.
 */

export type CookTimer = { id: number; label: string; page: number; end: number }

/** Saved on the phone (laga.json), so it survives the app being closed. */
export type Cooking = {
  recipeId: string
  portions: number
  side?: string
  /** Cooked in the air fryer (the recipe's `airfryerSteps`); absent is the oven's steps. */
  method?: 'airfryer'
  startedAt: number
  endsAt: number
  /** 0 is "Ta fram"; 1… are the steps. */
  page: number
  /** Indices into `cookRows`, ticked in "Ta fram". */
  gathered: number[]
  timers: CookTimer[]
}

type Data = { pantry: readonly PantryIngredient[]; shelves: readonly CatalogShelf[] }

/** An hour after the recipe's own time, and never under an hour. */
export function cookingEnds(recipe: Recipe, startedAt: number): number {
  return startedAt + Math.max(60, totalMinutes(recipe) + 60) * 60_000
}

export function startCooking(
  recipe: Recipe,
  portions: number,
  side: string | undefined,
  method: Method = 'ugn',
  now = Date.now(),
): Cooking {
  return {
    recipeId: recipe.id,
    portions,
    ...(side ? { side } : {}),
    ...(method === 'airfryer' && hasMethods(recipe) ? { method } : {}),
    startedAt: now,
    endsAt: cookingEnds(recipe, now),
    page: 0,
    gathered: [],
    timers: [],
  }
}

/** Over when its time is up — unless a timer still runs past it. */
export const cookingOver = (c: Cooking, now = Date.now()): boolean =>
  now > Math.max(c.endsAt, ...c.timers.map((t) => t.end + 30 * 60_000))

export type CookRow = {
  name: string
  amount: string
  section: string | undefined
  keys: string[]
  /** In a swappable Marinad or Sås (recipe.marinade / recipe.sauce): only that part's steps name it. */
  swappable: boolean
}

/** The ingredients for this many portions, in the recipe sheet's order, with what a step may call them. */
export function cookRows(recipe: Recipe, side: string | undefined, portions: number, data: Data): CookRow[] {
  const shown = withSide(recipe, side, data)
  const scale = portions / recipe.servings
  const rows = lastWithinSections(
    shown.ingredients,
    (i) => i.section,
    (i) => goesLast(entryFor(i, data.pantry), i.name),
  )
  // "Köttet" in a step is the dish's main meat: the heaviest row of meat.
  const meat = rows
    .filter((row) => entryFor(row, data.pantry)?.category === 'kött')
    .reduce<(typeof rows)[number] | null>((best, row) => (best && best.grams >= row.grams ? best : row), null)
  const swappable = (section: string | undefined) =>
    (section === MARINADE_SECTION && !!recipe.marinade) || (section === SAUCE_SECTION && !!recipe.sauce)
  return rows.map((row) => {
    const entry = entryFor(row, data.pantry)
    const title = titleNameOf(entry)
    return {
      name: row.name,
      amount: `${formatQuantity(roundForUnit(row.quantity * scale, row.unit))} ${row.unit}`,
      section: row.section,
      keys: [
        ...new Set([
          ...words(row.name),
          ...(title ? words(title) : []),
          ...(row === meat ? ['kött'] : []),
          // "Svampen" in a step is the champinjoner or kantareller.
          ...(/champinjon|kantarell|svamp/i.test(row.name) ? ['svamp'] : []),
        ]),
      ],
      swappable: swappable(row.section),
    }
  })
}

export type CookStep = { text: string; part: string | null; partName: string | null }

/** The marinade's steps first and the sauce's last, as the recipe sheet shows them; the oven's or the air fryer's. */
export function cookSteps(recipe: Recipe, method: Method = 'ugn'): CookStep[] {
  const part = (section: string, copy: { name: string; steps: readonly string[] } | undefined) =>
    (copy?.steps ?? []).map((text) => ({ text, part: section, partName: copy!.name }))
  return [
    ...part(MARINADE_SECTION, recipe.marinade ?? undefined),
    ...stepsFor(recipe, method).map((text) => ({ text, part: null, partName: null })),
    ...part(SAUCE_SECTION, recipe.sauce ?? undefined),
  ]
}

// ---------------------------------------------------------------------------
// What a step needs: the ingredients its text names
// ---------------------------------------------------------------------------

const words = (s: string): string[] =>
  s
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 3)

/** Swedish definite and plural endings, longest first: löken → lök, brödets → bröd. */
const ENDINGS = ['arnas', 'ornas', 'ernas', 'arna', 'orna', 'erna', 'ens', 'ets', 'en', 'et', 'na', 'n', 's', 'a']

/** Words in steps that name an ingredient by what is done to it. */
const VERBS: Record<string, string> = { peppra: 'peppar', salta: 'salt', saltat: 'salt', saltade: 'salt', smöra: 'smör' }

/** Plurals no ending rule reaches. */
const IRREGULAR: Record<string, string> = { morötter: 'morot' }

/** Common step words that would otherwise match an ingredient's name by accident. */
const STOP = new Set(['och', 'med', 'den', 'det', 'för', 'till', 'som', 'eller', 'tills', 'över', 'under', 'efter', 'innan'])

function stems(word: string): string[] {
  const out = [VERBS[word] ?? word]
  for (const end of ENDINGS) {
    if (word.endsWith(end) && word.length - end.length >= 3) out.push(word.slice(0, -end.length))
  }
  // The e that drops before -et: vattnet → vatten, paprikapulvret → paprikapulver, sockret → socker.
  const dropped = /^(.+[^aeiouyåäö])([rnl])et$/.exec(word)
  if (dropped) out.push(`${dropped[1]}e${dropped[2]}`)
  // -a words in the plural: tortillorna → tortilla, äggulorna → äggula, gurkor → gurka.
  for (const stem of [...out]) {
    if (stem.endsWith('or') && stem.length >= 5) out.push(`${stem.slice(0, -2)}a`)
    if (IRREGULAR[stem]) out.push(IRREGULAR[stem])
  }
  return out
}

/** Pastavattnet, kokvattnet: the water something is cooked in, not that thing. */
const cookingWater = (word: string): boolean => /.+vatt(en|net)$/.test(word)

/** A step word names the key itself: "löken" → lök, "saltet" → salt, "peppra" → peppar. */
const namesExactly = (word: string, key: string): boolean =>
  (key.length >= 5 && word.startsWith(key)) || stems(word).includes(key)

/**
 * The last part of a compound an ingredient's name may end in. Only these count as a
 * tail, or "rosta" would name Hamburgerost and "par" Svartpeppar.
 */
const HEADS = new Set([
  'färs', 'ost', 'bröd', 'lök', 'olja', 'grädde', 'mjölk', 'korv', 'kyckling', 'potatis', 'ris', 'pasta', 'sås',
  'dressing', 'krydda', 'peppar', 'salt', 'socker', 'smör', 'tomat', 'tomater', 'buljong', 'yoghurt', 'senap',
  'vinäger', 'sallad', 'gurka', 'bönor', 'ärter', 'filé', 'fläsk', 'lax', 'fisk', 'ägg', 'kål', 'paprika', 'chili',
  'ben', 'klubbor', 'vingar', 'biff', 'skinka', 'bacon', 'nudlar', 'mjöl', 'flingor', 'gryn', 'kräm', 'fil', 'karré',
])

/**
 * Heads that also start a compound naming the same thing: "kycklingen" → Kycklinglårfilé.
 * Not "färs" (färskost is not mince), "korv" (korvbröd), "paprika" (paprikapulver) and the like:
 * for those only the end of a name counts.
 */
const STARTS = new Set(['kyckling', 'fläsk', 'lax', 'fisk', 'buljong', 'bacon', 'skinka'])

/** …or a part of a compound: "färsen" → Hamburgerfärs, "osten" → Hamburgerost, "kycklingen" → Kycklinglårfilé. */
const namesTail = (word: string, key: string): boolean =>
  stems(word).some(
    (s) => HEADS.has(s) && key.length > s.length && (key.endsWith(s) || (STARTS.has(s) && key.startsWith(s))),
  )

/**
 * The rows a step's text names. A marinade's or sauce's step looks only in its own
 * part, the recipe's own steps everywhere else, so "salt" in the marinade does not
 * pull in the potatoes' salt. A word that names a row exactly is not also read as the
 * tail of a compound, so "löken" is Gul lök and not vitlök too.
 */
export function stepNeeds(step: CookStep, rows: readonly CookRow[]): CookRow[] {
  const inStep = words(step.text).filter((w) => !STOP.has(w) && !cookingWater(w))
  const candidates = rows.filter((row) => (step.part ? row.swappable && row.section === step.part : !row.swappable))
  const hit = new Set<CookRow>()
  for (const word of inStep) {
    const exact = candidates.filter((row) => row.keys.some((key) => namesExactly(word, key)))
    const found = exact.length > 0 ? exact : candidates.filter((row) => row.keys.some((key) => namesTail(word, key)))
    for (const row of found) hit.add(row)
  }
  return candidates.filter((row) => hit.has(row))
}

// ---------------------------------------------------------------------------
// Timers: the times a step names
// ---------------------------------------------------------------------------

const NUMBER_WORDS: Record<string, number> = {
  en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10,
  femton: 15, tjugo: 20, trettio: 30, fyrtio: 40, femtio: 50,
}

const number = (s: string): number => NUMBER_WORDS[s.toLowerCase()] ?? Number(s.replace(',', '.'))

const TIME = new RegExp(
  `(?<![\\p{L}\\d])(\\d+(?:[,.]\\d+)?|${Object.keys(NUMBER_WORDS).join('|')})` +
    `(?:\\s*[–-]\\s*(\\d+(?:[,.]\\d+)?))?\\s*(sekunder|sekund|sek|minuter|minut|min|timmar|timme|tim)(?!\\p{L})`,
  'giu',
)

export type StepTimer = { minutes: number; label: string }

/**
 * Every time a step names, once each: "3 minuter per sida" → 3 min, "25–30 minuter" →
 * 25 min (look then; the range is in the label), "en halvtimme", "1 timme".
 */
export function stepTimers(text: string): StepTimer[] {
  const found: StepTimer[] = []
  for (const m of text.matchAll(TIME)) {
    const unit = m[3]!.toLowerCase()
    const per = unit.startsWith('s') ? 1 / 60 : unit.startsWith('t') ? 60 : 1
    const low = number(m[1]!)
    const high = m[2] ? number(m[2]) : null
    if (!Number.isFinite(low) || low <= 0) continue
    const short = unit.startsWith('s') ? 'sek' : unit.startsWith('t') ? (low === 1 && !high ? 'timme' : 'tim') : 'min'
    const shown = (n: number) => String(n).replace('.', ',')
    found.push({ minutes: low * per, label: `${shown(low)}${high ? `–${shown(high)}` : ''} ${short}` })
  }
  if (/halvtimme/i.test(text)) found.push({ minutes: 30, label: '30 min' })
  return found.filter((t, i) => found.findIndex((u) => u.minutes === t.minutes) === i)
}

/** "2:41", or "1:05:00" past an hour. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
