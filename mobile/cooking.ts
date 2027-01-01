import { amountText } from '../src/amounts.ts'
import { kitchenOf } from '../src/kitchen.ts'
import type { Language } from '../src/language.ts'
import { hasMethods, type Method } from '../src/method.ts'
import { clipsOf } from '../src/stepClips.ts'
import { plannedMoments, plannedSteps, type PlannedStep } from '../src/stepPlan.ts'
import type { CatalogShelf, PantryIngredient, Recipe } from '../src/schema.ts'
import { totalMinutes } from '../src/schema.ts'
import { roundForUnit } from '../src/breakfast.ts'
import { SERVING_SECTION, entryFor, goesLast, lastWithinSections } from '../src/servingBase.ts'
import { withSide } from '../src/serving.ts'
import { MARINADE_SECTION, SAUCE_SECTION } from '../src/parts.ts'
import { titleNameOf } from '../src/title.ts'

/**
 * Laga-läget (2026-11-20, the user): a recipe cooked on the phone, one screen per
 * step. "Ta fram" first, then the steps to swipe between; a home button back to the
 * recipe, timers the steps name, and the session ends by itself once the recipe's
 * own time plus an hour has passed, so it is never left running for days.
 */

export type CookTimer = {
  id: number
  label: string
  page: number
  /** Milliseconds, for starting it over. */
  length: number
  end: number
  /** Milliseconds left, only while it is paused. */
  left?: number
  vibrate: boolean
  /** Android has it (KitchenTimers.java); gone from there, it is gone here too. */
  onPhone?: boolean
}

/** A timer as Android answers it. */
export type NativeTimer = { id: number; state: 'running' | 'paused' | 'ringing' | 'done'; end: number; left: number }
export type TimerAction = 'pause' | 'resume' | 'restart' | 'stop'

export const timerLeft = (t: CookTimer, now: number): number => t.left ?? t.end - now

/** What a button does, shown at once; Android does the same (KitchenTimer.java) and its answer is merged in. */
export function actOnTimer(timers: readonly CookTimer[], id: number, action: TimerAction, now = Date.now()): CookTimer[] {
  if (action === 'stop') return timers.filter((t) => t.id !== id)
  return timers.map((t) => {
    if (t.id !== id) return t
    const { left, ...rest } = t
    if (action === 'pause') return left === undefined && t.end > now ? { ...t, left: t.end - now } : t
    if (action === 'resume') return left === undefined ? t : { ...rest, end: now + left }
    return { ...rest, end: now + t.length }
  })
}

/** Android's timers are the truth: paused, started over or turned off from the notification. */
export function mergeTimers(timers: readonly CookTimer[], native: readonly NativeTimer[]): CookTimer[] {
  return timers.flatMap((t) => {
    const n = native.find((x) => x.id === t.id)
    // Not there: turned off — or not handed over yet, or notifications are not allowed.
    if (!n) return t.onPhone ? [] : [t]
    const { left: _, ...rest } = t
    return [{ ...rest, end: n.end, onPhone: true, ...(n.state === 'paused' ? { left: n.left } : {}) }]
  })
}

/** A notification id: a 32-bit int, unique enough for a handful of timers. */
export const timerId = (): number => (Math.floor(Date.now() / 1000) % 1_000_000_000) + Math.floor(Math.random() * 1000)

/**
 * What Laga-läget asks of what it runs on: the phone (mobile/phoneKit.ts), where Android has the timers, or the
 * computer (src/cook.ts), where the page keeps them itself.
 */
export type CookKit = {
  keepScreenOn: (on: boolean) => unknown
  /** `what` is the dish and the step. Returns what went wrong, in words, or null. */
  startTimer: (timer: CookTimer, what: string, stillWanted: () => boolean) => Promise<string | null>
  tellTimer: (id: number, action: TimerAction) => void
  vibrates: boolean
  /** On a computer: a window of its own over the page, the clip beside the text, and the arrow keys. */
  wide: boolean
}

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
  /** The dish's main meat, whatever it is called. */
  meat?: true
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
      amount: amountText(roundForUnit(row.quantity * scale, row.unit), row.unit),
      section: row.section,
      keys: [
        ...new Set([
          ...words(row.name),
          ...(title ? words(title) : []),
          ...(row === meat ? ['kött'] : []),
          ...(/^half-and-half/i.test(row.name) ? ['cream'] : []),
          // "Svampen" in a step is the champinjoner or kantareller.
          ...(/champinjon|kantarell|svamp/i.test(row.name) ? ['svamp'] : []),
        ]),
      ],
      swappable: swappable(row.section),
      ...(row === meat ? { meat: true as const } : {}),
    }
  })
}

export type CookStep = PlannedStep & { part: string | null; partName: string | null }

/**
 * The marinade's steps first and the sauce's last, as the recipe sheet shows them; the oven's or the
 * air fryer's. A recipe with small steps (`moments`) is cooked from those, each with its clip — they
 * are the ordinary steps taken apart, so not for the air fryer's. `recipe` is the one shown, with
 * what it is eaten with swapped (`withSide`), since the steps follow that.
 */
export function cookSteps(recipe: Recipe, method: Method, data: Data): CookStep[] {
  const part = (section: string, copy: { name: string; steps: readonly string[] } | undefined): CookStep[] =>
    (copy?.steps ?? []).map((text) => ({ text, part: section, partName: copy!.name }))
  const small = method === 'ugn' ? plannedMoments(recipe, data) : null
  const whole = small ? [] : plannedSteps(recipe, method, data)
  // The ordinary steps have what was chosen for them, or what can be read out of a fetched recipe's words.
  const own: PlannedStep[] = small ?? clipsOf(recipe, whole, method).map(({ clips }, i) => ({ ...whole[i]!, clips }))
  return [
    ...part(MARINADE_SECTION, recipe.marinade ?? undefined),
    ...own.map((step) => ({ ...step, part: null, partName: null })),
    ...part(SAUCE_SECTION, recipe.sauce ?? undefined),
  ]
}

/** Those that are shown: all but the ones the user has said are to be passed over. */
export const cookPages = (steps: readonly CookStep[]): CookStep[] => steps.filter((s) => !s.hidden)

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

/**
 * In the other languages a row is named by its own words, and the kitchen's lists (src/sprak/kok/) say which of them only
 * tell what it is like. Where words are written together, a word of the step may be the start or the end of the row's:
 * "das Filet" is the Schweinefilet.
 */
function needsElsewhere(step: CookStep, rows: readonly CookRow[], language: Exclude<Language, 'sv'>): CookRow[] {
  const { needs, compound } = kitchenOf(language)!
  const text = step.text.replace(needs.water, ' ')
  const named = new Set(words(text).map(needs.single))
  if (needs.season.test(text)) for (const w of needs.seasoning) named.add(w)
  const candidates = rows.filter((row) => (step.part ? row.swappable && row.section === step.part : !row.swappable))
  const keys = new Map(candidates.map((row) => [row, [...new Set([...row.keys.map(needs.single), ...(row.meat ? needs.meat : [])])]]))
  const same = (word: string, key: string) => word === key || (compound === true && word.length >= 4 && (key.endsWith(word) || (key.length >= 4 && word.endsWith(key))))
  const hit = new Set<CookRow>()
  for (const word of named) {
    if (needs.describing.has(word)) continue
    // What is called just that goes before what only ends in it.
    const exact = candidates.filter((row) => keys.get(row)!.includes(word))
    const having = exact.length > 0 ? exact : candidates.filter((row) => keys.get(row)!.some((k) => !needs.describing.has(k) && same(word, k)))
    // "The sour cream" is the sour cream and not the double: the one most of whose words are there.
    const score = (row: CookRow) => keys.get(row)!.filter((k) => named.has(k)).length
    const best = Math.max(...having.map(score))
    for (const row of having) if (score(row) === best) hit.add(row)
  }
  return candidates.filter((row) => hit.has(row))
}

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
  'färs', 'ost', 'bröd', 'lök', 'olja', 'grädde', 'mjölk', 'korv', 'kyckling', 'potatis', 'ris', 'pasta', 'nudlar', 'sås',
  'dressing', 'krydda', 'peppar', 'salt', 'socker', 'smör', 'tomat', 'tomater', 'buljong', 'yoghurt', 'senap',
  'vinäger', 'sallad', 'gurka', 'bönor', 'ärter', 'filé', 'fläsk', 'lax', 'fisk', 'ägg', 'kål', 'paprika', 'chili',
  'ben', 'klubbor', 'vingar', 'biff', 'skinka', 'bacon', 'nudlar', 'mjöl', 'flingor', 'gryn', 'kräm', 'fil', 'karré', 'vin',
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
export function stepNeeds(step: CookStep, rows: readonly CookRow[], language: Language = 'sv'): CookRow[] {
  if (language !== 'sv') return needsElsewhere(step, rows, language)
  const candidates = rows.filter((row) => (step.part ? row.swappable && row.section === step.part : !row.swappable))
  // Rosenvatten is an ingredient of its own.
  const ownWater = (word: string) => candidates.some((row) => row.keys.some((key) => cookingWater(key) && namesExactly(word, key)))
  const inStep = words(step.text).filter((w) => !STOP.has(w) && (!cookingWater(w) || ownWater(w)))
  const hit = new Set<CookRow>()
  for (const word of inStep) {
    const exact = candidates.filter((row) => row.keys.some((key) => namesExactly(word, key)))
    const found = exact.length > 0 ? exact : candidates.filter((row) => row.keys.some((key) => namesTail(word, key)))
    for (const row of found) hit.add(row)
  }
  return candidates.filter((row) => hit.has(row))
}

/**
 * `stepNeeds` for every step. What the dish is eaten with is shown only where it is first named,
 * which is where it is cooked: "Lägg upp pastan" needs no 80 g of pasta (2026-12-28, the user).
 */
export function needsByStep(steps: readonly CookStep[], rows: readonly CookRow[], language: Language = 'sv'): CookRow[][] {
  const cooked = new Set<CookRow>()
  return steps.map((step) =>
    (step.side ? rows.filter((row) => row.section === SERVING_SECTION && row.name === step.side) : stepNeeds(step, rows, language)).filter((row) => {
      if (row.section !== SERVING_SECTION) return true
      if (cooked.has(row)) return false
      cooked.add(row)
      return true
    }),
  )
}

/** "2:41", or "1:05:00" past an hour. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
