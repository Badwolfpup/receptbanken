/**
 * The words the step editor writes itself: "Hacka sellerin." when a clip is chosen to a step with no text, and
 * a new ingredient put into a step that is there (2026-12-30, the user). Always in a field that can be changed,
 * so near enough will do. Swedish only.
 */
import { clipProblem, looksFor } from '../mobile/clips/recept.mjs'
import { LOOK_WORDS, SCENE_WORDS, looksByName, looksToChoose, looksOfName, looksOfWord } from './clipWords.ts'
import type { ClipSpec } from './schema.ts'

const ADJECTIVE = /^(gul|röd|grön|vit|svart|brun|färsk|torkad|krossad|passerad|hel|mald|malen|riven|rökt|kokt|stekt|fryst|lätt|ljus|mörk|små|stor|hackad|skivad|strimlad|tärnad|tärnat|rimmad|rimmat|butiksbakat|söt|osaltat?|kall|varm|mager|fet|lös)(a|ade|na|t)?$/i
/** Those that are "ett", and those whose form is their own. */
const OWN: readonly (readonly [RegExp, string])[] = [
  [/vatten$/, 'vattnet'], [/socker$/, 'sockret'], [/peppar$/, 'pepparn'], [/ägg$/, 'äggen'], [/finger$/, 'fingret'],
  [/pulver$/, 'pulvret'], [/gryn$/, 'grynen'], [/blad$/, 'bladen'], [/(^|jasmin|basmati|råg)ris$/, '$1riset'], [/^(timjan|dragon|mejram|parmesan)$/, '$1'],
  [/(smör|salt|mjöl|bacon|vin|kött|fläsk|bröd|bröst|mos|hjärta)$/, '$1et'],
]

/** "Gul lök" → "löken", "Champinjoner" → "champinjonerna". */
export function definite(name: string): string {
  const words = name.split(',')[0]!.replace(/\(.*?\)|\d.*$/g, '').trim().toLowerCase().split(/\s+/)
  const word = words.length > 1 && words.slice(0, -1).every((w) => ADJECTIVE.test(w)) ? words.at(-1)! : words.join(' ')
  for (const [end, form] of OWN) if (end.test(word)) return word.replace(end, form).replace(/eet$/, 'et')
  if (/(ar|or|er)$/.test(word) && word.length > 5) return `${word}na`
  return /[aeiouyåäöé]$/.test(word) ? `${word}n` : `${word}en`
}

/** What is said to be done in each scene; `¤` is the food. One without it is said the same whatever is shown. */
const SAID: Record<string, string> = {
  skala: 'Skala ¤.', skar: 'Skär ¤ i skivor.', snitta: 'Snitta ¤.', hacka: 'Hacka ¤.', riva: 'Riv ¤.', pressa: 'Pressa ¤.', knacka: 'Knäck äggen.',
  kryddaKott: 'Salta och peppra ¤.', panera: 'Panera ¤.', forma: 'Forma ¤.', blanda: 'Blanda ¤.', vispa: 'Vispa ihop ¤.', doppa: 'Doppa brödet i smeten.', skalla: 'Skålla steklöken.', mosa: 'Mosa ¤.',
  fett: 'Smält ¤ i pannan.', bryna: 'Stek ¤.', stekVand: 'Stek ¤ på båda sidor.', stekAgg: 'Stek äggen.', laggI: 'Lägg i ¤.', rorNer: 'Rör ner ¤.', hallI: 'Häll i ¤.', redning: 'Vispa ner redningen.', krydda: 'Krydda.',
  puttra: 'Låt det puttra.', lock: 'Lägg på locket.', mixa: 'Mixa det slätt.', koka: 'Koka ¤.', kokaAgg: 'Koka äggen.', sjudKorv: 'Sjud korven.', varmBrod: 'Värm bröden.', stuva: 'Stuva ¤.', hallAv: 'Häll av vattnet.', vandNer: 'Vänd ner ¤.', pannkaka: 'Stek pannkakorna.',
  ugnenPa: 'Sätt på ugnen.', laggForm: 'Lägg ¤ i formen.', laggPlat: 'Lägg ¤ på plåten.', hallForm: 'Häll ¤ i formen.', varva: 'Varva ¤ i formen.', stro: 'Strö över ¤.', pensla: 'Pensla med ¤.', iUgnen: 'Ställ in i ugnen.',
  airfryer: 'Lägg ¤ i airfryern.', slowcooker: 'Lägg ¤ i slow cookern.', mikro: 'Värm i mikron.', fyllKorv: 'Fyll falukorven.', knada: 'Knåda degen.', jasa: 'Låt degen jäsa.', kavla: 'Kavla ut degen.', bre: 'Bre på ¤.', rulla: 'Fyll med ¤ och rulla ihop.',
  draIsar: 'Dra isär köttet.', vila: 'Låt ¤ vila.', laggUpp: 'Lägg upp ¤.', hallOver: 'Häll över såsen.', laggUppRatt: 'Lägg upp på tallrikar.', soppa: 'Ös upp soppan.', bygga: 'Lägg ¤ på brödet.', limpa: 'Forma brödet.', servera: 'Lägg upp på tallrikar.',
}

const listed = (words: readonly string[]): string => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} och ${words.at(-1)}`)

/** What has a name of its own once it is made: the others are still called what went into them. */
const ANOTHER = new Set(['mos', 'smet', 'aggsmet', 'baguettedeg', 'baguette', 'kottbulle', 'stektagg', 'kanelsocker'])
/** "Hacka: gul lök" as a step: "Hacka löken." The recipe's own name for the food goes before the clip's. */
export function sentenceOf({ scene, what }: ClipSpec, names: readonly string[]): string {
  const said = SAID[scene]
  if (!said) return ''
  if (!said.includes('¤')) return said
  const foods = (what ?? '').split('+').filter(Boolean)
  if (foods.length === 0) return said.replace(/ (med )?¤/, '').replace(/ {2,}/g, ' ')
  const word = (look: string) => definite(names.find((n) => looksOfName(n)[0] === look) ?? names.find((n) => looksOfName(n).includes(look)) ?? names.find((n) => looksByName(n).includes(look)) ?? (ANOTHER.has(look) ? undefined : names.find((n) => looksToChoose(n).includes(look))) ?? LOOK_WORDS[look] ?? look)
  return said.replace('¤', listed([...new Set(foods.map(word))]))
}

const WORD = /[\p{L}é]+/gu
/** "Hacka löken och moroten fint." with selleri: "Hacka löken, moroten och sellerin fint." */
export function withFood(text: string, name: string): string {
  const food = definite(name)
  const isFood = (w: string) => w.length > 2 && (looksOfWord(w.toLowerCase())?.length ?? 0) > 0
  const words = [...text.matchAll(WORD)].map((m) => ({ word: m[0], at: m.index, end: m.index + m[0].length }))
  const first = words.findIndex((w, i) => i > 0 && isFood(w.word))
  if (first < 0) return `${text.trim().replace(/([^.!?])$/, '$1.')} Ta med ${food} också.`.trim()
  // The foods named together with the first one.
  let last = first
  for (let i = first + 1; i < words.length; i++) {
    const between = text.slice(words[last]!.end, words[i]!.at)
    if (isFood(words[i]!.word) && /^(, | och | och$)$/.test(between)) last = i
    else if (words[i]!.word === 'och' && between === ' ' && words[i + 1] && isFood(words[i + 1]!.word)) last = ++i
    else break
  }
  const run = text.slice(words[first]!.at, words[last]!.end)
  // What was said of the one is said of them all: "fräs den mjuk" is "fräs dem mjuka".
  const after = text.slice(words[last]!.end).replace(/^([^.!?]*?\b(?:fräs|stek|bryn|koka|rosta|skär|hacka|riv|lägg|låt) )(?:den|det)\b(?: (mjuk|genomstekt|gyllen|klar|färdig)t?\b)?/i, (_, before: string, how?: string) => `${before}dem${how ? ` ${how === 'gyllen' ? 'gyllene' : how.endsWith('a') ? how : `${how}a`}` : ''}`)
  return `${text.slice(0, words[first]!.at)}${listed([...run.split(/, | och /), food])}${after}`
}

/** The first look of a food that a scene can show. */
export const lookIn = (scene: string, name: string): string | undefined => {
  const can = looksFor(scene)
  return can ? looksOfName(name).find((l) => can.includes(l)) : undefined
}

/** A step's clips with one more food in them: beside those shown, or in a clip of its own after them. As they were when it is not drawn. */
export function clipsWithFood(clips: readonly ClipSpec[], name: string): ClipSpec[] {
  for (let i = clips.length - 1; i >= 0; i--) {
    const { scene, what } = clips[i]!
    const look = what ? lookIn(scene, name) : undefined
    if (!what || !look || what.split('+').includes(look)) continue
    const beside = { scene, what: `${what}+${look}` }
    if (what.split('+').length < (SCENE_WORDS[scene]?.many ?? 1) && !clipProblem(beside)) return clips.map((c, n) => (n === i ? beside : c))
    if (clips.length < 6) return [...clips.slice(0, i + 1), { scene, what: look }, ...clips.slice(i + 1)]
  }
  return [...clips]
}

const PREPARES = /^(skala|hacka|finhacka|grovhacka|skär|skiva|strimla|tärna|riv|pressa|ansa|skölj|dela|peel|chop|slice|dice|grate|cut)\b/i
/** Where a step that prepares something goes: after those at the start that do the same. */
export function afterPreparing(steps: readonly { text: string; clips: readonly ClipSpec[] | null }[]): number {
  const prepares = (s: (typeof steps)[number]) => (s.clips?.length ? s.clips.every((c) => SCENE_WORDS[c.scene]?.group === 'Förbered') : PREPARES.test(s.text))
  // The oven or the water may be put on before.
  const first = steps.findIndex(prepares)
  if (first < 0 || first > 2) return 0
  let at = first
  while (at < steps.length && prepares(steps[at]!)) at++
  return at
}
