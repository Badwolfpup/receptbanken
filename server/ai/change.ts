/**
 * A recipe of the bank changed by the AI as the user asks (2026-12-31, "Ändra receptet"). It goes the way a new one
 * does (recipe.ts): the same rules, the same format, the same arithmetic. What differs is here: the recipe is written
 * out as an answer of that kind, and of what comes back only that which is another is taken. The rest is the
 * recipe's own rows, steps and clips, as the user has them.
 */
import type { AiChangeAsk } from '../../src/aiJobs.ts'
import { rowOf, says } from '../../src/choices.ts'
import { entryOfRow, mainMeat, meatChoices } from '../../src/changeRecipe.ts'
import { cutOf, meatRow, suits } from '../../src/meat.ts'
import { MARINADE_SECTION, SAUCE_SECTION } from '../../src/parts.ts'
import { deriveNutrition, type Ingredient, type Moment, type Recipe, type Step } from '../../src/schema.ts'
import { plannedSteps } from '../../src/stepPlan.ts'
import { say } from '../../src/language.ts'
import type { StepData } from '../stepCheck.ts'
import { AiError } from './client.ts'
import { build, type Band, type Written, type WrittenStep } from './recipe.ts'

const textOf = (s: Step | Moment): string => (typeof s === 'string' ? s : s.text)
const partOf = (r: Pick<Ingredient, 'section'>) => r.section ?? ''
const MEALS = ['middag', 'lunch', 'frukost', 'mellanmål']
/** The parts with a file of their own (src/parts.ts), whose steps stand beside the recipe's. */
const SLOTS = [['marinade', MARINADE_SECTION], ['sauce', SAUCE_SECTION]] as const

const writtenStep = (s: Step): WrittenStep => {
  const { min, wait, hot, cooks } = typeof s === 'string' ? ({} as Exclude<Step, string>) : s
  return { text: textOf(s), minutes: min ?? null, waits: wait ?? false, busy: hot ?? false, cooksSide: cooks ?? false }
}

type Conditions = Pick<Exclude<Step, string>, 'for' | 'not' | 'when' | 'hidden' | 'serves'>
const conditionsOf = (s: Step): Conditions => {
  if (typeof s === 'string') return {}
  const { for: only, not, when, hidden, serves } = s
  return { ...(only ? { for: only } : {}), ...(not ? { not } : {}), ...(when ? { when } : {}), ...(hidden ? { hidden } : {}), ...(serves ? { serves } : {}) }
}
const conditional = (s: Step) => typeof s !== 'string' && !!(s.for ?? s.not ?? s.when)

/** Those that are no longer in it, by a word only they have: "champinjoner", not "crème fraiche" when it became a lighter one. */
export function goneWords(before: Recipe, after: Recipe): string[] {
  const word = (r: Ingredient) => r.name.split(',')[0]!.replace(/\s*\d.*$/, '').trim().toLowerCase()
  const now = after.ingredients.map((r) => r.name.toLowerCase())
  return [...new Set(before.ingredients.map(word))].filter((w) => w !== '' && !now.some((n) => n.includes(w)))
}

/**
 * The new steps among the old. One that says the same is the old one, clips and all. One in the place of another
 * keeps its conditions ("only with potatis"). `shown`: those the AI has seen, since the rest are for another side or
 * another cut; they stay where they stood, as long as what they are the alternatives to is still there.
 */
export function mergeSteps(old: readonly Step[], shown: readonly number[], fresh: readonly Step[], keepOthers = true): Step[] {
  const left = [...shown]
  const placed = fresh.map((step) => {
    const at = left.findIndex((n) => textOf(old[n]!) === textOf(step).trim())
    const was: number | null = at < 0 ? null : left.splice(at, 1)[0]!
    return { step: was === null ? step : old[was]!, was, kept: was !== null }
  })
  // Between two that are kept, as many new ones as old are those same steps written anew.
  for (let i = 0; i < placed.length; ) {
    if (placed[i]!.kept) { i++; continue }
    let end = i
    while (end < placed.length && !placed[end]!.kept) end++
    const from = i === 0 ? -1 : placed[i - 1]!.was!, to = end === placed.length ? old.length : placed[end]!.was!
    const gone = left.filter((n) => n > from && n < to)
    if (gone.length === end - i) {
      for (let k = i; k < end; k++) {
        const p = placed[k]!
        p.was = gone[k - i]!
        const has = conditionsOf(old[p.was]!)
        if (Object.keys(has).length > 0) p.step = { ...(typeof p.step === 'string' ? { text: p.step } : p.step), ...has }
      }
    }
    i = end
  }
  const others = old.map((_, n) => n).filter((n) => !shown.includes(n))
  const stands = keepOthers && shown.filter((n) => conditional(old[n]!)).every((n) => placed.some((p) => p.was === n))
  if (!stands) {
    // Nothing is left to choose between.
    return placed.map(({ step }) => {
      if (typeof step === 'string' || !step.when) return step
      const { when: _, ...rest } = step
      return rest
    })
  }
  for (const n of others) {
    const before = placed.findIndex((p) => p.was !== null && p.was > n)
    placed.splice(before < 0 ? placed.length : before, 0, { step: old[n]!, was: n, kept: true })
  }
  return placed.map((p) => p.step)
}

export class Change {
  readonly written: Written
  /** What the AI must keep to; null when the calories may go with the change. */
  readonly goal: Band | null
  /** What the program would complain of in the recipe as it is: not the AI's to mend. */
  private readonly before: ReadonlySet<string>
  private readonly shown: { steps: number[]; airfryer: number[] }
  private readonly rows: { part: string; id: string; quantity: number; unit: string; beefPercent: number | null; row: Ingredient }[]

  constructor(
    readonly recipe: Recipe,
    private readonly ask: AiChangeAsk,
    private readonly data: StepData,
    band: Band | null,
    photoQuery = '',
  ) {
    const seen = (method: 'ugn' | 'airfryer') => [...new Set(plannedSteps(recipe, method, data).flatMap((s) => s.from ?? []))].sort((a, b) => a - b)
    this.shown = { steps: seen('ugn'), airfryer: recipe.airfryerSteps ? seen('airfryer') : [] }
    this.rows = recipe.ingredients.map((row) => {
      const entry = entryOfRow(row, data.pantry)
      if (!entry && row.fdcId !== null) throw new AiError(say('{0} finns inte längre bland varorna. Byt den i receptet först.', row.name))
      return { part: partOf(row), id: entry?.id ?? '', quantity: row.quantity, unit: row.unit, beefPercent: row.beefPercent ?? null, row }
    })
    this.written = {
      title: recipe.title, description: recipe.description, kind: recipe.makes ? 'bak' : 'mat', servings: recipe.servings, makes: recipe.makes ?? null,
      prepMinutes: recipe.prepMinutes, cookMinutes: recipe.cookMinutes, tags: recipe.tags, cuisine: recipe.cuisine ?? '',
      rows: this.rows.filter((r) => r.id).map(({ row: _, ...r }) => r),
      missing: this.rows.filter((r) => !r.id).map(({ row, part, quantity, unit }) => ({ part, name: row.name, quantity, unit: unit as Written['missing'][number]['unit'], kind: 'förpackat', search: row.name, wider: '', english: '', heavy: false })),
      swapped: [], choices: [],
      steps: this.shown.steps.map((n) => writtenStep(recipe.steps[n]!)),
      airfryerSteps: this.shown.airfryer.map((n) => writtenStep(recipe.airfryerSteps![n]!)),
      notes: recipe.notes, photoQuery,
    }
    this.goal = this.goalFor(band)
    this.before = new Set(build(this.written, data, null, recipe.id, recipe.origin, this).problems)
  }

  private goalFor(band: Band | null): Band | null {
    const { kcal } = this.recipe.nutrition.perServing
    const { lighter, wish } = this.ask
    if (lighter) {
      const max = Math.round(Math.min(kcal * 0.9, band && kcal > band.max ? band.max : Infinity))
      return { min: band && band.min < max - 30 ? band.min : Math.round(max * 0.75), max }
    }
    return band && kcal >= band.min && kcal <= band.max && !/kcal|kalori|portion/i.test(wish) ? band : null
  }

  /** Those in the recipe that no source has: not looked for again. */
  get free(): string[] {
    return this.written.missing.map((m) => m.name)
  }

  /** The recipe's own row, when nothing about it is changed: its figures are from when it was written. */
  same(row: { part: string; id: string; quantity: number; unit: string; beefPercent: number | null }, name = ''): Ingredient | undefined {
    return this.rows.find((r) => r.id === row.id && (r.id !== '' || r.row.name.toLowerCase() === name.trim().toLowerCase()) && r.part === row.part.trim() && r.quantity === row.quantity && r.unit === row.unit && (r.beefPercent ?? 50) === (row.beefPercent ?? 50))?.row
  }

  /** The AI's recipe as the bank's own changed: everything not asked about is as it was. */
  dress(made: Recipe): Recipe {
    const old = this.recipe
    const taken = new Set<number>()
    const known = (r: Ingredient) => {
      const at = old.ingredients.findIndex((o, i) => !taken.has(i) && partOf(o) === partOf(r) && o.name === r.name && o.fdcId === r.fdcId)
      taken.add(at)
      return at
    }
    // In the old order, a new row after the one the AI put it after.
    let last = -1
    const placed = made.ingredients.map((r, i) => {
      const at = known(r)
      last = at >= 0 ? at : last + 0.01
      const was = old.ingredients[at]
      return { i, at: last, row: was ? { ...r, optional: was.optional, alternatives: was.alternatives } : r }
    })
    const parts = [...new Set(made.ingredients.map(partOf))]
    const ingredients = placed.sort((a, b) => parts.indexOf(partOf(a.row)) - parts.indexOf(partOf(b.row)) || a.at - b.at || a.i - b.i).map((p) => p.row)

    const slot = (kind: 'marinade' | 'sauce', section: string) => {
      const mine = (rows: readonly Ingredient[]) => rows.filter((r) => partOf(r) === section)
      const [a, b] = [mine(old.ingredients), mine(ingredients)]
      return old[kind] && JSON.stringify(a) === JSON.stringify(b) ? old[kind] : null
    }
    const { slow, meat } = this.ask
    const others = !slow && meat === null
    const steps = mergeSteps(old.steps, this.shown.steps, made.steps, others || meatRow(ingredients) !== undefined)
    const recipe: Recipe = {
      ...made,
      image: old.image,
      ingredients,
      steps,
      ...(made.airfryerSteps ? { airfryerSteps: old.airfryerSteps ? mergeSteps(old.airfryerSteps, this.shown.airfryer, made.airfryerSteps, others || meatRow(ingredients) !== undefined) : made.airfryerSteps } : {}),
      tags: [...new Set([...old.tags.filter((t) => MEALS.includes(t)), ...made.tags])],
      cuisine: made.cuisine ?? old.cuisine,
      toppings: old.toppings,
      ...(old.batch && old.servings === made.servings ? { batch: old.batch } : {}),
      ...(old.follows ? { follows: old.follows } : {}),
      marinade: slot('marinade', MARINADE_SECTION) as Recipe['marinade'],
      sauce: slot('sauce', SAUCE_SECTION) as Recipe['sauce'],
      nutrition: deriveNutrition(ingredients, made.servings),
      meta: { ...old.meta, updatedAt: made.meta.updatedAt, verified: false },
    }
    const cut = cutOf(meatRow(ingredients)?.name ?? '')
    if (old.swapMeat && cut && suits({ ...recipe, swapMeat: old.swapMeat }, cut)) recipe.swapMeat = old.swapMeat
    // A question not answered yet stands, if what it is about does.
    const choices = (old.choices ?? []).filter((c) => rowOf(recipe, c, this.data.pantry) >= 0 && steps.some((s) => says(textOf(s), c.options[c.now]!.word)))
    if (choices.length > 0) recipe.choices = choices
    return recipe
  }

  /** What is wrong with the answer as an answer to what was asked. */
  faults(w: Written, recipe: Recipe): string[] {
    const { meat, slow } = this.ask
    const out: string[] = []
    if (meat && !w.rows.some((r) => r.id === meat.id && (meat.beefPercent === null || r.beefPercent === meat.beefPercent))) out.push(`Köttet skulle bli ${meat.id}${meat.beefPercent === null ? '' : ` med beefPercent ${meat.beefPercent}`}, men ingen rad har det.`)
    if (slow && !w.steps.some((s) => /slow cooker/i.test(s.text))) out.push('Inget steg säger att det ska i slow cookern.')
    if (slow && w.airfryerSteps.length > 0) out.push('airfryerSteps ska vara tom när rätten görs i slow cookern.')
    for (const word of goneWords(this.recipe, recipe)) {
      const at = [...w.steps, ...w.airfryerSteps].find((s) => says(s.text, word))
      if (at) out.push(`"${word}" är inte med längre, men står i steget "${at.text}"`)
    }
    const plain = (r: Recipe) => JSON.stringify([r.servings, r.ingredients, r.steps, r.airfryerSteps ?? []])
    if (plain(recipe) === plain(this.recipe)) out.push('Receptet är precis som förut. Gör det användaren bad om.')
    return out
  }

  /** The faults that are the answer's own, not the recipe's from before. */
  own = (problems: readonly string[]): string[] => problems.filter((p) => !this.before?.has(p))

  question(): string {
    const { recipe, goal, ask } = this
    const { meat, slow, lighter, wish } = ask
    const now = Math.round(recipe.nutrition.perServing.kcal), each = recipe.makes ? 'styck' : 'portion'
    const wanted: string[] = []
    if (lighter) wanted.push('Gör den lättare i kalorier utan att den blir en annan rätt: mindre fett, lättare mejerier, lite mindre av det den äts med, mer grönsaker. Minska inte köttet.')
    if (meat) {
      const main = mainMeat(recipe, this.data.pantry)
      const choice = meatChoices(recipe, this.data.pantry).find((c) => c.id === meat.id && c.beefPercent === meat.beefPercent)
      wanted.push(`Byt köttet: ${main ? `${main.entry.id} blir ` : ''}${meat.id}${meat.beefPercent === null ? '' : ` med beefPercent ${meat.beefPercent}`} (${choice?.label ?? meat.id}). Samma vikt, fast utan ben om det gamla hade ben. Hur det skärs, hur länge det tillagas och hur man ser att det är klart ska stämma för det nya köttet, och ordet för det i stegen likaså.`)
    }
    if (slow) wanted.push('Gör om den för slow cooker. Kött och lök bryns först i en panna, om det ger smak, och läggs sedan i slow cookern med resten. Skriv tiden både på låg och på hög värme, och räkna cookMinutes på låg: köttfärssås och soppa ungefär 6 timmar på låg eller 3 på hög, kött till långkok i bitar 8 eller 4–5, kyckling utan ben 4 eller 2, kyckling med ben 5–6 eller 3. Ta ungefär en tredjedel mindre vätska, eftersom nästan inget kokar bort. Mejerier, skaldjur och känsliga grönsaker rörs ner när en kvart till en halvtimme är kvar. Använd inte {sjudtid}, {stektid} eller {ugnstid} för tiden i slow cookern. Taggen "slow cooker" ska vara med, och airfryerSteps är tom.')
    if (wish) wanted.push(`Med användarens egna ord, som går före allt annat: ${wish}`)
    const kcal = goal
      ? `Receptet har nu ${now} kcal per ${each}, och ska hamna på ${goal.min}–${goal.max}. Det gäller i stället för det som står om kalorier i reglerna.`
      : `Receptet har nu ${now} kcal per ${each}. Det behöver inte hamna inom något mål, men håll dig i närheten om det användaren ber om inte säger något annat.`
    const slots = SLOTS.flatMap(([kind, section]) => {
      const part = recipe[kind]
      return part && part.steps.length > 0 ? [`Raderna under "${section}" har egna steg, som visas ${kind === 'marinade' ? 'före' : 'efter'} receptets: ${part.steps.join(' ')} Låt de raderna vara om de inte berörs. Ändrar du någon av dem, skriver du in hela den delens steg i steps.`] : []
    })
    return [
      'Receptet längst ner finns redan i receptbanken, och användaren vill ha det ändrat. Det är skrivet i samma format som du svarar i. Svara med hela receptet, med ändringen gjord.',
      `# Det som ska ändras\n${wanted.map((l) => `- ${l}`).join('\n')}`,
      `# Så gör du
- Ändra bara det som behövs för det användaren ber om. Allt annat skriver du av tecken för tecken: samma rader med samma mängder, samma steg i samma ordning. Programmet visar användaren varje skillnad, så rätta och putsa ingenting annat, även om något bryter mot reglerna.
- Går en vara bort ska den bort ur alla steg, och en ny ska in i stegen.
- Ta just det användaren ber om. Finns varan inte i listan skriver du den i missing, så letar programmet upp den. Ta aldrig en annan i stället.
- Det som står i missing är med i receptet utan att räknas. Låt det stå kvar.
- swapped och choices är tomma. Användaren ser själv vad som bytts.
- Ord inom klammer behåller du där de står, om inte det de står för ändras.
- title står kvar om den fortfarande stämmer. Annars ändrar du bara det i den som inte gör det: "Krämig köttfärssås" blir "Krämig kycklingfärssås". Detsamma gäller description, tags och tiderna.
- notes: behåll det som fortfarande stämmer, ta bort det som inte gör det, och lägg till en kort mening om vad som är ändrat.
- ${kcal}`,
      ...slots,
      `# Receptet\n${JSON.stringify(this.written)}`,
    ].join('\n\n')
  }
}

/** Of the new small steps, only those to steps that are new: the others are the recipe's own, as the user has them. Null when they cannot be told apart. */
export function mergeMoments(old: Recipe, made: Recipe): Recipe | null {
  if (!old.moments || !made.moments) return null
  // Each step's place before, for one that is still the same.
  const used = new Set<number>()
  const was = made.steps.map((s) => {
    const n = old.steps.findIndex((o, i) => !used.has(i) && JSON.stringify(o) === JSON.stringify(s))
    if (n >= 0) used.add(n)
    return n
  })
  const now = new Map(was.flatMap((n, j) => (n < 0 ? [] : [[n, j] as const])))
  let at = 0
  const placed = old.moments.map((m) => ({ m, at: (at = m.of?.[0] ?? at) }))
  // Told in another order than the steps, they cannot be put together one step at a time.
  if (placed.some((p, i) => i > 0 && p.at < placed[i - 1]!.at)) return null
  const gone = goneWords(old, made)
  const moments = made.steps.flatMap((_, j): Moment[] => {
    const mine = was[j]! < 0 ? [] : placed.filter((p) => p.at === was[j])
    // The laying up is `serve`'s, and has none of its own.
    if (was[j]! >= 0 && mine.length === 0) return []
    // One may name what the step itself does not.
    const stands = ({ m }: (typeof mine)[number]) => (m.of ?? []).every((n) => now.has(n)) && !gone.some((w) => says(m.text, w))
    if (mine.length > 0 && mine.every(stands)) return mine.map(({ m }) => (m.of ? { ...m, of: m.of.map((n) => now.get(n)!) } : m))
    return made.moments!.filter((m) => (m.of?.[0] ?? 0) === j)
  })
  const kept = was.at(-1)! >= 0 && old.serve
  const { serve: _, ...rest } = made
  const serve = kept ? old.serve : made.serve
  const airfryerSteps = made.airfryerSteps?.map((s) => old.airfryerSteps?.find((o) => textOf(o) === textOf(s)) ?? s)
  return { ...rest, moments, ...(serve ? { serve } : {}), ...(airfryerSteps ? { airfryerSteps } : {}) }
}

/** Nothing about the steps is new, so the small ones are as they were. */
export const sameSteps = (a: Recipe, b: Recipe): boolean => JSON.stringify([a.steps, a.airfryerSteps ?? null]) === JSON.stringify([b.steps, b.airfryerSteps ?? null])
