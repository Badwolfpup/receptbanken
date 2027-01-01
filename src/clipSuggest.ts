/**
 * Which clips a step could have, read from its words (2026-12-29, the user: by itself when it is sure, else one
 * connects them). A verb gives the scene, the foods it governs give what is shown; what was cut, what is in the pan
 * and which dish is being filled follow from the steps before. What is not understood gives nothing: a missing clip
 * is a button to press, a wrong one is a wrong instruction.
 */
import { looksFor, needsNoFood } from '../mobile/clips/recept.mjs'
import { looksOfName, looksOfWord } from './clipWords.ts'
import type { ClipSpec } from './schema.ts'

type Verb =
  | 'skala' | 'skar' | 'hacka' | 'klipp' | 'riva' | 'pressa' | 'mosa' | 'stek' | 'koka' | 'puttra' | 'vispa' | 'blanda' | 'vand' | 'hall' | 'lagg' | 'stro' | 'pensla' | 'gradda'
  | 'ugn' | 'forma' | 'panera' | 'kavla' | 'knada' | 'jas' | 'mixa' | 'krydda' | 'servera' | 'varva' | 'bre' | 'smalt' | 'vila' | 'rulla' | 'smord' | 'red' | 'knack' | 'dra' | 'annat'

const VERBS: readonly (readonly [RegExp, Verb])[] = [
  [/^skala$/, 'skala'],
  [/^(skär|skära|skiva|strimla|tärna|klyfta|finstrimla|grovstrimla|dela|halvera|kvarta)$/, 'skar'],
  [/^(hacka|finhacka|grovhacka)$/, 'hacka'],
  [/^(klipp|klippa)$/, 'klipp'],
  [/^(riv|riva|finriv|grovriv|finriva|grovriva)$/, 'riva'],
  [/^(pressa)$/, 'pressa'],
  [/^(mosa|krossa|stampa)$/, 'mosa'],
  [/^(stek|steka|bryn|bryna|fräs|fräsa|mjuka|svetta|woka|genomstek|genomsteka)$/, 'stek'],
  [/^(koka|förväll|förvälla)$/, 'koka'],
  [/^(puttra|sjud|sjuda|småkoka|reducera|reducerar|småputtra)$/, 'puttra'],
  [/^(vispa|elvispa)$/, 'vispa'],
  [/^(blanda|rör|röra|kombinera)$/, 'blanda'],
  [/^(vänd|vända)$/, 'vand'],
  [/^(häll|hälla|slå|späd|späda|ringla|klicka)$/, 'hall'],
  [/^(tillsätt|tillsätta|lägg|lägga|ha|addera|fördela|placera|bred)$/, 'lagg'],
  [/^(strö|strössla|toppa|garnera|smula)$/, 'stro'],
  [/^(pensla)$/, 'pensla'],
  [/^(grädda|gräddas|ugnsbaka|ugnssteka|ugnsrosta|gratinera|baka|rosta|tillaga|tillagas)$/, 'gradda'],
  [/^(forma|rulla|platta)$/, 'forma'],
  [/^(panera)$/, 'panera'],
  [/^(kavla)$/, 'kavla'],
  [/^(knåda|arbeta)$/, 'knada'],
  [/^(jäsa|jäs)$/, 'jas'],
  [/^(mixa|stavmixa)$/, 'mixa'],
  [/^(salta|peppra|krydda|smaka)$/, 'krydda'],
  [/^(servera|serveras)$/, 'servera'],
  [/^(varva)$/, 'varva'],
  [/^(bre|breda)$/, 'bre'],
  [/^(smält|smälta|hetta|värm|värma)$/, 'smalt'],
  [/^(vila|svalna)$/, 'vila'],
  [/^(smörj|smörja|smöra)$/, 'smord'],
  [/^(red|reda)$/, 'red'],
  [/^(knäck|knäcka)$/, 'knack'],
  [/^(ta|ställ|ställa|skölj|låt|sätt|sätta|lyft|kolla|kontrollera|gör|börja|putsa|ansa|trimma|snitta|doppa|spara|täck|passa|fortsätt|plocka|kör|använd|höj|sänk|fyll|vik|nyp|picka|dra|montera|bryt|kläm|sila|marinera|gnid|massera|tryck|tina|blötlägg|torka|kärna|dryp|ångkoka|ånga|grilla|fritera|flambera|stansa|spritsa|stjälp|avnjut|njut)$/, 'annat'],
]
const verbOf = (w: string): Verb | null => VERBS.find(([re]) => re.test(w))?.[1] ?? null

const RAW = new Set(['kycklingfile', 'klubba', 'laxfile', 'fiskfile', 'biff', 'flaskkotlett', 'farsbiff', 'kottbulle', 'schnitzel'])
const MEAT = /^(kycklingfile|klubba|laxfile|fiskfile|biff|flaskkotlett|kyckling|notkott|flask|kottfars|korv|bacon|rakor|lax|laxbit|fisk)$/
const GREENS = new Set(['lok', 'rodlok', 'vitlok', 'purjolok', 'morot', 'paprika', 'zucchini', 'svamp', 'broccoli', 'vitkal', 'kal', 'selleri', 'palsternacka', 'rotfrukter', 'aubergine', 'tomat', 'spenat', 'gurka'])

/** Words after these are about how or in what, not what is handled. */
const PREPOSITION = /^(i|på|med|till|från|av|över|under|utan|ur|mellan|enligt|runt|efter|för|per|tills|innan|som|bland|vid|ovanpå|kring|medan|så|om|när|att|eller)$/
const PARTICLE = /^(i|på|ner|ned|ihop|ut|upp|samman|över|till|ut|in)$/

const ADVERB = /^(sedan|försiktigt|därefter|också|även|snabbt|genast|gärna|eventuellt|lite|litet|slutligen|sist|först|direkt|hastigt|noga|väl)$/

type Food = readonly string[]
type Clause = { verb: Verb; word: string; foods: Food[]; with: Food[]; into: Food[]; words: string[]; joined: boolean }

type State = {
  /** What was named last, for "den", "dem" and "allt". */
  last: Food[]
  /** Cut into pieces: no longer shown whole. */
  cut: Set<string>
  /** Where things are being put together now. */
  vessel: 'panna' | 'skal' | 'form' | 'plat' | null
  /** Something is frying or simmering; there is liquid in it. */
  pan: boolean
  sauce: boolean
  dish: 'tom' | 'full' | 'ugn' | null
  boiled: string | null
  whole: string | null
  /** What lies in the bowl. */
  bowl: string[]
}

/** The food words of a step, in order; a generic word stands for the recipe's own ("köttet", "grönsakerna"). */
function foodOf(word: string, rows: readonly Food[]): Food[] | null {
  const looks = looksOfWord(word)
  if (/^kyckling(en)?$/.test(word) && rows.some((r) => r[0] === 'klubba')) return [['klubba']]
  if (looks) return looks.length ? [looks] : []
  if (/^(köttet|kött|köttbitar|köttbitarna|filéerna|filén|filéer|bitarna|fisken)$/.test(word)) {
    const meat = rows.filter((r) => MEAT.test(r[0] ?? ''))
    const main = meat.find((r) => !/^(bacon|korv)$/.test(r[0]!)) ?? meat[0]
    return main ? [main] : []
  }
  if (/^(grönsakerna|grönsaker)$/.test(word)) return rows.filter((r) => GREENS.has(r[0] ?? '')).slice(0, 3)
  return null
}

/** Asides out, and what is written in two words made one. */
const plain = (text: string): string =>
  text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(fin)?(krossade|passerade) tomater(na)?/gi, 'passata')
    .replace(/\p{L}+-såsen?/gu, ' ')
    .replace(/vitt vin(et)?/gi, 'vittvin')
    .replace(/soltorkade tomater(na)?|torkad[e]? \p{L}+/giu, 'kryddor')

/** "den" for a thing named before, not "den smulade buljongtärningen". */
const isPronoun = (w: string, next: string | undefined, after: string | undefined): boolean =>
  /^(den|det|dem|allt|alltihop|dessa)$/.test(w) && !(next && /[ae]$/.test(next) && !PREPOSITION.test(next) && after && !/^(och|,)$/.test(after) && !PREPOSITION.test(after))

function clausesOf(text: string, rows: readonly Food[], state: State): Clause[] {
  const out: Clause[] = []
  // "Ca 5 min." and the like end no sentence that matters here; brackets are asides.
  for (const sentence of plain(text).split(/[.!?;:\n]+/)) {
    const tokens = (sentence.toLowerCase().match(/[\p{L}é]+|,|\d+/gu) ?? []).filter((w) => !ADVERB.test(w))
    let clause: Clause | null = null
    let into: 'foods' | 'with' | 'into' | 'none' = 'foods'
    const local: State = { ...state, last: out.at(-1)?.foods.length ? out.at(-1)!.foods : state.last }
    tokens.forEach((w, i) => {
      const before = tokens[i - 1], verb = verbOf(w)
      // "att skära", "ha i", but not "den skurna" or a noun that looks like a verb.
      if (verb && !(w === 'ha' && !/^(i|ner|ned|på)$/.test(tokens[i + 1] ?? '')) && !(clause && /^(ska|har|är|som|du)$/.test(before ?? ''))) {
        const joined = clause !== null && clause.foods.length === 0 && /^(och|,|sedan)$/.test(before ?? '')
        if (clause?.foods.length) local.last = clause.foods
        clause = { verb, word: w, foods: [], with: [], into: [], words: [], joined }
        out.push(clause)
        into = 'foods'
        return
      }
      if (!clause) return
      clause.words.push(w)
      if (PARTICLE.test(w) && i > 0 && tokens[i - 1] === clause.word) return
      if (PREPOSITION.test(w)) {
        into = w === 'med' || (w === 'av' && clause.foods.length === 0) ? 'with' : w === 'i' || w === 'på' || w === 'över' || w === 'till' ? 'into' : 'none'
        return
      }
      if (into === 'none') return
      const found = isPronoun(w, tokens[i + 1], tokens[i + 2]) && (w !== 'det' || before === clause.word) ? local.last.slice() : foodOf(w, rows)
      // "lite salt" is no picture, but the word is no reason to give up either.
      const list = clause[into]
      if (found) list.push(...found.filter((f) => !list.some((g) => g[0] === f[0])))
    })
  }
  // "Skala och skiva potatisen": the first has what the second names.
  for (let i = out.length - 2; i >= 0; i--) if (out[i + 1]!.joined && !out[i]!.words.some((w) => w !== 'och' && w !== ',' && w !== 'sedan')) out[i]!.foods = out[i + 1]!.foods
  return out
}

/** The first look of a food that the scene can show. */
function pick(scene: string, food: Food, cut: Set<string>): string | null {
  const can = looksFor(scene)
  return food.find((l) => can?.includes(l) && !(RAW.has(l) && cut.has(l))) ?? null
}
const each = (scene: string, foods: readonly Food[], cut: Set<string>, most: number): string | null => {
  const looks = [...new Set(foods.map((f) => pick(scene, f, cut)).filter((l): l is string => l !== null))].slice(0, most)
  return looks.length ? looks.join('+') : null
}

/** The clips of every step, in order; an empty list where nothing was sure. `names` are the recipe's ingredients. */
export function suggestClips(steps: readonly string[], names: readonly string[], method: 'ugn' | 'airfryer' = 'ugn'): ClipSpec[][] {
  const rows = names.map(looksOfName).filter((l) => l.length > 0)
  const s: State = { last: [], cut: new Set(), vessel: null, pan: false, sauce: false, dish: null, boiled: null, whole: null, bowl: [] }
  return steps.map((text) => stepClips(text, rows, s, method))
}

function stepClips(text: string, rows: readonly Food[], s: State, method: 'ugn' | 'airfryer'): ClipSpec[] {
  const out: ClipSpec[] = []
  const add = (scene: string, what?: string | null) => {
    if (what === null || (what === undefined && !needsNoFood(scene))) return false
    if (out.some((c) => c.scene === scene && c.what === what)) return false
    out.push({ scene, ...(what ? { what } : {}) })
    return true
  }
  const lower = text.toLowerCase()
  /** "Strimla och hacka": the same cutting said twice. */
  const cutNow = (foods: readonly Food[]) => foods.length > 0 && foods.every((f) => out.some((o) => (o.scene === 'skar' || o.scene === 'hacka') && f.includes(o.what ?? '')))
  const meaty = rows.some((r) => r[0] === 'kottfars')
  /** Into the bowl, with what is in it already. */
  const intoBowl = (foods: readonly Food[], fresh = false) => {
    const what = each('blanda', foods, s.cut, 5)?.split('+') ?? []
    if (fresh) s.bowl = []
    const together = [...new Set([...s.bowl.slice(0, 3), ...what])].slice(0, 5)
    if (what.length && together.length > 1 && add('blanda', together.join('+'))) { s.bowl = together; s.vessel = 'skal' }
  }
  if (/^(tillbaka i|i samma|i en \p{L}* ?|i )(het |varm |stor )?(gryta|grytan|panna|pannan|kastrull|stekpanna|stekpannan)\b/u.test(lower)) s.vessel = 'panna'
  if (s.pan && s.vessel === 'skal' && /\b(sjud|puttra|småkoka)/.test(lower) && !/\b(skål|bunke)/.test(lower)) s.vessel = 'panna'
  const air = /airfryer|air fryer|luftfritös/.test(lower) || (method === 'airfryer' && /korgen/.test(lower))
  if (/\b(sätt|värm|förvärm|starta)\s+(på\s+)?ugnen/.test(lower) || /^ugn(en)?\b.*\d+\s*(°|grader)/.test(lower)) add('ugnenPa')

  for (const c of clausesOf(text, rows, s)) {
    const said = c.words.join(' ')
    const foods = c.foods.length || !/^(den|dem|allt)\b/.test(said) ? c.foods : s.last
    const all = [...foods, ...c.with]
    const inBowl = /\b(skål|bunke|bunken|skålen|matberedare|mixer)/.test(said)
    const inPan = /\b(stekpanna|stekpannan|panna|pannan|gryta|grytan|kastrull|kastrullen|traktörpanna|wok|woken|woken|såsen|soppan)\b/.test(said)
    const inDish = /\b(\p{L}*form|\p{L}*formen|\p{L}*formar)\b/u.test(said) && !/i form av/.test(said)
    const onTray = /\b(plåt|plåten|bakplåt|bakplåten|ugnsplåt|långpanna|långpannan|bakplåtspapper)\b/.test(said)
    const inOven = /\bugn(en)?\b/.test(said)
    const place = () => {
      if (inBowl) s.vessel = 'skal'
      else if (onTray) s.vessel = 'plat'
      else if (inDish) s.vessel = 'form'
      else if (inPan) s.vessel = 'panna'
    }
    const intoPan = (list: readonly Food[]) => {
      const solid = each('laggI', list, s.cut, 4)
      if (solid) add('laggI', solid)
      for (const f of list) {
        if (pick('laggI', f, s.cut)) continue
        const wet = pick('hallI', f, s.cut)
        // A splash of oil or lemon is not poured from a jug.
        if (wet && !['olja', 'citron', 'soja'].includes(wet)) { if (add('hallI', wet)) s.sauce = true }
        else if (!wet) add('rorNer', pick('rorNer', f, s.cut))
      }
    }
    const intoDish = (list: readonly Food[]) => {
      const scene = s.vessel === 'plat' ? 'laggPlat' : 'laggForm'
      // One kind alone lies there whole; among others it is in pieces.
      const what = each(scene, list, list.length > 1 ? new Set([...s.cut, ...RAW]) : s.cut, 4)
      if (what && add(scene, what)) s.dish = 'full'
      if (scene === 'laggForm' && s.dish === 'full') for (const f of list) if (!pick(scene, f, s.cut)) { const wet = pick('hallForm', f, s.cut); if (wet && !['olja', 'citron', 'soja'].includes(wet)) add('hallForm', wet) }
    }

    if (c.verb !== 'servera' && c.verb !== 'blanda') place()
    switch (c.verb) {
      case 'skala':
        for (const f of foods) add('skala', pick('skala', f, s.cut))
        break
      case 'skar':
        // "Dela upp", "dela på mitten vid serveringen": only what is named is cut.
        if (cutNow(foods)) break
        for (const f of foods.slice(0, 3)) { add('skar', pick('skar', f, new Set(RAW))); f.forEach((l) => s.cut.add(l)) }
        break
      case 'klipp':
        for (const f of foods.slice(0, 3)) { if (f[0] === 'orter') add('hacka', 'orter'); else add('skar', pick('skar', f, new Set(RAW))); f.forEach((l) => s.cut.add(l)) }
        break
      case 'hacka':
        if (cutNow(foods)) break
        for (const f of foods.slice(0, 4).filter((x) => x[0] !== 'bonor')) { add('hacka', pick('hacka', f, new Set(RAW))); f.forEach((l) => s.cut.add(l)) }
        break
      case 'riva':
        for (const f of foods) { add('riva', pick('riva', f, s.cut)); f.forEach((l) => s.cut.add(l)) }
        break
      case 'pressa':
        for (const f of [...foods, ...c.into]) if (/^(citron|lime|apelsin)$/.test(f[0] ?? '')) add('pressa', f[0])
        break
      case 'mosa':
        add('mosa', foods.map((f) => pick('mosa', f, s.cut)).find(Boolean) ?? null)
        break
      case 'stek': {
        if (/pannkak|plätt|raggmunk/.test(said)) { add('pannkaka'); s.vessel = 'panna'; break }
        if (inOven) { add('iUgnen'); if (s.dish) s.dish = 'ugn'; break }
        if (air) break
        // "Hacka löken. Stek i het panna": what was just cut.
        const cutHere = out.some((o) => o.scene === 'hacka' || o.scene === 'skar')
        const [first, ...rest] = (foods.length === 0 && cutHere && !s.pan ? s.last : foods).filter((f) => !['smor', 'olja', 'kryddor'].includes(f[0] ?? ''))
        if (!first) { s.pan = true; s.vessel = 'panna'; break }
        const whole = pick('stekVand', first, s.cut)
        if (whole) { add('stekVand', whole); s.whole = whole; s.vessel = 'panna'; break }
        const piece = first[0] === 'bonor' ? null : pick('bryna', first, s.cut)
        if (!piece) { s.pan = true; s.vessel = 'panna'; break }
        if (s.pan && s.vessel === 'panna' && out.some((o) => o.scene === 'bryna')) add('laggI', piece)
        else add('bryna', piece)
        if (!s.sauce || !s.pan) s.sauce = false
        s.pan = true; s.vessel = 'panna'
        const more = each('laggI', rest, s.cut, 3)
        if (more) add('laggI', more)
        break
      }
      case 'koka': {
        if (/^(upp|ihop|in)\b/.test(said) || foods.length === 0) {
          if ((inPan || s.vessel === 'panna') && !s.pan) { s.pan = s.sauce = true; break }
          const wet = foods.map((f) => pick('hallI', f, s.cut)).find((l) => l && l !== 'vatten')
          if (wet && !s.sauce) { add('hallI', wet); s.pan = s.sauce = true; s.vessel = 'panna' }
          else if (s.pan && s.sauce) add('puttra')
          break
        }
        const f = foods[0]!
        if (f[0] === 'agg') { add('kokaAgg'); break }
        const base = pick('koka', f, s.cut)
        if (base && ['ris', 'korta-ror', 'potatis', 'sotpotatis', 'broccoli', 'rotfrukter', 'morot'].includes(base) && add('koka', base)) s.boiled = base
        break
      }
      case 'puttra':
        if (s.pan && s.sauce && foods.length === 0) add('puttra')
        break
      case 'vispa': {
        if (/redning/.test(said) || (s.pan && all.some((f) => f[0] === 'mjol') && all.some((f) => f[0] === 'mjolk' || f[0] === 'smor'))) { add('redning'); break }
        if (inPan || (s.vessel === 'panna' && s.pan && !inBowl && !/^(ihop|samman)\b/.test(said))) {
          if (foods.some((f) => f[0] === 'mjol')) { add('redning'); s.pan = s.sauce = true; s.vessel = 'panna' } else if (s.pan) intoPan(foods)
          break
        }
        const what = each('vispa', all, s.cut, 4)
        if (what && (all.length > 1 || /^(gradde|aggvita|agg)$/.test(what))) { add('vispa', what); s.vessel = 'skal'; s.bowl = what.split('+') }
        break
      }
      case 'blanda':
      case 'vand': {
        if (inPan && !s.pan && c.verb === 'blanda') { s.vessel = 'panna'; s.pan = s.sauce = true; break }
        place()
        if (c.verb === 'vand' && /marinad/.test(said) && s.bowl.length) { intoBowl(foods); break }
        if (c.verb === 'vand' && onTray && !/^(ner|ned|i|om)\b/.test(said) && s.dish !== 'ugn') { intoDish(foods); break }
        if (c.verb === 'vand' && !/^(ner|ned|ihop|i|samman|runt|om)\b/.test(said) && c.with.length === 0) {
          if (/ströbröd|panko|skorpmjöl/.test(said)) { add('panera', (foods.length ? foods : s.last).map((f) => pick('panera', f, new Set())).find(Boolean) ?? null); s.whole = 'schnitzel' }
          break
        }
        // Down into the yoghurt or the egg: a bowl beside, whatever stands on the stove.
        if (!inPan && c.into.some((f) => f[0] === 'yoghurt' || f[0] === 'agg')) { intoBowl([...c.into, ...foods], true); break }
        const downInto = /^(ner|ned|i)\b/.test(said)
        if (s.vessel === 'panna' && s.pan && (downInto || inPan)) { intoPan(foods); break }
        if (s.vessel === 'plat' || s.vessel === 'form') { if (foods.length > 1) intoDish(foods); break }
        if (s.vessel === 'panna' && !inBowl && !/ihop|samman/.test(said) && foods.length < 2) break
        if (downInto) intoBowl(c.into.length ? [...c.into, ...foods] : foods)
        else if (foods.length === 0 && c.with.length === 0) break
        else if (foods.length === 0 && s.vessel === 'skal' && s.bowl.length) intoBowl(c.with)
        else {
          // "… och blanda med citron": what was just cut goes along, and if that is not known nothing is shown.
          const main = foods.length ? foods : out.length ? s.last : []
          if (main.length) intoBowl([...main, ...c.with, ...(c.into.length && !/tills|till en/.test(said) ? c.into : [])], true)
        }
        break
      }
      case 'hall': {
        const into = true
        if (/^(av|bort|ut)\b/.test(said)) { add('hallAv', foods.map((f) => pick('hallAv', f, s.cut)).find(Boolean) ?? s.boiled); break }
        if (inDish && s.dish === 'full' && foods.length === 0) { const wet = s.bowl.find((l) => pick('hallForm', [l], s.cut)); if (wet) add('hallForm', wet); break }
        if ((s.vessel === 'form' || (inDish && s.dish)) && s.dish === 'full') { for (const f of foods) if (!['olja', 'citron', 'soja'].includes(f[0] ?? '')) add('hallForm', pick('hallForm', f, s.cut)); break }
        if (s.vessel === 'panna' && s.pan) intoPan(foods)
        else if (s.vessel === 'skal' && into) intoBowl(foods)
        break
      }
      case 'lagg': {
        const into = /^(tillsätt|tillsätta|ha|addera)$/.test(c.word) || /^(i|ner|ned|tillbaka)\b/.test(said)
        if (/^(på )?(ett |)lock(et)?\b/.test(said) || /\block(et)?\b/.test(said) && foods.length === 0) { add('lock', undefined); break }
        if (/^upp\b/.test(said)) { served(foods); break }
        if (/\b(toppen|ovanpå|tallrik\p{L}*|skålar|glas|åt sidan|undan|kyl|kylen|fat|ett fat)\b/u.test(said)) break
        if (air) { add('airfryer', each('airfryer', foods, s.cut, 1)); break }
        if (s.vessel === 'form' || s.vessel === 'plat') { if (s.dish !== 'ugn') intoDish(foods.length || !(inDish || onTray) || !out.length ? foods : s.last); break }
        if (s.vessel === 'panna' && !s.pan && inPan && /vatten|vattnet|buljong|täck/.test(lower)) { s.pan = s.sauce = true; break }
        if (s.vessel === 'panna' && s.pan && (into || inPan)) intoPan(foods)
        else if (s.vessel === 'skal' && into) intoBowl(foods)
        break
      }
      case 'stro': {
        const what = [...foods, ...c.with].map((f) => pick('stro', f, s.cut)).find(Boolean) ?? null
        if (s.dish === 'full' && s.vessel !== 'panna') add('stro', what)
        else if (what && out.some((o) => o.scene === 'servera')) add('stro', what)
        break
      }
      case 'pensla': {
        const what = [...c.with, ...foods].map((f) => pick('pensla', f, s.cut)).find(Boolean) ?? null
        if (s.dish === 'full' && s.vessel !== 'plat') add('pensla', what)
        break
      }
      case 'gradda':
        if (air) add('airfryer', each('airfryer', foods, s.cut, 1))
        else if (inOven || /^(grädda|gratinera|ugns|baka)/.test(c.word)) { if (s.dish) { add('iUgnen'); s.dish = 'ugn' } }
        break
      case 'forma':
        if (c.word === 'rulla' && /tortilla|wrap/.test(said)) break
        if (/boll|bull|järp/.test(said) && meaty) { add('forma', 'kottbulle'); s.whole = 'kottbulle' }
        else if (/biff|burgar|puck/.test(said) && meaty) { add('forma', 'farsbiff'); s.whole = 'farsbiff' }
        else if (/bröd|limp|frall|bull/.test(said) && !rows.some((r) => MEAT.test(r[0] ?? '')) && /jäs|deg/.test(lower)) add('forma', 'brod')
        break
      case 'panera':
        add('panera', foods.map((f) => pick('panera', f, new Set())).find(Boolean) ?? null)
        break
      case 'kavla': add('kavla'); break
      case 'knada': if (/deg/.test(said) || c.word === 'knåda') add('knada'); break
      case 'jas': add('jasa'); break
      case 'mixa':
        if (/soppa|sås|slät|stavmixer/.test(said) && s.vessel === 'panna' && s.pan) add('mixa')
        break
      case 'krydda': {
        const raw = foods.map((f) => pick('kryddaKott', f, s.cut)).find(Boolean)
        if (raw && !['farsbiff', 'kottbulle'].includes(raw)) add('kryddaKott', raw)
        else if (foods.length === 0 && s.pan && s.sauce && s.vessel === 'panna' && (c.word === 'smaka' || out.length > 0)) add('krydda')
        break
      }
      case 'servera': served([...foods, ...c.with, ...c.into]); break
      case 'varva': {
        const what = each('varva', all, s.cut, 4)
        if (what?.includes('+')) { add('varva', what); s.dish = 'full'; s.vessel = 'form' }
        break
      }
      case 'bre': add('bre', [...foods, ...c.with].map((f) => pick('bre', f, s.cut)).find(Boolean) ?? null); break
      case 'smalt':
        if (/^(upp )?ugn/.test(said) || /\d+ grader|frity/.test(said)) break
        add('fett', [...foods, ...c.with].map((f) => pick('fett', f, s.cut)).find(Boolean) ?? null)
        if (inPan) { if (!s.pan) s.sauce = false; s.pan = true }
        break
      case 'vila': if (/deg/.test(lower)) break; if (s.whole && /vila/.test(c.word) && !['kottbulle'].includes(s.whole)) add('vila', s.whole); break
      case 'red': add('redning'); break
      case 'knack': add('knacka'); break
      case 'annat':
        if (c.word === 'låt') { if (/koka|puttra|sjuda/.test(said) && s.pan && s.sauce) add('puttra'); break }
        if (c.word === 'dra' && /isär|gaffl/.test(said)) { add('draIsar', foods.map((f) => pick('draIsar', f, s.cut)).find(Boolean) ?? null); break }
        if (/^(sätt|ställ|ställa|sätta|kör|skjut)$/.test(c.word)) { if (inOven && s.dish && !/^på ugnen|^ugnen/.test(said)) { add('iUgnen'); s.dish = 'ugn' } break }
        if (/^marinera$/.test(c.word) && all.length > 1) intoBowl(all, true)
        break
    }
    if (foods.length) s.last = [...foods]
  }

  /** On the plate: what was fried whole and what it is eaten with, or the stew over its base. */
  function served(foods: readonly Food[]) {
    const base = foods.map((f) => pick('laggUpp', f, s.cut)).find(Boolean) ?? null
    if (s.whole) {
      const beside = each('servera', foods.filter((f) => !f.includes(s.whole!)), new Set(RAW), 2)
      if (beside) add('servera', `${s.whole}+${beside}`)
    } else if (s.pan && s.sauce && base && !s.dish) { add('laggUpp', base); add('hallOver') }
  }
  return out
}
