/**
 * Which model is good enough, for how much and how fast: five recipes of our own with answers, made by each model
 * the way the program does it. For whoever connects an AI of their own (AGENTS.md), and for a new model of the same one.
 *
 *   npx tsx scripts/ai/modellprov.ts <model,model…> <low|medium|high,…> [recept,…] [--sprak sv|en|de|fr|es|it] [--tak 2]
 *
 * The same five recipes are there as each country writes them (modellprov/<language>.json), made of that country's goods.
 * The models are those in src/aiModels.ts. It costs money: it stops at `--tak` dollars, counted over every run, and
 * what has been answered is kept in data/.cache/ai/modellprov/ and not asked again (`--om` asks anew). The key is
 * pasted on a page of its own first (scripts/ai/sida.ts), never in a chat.
 *
 * What the program can check is on one line per recipe. The rest is for a reader: every recipe is written out in
 * a .md file beside the answers. Read them: a step nobody would say, or water poured in twice, is only found there.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import '../lib/net.ts'
import { CatalogShelfSchema, PantryIngredientSchema, type Recipe } from '../../src/schema.ts'
import { AI_MODELS, type Effort } from '../../src/aiModels.ts'
import { slugOfName, withGoods } from '../../src/goods.ts'
import { isLanguage, LANGUAGES, language, setLanguage, type Language } from '../../src/language.ts'
import { readRecipe, type Result } from '../../server/ai/recipe.ts'
import type { StepData } from '../../server/stepCheck.ts'
import { plannedSteps } from '../../src/stepPlan.ts'
import { AI_DIR, purse } from './kassa.ts'

/** `rows`: one of these varor, and between how many grams of it per portion (`total`: in all). */
type Case = {
  id: string; tests: string; text: string; baked: boolean; kcal: [number, number] | null; total?: boolean
  rows: [string[], number, number][]; last: string[] | null; missing: string[]; airfryer: boolean; choice?: string
}

/** What another language has of its own, by the recipe's id: the goods by their names, in the order of the Swedish `rows`. */
type Told = Record<string, { text: string; rows: string[][]; last?: string[]; missing?: string[]; choice?: string }>
/** How a step says that the fan is on. */
const FAN: Readonly<Record<Language, RegExp>> = { sv: /varmluft/, en: /\bfan\b/, de: /umluft/, fr: /chaleur tournante/, es: /ventilador/, it: /ventilat/ }

const words = process.argv.slice(2)
const flag = (name: string) => { const at = words.indexOf(name); return at < 0 ? null : words.splice(at, name === '--om' ? 1 : 2) }
const again = flag('--om') !== null
const limit = Number(flag('--tak')?.[1] ?? 2)
const spoken = flag('--sprak')?.[1] ?? 'sv'
if (!isLanguage(spoken)) throw new Error(`--sprak ska vara ett av ${LANGUAGES.join(', ')}.`)
setLanguage(spoken)
const [models = '', efforts = 'medium', only = ''] = words
const read = <T>(file: string): T => JSON.parse(readFileSync(join(import.meta.dirname, file), 'utf8')) as T
const told = language() === 'sv' ? null : read<Told>(`modellprov/${language()}.json`)
const here = (c: Case): Case => {
  if (!told) return c
  const { text, rows, last, missing, choice } = told[c.id]!, ids = (names: string[]) => names.map(slugOfName)
  return { ...c, text, rows: c.rows.map(([, from, to], i) => [ids(rows[i]!), from, to]), last: last ? ids(last) : null, missing: missing ?? [], choice: choice && slugOfName(choice) }
}
const cases = read<Case[]>('modellprov/recept.json').filter((c) => !only || only.split(',').includes(c.id)).map(here)
const data: StepData = {
  pantry: told ? withGoods([]) : read<unknown[]>('modellprov/varor.json').map((v) => PantryIngredientSchema.parse(v)),
  shelves: read<unknown[]>('../../server/kategorier.json').map((s) => CatalogShelfSchema.parse(s)),
}
const wanted = models.split(',').filter(Boolean)
const chosen = wanted.map((id) => AI_MODELS.find((m) => m.id === id))
if (wanted.length === 0 || chosen.includes(undefined)) throw new Error(`Vilken modell? I src/aiModels.ts finns: ${AI_MODELS.map((m) => m.id).join(', ') || 'ingen'}`)
if (!(limit > 0)) throw new Error('--tak ska vara ett antal dollar.')

const DIR = join(AI_DIR, 'modellprov')
mkdirSync(DIR, { recursive: true })
const fileOf = (model: string, effort: string) => [model, effort, ...(told ? [language()] : [])].join('-')

/** What is not as it should be, that can be seen without reading. */
function faults(c: Case, r: Recipe): string[] {
  const out: string[] = []
  const share = c.total ? 1 : r.servings
  const idOf = (i: Recipe['ingredients'][number]) => data.pantry.find((p) => p.fdcId === i.fdcId && p.fdcDataType === i.fdcDataType)?.id
  for (const [ids, from, to] of c.rows) {
    const rows = r.ingredients.filter((i) => ids.includes(idOf(i) ?? ''))
    const grams = rows.reduce((s, i) => s + i.grams, 0) / share
    if (rows.length === 0) out.push(`saknar ${ids[0]}`)
    else if (grams < from || grams > to) out.push(`${ids[0]} ${Math.round(grams)} g, väntat ${from}–${to}`)
  }
  const kcal = r.nutrition.perServing.kcal
  if (c.kcal && (kcal < c.kcal[0] || kcal > c.kcal[1])) out.push(`${Math.round(kcal)} kcal, väntat ${c.kcal.join('–')}`)
  if (c.last && !r.ingredients.some((i) => i.section === 'Till servering' && c.last!.includes(idOf(i) ?? ''))) out.push(`${c.last[0]} står inte under Till servering`)
  const text = [...r.steps, ...(r.airfryerSteps ?? [])].map((s) => (typeof s === 'string' ? s : s.text)).join(' ').toLowerCase()
  for (const name of c.missing) {
    if (!r.ingredients.some((i) => i.fdcId === null && i.name.toLowerCase().includes(name))) out.push(`${name} finns inte i ingredienserna`)
    if (!text.includes(name)) out.push(`${name} finns inte i stegen`)
  }
  if (c.airfryer && !r.airfryerSteps) out.push('inga steg för airfryer')
  if (c.airfryer && !FAN[language()].test(text)) out.push('ingen varmluft')
  if (c.choice && !r.ingredients.some((i) => idOf(i) === c.choice) && !r.choices?.some((x) => x.options.some((o) => o.pantryId === c.choice))) out.push(`${c.choice} byttes utan att man får välja`)
  return out
}

function written(c: Case, r: Recipe): string {
  const steps = (method: 'ugn' | 'airfryer') => plannedSteps(r, method, data).map((s, i) => `${i + 1}. ${s.text}`).join('\n')
  return [
    `## ${r.title} (${r.servings} ${r.makes ?? 'portioner'}, ${Math.round(r.nutrition.perServing.kcal)} kcal)`, `*${c.tests}*`, r.description,
    r.ingredients.map((i) => `- ${i.section ? `${i.section}: ` : ''}${i.quantity} ${i.unit} ${i.name}${i.fdcId === null ? ' (räknas inte)' : ` (${Math.round(i.grams)} g)`}`).join('\n'),
    steps('ugn'), r.airfryerSteps ? `Airfryer:\n${steps('airfryer')}` : '', r.notes && `Anteckning: ${r.notes}`,
    (r.choices ?? []).map((x) => `Val: ${x.options.map((o) => o.name).join(' eller ')}, valt från början: ${x.options[x.now]!.name}`).join('\n'),
  ].filter(Boolean).join('\n\n')
}

type Line = { ok: boolean; first: boolean; dollars: number; seconds: number }
async function one(c: Case, model: string, effort: string): Promise<Line & { said: string; text: string }> {
  const file = join(DIR, `${fileOf(model, effort)}-${c.id}.json`.replace(/[^\w.-]/g, '_'))
  let result: Result
  if (!again && existsSync(file)) result = JSON.parse(readFileSync(file, 'utf8')) as Result
  else {
    try {
      result = await readRecipe(purse(`modellprov ${model} ${effort} ${c.id}`, limit, 'modellprov'), { original: { text: c.text }, baked: c.baked, data, band: c.kcal && { min: c.kcal[0], max: c.kcal[1] }, id: 'modellprov', origin: null, model, effort: effort as Effort })
    } catch (error) {
      return { ok: false, first: false, dollars: 0, seconds: 0, said: `  ${c.id.padEnd(16)} FEL: ${(error as Error).message}`, text: '' }
    }
    writeFileSync(file, JSON.stringify(result, null, 1))
  }
  const dollars = result.turns.reduce((s, t) => s + t.dollars, 0), seconds = result.turns.reduce((s, t) => s + t.seconds, 0)
  const wrong = result.recipe ? [...faults(c, result.recipe), ...result.problems.map((p) => p.slice(0, 120))] : ['blev inget recept', ...result.problems.map((p) => p.slice(0, 120))]
  const first = result.turns[0]!.problems.length === 0
  return {
    ok: wrong.length === 0, first, dollars, seconds,
    said: `  ${c.id.padEnd(16)} ${wrong.length === 0 ? 'rätt' : `FEL: ${wrong.join('; ')}`}, ${first ? 'på första försöket' : `${result.turns.length} försök`}, ${(dollars * 100).toFixed(1)} cent, ${Math.round(seconds)} s`,
    text: result.recipe ? written(c, result.recipe) : '',
  }
}

// Beside each other: every model has a cache of its own.
await Promise.all(wanted.flatMap((model) => efforts.split(',').map(async (effort) => {
  // The first one alone, so that what is the same every time is in the service's cache for the others.
  const head = await one(cases[0]!, model, effort)
  const lines = [head, ...(await Promise.all(cases.slice(1).map((c) => one(c, model, effort))))]
  const per = (of: (l: Line) => number) => lines.reduce((s, l) => s + of(l), 0) / lines.length
  const book = join(DIR, `${fileOf(model, effort)}.md`.replace(/[^\w.-]/g, '_'))
  writeFileSync(book, `# ${model}, ${effort}\n\n${lines.map((l) => l.text).filter(Boolean).join('\n\n')}\n`)
  console.log([
    `\n${model}, ${effort}, ${language()}: ${lines.filter((l) => l.ok).length} av ${lines.length} rätt, ${lines.filter((l) => l.first).length} på första försöket, i snitt ${(per((l) => l.dollars) * 100).toFixed(1)} cent och ${Math.round(per((l) => l.seconds))} s`,
    ...lines.map((l) => l.said),
    `  Läs recepten: ${book}`,
  ].join('\n'))
})))
