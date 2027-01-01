/**
 * The recipes of src/written.ts on disk, and their lines read the way ReceptAPI's come: an amount, a
 * unit and the text, so everything after this (server/propose.ts) is the same whatever the source.
 */

import { say } from '../../src/language.ts'
import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR } from './paths.ts'
import { writeJson } from './files.ts'
import { slugifySwedish } from './pantry.ts'
import { plain } from '../../src/rough.ts'
import { lineOf, WRITTEN_SLUG, WrittenSchema, type Written, type WrittenForm, type WrittenHead } from '../../src/written.ts'
import { goodCalled } from '../../src/goods.ts'
import { lineWords, splitLine } from '../../server/lineWords.ts'
import type { RapiIngredient, RapiRecipe } from './receptapi.ts'

const DIR = join(DATA_DIR, 'egna-recept')
const pathOf = (slug: string): string => {
  if (!WRITTEN_SLUG.test(slug)) throw new Error(say('Receptet finns inte'))
  return join(DIR, `${slug}.json`)
}

/** Told by its name alone, whether it is still there or not. */
export const isWritten = (slug: string): boolean => WRITTEN_SLUG.test(slug)

export function readWritten(slug: string): Written {
  const path = pathOf(slug)
  if (!existsSync(path)) throw new Error(say('Receptet finns inte kvar bland dem du har påbörjat.'))
  return WrittenSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}

const all = (): Written[] =>
  existsSync(DIR)
    ? readdirSync(DIR).filter((f) => f.endsWith('.json')).flatMap((f) => {
        const read = WrittenSchema.safeParse(JSON.parse(readFileSync(join(DIR, f), 'utf8')))
        return read.success ? [read.data] : []
      })
    : []

export const writtenHeads = (): WrittenHead[] => all().map(({ slug, title, source, savedAt }) => ({ slug, title, source, savedAt }))

/** Saved over `slug`, or over what the same address gave before; else as a new one. */
export function saveWritten(form: WrittenForm, slug?: string): Written {
  if (slug) readWritten(slug)
  let id = slug ?? (form.source && all().find((w) => w.source?.url === form.source!.url)?.slug)
  if (!id) {
    const base = `eget-${slugifySwedish(form.title).slice(0, 60).replace(/-+$/, '') || 'recept'}`
    id = base
    for (let n = 2; existsSync(pathOf(id)); n++) id = `${base}-${n}`
  }
  const written = WrittenSchema.parse({ ...form, slug: id, savedAt: new Date().toISOString() })
  writeJson(pathOf(id), written)
  return written
}

export function dropWritten(slug: string): void {
  const path = pathOf(slug)
  if (existsSync(path)) unlinkSync(path)
}

// ---------------------------------------------------------------------------
// A line of text
// ---------------------------------------------------------------------------

/** Every way a measure is written, and the one the rest of the program knows. */
const UNITS: Readonly<Record<string, string>> = {
  g: 'g', gr: 'g', gram: 'g', kg: 'kg', kilo: 'kg', kilogram: 'kg', hg: 'hg', hekto: 'hg', l: 'l', liter: 'l', dl: 'dl', deciliter: 'dl', cl: 'cl', centiliter: 'cl', ml: 'ml', milliliter: 'ml',
  msk: 'msk', matsked: 'msk', matskedar: 'msk', tsk: 'tsk', tesked: 'tsk', teskedar: 'tsk', krm: 'krm', kryddmått: 'krm', st: 'st', styck: 'st', stycken: 'st', stycke: 'st',
  port: 'port', portion: 'port', portioner: 'port', burk: 'burk', burkar: 'burk', förp: 'förp', frp: 'förp', förpackning: 'förp', förpackningar: 'förp', paket: 'paket', pkt: 'paket', pack: 'paket',
  påse: 'påse', påsar: 'påse', tub: 'tub', tuber: 'tub', flaska: 'flaska', flaskor: 'flaska', ask: 'ask', askar: 'ask', tärning: 'tärning', tärningar: 'tärning', bit: 'bit', bitar: 'bit',
  knippe: 'knippe', knippen: 'knippe', bunt: 'bunt', buntar: 'bunt', kruka: 'kruka', krukor: 'kruka', näve: 'näve', nävar: 'näve', nypa: 'nypa', nypor: 'nypa', ark: 'ark', skiva: 'skiva', skivor: 'skiva',
  klyfta: 'klyfta', klyftor: 'klyfta', stjälk: 'stjälk', stjälkar: 'stjälk', kvist: 'kvist', kvistar: 'kvist', blad: 'blad', huvud: 'huvud', huvuden: 'huvud', klick: 'klick', klickar: 'klick', skvätt: 'skvätt',
}
const WORDS: Readonly<Record<string, string>> = { en: '1', ett: '1', två: '2', tre: '3', fyra: '4', fem: '5', sex: '6', sju: '7', åtta: '8', nio: '9', tio: '10', tolv: '12', halv: '0,5', halvt: '0,5' }
const SIGNS: Readonly<Record<string, number>> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 }

const NUMBER = String.raw`(?:\d+ \d\/\d|\d+\/\d+|\d{1,3}(?: \d{3})+(?!\d)|\d+(?:[.,]\d+)?(?: ?[¼½¾⅓⅔])?|[¼½¾⅓⅔])`
const UNIT = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|')
const LEADING = new RegExp(String.raw`^(?:ca )?(${NUMBER})(?: ?[-–] ?${NUMBER})?(?: ?(${UNIT})\.?(?=[\s,(]|$))?`, 'iu')
/** "Smör, 2 msk": the amount last. */
const TRAILING = new RegExp(String.raw`^(\D+?)[\s,:–-]+((?:ca )?${NUMBER}(?: ?[-–] ?${NUMBER})?) ?(${UNIT})\.?$`, 'iu')

function numberOf(text: string): number {
  if (/^\d{1,3}( \d{3})+$/.test(text)) return Number(text.replaceAll(' ', ''))
  const fraction = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(text)
  if (fraction) return Number(fraction[1] ?? 0) + (Number(fraction[3]) ? Number(fraction[2]) / Number(fraction[3]) : 0)
  const sign = /[¼½¾⅓⅔]/.exec(text)?.[0]
  return Number(text.replace(/ ?[¼½¾⅓⅔]/, '').replace(',', '.') || 0) + (sign ? SIGNS[sign]! : 0)
}

/** The line as it is shown and read: figures for number words, the amount first, nothing before it. */
function tidy(line: string): string {
  const text = line
    .normalize('NFC')
    .replace(/[\s\u00a0\u200b]+/g, ' ')
    .replace(/^[\s•·▢☐□*‣–-]+(?=\S)/, '')
    .replace(/^(?:ev|evt|eventuellt)\.? (?=[\d½¼¾])/i, '')
    .replace(/^(?:cirka|ungefär|c:a|ca)\.? /i, 'ca ')
    .replace(/^((?:ca )?[\d.,/½¼¾ ]+)(kg|hg|g|dl|cl|ml|l|msk|tsk|krm|st)\.(?=\S)/i, '$1$2 ')
    .replace(/^(ca )?(?:en|ett) (halv|halvt) /i, '$10,5 ')
    .replace(/^(ca )?(en|ett|två|tre|fyra|fem|sex|sju|åtta|nio|tio|tolv|halv|halvt) (?=\S)/i, (_, ca = '', word: string) => `${ca}${WORDS[word.toLowerCase()]} `)
    .trim()
  const last = TRAILING.exec(text)
  return last ? `${last[2]} ${last[3]} ${last[1]!.trim()}` : text
}

const HEADINGS = /^(?:till servering|servering|serveringsförslag|tillbehör|sås|marinad|dressing|deg|fyllning|topping|garnering|glasyr|kryddning|röra|sallad)$/i

function readLine(line: string, position: number, group: string | null): RapiIngredient {
  const w = lineWords()
  if (w) {
    const raw_text = line.normalize('NFC').replace(/[\s\u00a0\u200b]+/g, ' ').replace(/^[\s•·▢☐□*‣–-]+(?=\S)/, '').trim()
    const { amount, unit } = splitLine(raw_text, w, (name) => goodCalled(name) !== undefined)
    return { position, raw_text, amount, unit, note: null, group, ingredient: null }
  }
  const text = tidy(line)
  const [, amount, unit] = LEADING.exec(text) ?? []
  return { position, raw_text: text, amount: amount ? numberOf(amount) || null : null, unit: unit ? UNITS[unit.toLowerCase()]! : null, note: null, group, ingredient: null }
}

export function readLines(text: string): RapiIngredient[] {
  const lines: RapiIngredient[] = []
  let group: string | null = null
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const w = lineWords()
    const heading = /^[^\d]{2,60}:$/.test(line) || (w?.headings ?? HEADINGS).test(line) ? line.replace(/:$/, '').trim() : null
    if (heading) group = (w?.ingredients ?? /^(?:ingredienser|du behöver|det här behöver du)$/i).test(heading) ? null : (w?.serving ?? /^(?:servering|serveringsförslag|tillbehör)$/i).test(heading) ? 'Till servering' : heading.charAt(0).toUpperCase() + heading.slice(1)
    else lines.push(readLine(line, lines.length, group))
  }
  return lines
}

/** Those chosen from the list, as the lines they would have been; `position` is the place among `rows`. */
function chosenLines(rows: NonNullable<Written['rows']>): RapiIngredient[] {
  let group: string | null = null
  return rows.flatMap((row, position) => {
    if ('heading' in row) {
      group = row.heading
      return []
    }
    const { quantity, unit } = 'free' in row ? row.free : row.reading
    return [{ position, raw_text: lineOf(row), amount: quantity, unit, note: null, group, ingredient: null }]
  })
}

/** One to a line, without the numbers and dots they may have been copied with. */
export const readSteps = (text: string): string[] =>
  text.split('\n').map((s) => s.replace(/\s+/g, ' ').replace(/^\s*(?:(?:steg |step )?\d{1,2}[.):]\s*|[•·▢☐*–-]\s+)/i, '').trim()).filter((s) => /\p{L}/u.test(s))

// ---------------------------------------------------------------------------
// As a recipe from ReceptAPI
// ---------------------------------------------------------------------------

/** What it is, for whether it is fitted to the calories: a cake is not. The title goes before what the site files it under. */
function categoryOf(title: string, said: string | null): string {
  const kind = (s: string): string | null =>
    /\b(?:cakes?|cupcakes?|muffins?|cookies|biscuits|brownies|buns|scones|bread|loaf|rolls|flapjacks|shortbread)\b/.test(s) && !/fish|crab|meat|sausage|spring|garlic bread/.test(s) ? 'bakning'
    : /\b(?:smoothie|lemonade|cocktail|milkshake)\b/.test(s) ? 'dryck'
    : /\b(?:dessert|ice cream|trifle|crumble|cheesecake|mousse)\b/.test(s) ? 'efterratt'
    : /\b(?:porridge|oatmeal|granola|overnight oats)\b/.test(s) ? 'frukost'
    : /\b(?:soup|chowder|broth)\b/.test(s) ? 'soppa' :
    /kaka|kakor|bulla|bulle|bullar|muffin|tarta|\bpaj med (?:bar|frukt)|kladd|scones|limpa(?!.*fars)|brod\b(?!.*korv)|baguett|frallor|biscotti|bakning|bakverk/.test(s) && !/kott|kyckling|fisk|fars|korv/.test(s) ? 'bakning'
    : /dryck|drink|smoothie|lemonad|glogg|saft\b/.test(s) ? 'dryck'
    : /efterratt|dessert|glass\b|pannacotta|\bmousse|creme brulee/.test(s) ? 'efterratt'
    : /frukost|overnight|chiapudding|granola/.test(s) ? 'frukost'
    : /soppa/.test(s) ? 'soppa'
    : null
  return kind(plain(title)) ?? kind(plain(said ?? '')) ?? 'huvudratt'
}

export function asRapi(w: Written): RapiRecipe {
  return {
    slug: w.slug,
    title: w.title,
    description: w.description || null,
    servings: w.servings,
    total_minutes: w.minutes,
    active_minutes: w.activeMinutes,
    difficulty: null,
    category: categoryOf(w.title, w.category),
    cuisine: w.cuisine,
    tags: [],
    text_status: w.source ? 'original' : 'eget',
    verified: false,
    source: w.source,
    ingredients: w.rows ? chosenLines(w.rows) : readLines(w.ingredients),
    steps: w.steps.split('\n').flatMap((line, i) => readSteps(line).map((text) => ({ text, clips: w.clips?.[i] ?? null }))).map(({ text, clips }, position) => ({ position, text, timer_seconds: null, ...(clips ? { clips } : {}) })),
    url: w.source?.url ?? '',
  }
}
