/**
 * Steps that follow the meat (2026-12-29, the user: swap filé for klubbor and the time, the heat and
 * how it is cut are other ones). One table of cuts; a recipe's steps take their words and times from
 * the row that is its meat now. Where the dish stands it (`swapMeat`), the picker offers other kinds too.
 *
 * In a step: {kött}/{Kött} is the meat ("kycklingfilén"), {den} what refers to it (den/dem), {skär} the
 * whole sentence for cutting it up, {ugnstid} at 200° varmluft, {airtid} "190° i 12–16 minuter", {stektid}
 * the pieces in a hot pan, {sjudtid} in a sauce, {grad} the core temperature. `when` on a step: 'ben' or
 * 'benfritt'. src/stepPlan.ts puts them in; nothing else shows a step.
 *
 * The times are for ordinary sizes, and a step always says how to tell that it is done too. Chicken with
 * bone 82°, without 72–75°, pork 65°. Slow meat: högrev from the bank's recipes, the rest estimated.
 */
import { kitchenOf } from './kitchen.ts'
import { language, type Language } from './language.ts'
import { MARK } from './sprak/kok/mark.ts'
import type { ClipSpec, Ingredient, Recipe, Step, Moment } from './schema.ts'

export type MeatPace = 'snabbt' | 'langkok'

export type Cut = {
  re: RegExp
  /** The tab it is under in the picker, in Swedish whatever the language (word() where it is shown). */
  tab: string
  the: string
  many?: true
  bone?: true
  pace: MeatPace
  /** The sentence that cuts it up; absent when it is cooked as it is. */
  cut?: string
  ugn?: string
  air?: string
  stek?: string
  sjud?: string
  grad: number
  /** Of another language than Swedish (src/sprak/kok/), with its words and times. */
  language?: Exclude<Language, 'sv'>
  /** What refers to it, where the language has several words for it; else the kitchen's own. */
  it?: string
  /** A name it fits, for trying the recipes with it (npm run validate). */
  example?: string
}

const strips = (re: RegExp, tab: string, the: string, grad = 60): Cut => ({ re, tab, the, pace: 'snabbt', cut: `Strimla ${the}.`, stek: '2–3 minuter', sjud: '2–3 minuter', grad })
const slow = (re: RegExp, tab: string, the: string, sjud: string, many?: true): Cut => ({
  re, tab, the, pace: 'langkok', ...(many ? { many } : { cut: `Skär ${the} i bitar på cirka 3 cm.` }), sjud, grad: 90,
})

/** The Swedish ones. */
export const CUTS: readonly Cut[] = [
  { re: /^kyckling.*strimlad/i, tab: 'Kyckling', the: 'kycklingen', pace: 'snabbt', stek: '4–5 minuter', sjud: '5–8 minuter', grad: 72 },
  { re: /^kycklinglårfilé/i, tab: 'Kyckling', the: 'kycklinglårfilén', pace: 'snabbt', cut: 'Skär kycklinglårfilén i bitar.', ugn: '20–25 minuter', air: '190° i 12–16 minuter', stek: '5–6 minuter', sjud: '10–15 minuter', grad: 75 },
  { re: /^(majs)?kyckling.*filé/i, tab: 'Kyckling', the: 'kycklingfilén', pace: 'snabbt', cut: 'Skär kycklingfilén i bitar.', ugn: '20–25 minuter', air: '180° i 12–15 minuter', stek: '4–5 minuter', sjud: '8–10 minuter', grad: 72 },
  { re: /^kycklingklubb/i, tab: 'Kyckling med ben', the: 'kycklingklubborna', many: true, bone: true, pace: 'snabbt', ugn: '35–40 minuter', air: '185° i 20–25 minuter', stek: '8–10 minuter', sjud: '35–40 minuter', grad: 82 },
  { re: /^kycklingving/i, tab: 'Kyckling med ben', the: 'kycklingvingarna', many: true, bone: true, pace: 'snabbt', ugn: '30–35 minuter', air: '200° i 15–20 minuter', stek: '6–8 minuter', sjud: '25–30 minuter', grad: 82 },
  { re: /^kycklingben/i, tab: 'Kyckling med ben', the: 'kycklingbenen', many: true, bone: true, pace: 'snabbt', ugn: '40–45 minuter', air: '190° i 28–32 minuter', stek: '8–10 minuter', sjud: '40–45 minuter', grad: 82 },
  { re: /^kalkonfilé/i, tab: 'Kyckling', the: 'kalkonfilén', pace: 'snabbt', cut: 'Skär kalkonfilén i bitar.', stek: '4–5 minuter', sjud: '8–10 minuter', grad: 72 },
  { re: /^fläskfilé/i, tab: 'Fläsk', the: 'fläskfilén', pace: 'snabbt', cut: 'Skär fläskfilén i bitar.', ugn: '20–25 minuter', air: '180° i 18–22 minuter', stek: '3–4 minuter', sjud: '5–8 minuter', grad: 65 },
  { re: /^fläskkotlett/i, tab: 'Fläsk', the: 'fläskkotletten', pace: 'snabbt', cut: 'Skär fläskkotletten i strimlor.', stek: '3–4 minuter', sjud: '4–5 minuter', grad: 65 },
  { re: /^fläskytterfilé/i, tab: 'Fläsk', the: 'fläskytterfilén', pace: 'snabbt', cut: 'Skär fläskytterfilén i strimlor.', stek: '3–4 minuter', sjud: '4–5 minuter', grad: 65 },
  strips(/^ryggbiff/i, 'Nöt', 'ryggbiffen'),
  strips(/^entrecote/i, 'Nöt', 'entrecoten'),
  strips(/^oxfilé/i, 'Nöt', 'oxfilén'),
  strips(/^lövbiff/i, 'Nöt', 'lövbiffen'),
  strips(/^flankstek/i, 'Nöt', 'flanksteken'),
  slow(/^högrev$/i, 'Nöt', 'högreven', '2–2,5 timmar'),
  slow(/^grytbitar, nöt/i, 'Nöt', 'grytbitarna', '1,5–2 timmar', true),
  slow(/^oxbringa/i, 'Nöt', 'oxbringan', '2,5–3 timmar'),
  slow(/^fransyska/i, 'Nöt', 'fransyskan', '1,5–2 timmar'),
  slow(/^fläskkarré/i, 'Fläsk', 'fläskkarrén', '1–1,5 timmar'),
  slow(/^grytbitar, fläsk/i, 'Fläsk', 'grytbitarna', '1–1,5 timmar', true),
  slow(/^lammgrytbitar/i, 'Lamm', 'grytbitarna', '1,5–2 timmar', true),
  slow(/^älgstek/i, 'Vilt', 'älgsteken', '1,5–2 timmar'),
]

/** Every cut of a language: "Bavette" is beef in French and pasta in Italian. */
export const cutsOf = (of: Language): readonly Cut[] => (of === 'sv' ? CUTS : kitchenOf(of)!.cuts)
/** The first that fits the name; the bank's language where the recipe's is not known. */
export const cutOf = (name: string, of: Language = language()): Cut | undefined => cutsOf(of).find((c) => c.re.test(name))

/** The dish's meat: the heaviest row that is a cut in the table. */
export function meatRow(ingredients: readonly Ingredient[], of: Language = language()): Ingredient | undefined {
  return ingredients.filter((r) => cutOf(r.name, of)).reduce<Ingredient | undefined>((best, r) => (best && best.grams >= r.grams ? best : r), undefined)
}

const TIMES = { ugnstid: 'ugn', airtid: 'air', stektid: 'stek', sjudtid: 'sjud' } as const
const TOKEN = /\{(kött|Kött|den|skär|grad|ugnstid|airtid|stektid|sjudtid)\}/g
const textOf = (s: Step | Moment): string => (typeof s === 'string' ? s : s.text)
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1)

type Steps = Pick<Recipe, 'steps' | 'airfryerSteps' | 'moments'>
const allSteps = (r: Steps): (Step | Moment)[] => [...r.steps, ...(r.airfryerSteps ?? []), ...(r.moments ?? [])]

/** Whether the steps can be followed with this cut: it has every time they ask for. */
export function suits(recipe: Steps & Pick<Recipe, 'swapMeat' | 'language'>, cut: Cut): boolean {
  if (cut.pace !== recipe.swapMeat || (cut.language ?? 'sv') !== (recipe.language ?? 'sv')) return false
  const steps = allSteps(recipe)
  const used = steps.map(textOf).join(' ')
  // Cut into pieces and nothing said of a bone: written for meat without one (fajitas, wok).
  if (cut.bone && used.includes('{skär}') && !steps.some((s) => typeof s !== 'string' && s.when === 'ben')) return false
  return Object.entries(TIMES).every(([token, key]) => !used.includes(`{${token}}`) || cut[key] !== undefined)
}

/** How each kind of meat is drawn: cut up, and whole. Chicken on the bone is never cut up. */
const DRAWN: Readonly<Record<string, readonly [pieces: string | null, whole: string]>> = {
  Kyckling: ['kyckling', 'kycklingfile'], 'Kyckling med ben': [null, 'klubba'], Fläsk: ['flask', 'flaskkotlett'], Nöt: ['notkott', 'biff'], Vilt: ['notkott', 'biff'], Lamm: ['notkott', 'biff'],
}
const PIECES = ['kyckling', 'flask', 'notkott'], WHOLE = ['kycklingfile', 'klubba', 'flaskkotlett', 'medaljong', 'karre', 'biff']

/** The clip with the meat the recipe has now; null rather than the wrong meat, when that is not drawn that way. */
function withMeat(clip: ClipSpec, cut: Cut | null | undefined): ClipSpec | null {
  const own = cut && DRAWN[cut.tab]
  if (!clip.what || !own) return clip
  const parts = clip.what.split('+').map((id) => (PIECES.includes(id) ? own[0] : WHOLE.includes(id) && !(cut.tab === 'Fläsk' && ['medaljong', 'karre'].includes(id)) ? own[1] : id))
  return parts.includes(null) ? null : { ...clip, what: parts.join('+') }
}

/** The steps for the meat the recipe has now: its words and times put in, and only those that are about it. */
export function forMeat<T extends Step | Moment>(steps: readonly T[], ingredients: readonly Ingredient[], of: Language = 'sv'): T[] {
  const row = meatRow(ingredients, of)
  const cut = row && cutOf(row.name, of)
  const kitchen = kitchenOf(of)
  const meat = kitchen?.meat ?? { the: 'köttet', it: 'den', them: 'dem' }
  const join = (text: string): string => (kitchen?.join?.(text) ?? text).replaceAll(MARK, '')
  return steps.flatMap((step): T[] => {
    const when = typeof step === 'string' ? undefined : step.when
    if (when && (when === 'ben') !== (cut?.bone === true)) return []
    const text = join(textOf(step)
      // First in a sentence it takes a capital, however it was written.
      .replace(/(^|[.!?]\s+)\{kött\}/g, '$1{Kött}')
      .replace(TOKEN, (token, key: string) => {
        if (key === 'kött') return MARK + (cut?.the ?? meat.the)
        if (key === 'Kött') return capital(cut?.the ?? meat.the)
        if (key === 'den') return cut ? (cut.it ?? (cut.many ? meat.them : meat.it)) : kitchen ? meat.it : 'det'
        if (!cut) return token
        if (key === 'skär') return cut.cut ?? ''
        if (key === 'grad') return `${cut.grad}${kitchen?.degrees ?? '°'}`
        return cut[TIMES[key as keyof typeof TIMES]] ?? token
      }))
      // "{ugnstid} minuter": the word comes with the time.
      .replace(/(\d (\p{L}+)) \2(?!\p{L})/gu, '$1')
      .replace(/ {2,}/g, ' ')
      .trim()
    if (!text) return []
    if (typeof step === 'string') return [text as T]
    const { clip, clips, ...rest }: Partial<Moment> & { clips?: readonly ClipSpec[] } = step
    const shown = clip && withMeat(clip, cut)
    return [{ ...rest, ...(shown ? { clip: shown } : {}), ...(clips ? { clips: clips.flatMap((c) => withMeat(c, cut) ?? []) } : {}), text } as T]
  })
}

const HEAD: Record<string, string> = { Kyckling: 'kyckling', 'Kyckling med ben': 'kyckling', Fläsk: 'fläsk', Nöt: 'biff', Lamm: 'lamm', Vilt: 'vilt' }

/** "Kycklingcurry" with fläskfilé in it is "Fläskcurry", "Kokoskyckling" "Kokosfläsk": the kind of meat in a title's compound. */
export function swapMeatTitle(title: string, from: string, to: string, of: Language = language()): string {
  const kitchen = kitchenOf(of)
  const [old, next] = [cutOf(from, of), cutOf(to, of)].map((c) => c && (kitchen?.heads ?? HEAD)[c.tab])
  if (!old || !next || old === next) return title
  const swap = (found: string) => (found[0] === found[0]!.toUpperCase() ? capital(next) : next[0]!.toLowerCase() + next.slice(1))
  // Not written together: "Chicken curry", "Curry de poulet".
  if (kitchen && !kitchen.compound) return (kitchen.join ?? ((t) => t))(title.replace(new RegExp(`(?<!\\p{L})${old}(?!\\p{L})`, 'iu'), swap))
  return title.replace(new RegExp(`(?<!\\p{L})${old}(?=\\p{L})|(?<=\\p{L})${old}(?!\\p{L})`, 'iu'), swap)
}
