/**
 * Laga-läget's small steps with their clips, for a recipe that is ready (2026-12-30): a question of its own, so
 * that the recipe can be read while it is asked, and so that a mistake here never costs the recipe.
 */
import { clipProblems, looksFor, needsNoFood, SCENER, SIDE } from '../../mobile/clips/recept.mjs'
import { LOOK_WORDS, SCENE_WORDS } from '../../src/clipWords.ts'
import type { AiUsage } from '../../src/aiModels.ts'
import type { ClipSpec, Moment, Recipe, Step } from '../../src/schema.ts'
import { says } from '../../src/choices.ts'
import { SERVING_SECTION } from '../../src/servingBase.ts'
import { checkSteps, type StepData } from '../stepCheck.ts'
import { ask, type Effort, type Message, type Purse } from './client.ts'
import type { Turn } from './recipe.ts'
import { tongueOf } from './tongue.ts'

const RULES = `Du delar upp ett färdigt recept i små steg för den som står i köket. Varje litet steg visas för sig på telefonen, med ett kort tecknat klipp som visar handgreppet. Du får receptets ingredienser och numrerade steg, och svarar med de små stegen.

# De små stegen
- En sak i taget, och varje steg en hel mening som går att läsa för sig. "Hacka lök, morot och selleri" blir tre steg. Hur länge något tar och hur man ser att det är klart hör till handgreppet och blir aldrig ett eget steg. Småsaker hör ihop: "Salta och peppra." är ett steg, och en krydda som rörs ner med något annat är inget eget.
- Skriv om texten så lite som möjligt: samma ord, tider, temperaturer och mått som i steget. Ta med allt som sägs, också hur man ser att det är klart. Hitta inte på något nytt.
- Ord inom klammer, som {kött}, {ugnstid}, {med bas}, byts ut av programmet. Behåll dem precis som de står.
- of är numren på de steg i receptet som det lilla steget är en del av, nästan alltid ett enda.
- minutes är hur länge det tar när texten inte säger det och det inte är uppenbart, annars null. waits är true när steget sköter sig självt (i ugnen, puttra länge, vila). cooksSide är true på varje del av ett steg som är märkt [tillagar det rätten äts med].

# Klippen
- clips är klippen till steget, nästan alltid ett och högst tre. Hälls flera saker i på en gång räcker den som ger färg. scene är handgreppet, what vad det görs med, colour såsens eller smetens färg när klippet är slut ("#cf7443"). Det som inte behövs är tomt ("").
- Ett klipp ska visa just det som steget säger. Finns inget som gör det, lämna clips tom: ett klipp som visar fel sak är värre än inget.
- {skär} visas med skar och köttet i bitar: kyckling, flask eller notkott. Grönsaker som skar inte har visas med hacka.
- what är ett eller flera av orden i scenens lista. Flera skrivs med plus, "lok+morot", och bara i de scener som tar flera. "${SIDE}" är det rätten äts med, vad det än är just nu, i laggUpp, servera och koka. Lägger steget upp maten tillsammans med {bas}, visar servera båda: "klubba+paprika+till-servering".
- Klippen följer på varandra. Det som steks och hälls i ligger kvar i pannan, och det som läggs i formen ligger kvar i formen.
  - bryna börjar i en ny, tom panna. laggI, rorNer, hallI, krydda och puttra kräver att något ligger i pannan redan, eller för de tre första att fett kom strax före.
  - puttra, krydda, hallOver och laggUppRatt kräver en sås i pannan: den kommer av hallI, rorNer, redning eller av att du anger colour.
  - laggI med colour lägger det i en gryta med sås i den färgen, också en gryta som ställts åt sidan medan något annat stektes.
  - laggForm och laggPlat lägger till i samma form eller plåt varje gång. hallForm, stro, pensla och iUgnen gäller den formen.
- Sätt colour på hallI när såsen får färg, och på puttra när den ändras. Tomatsås är #c8452c, gräddsås #e9cfa6, brunsås #7a4a2a, curry #e0a040, röd curry #e59a56.

# Hur det slutar
- Är rätten en gryta eller sås som läggs på eller vid sidan av det den äts med (ris, pasta, potatis, bröd), skriv inget steg för uppläggningen. Sätt serveDish till rätten i bestämd form ("såsen", "stroganoffen"), så lägger programmet till det. toppText är det som strös över sist, i bestämd form ("parmesanen"), och toppLook dess ord i listan, annars tomma. Ska pasta vändas ner i pannan i stället för att såsen hälls över, skriv hur i mix ("Vänd ner {bas} i såsen."), annars tom.
- I alla andra fall är serveDish tom, och du skriver själv det sista steget med servera, bygga, soppa eller laggUppRatt.

# Airfryern
- airfryerClips är klippen till stegen i receptets airfryerlista, en rad för varje steg, i samma ordning. De stegen delas inte upp, så ett steg kan ha flera klipp efter varandra. Har receptet ingen airfryerlista är den tom.`

/** Shown several at once though the box where the user chooses offers one. */
const ALSO_MANY: Record<string, number> = { bryna: 4 }

/** Every scene with what it can show. Foods that go in the same scenes are written once, as a group with a letter. */
export function sceneList(): string {
  const lists = SCENER.map((scene) => ({ scene, looks: looksFor(scene) }))
  const long = lists.filter((l) => (l.looks?.length ?? 0) > 20)
  const groups = new Map<string, string[]>()
  for (const id of new Set(long.flatMap((l) => l.looks!))) {
    const where = long.filter((l) => l.looks!.includes(id)).map((l) => l.scene).join(' ')
    groups.set(where, [...(groups.get(where) ?? []), id])
  }
  const lettered = [...groups.values()].map((ids, i) => ({ ids, letter: `G${i + 1}` }))
  const lines = lists.map(({ scene, looks }) => {
    const word = SCENE_WORDS[scene], many = word?.many ?? ALSO_MANY[scene]
    const what = (looks?.length ?? 0) > 20 ? lettered.filter((g) => looks!.includes(g.ids[0]!)).map((g) => g.letter).join(' ') : (looks ?? []).join(' ')
    return `- ${scene} (${word?.label ?? scene}): ${!looks ? 'utan what' : `${needsNoFood(scene) ? 'med eller utan what, ' : ''}${many ? `upp till ${many}` : 'en'} av ${what}`}`
  })
  const called = (id: string) => (LOOK_WORDS[id] && LOOK_WORDS[id].toLowerCase() !== id ? `${id} (${LOOK_WORDS[id]})` : id)
  const small = [...new Set(lists.flatMap((l) => l.looks ?? []))].filter((id) => !lettered.some((g) => g.ids.includes(id)))
  return `# Scenerna\n${lines.join('\n')}\n\n# Grupperna\n${lettered.map((g) => `${g.letter}: ${g.ids.map(called).join(', ')}`).join('\n')}${small.length ? `\nBara i egna listor: ${small.map(called).join(', ')}` : ''}`
}

const EXAMPLE = `# Exempel
Krämig köttfärssås med pasta, steg 2: "Bryn färsen i en torr, vid panna på hög värme tills den fått ordentlig färg. Lägg i löken mot slutet och fräs den mjuk i färsens fett." blir två:
- "Bryn färsen i en torr, vid panna på hög värme tills den fått ordentlig färg." med bryna, kottfars
- "Lägg i löken och fräs den mjuk i fettet." med laggI, lok
Steg 4: "Häll på matgrädden och låt puttra ihop 5 minuter på svag värme." blir två:
- "Häll på matgrädden och rör om." med hallI, gradde, colour #e0905c
- "Sänk till svag värme och låt såsen puttra 5 minuter." med puttra, colour #cf7443
Den slutar med serveDish "såsen", toppText "parmesanen", toppLook "parmesan".`

export const clipsFixed = (of: Recipe['language'] = 'sv'): string => `${RULES}\n\n${EXAMPLE}${tongueOf(of).clips}\n\n${sceneList()}`

const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const list = (items: object) => ({ type: 'array', items })
const text = { type: 'string' }
const CLIP = object({ scene: { type: 'string', enum: [...SCENER] }, what: text, colour: text })
const SCHEMA = object({
  moments: list(object({ text, of: list({ type: 'integer' }), clips: list(CLIP), minutes: { type: ['integer', 'null'] }, waits: { type: 'boolean' }, cooksSide: { type: 'boolean' } })),
  serveDish: text, toppText: text, toppLook: text, mix: text,
  airfryerClips: list(list(CLIP)),
})

type WrittenClip = { scene: string; what: string; colour: string }
export type WrittenClips = {
  moments: { text: string; of: number[]; clips: WrittenClip[]; minutes: number | null; waits: boolean; cooksSide: boolean }[]
  serveDish: string; toppText: string; toppLook: string; mix: string
  airfryerClips: WrittenClip[][]
}

const clipOf = ({ scene, what, colour }: WrittenClip): ClipSpec => ({ scene, ...(what.trim() ? { what: what.trim() } : {}), ...(/^#[0-9a-f]{6}$/i.test(colour) ? { colour: colour.toLowerCase() } : {}) })
const textOf = (s: Step) => (typeof s === 'string' ? s : s.text)
const cooks = (s: Step) => typeof s !== 'string' && s.cooks === true

/** Each clip that cannot be drawn, or does not follow from those before it, with the step it is in. */
function clipFaults(moments: readonly Moment[]): string[] {
  const flat = moments.flatMap((m, i) => (m.clips ?? (m.clip ? [m.clip] : [])).map((clip) => ({ clip, i })))
  return clipProblems(flat.map((f) => f.clip)).map((message) => {
    const [, n, why] = /^små steg (\d+): (.*)$/s.exec(message)!
    const i = flat[Number(n) - 1]!.i
    return `Litet steg ${i + 1}, "${moments[i]!.text}": ${why}`
  })
}

export function withClips(recipe: Recipe, w: WrittenClips, data: StepData): { recipe: Recipe; problems: string[] } {
  const moments = w.moments.map((m): Moment => {
    const clips = m.clips.map(clipOf), from = m.of.map((n) => n - 1).filter((n) => n >= 0)
    const [step] = from.map((n) => recipe.steps[n]).filter((s) => s !== undefined)
    return {
      text: m.text,
      ...(clips.length === 1 ? { clip: clips[0]! } : clips.length > 1 ? { clips: clips.slice(0, 8) } : {}),
      ...(m.minutes === null ? {} : { min: Math.max(0, m.minutes) }),
      ...(m.waits ? { wait: true } : {}),
      ...(m.cooksSide || (step && cooks(step)) ? { cooks: true } : {}),
      ...(step && typeof step !== 'string' ? { ...(step.for ? { for: step.for } : {}), ...(step.not ? { not: step.not } : {}), ...(step.when ? { when: step.when } : {}) } : {}),
      ...(from.length > 0 ? { of: from } : {}),
    }
  })
  const hasSide = recipe.ingredients.some((r) => r.section === SERVING_SECTION)
  const topp = w.toppText.trim()
  const made: Recipe = {
    ...recipe,
    moments,
    ...(w.serveDish.trim() && hasSide
      ? { serve: { dish: w.serveDish.trim(), ...(topp ? { topp: { text: topp, ...(w.toppLook.trim() ? { look: w.toppLook.trim() } : {}) } } : {}), ...(w.mix.trim() ? { mix: w.mix.trim() } : {}) } }
      : {}),
    ...(recipe.airfryerSteps && w.airfryerClips.length === recipe.airfryerSteps.length
      ? { airfryerSteps: recipe.airfryerSteps.map((s, i) => ({ ...(typeof s === 'string' ? { text: s } : s), clips: w.airfryerClips[i]!.map(clipOf).slice(0, 8) })) }
      : {}),
  }
  const problems = clipFaults(moments)
  // A word the user can have swapped must be there to swap.
  for (const c of recipe.choices ?? []) {
    const { word } = c.options[c.now]!
    if (recipe.steps.some((s) => says(textOf(s), word)) && !moments.some((m) => says(m.text, word)) && !(topp && says(topp, word))) problems.push(`Inget litet steg har ordet "${word}". Skriv det som i receptets steg.`)
  }
  // The clips are held against each thing it can be eaten with too; the same fault five times over is said once.
  for (const p of checkSteps(made, data).problems) if (!/^små steg/.test(p)) problems.push(p)
  for (const m of moments) {
    const clips = m.clips ?? (m.clip ? [m.clip] : [])
    if (/\{(med |på )?bas\}/i.test(m.text) && clips.some((c) => c.scene === 'servera' && !c.what?.includes(SIDE))) problems.push(`"${m.text}": servera ska ha ${SIDE} med, tillsammans med maten.`)
    if (clips.some((c) => c.scene === 'servera' && c.what === SIDE)) problems.push(`"${m.text}": servera ska visa maten också, inte bara ${SIDE}.`)
  }
  if (recipe.airfryerSteps && w.airfryerClips.length !== recipe.airfryerSteps.length) problems.push(`airfryerClips ska ha ${recipe.airfryerSteps.length} rader, en för varje steg, och har ${w.airfryerClips.length}.`)
  const used = new Set(moments.flatMap((m) => m.of ?? []))
  // The last one is the laying up, which `serve` does.
  for (const i of recipe.steps.keys()) if (!used.has(i) && !(made.serve && i === recipe.steps.length - 1)) problems.push(`Steg ${i + 1} är inte med i de små stegen.`)
  return { recipe: made, problems: [...new Set(problems)] }
}

export type ClipResult = { recipe: Recipe; problems: string[]; written: WrittenClips; turns: Turn[] }

const TURNS = 3

export async function readClips(purse: Purse, { recipe, data, model, effort }: { recipe: Recipe; data: StepData; model: string; effort: Effort }): Promise<ClipResult> {
  const steps = (l: readonly Step[]) => l.map((s, i) => `${i + 1}. ${cooks(s) ? '[tillagar det rätten äts med] ' : ''}${textOf(s)}`).join('\n')
  const rows = recipe.ingredients.map((r) => `- ${r.name}${r.section ? ` (${r.section})` : ''}`).join('\n')
  const asked = `${recipe.title}\n\nIngredienser:\n${rows}\n\nSteg:\n${steps(recipe.steps)}${recipe.airfryerSteps ? `\n\nAirfryerlistan:\n${steps(recipe.airfryerSteps)}` : ''}`
  const messages: Message[] = [{ role: 'user', content: asked }]
  const fixed = clipsFixed(recipe.language), turns: Turn[] = []
  let best: ClipResult | null = null
  for (let turn = 0; turn < TURNS; turn++) {
    const answer = await ask(purse, { model, effort, fixed, messages, schema: SCHEMA, maxTokens: 48_000 })
    const written = answer.json as WrittenClips
    const now = withClips(recipe, written, data)
    const wrong = now.problems
    turns.push({ dollars: answer.dollars, seconds: answer.seconds, usage: answer.usage as AiUsage, problems: wrong })
    if (!best || wrong.length <= best.problems.length) best = { ...now, written, turns }
    if (wrong.length === 0) break
    messages.push({ role: 'assistant', content: answer.content }, { role: 'user', content: `Programmet har provat klippen och hittat det här:\n${wrong.map((p) => `- ${p}`).join('\n')}\n\nRätta det eller lämna clips tom där, låt resten vara som det var och svara med alla små steg igen.` })
  }
  return best!
}
