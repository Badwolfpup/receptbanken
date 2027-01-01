/**
 * A recipe made by the AI, from what it is given to a file in the bank (2026-12-30). It takes the better part of a
 * minute, so it goes on by itself while the page asks how far it has come, and may be left. One at a time: the next
 * waits, and is then cheaper, since Anthropic still remembers our instructions. A recipe of the bank that is to be
 * changed goes the same way, but ends as a proposal: nothing is saved until the user says so (saveChange).
 */
import type { z } from 'zod'
import { loadPantry, slugifySwedish } from '../../scripts/lib/pantry.ts'
import { loadShelves } from '../../scripts/lib/katalog.ts'
import { dropWritten, isWritten } from '../../scripts/lib/written.ts'
import { EFFORT, MODEL } from '../../src/aiModels.ts'
import { working, type AiAskSchema, type AiChangeAsk, type AiJob, type SaveAs } from '../../src/aiJobs.ts'
import { withGoods } from '../../src/goods.ts'
import { say } from '../../src/language.ts'
import type { PantryIngredient, Recipe } from '../../src/schema.ts'
import { checkSteps, type StepData } from '../stepCheck.ts'
import { saveNew } from '../propose.ts'
import { readSettings } from '../settings.ts'
import { Change, mergeMoments, sameSteps } from './change.ts'
import { AiError } from './client.ts'
import { Goods } from './goods.ts'
import { readClips, withClips, type WrittenClips } from './clips.ts'
import { nameCall, purseFor, wantsClips } from './host.ts'
import { originalOf } from './original.ts'
import { readRecipe } from './recipe.ts'

/** Those gone through since the program was started; the finished ones are shown until they are taken away. */
let jobs: AiJob[] = []
let line: Promise<unknown> = Promise.resolve()

export const listJobs = (): AiJob[] => jobs
/** A fetched vara the user has changed (server/own.ts), or taken away again. */
export const changeAdded = (id: string, now: PantryIngredient | null): void =>
  jobs.forEach((j) => void (j.added = j.added.flatMap((a) => (a.id !== id ? [a] : now ? [{ ...a, name: now.name, kcal: now.per100g.kcal, from: now.fdcDataType === 'Egen' ? '' : a.from }] : []))))

export function forgetJob(id: string): void {
  if (!jobs.some((j) => j.id === id && working(j))) waiting.delete(id)
  jobs = jobs.filter((j) => j.id !== id || working(j))
}

/** Clips that still cannot be drawn after the last attempt are left out, and all of them if that is not enough. */
function drawable(recipe: Recipe, written: WrittenClips, data: StepData): Recipe {
  let left = written
  for (let turn = 0; turn < 12; turn++) {
    const now = withClips(recipe, left, data)
    if (now.problems.length === 0) return now.recipe
    const wrong = new Set(now.problems.flatMap((p) => { const n = /^Litet steg (\d+),/.exec(p)?.[1]; return n ? [Number(n) - 1] : [] }))
    if (wrong.size === 0) break
    left = { ...left, moments: left.moments.map((m, i) => (wrong.has(i) ? { ...m, clips: [] } : m)) }
  }
  return recipe
}

/** What the recipe can be made of, and which of it is not in the bank yet. */
function bankNow(): { bank: StepData; offered: PantryIngredient[] } {
  const saved = loadPantry(), pantry = withGoods(saved)
  return { bank: { pantry, shelves: loadShelves() }, offered: pantry.slice(saved.length) }
}

const lookingFor = (job: AiJob) => (names: string[]) => {
  job.looking = names
  job.stage = names.length > 0 ? 'goods' : 'reads'
}

async function make(job: AiJob, ask: z.output<typeof AiAskSchema>): Promise<Recipe> {
  const { title, original, origin } = await originalOf(ask.from)
  job.title = title
  const purse = await purseFor(job)
  const { bank, offered } = bankNow()
  const goods = new Goods(offered, purse, MODEL, EFFORT, bank, lookingFor(job))
  const band = ask.baked ? null : readSettings().band
  const read = await readRecipe(purse, { original, baked: ask.baked, wish: ask.wish, data: bank, band, id: 'nytt', origin, model: MODEL, effort: EFFORT, goods })
  const { data } = read
  if (!read.recipe) throw new AiError(read.problems.length > 0 ? say('AI:n fick inte ihop receptet. Försök igen.') : say('AI:n hittade inget recept i det.'))
  let recipe = read.recipe
  job.title = recipe.title
  await nameCall(job)

  const { kcal } = recipe.nutrition.perServing
  const outside = band !== null && (kcal < band.min || kcal > band.max)
  if (outside) job.check.push(bandLine(kcal, band))
  if (read.problems.length > (outside ? 1 : 0)) job.check.push(say('Programmet hittade fel i stegen som AI:n inte rättade. Läs igenom dem innan du lagar.'))
  // What there is a choice about says so itself.
  const asked = new Set((recipe.choices ?? []).flatMap((c) => c.options.map((o) => o.name.toLowerCase())))
  const { swapped } = read.written
  const missing = read.written.missing.filter((m) => !asked.has(m.name.trim().toLowerCase()))
  if (swapped.length > 0) {
    const said = say('Utbytt: {0}.', swapped.map(({ from, to }) => say('{0} mot {1}', from, to)).join(', '))
    job.check.push(said)
    recipe = { ...recipe, notes: [recipe.notes, said].filter(Boolean).join(' ') }
  }
  if (missing.length > 0) {
    const lacks = say('Finns inte bland varorna: {0}. Det står i ingredienserna, men räknas inte i kalorierna.', missing.map((m) => m.name).join(', '))
    job.check.push(lacks)
    recipe = { ...recipe, notes: [recipe.notes, lacks].filter(Boolean).join(' ') }
  }

  if (wantsClips()) {
    job.stage = 'clips'
    try {
      const clips = await readClips(purse, { recipe, data, model: MODEL, effort: EFFORT })
      recipe = clips.problems.length === 0 ? clips.recipe : drawable(recipe, clips.written, data)
    } catch (error) {
      // The recipe is paid for and whole without them.
      if (!(error instanceof AiError)) throw error
    }
    if (!recipe.moments) job.check.push(say('Receptet fick inga klipp.'))
  }
  job.added = await goods.save(recipe)
  return saveNew({ ...recipe, id: slugifySwedish(recipe.title) || 'recept' }, read.written.photoQuery)
}

const bandLine = (kcal: number, band: { min: number; max: number }) => say('Det blev {0} kcal per portion, och ditt mål är {1}–{2}.', Math.round(kcal), band.min, band.max)

function queue(made: Partial<AiJob>, run: (job: AiJob) => Promise<void>): AiJob {
  const job: AiJob = { id: `${Date.now()}-${jobs.length}`, title: '', stage: 'waits', startedAt: Date.now(), seconds: null, dollars: 0, error: null, recipeId: null, check: [], looking: [], added: [], ...made }
  // Only the ones still of interest are kept.
  jobs = [job, ...jobs].slice(0, 20)
  line = line.then(async () => {
    job.startedAt = Date.now()
    job.stage = 'reads'
    try {
      await run(job)
      job.stage = 'done'
    } catch (error) {
      job.stage = 'failed'
      job.error = (error as Error).message
    }
    job.seconds = Math.round((Date.now() - job.startedAt) / 1000)
  })
  return job
}

export const startJob = (ask: z.output<typeof AiAskSchema>, onSaved: (slug: string) => void): AiJob =>
  queue({}, async (job) => {
    job.recipeId = (await make(job, ask)).id
    if ('slug' in ask.from) {
      if (isWritten(ask.from.slug)) dropWritten(ask.from.slug)
      onSaved(ask.from.slug)
    }
  })

// ---------------------------------------------------------------------------
// One of the bank's recipes changed
// ---------------------------------------------------------------------------

/** What a proposal needs to be saved, by its job. */
const waiting = new Map<string, { before: Recipe; goods: Goods; photoQuery: string }>()

async function propose(job: AiJob, ask: AiChangeAsk, before: Recipe, photoQuery: string): Promise<void> {
  const purse = await purseFor(job)
  const { bank, offered } = bankNow()
  const band = before.makes ? null : readSettings().band
  const change = new Change(before, ask, bank, band, photoQuery)
  const goods = new Goods(offered, purse, MODEL, EFFORT, bank, lookingFor(job), change.free)
  const read = await readRecipe(purse, { original: { text: '' }, baked: before.makes !== undefined, data: bank, band, id: before.id, origin: before.origin, model: MODEL, effort: EFFORT, goods, change })
  const { data } = read
  if (!read.recipe) throw new AiError(say('AI:n fick inte ihop receptet. Försök igen.'))
  let recipe = read.recipe
  const { kcal } = recipe.nutrition.perServing
  const outside = change.goal !== null && (kcal < change.goal.min || kcal > change.goal.max)
  if (read.problems.length > (outside ? 1 : 0)) job.check.push(say('Programmet hittade fel i stegen som AI:n inte rättade. Läs igenom dem innan du sparar.'))
  const missing = read.written.missing.filter((m) => m.name.trim() && !change.free.some((f) => f.toLowerCase() === m.name.trim().toLowerCase()))
  if (missing.length > 0) job.check.push(say('Finns inte bland varorna: {0}. Det står i ingredienserna, men räknas inte i kalorierna.', missing.map((m) => m.name).join(', ')))

  // One without small steps goes on without. The clips on its own steps are still on those that are the same.
  if (before.moments && sameSteps(before, recipe)) {
    recipe = { ...recipe, moments: before.moments, ...(before.serve ? { serve: before.serve } : {}) }
  } else if (before.moments && wantsClips()) {
    job.stage = 'clips'
    try {
      const clips = await readClips(purse, { recipe, data, model: MODEL, effort: EFFORT })
      const made = clips.problems.length === 0 ? clips.recipe : drawable(recipe, clips.written, data)
      const merged = mergeMoments(before, made)
      recipe = merged && checkSteps(merged, data).problems.length <= checkSteps(made, data).problems.length ? merged : made
    } catch (error) {
      if (!(error instanceof AiError)) throw error
    }
    if (!recipe.moments) job.check.push(say('Receptet fick inga klipp.'))
  }
  waiting.set(job.id, { before, goods, photoQuery: read.written.photoQuery })
  job.change = { ask, proposal: recipe, goods: goods.newIn(recipe) }
}

export const startChange = (ask: AiChangeAsk, before: Recipe, photoQuery: string): AiJob => {
  // Asked anew, the proposal from before is no longer of interest.
  for (const j of jobs) if (j.change?.ask.recipeId === ask.recipeId && !j.recipeId) forgetJob(j.id)
  return queue({ title: before.title, change: { ask, proposal: null, goods: [] } }, (job) => propose(job, ask, before, photoQuery))
}

/** What the proposal was made from: the photo, the rating and the like may well have changed since. */
const cooked = ({ servings, ingredients, steps, airfryerSteps, moments, serve }: Recipe) => JSON.stringify([servings, ingredients, steps, airfryerSteps, moments, serve])

/** The proposal in place of the recipe, or beside it. `now`: the recipe as it is in the bank, null when it is gone. */
export async function saveChange(id: string, as: SaveAs, bank: { read: (id: string) => Recipe | null; titles: () => string[]; store: (recipe: Recipe) => Recipe }): Promise<void> {
  const job = jobs.find((j) => j.id === id), kept = waiting.get(id)
  const made = job?.change?.proposal
  if (!job || !kept || !made || job.recipeId) throw new AiError(say('Förslaget finns inte kvar. Be om ett nytt.'))
  const now = bank.read(made.id)
  if (as === 'byt' && !now) throw new AiError(say('Receptet finns inte längre. Du kan spara förslaget som ett nytt.'))
  if (as === 'byt' && cooked(now!) !== cooked(kept.before)) throw new AiError(say('Receptet har ändrats sedan förslaget gjordes. Spara det som ett nytt recept, eller be om ett nytt förslag.'))
  job.added = await kept.goods.save(made)
  if (as === 'byt') {
    job.recipeId = bank.store({ ...made, ...(now!.batch && now!.servings === made.servings ? { batch: now!.batch } : {}), meta: { ...now!.meta, verified: false } }).id
  } else {
    const { lighter, slow } = job.change!.ask
    const like = (title: string) => bank.titles().some((t) => t.toLowerCase() === title.toLowerCase())
    const other = slow ? say('{0} i slow cooker', made.title) : lighter ? say('{0}, lättare', made.title) : say('{0}, ny variant', made.title)
    const title = !like(made.title) ? made.title : !like(other) ? other : `${other} ${Array.from({ length: 50 }, (_, n) => n + 2).find((n) => !like(`${other} ${n}`))}`
    const today = new Date().toISOString().slice(0, 10)
    const saved = saveNew({ ...made, id: slugifySwedish(title) || 'recept', title, image: now?.image ?? null, meta: { createdAt: today, updatedAt: today, source: 'programmet' } }, kept.photoQuery)
    job.recipeId = saved.id
    job.title = saved.title
  }
  waiting.delete(id)
}
