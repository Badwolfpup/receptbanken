/**
 * A recipe's steps as they are to be followed, put together from what is chosen (2026-12-28,
 * the user: "inte statiskt varje recept"). The recipe holds the dish's own steps; what it is
 * eaten with — ris, pasta, potatis, bröd, whichever is under Till servering now — brings its
 * own, set in where it is done with the rest. Every step list shown anywhere comes from here;
 * a recipe with nothing to choose goes the same way and comes out as written.
 *
 * In a step's text: {bas} is what it is eaten with ("riset"), {på bas} "på riset"/"med brödet",
 * {med bas} "med riset", {vatten} "av kokvattnet" when there is pasta water, else "vatten". {koka} is the whole
 * step this file would have added for cooking it, where the user has given it a place of its own (src/stepEdit.ts).
 * What the meat brings ({kött}, {ugnstid}…) is put in first, by src/meat.ts.
 */
import { forMeat } from './meat.ts'
import { hasMethods, type Method } from './method.ts'
import { SERVING_KINDS, SERVING_SECTION, entryFor, isServingBase, shelvesFor, isProduct } from './servingBase.ts'
import { kitchenOf, type Eaten, type Kitchen } from './kitchen.ts'
import type { Language } from './language.ts'
import { MARK } from './sprak/kok/mark.ts'
import type { CatalogShelf, ClipSpec, Moment, PantryIngredient, Recipe, ServingKind, Step } from './schema.ts'
import { stepTimers, type StepTimer } from './stepTimes.ts'

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

type Data = { pantry: readonly PantryIngredient[]; shelves: readonly CatalogShelf[] }

export type Side = {
  kind: ServingKind
  /** The row's name, which decides how it is drawn. */
  name: string
  /** "riset", "med tortillorna", "the rice". */
  eaten: Eaten
  /** Warmed in a dry pan. */
  flat: boolean
  sweet: boolean
  /** What its packet says; null when no kind is chosen or the packet gives no time — never guessed. */
  cook: readonly [number, number] | null
}

/** A step ready to be shown. */
export type PlannedStep = {
  text: string
  clip?: ClipSpec
  /** Several, chosen for an ordinary step (StepSchema.clips); empty: none wanted. */
  clips?: readonly ClipSpec[]
  /** Which of the recipe's steps (or small steps) it is, for what is changed about it; absent for one the side brings. */
  from?: number
  /** Not shown in Laga-läget. */
  hidden?: true
  /** One of the last, from `serve`. */
  serving?: true
  /** The step's timers, when they are not simply the times its text names. */
  timers?: StepTimer[]
  /** The time is on the packet: a timer to be set by hand. */
  ownTimer?: true
  /** Cooks what the dish is eaten with: that row's name. It needs nothing else from the list. */
  side?: string
}

/** Without the shelves (not loaded yet), the name has to do. */
function kindByName(name: string, language: Language): ServingKind {
  const kitchen = kitchenOf(language)
  if (kitchen) return kitchen.side.kinds.find(([re]) => re.test(name))?.[1] ?? 'pasta'
  return /nudlar/i.test(name) ? 'nudlar' : /potatis/i.test(name) ? 'potatis' : /(^|[^a-zåäö])ris($|[^a-zåäö])|(jasmin|basmati|rå)ris/i.test(name) ? 'ris' : /bröd|ciabatta|baguette|tortilla|focaccia|naan|pitt?a/i.test(name) ? 'matbrod' : 'pasta'
}

function eatenAs(kind: ServingKind, name: string, language: Language): Eaten {
  const kitchen = kitchenOf(language)
  if (kitchen) return kitchen.side.eaten(kind, name)
  const breads = [[/tortilla/i, 'tortillorna'], [/ciabatta/i, 'ciabattan'], [/baguette/i, 'baguetten'], [/naan/i, 'naanbröden'], [/pita/i, 'pitabröden']] as const
  const the =
    kind === 'pasta' ? 'pastan'
    : kind === 'nudlar' ? 'nudlarna'
    : kind === 'ris' ? 'riset'
    : kind === 'potatis' ? (/sötpotatis/i.test(name) ? 'sötpotatisen' : 'potatisen')
    : (breads.find(([re]) => re.test(name))?.[1] ?? 'brödet')
  return { the, with: `med ${the}`, on: `på ${the}` }
}

/** What the recipe is eaten with as its rows are now; null when nothing under Till servering can be swapped. */
export function sideOf(recipe: Pick<Recipe, 'ingredients' | 'language'>, { pantry, shelves }: Data): Side | null {
  const language = recipe.language ?? 'sv'
  const known = recipe.ingredients.find((row) => isServingBase(row, pantry, shelves))
  // Tortillas are on a shelf of their own, not among the bread, and still what a recipe can be eaten with.
  const row = known ?? recipe.ingredients.find((r) => r.section === SERVING_SECTION && (shelves.length === 0 || /tortilla/i.test(r.name)))
  if (!row) return null
  const shelf = known && shelvesFor(row, pantry, shelves).find((s) => SERVING_KINDS.some((k) => k.shelf === s.id))
  const kind = (shelf?.id as ServingKind | undefined) ?? kindByName(row.name, language)
  // "Pasta, torkad" and the like stand for the whole kind: no sort is chosen, so no time is known.
  const standIn = SERVING_KINDS.some((k) => k.entry === entryFor(row, pantry)?.id)
  const product = shelf?.products.find((p) => isProduct(p.code, row))
  return { kind, name: row.name, eaten: eatenAs(kind, row.name, language), flat: /tortilla/i.test(row.name), sweet: (kitchenOf(language)?.side.sweet ?? /sötpotatis/i).test(row.name), cook: standIn ? null : (product?.cookMinutes ?? entryFor(row, pantry)?.cookMinutes ?? null) }
}

const TOKEN = /( ?)\{(på bas|med bas|bas|Bas|vatten)\}/g
const usesSide = (text: string): boolean => /\{(på bas|med bas|bas|Bas)\}/.test(text)

function fill(text: string, side: Side | null, language: Language): string {
  const kitchen = kitchenOf(language)
  const words = kitchen?.side ?? { none: 'tillbehöret', water: 'vatten', pastaWater: 'av kokvattnet' }
  const filled = text.replace(/(^|[.!?]\s+)\{bas\}/g, '$1{Bas}').replace(TOKEN, (_, space: string, token: string) => {
    if (token === 'vatten') return space + (side?.kind === 'pasta' ? words.pastaWater : words.water)
    if (!side && token.endsWith(' bas')) return ''
    if (token === 'bas') return space + MARK + (side?.eaten.the ?? words.none)
    if (token === 'Bas') return space + capital(side?.eaten.the ?? words.none)
    return space + (token === 'på bas' && (side!.kind === 'pasta' || side!.kind === 'nudlar' || side!.kind === 'ris') ? side!.eaten.on : side!.eaten.with)
  })
  return (kitchen?.join?.(filled) ?? filled).replaceAll(MARK, '')
}

// --- how long a step takes ------------------------------------------------------

type Item = { text: string; clip?: ClipSpec; clips?: readonly ClipSpec[]; from?: number; hidden?: true; min: number; hot: boolean; wait: boolean; prep: boolean; cooks: boolean; uses: boolean }

/** By scene, when the step names no time: rough, only for the order of things, never shown. */
const SCENE_MINUTES: Record<string, number> = { hacka: 3, skar: 3, riva: 3, bryna: 7, laggI: 3, krydda: 1, rorNer: 1, hallI: 1, puttra: 5 }
/** The pan cannot be left between these and the next. */
const HOT = new Set(['bryna', 'laggI', 'rorNer'])
const PREP = new Set(['hacka', 'skar', 'riva'])

function item(step: Step | Moment): Item {
  const s: Exclude<Step, string> & { clip?: ClipSpec; from?: number } = typeof step === 'string' ? { text: step } : step
  const named = stepTimers(s.text).reduce((sum, t) => sum + t.minutes, 0)
  const scene = s.clip?.scene
  return {
    text: s.text,
    ...(s.clip ? { clip: s.clip } : {}),
    ...(s.clips ? { clips: s.clips } : {}),
    ...(s.from === undefined ? {} : { from: s.from }),
    ...(s.hidden ? { hidden: true } : {}),
    min: s.min ?? (named || (scene ? (SCENE_MINUTES[scene] ?? 1) : 4)),
    hot: s.hot ?? (scene !== undefined && HOT.has(scene)),
    wait: s.wait ?? scene === 'puttra',
    prep: scene !== undefined && PREP.has(scene),
    cooks: s.cooks ?? false,
    uses: !s.cooks && usesSide(s.text),
  }
}

const applies = (step: Step | Moment, side: Side | null): boolean =>
  typeof step === 'string' || ((!step.for || (side !== null && step.for.includes(side.kind))) && !(side && step.not?.includes(side.kind)))

// --- what the side brings -------------------------------------------------------

const WATER = 8
const minutes = ([from, to]: readonly [number, number]) => `${from === to ? from : `${from}–${to}`} minuter`
const timer = ([from, to]: readonly [number, number]): StepTimer[] => [{ minutes: from, label: `${from === to ? from : `${from}–${to}`} min` }]

const SWEDISH_STEPS: Kitchen['steps'] = {
  pasta: (t) => (t ? `Sätt på pastavattnet och koka pastan, ${minutes(t)} från att den är i.` : 'Sätt på pastavattnet och koka pastan enligt paketet.'),
  saveWater: 'Spara lite av kokvattnet.',
  noodles: (t) => (t ? `Koka nudlarna, ${minutes(t)}, och låt dem rinna av.` : 'Koka nudlarna enligt paketet och låt dem rinna av.'),
  rice: (t) => (t ? `Sätt på riset och koka det under lock på svag värme, ${minutes(t)} från att det är i.` : 'Sätt på riset och koka det enligt paketet.'),
  potatoes: (the, n) => `Skala ${the}, dela den i jämna bitar och koka den mjuk i saltat vatten, cirka ${n} minuter.`,
  tortillas: 'Värm tortillorna i en torr panna eller i mikron.',
  bread: (the, t) => `Värm ${the} i ugnen enligt paketet, ${minutes(t)}.`,
  topping: (text) => ` och strö över ${text}`,
  plateUp: (dish, topping) => `Lägg upp ${dish}${topping}.`,
  servedWith: (eaten) => `Servera ${eaten.with}.`,
  divide: (topping) => `Lägg upp på tallrikar${topping}.`,
  layUp: (the) => `Lägg upp ${the}.`,
  spoonOver: (dish, topping) => `Häll över ${dish}${topping}.`,
  meanwhile: 'Under tiden',
  withLeft: (n) => `När cirka ${n} minuter är kvar`,
}

/** Cooking it, as one step, and how long that takes in all; null for bread that is eaten as it is. */
function sideStep(side: Side, saveWater: boolean, language: Language): (PlannedStep & { total: number }) | null {
  const { kind, cook, eaten: { the }, flat, sweet } = side
  const says = kitchenOf(language)?.steps ?? SWEDISH_STEPS
  const clip: ClipSpec = { scene: 'koka', what: 'till-servering' }
  const time = cook ? { timers: timer(cook) } : { timers: [], ownTimer: true as const }
  if (kind === 'pasta') return { text: says.pasta(cook) + (saveWater ? ` ${says.saveWater}` : ''), clip, ...time, total: WATER + (cook?.[1] ?? 9) }
  if (kind === 'nudlar') return { text: says.noodles(cook), clip, ...time, total: WATER + (cook?.[1] ?? 5) }
  if (kind === 'ris') return { text: says.rice(cook), clip, ...time, total: WATER + (cook?.[1] ?? 18) }
  if (kind === 'potatis') return { text: says.potatoes(the, sweet ? 15 : 20), clip, total: 4 + WATER + (sweet ? 15 : 20) }
  if (flat) return { text: says.tortillas, clip: { scene: 'stekVand', what: 'tortilla' }, total: 3 }
  return cook ? { text: says.bread(the, cook), timers: timer(cook), total: 10 + cook[1] } : null
}

/** Laying it up, for the small steps: what goes on the plate first depends on what it is. */
function servingSteps(serve: NonNullable<Recipe['serve']>, side: Side | null, language: Language): PlannedStep[] {
  const { dish, topp, mix } = serve
  const says = kitchenOf(language)?.steps ?? SWEDISH_STEPS
  const topping = topp ? says.topping(topp.text) : ''
  const over: ClipSpec = { scene: 'hallOver', ...(topp?.look ? { what: topp.look } : {}) }
  const alone: ClipSpec = { ...over, scene: 'laggUppRatt' }
  const base: ClipSpec = { scene: 'laggUpp', what: 'till-servering' }
  if (!side) return [{ text: says.plateUp(dish, topping), clip: alone }]
  if (side.kind === 'matbrod') return [{ text: `${says.plateUp(dish, topping)} ${says.servedWith(side.eaten)}`, clip: alone }]
  if ((side.kind === 'pasta' || side.kind === 'nudlar') && mix)
    return [
      { text: fill(mix, side, language), clip: { scene: 'vandNer', what: 'till-servering' } },
      { text: says.divide(topping), clip: base },
    ]
  return [
    { text: says.layUp(side.eaten.the), clip: base },
    { text: says.spoonOver(dish, topping), clip: over },
  ]
}

// --- when -----------------------------------------------------------------------

/** Something this quick is made last, to be warm. */
const QUICK = 5

type Place = { at: number; /** Inside a long wait: minutes to be left of it, or 'start'. */ during?: number | 'start' }

/**
 * Where the side's step goes: counted back from the first step that uses it, so that both are done
 * together. Never where the pan cannot be left, and hardly in the middle of the chopping or between
 * pouring and simmering. During a long wait it comes after that step and says when.
 */
export function placeSide(items: readonly Pick<Item, 'min' | 'hot' | 'wait' | 'prep' | 'uses' | 'clip'>[], total: number): Place {
  const used = items.findIndex((s) => s.uses)
  const until = used < 0 ? items.length : used
  if (total <= QUICK) return { at: until }
  let best: (Place & { off: number }) | null = null
  let rest = 0
  for (let i = until - 1; i >= 0; i--) {
    const s = items[i]!, before = items[i - 1], inside = total - rest
    if (s.wait && s.min >= 15 && inside >= 5 && inside <= s.min + 5)
      return { at: i + 1, during: inside > s.min - 3 ? 'start' : Math.round(inside / 5) * 5 }
    rest += s.min
    if (before?.hot) continue
    const splits = (before?.prep && s.prep) || before?.clip?.scene === 'hallI' || (before?.clip?.scene === 'laggI' && s.wait)
    const off = Math.abs(rest - total) + (splits ? 3 : 0)
    if (!best || off <= best.off) best = { at: i, off }
  }
  return { at: best?.at ?? 0 }
}

const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1)
/** `brought` where it stands: first in the text, or after "När cirka 15 minuter är kvar:". */
const putIn = (text: string, brought: string): string => text.replace('{koka}', (_, at: number) => (at === 0 ? brought : lower(brought)))
const savesWater = (items: readonly { text: string }[], language: Language): boolean => items.some((s) => s.text.includes('{vatten}') || (kitchenOf(language)?.side.savesWater ?? /(kok|pasta)vatt/i).test(s.text))

function plan(steps: readonly (Step | Moment)[], side: Side | null, language: Language): PlannedStep[] {
  const items = steps.filter((s) => applies(s, side)).map(item)
  // Once there is liquid in the pan nothing burns.
  const wet = items.findIndex((s) => s.clip?.scene === 'hallI')
  if (wet >= 0) for (const s of items.slice(wet)) s.hot = false
  const brought = side && sideStep(side, savesWater(items, language), language)
  const out: PlannedStep[] = items.flatMap(({ text, clip, clips, from, hidden }): PlannedStep[] => {
    const own = { ...(clip ? { clip } : {}), ...(clips ? { clips } : {}), ...(from === undefined ? {} : { from }), ...(hidden ? { hidden } : {}) }
    if (!text.includes('{koka}')) return [{ text: fill(text, side, language), ...own }]
    // Bread that is eaten as it is needs no step, wherever it was put.
    if (!brought) return []
    const { total: _, clip: __, ...step } = brought
    return [{ ...step, timers: step.timers ?? stepTimers(step.text), side: side.name, ...own, text: fill(putIn(text, brought.text), side, language) }]
  })
  // Its own way of being cooked (rostade klyftor, mos) stands in the recipe, with its place.
  if (!side || !brought || items.some((s) => s.cooks)) return out
  const { total, ...step } = brought, { at, during } = placeSide(items, total)
  const timers = step.timers ?? stepTimers(step.text)
  const says = kitchenOf(language)?.steps ?? SWEDISH_STEPS
  const when = during === 'start' ? says.meanwhile : during ? says.withLeft(during) : null
  out.splice(at, 0, { ...step, timers, side: side.name, ...(when ? { text: `${when}${language === 'fr' ? '\u00a0' : ''}: ${lower(step.text)}` } : {}) })
  return out
}

/** Whether what the recipe is eaten with is part of its steps: written with {bas} or `serve`. */
export const isPlanned = (recipe: Pick<Recipe, 'steps' | 'serve' | 'follows'>): boolean =>
  recipe.serve !== undefined || recipe.follows === true || recipe.steps.some((s) => usesSide(typeof s === 'string' ? s : s.text))

type Numbered = Exclude<Step, string> & Pick<Moment, 'clip'> & { from: number }

const textOf = (s: Numbered): PlannedStep => ({ text: s.text, ...(s.clip ? { clip: s.clip } : {}), ...(s.clips ? { clips: s.clips } : {}), ...(s.hidden ? { hidden: s.hidden } : {}), from: s.from })

const numbered = (steps: readonly (Step | Moment)[]): Numbered[] => steps.map((s, from): Numbered => ({ ...(typeof s === 'string' ? { text: s } : s), from }))

/** The steps to show: the oven's or the air fryer's, for what the recipe is eaten with now. */
export function plannedSteps(recipe: Recipe, method: Method, data: Data): PlannedStep[] {
  const written = method === 'airfryer' && hasMethods(recipe) ? recipe.airfryerSteps! : recipe.steps
  const steps = forMeat(numbered(written), recipe.ingredients, recipe.language)
  return isPlanned(recipe) ? plan(steps, sideOf(recipe, data), recipe.language ?? 'sv') : steps.map(textOf)
}

/** Laga-läget's small steps, likewise; null when the recipe has none. */
export function plannedMoments(recipe: Recipe, data: Data): PlannedStep[] | null {
  if (!recipe.moments) return null
  const language = recipe.language ?? 'sv'
  const moments = forMeat(numbered(recipe.moments), recipe.ingredients, language)
  if (!isPlanned(recipe)) return moments.map(textOf)
  const side = sideOf(recipe, data)
  if (!recipe.serve || moments.some((m) => m.serves && applies(m, side))) return plan(moments, side, language)
  // The side is wanted first when the dish is laid up, or turned down into the pan.
  const steps = plan([...moments, { text: `{bas}${recipe.serve.mix ?? ''}`, min: 0 }], side, language)
  return [...steps.slice(0, -1), ...servingSteps(recipe.serve, side, language).map((s) => ({ ...s, serving: true as const }))]
}

/** A text of the recipe's, as it is shown now: its {words} put in, for the step editor. `list` is the steps it stands among. */
export function textShown(recipe: Recipe, data: Data, list: readonly (Step | Moment)[]): (raw: string) => string {
  const language = recipe.language ?? 'sv'
  const side = isPlanned(recipe) ? sideOf(recipe, data) : null
  const brought = side && sideStep(side, savesWater(numbered(list).filter((s) => applies(s, side)), language), language)
  return (raw) => {
    const text = forMeat([raw], recipe.ingredients, language)[0] ?? ''
    return isPlanned(recipe) ? fill(brought ? putIn(text, brought.text) : text, side, language) : text
  }
}

/**
 * The recipe with its steps settled as plain text, for a phone whose app is older than this
 * file: it shows what the recipe is written with, as before.
 */
export function settled(recipe: Recipe, data: Data): Recipe {
  const { serve: _, swapMeat: __, moments, airfryerSteps, ...rest } = recipe
  const small = plannedMoments(recipe, data)
  return {
    ...rest,
    steps: plannedSteps(recipe, 'ugn', data).map((s) => s.text),
    ...(airfryerSteps ? { airfryerSteps: plannedSteps(recipe, 'airfryer', data).map((s) => s.text) } : {}),
    ...(small ? { moments: small.filter((s) => !s.hidden).map(({ text, clip = undefined, clips }) => ({ text, ...((clip ?? clips?.[0]) ? { clip: clip ?? clips![0]! } : {}) })) } : {}),
  }
}
