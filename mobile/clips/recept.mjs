/**
 * A recipe's clips from its small steps. Each names a scene and what it is about ({ scene: 'laggI', what: 'lok' });
 * what already lies in the pan, how fried it is and what colour the sauce has follow from the steps before it.
 */
import { mixRgb, rgb } from './bas.mjs'
import { koka } from './kastrull.mjs'
import { hackaLok } from './lok.mjs'
import { airfryer, bre, draIsar, forma, jasa, kavla, knacka, knada, kryddaKott, panera, pressa, rulla, servera, skala, vila } from './hander.mjs'
import { BYGGBAS, bygga, doppa, fyllKorv, limpa, mikro, sjudKorv, skalla, slowcooker, soppa, stekAgg, stuva, varmBrod } from './mer.mjs'
import { blobs, bryna, hallI, krydda, laggI, mix3, puttra, rorNer, shapeOf } from './panna.mjs'
import { RIVBART, riva } from './riva.mjs'
import { SKARBART, finhacka, skara } from './skara.mjs'
import { blanda, mosa } from './skal.mjs'
import { fett, hallAv, kokaAgg, lock, mixa, pannkaka, redning, stekVand } from './spis.mjs'
import { hallOver, laggUpp, laggUppBlandat } from './tallrik.mjs'
import { HEL, HELA, TOM, hallForm, iUgnen, laggForm, pensla, stro, ugnenPa, varva } from './ugn.mjs'
import { UTSEENDE } from './utseende.mjs'

/** `what` for whatever the dish is eaten with: the row under Till servering. */
export const SIDE = 'till-servering'
const tones = (hex) => { const base = rgb(hex); return { base, light: mixRgb(base, [255, 250, 240], 0.42), shade: mixRgb(base, [90, 30, 5], 0.38) } }

/** How a food looks when it lies on a plate or in a pot, from its name; null when it is not drawn yet. */
export function sideLook(name = '') {
  if (/tortilla/i.test(name)) return 'tortilla'
  if (/lasagne|gnocchi|tortellini|ravioli/i.test(name)) return null
  if (/nudl/i.test(name)) return 'nudlar'
  if (/spag|linguine|tagliatelle|fettuc|pappardelle|chitarra|capellini|bucatini/i.test(name)) return 'langpasta'
  if (/pasta|mezze|maniche|rigaton|penne|tortiglioni|makaron|macaron|sedani/i.test(name)) return 'korta-ror'
  if (/(^|[^a-z])ris($|[^a-z])|jasminris|basmati/i.test(name)) return 'ris'
  return /sötpotatis/i.test(name) ? 'sotpotatis' : /potatis/i.test(name) ? 'potatis' : null
}

const START = () => ({ inne: [], stekt: {}, klara: {}, kladd: null, sas: null, scene: null, form: null, gryta: null })
/** A whole piece fried by itself, as the pieces it lies as in a sauce. */
const I_SAS = { medaljong: 'flask', flaskkotlett: 'flask', kycklingfile: 'kyckling', biff: 'notkott' }
/** Something new in the pan: what was fried in it is done, and a pot with sauce is put aside. */
const nyPanna = (s, ids) => {
  if (s.sas) s.gryta = { inne: s.inne, stekt: s.stekt, sas: s.sas, scene: s.scene }
  else s.klara = { ...s.klara, ...s.stekt }
  Object.assign(s, { inne: ids, stekt: Object.fromEntries(ids.map((x) => [x, 1])), sas: null, kladd: null, blandat: null })
}
/** The kinds that lie as pieces in a pan. */
const BITAR = ['tarning', 'smula', 'strimla', 'svamp', 'bit', 'riven', 'blad']
/** What can be stirred together in a bowl. */
const SKAL = [...BITAR, 'klick', 'pulver', 'flytande', 'agg']
const look = (id) => UTSEENDE[id] ?? (HEL[id] && !HEL[id].gomd ? { form: HEL[id].sort ?? 'hel' } : undefined)
/** What is spread on bread: anything soft, and mince. */
const BREBART = [...Object.keys(UTSEENDE).filter((id) => UTSEENDE[id].form === 'klick'), 'kottfars']
const SAS = tones('#a4622e')
/** A scene that needs no more than what it is about. */
const ensam = (rule, make) => ({ ...rule, make: (_, id, colour) => make(id, colour) })
const iForm = (s, { clip, form }) => { s.form = form; return clip }
/** A dish to strew over, pour in or bake when no step before has filled one. */
const GRATANG = () => hallForm('gradde', laggForm(['potatis'], 'form').form).form
/** Every scene: what kinds of look it can show (valfri: nothing named will do too), and the clip it makes, which moves the pan on. */
const SCENES = {
  hacka: { form: BITAR, make: (_, id) => (id === 'lok' ? hackaLok() : finhacka(id, UTSEENDE[id], shapeOf, blobs, ['orter', 'mynta', 'spenat'].includes(id) ? 'blad' : 'bit')) },
  skar: { looks: SKARBART, make: (_, id) => skara(id) },
  riva: { looks: RIVBART, make: (_, id) => riva(id) },
  bryna: { form: BITAR, make: (s, id) => { const ids = id.split('+'); nyPanna(s, ids); return (s.scene = bryna(...ids)) } },
  // Several at once: what: 'lok+morot'. With a colour: into the pot that was put aside while something else was fried, or one no clip has shown yet.
  laggI: { form: BITAR, pan: true, make: (s, id, colour) => {
    if (colour && s.gryta) { s.klara = { ...s.klara, ...s.stekt }; Object.assign(s, s.gryta) }
    else if (colour && !s.sas) s.sas = tones(colour)
    const ids = id.split('+'), clip = laggI(ids, s.inne, s.stekt, s.scene, s.sas, 0.8, Object.fromEntries(ids.filter((x) => s.klara[x]).map((x) => [x, s.klara[x]]))); s.inne = [...s.inne, ...ids]
    s.stekt = { ...s.stekt, ...Object.fromEntries(ids.map((x) => [x, s.klara[x] ?? (s.sas ? 0 : 0.75)])) }; return (s.scene = clip)
  } },
  rorNer: { form: ['klick', 'pulver'], pan: true, make: (s, id, colour) => {
    if (!s.sas) { s.kladd = UTSEENDE[id]; return (s.scene = rorNer(id, s.inne, s.stekt, s.scene)) }
    const fore = s.sas ?? SAS, sas = colour ? tones(colour) : mix3(fore, UTSEENDE[id], 0.3), clip = rorNer(id, s.inne, s.stekt, s.scene, fore, sas); s.sas = sas; return (s.scene = clip)
  } },
  hallI: { form: ['flytande'], pan: true, make: (s, id, colour) => {
    const before = s.sas ?? s.kladd, sas = colour ? tones(colour) : before ? mix3(before, UTSEENDE[id], 0.5) : UTSEENDE[id]
    const clip = hallI(id, s.inne, s.stekt, s.kladd ?? sas, sas, s.scene, s.sas, !!s.kladd && !s.inne.length); s.sas = sas; return (s.scene = clip)
  } },
  puttra: { looks: null, pan: true, sauce: true, make: (s, _, colour) => { const fore = s.sas ?? SAS, to = colour ? tones(colour) : fore, clip = puttra(s.inne, s.stekt, fore, to, s.scene); s.sas = to; return (s.scene = clip) } },
  krydda: { looks: null, pan: true, sauce: true, make: (s) => (s.scene = krydda(s.inne, s.stekt, s.sas ?? SAS, s.scene)) },
  // The pasta turned down into the sauce, in the pan.
  vandNer: { form: ['ror', 'lang'], pan: true, sauce: true, make: (s, id, colour) => { if (colour) s.sas = tones(colour); const clip = laggI([id], s.inne, s.stekt, s.scene, s.sas ?? SAS, 0.2); s.blandat = id; return (s.scene = clip) } },
  koka: { form: ['ror', 'lang', 'korn', 'bit', 'strimla', 'blad'], make: (_, id) => koka(id) },
  laggUpp: { form: ['ror', 'lang', 'korn', 'bit'], make: (s, id) => { s.bas = id; return s.blandat ? laggUppBlandat(id, s.stekt, s.sas) : laggUpp(id) } },
  // The dish alone on the plate: eaten with bread, or with nothing.
  laggUppRatt: { form: ['smula'], pan: true, sauce: true, make: (s, topp) => hallOver(null, s.scene ? s.stekt : { notkott: 1 }, s.sas ?? SAS, topp) },
  hallOver: { form: ['smula'], pan: true, sauce: true, make: (s, topp) => (s.bas ? hallOver(s.bas, s.stekt, s.sas ?? SAS, topp) : null) },
  // --- in the bowl: 'kottfars+agg+strobrod'
  blanda: { form: SKAL, make: (_, id, colour) => blanda(id.split('+'), colour && tones(colour)) },
  vispa: { form: ['klick', 'pulver', 'flytande', 'agg'], make: (_, id, colour) => { const ids = id.split('+'); return blanda(ids, colour && tones(colour), { visp: true, luft: ids.length === 1 && ['gradde', 'aggvita'].includes(id) }) } },
  mosa: ensam({ looks: ['potatis', 'sotpotatis', 'rotfrukter'] }, mosa),
  knacka: ensam({ looks: null }, () => knacka()),
  pressa: ensam({ looks: ['citron', 'lime', 'apelsin'] }, pressa),
  // --- by hand on the table
  skala: ensam({ looks: ['potatis', 'morot', 'sotpotatis', 'gurka', 'zucchini', 'apple', 'selleri', 'palsternacka', 'rodbetor', 'rotfrukter', 'aubergine'] }, skala),
  forma: ensam({ looks: ['kottbulle', 'farsbiff', 'brod'] }, forma),
  panera: ensam({ form: ['hel'] }, panera),
  kryddaKott: ensam({ form: ['hel'] }, kryddaKott),
  draIsar: ensam({ looks: ['flask', 'notkott', 'kyckling'] }, draIsar),
  rulla: { form: BITAR, make: (_, id) => rulla(id.split('+')) },
  bre: ensam({ looks: BREBART }, bre),
  knada: ensam({ looks: null }, () => knada()),
  jasa: ensam({ looks: null }, () => jasa()),
  kavla: ensam({ looks: null }, () => kavla()),
  // Left to rest or to cool; what: a whole piece, or nothing for a loaf.
  vila: ensam({ form: ['hel'], valfri: true }, vila),
  // --- the oven and the air fryer
  ugnenPa: ensam({ looks: null }, () => ugnenPa()),
  laggForm: { form: [...BITAR, 'hel', 'limpa'], make: (s, id) => iForm(s, laggForm(id.split('+'), 'form', s.form?.slag === 'form' && !s.form.stekt ? s.form : null)) },
  laggPlat: { form: [...BITAR, 'hel', 'limpa'], make: (s, id) => iForm(s, laggForm(id.split('+'), 'plat', id !== 'sotpotatis-nedat' && s.form?.slag === 'plat' && !s.form.stekt ? s.form : null)) },
  hallForm: { form: ['flytande', 'klick'], make: (s, id, colour) => iForm(s, hallForm(id, s.form ?? (id === 'smet' ? TOM('form') : null) ?? laggForm(['potatis'], 'form').form, colour && tones(colour))) },
  // Over the dish, or over the plate when nothing is in a dish.
  stro: { form: [...BITAR, 'pulver'], make: (s, id) => (s.form && !s.tallrik ? iForm(s, stro(id, s.form)) : s.tallrik ? servera(s.tallrik, id) : hallOver(null, s.scene ? s.stekt : { notkott: 1 }, s.sas ?? SAS, id)) },
  pensla: { form: ['klick', 'flytande', 'agg'], make: (s, id, colour) => iForm(s, pensla(colour ? tones(colour) : UTSEENDE[id], s.form ?? laggForm(['kycklingfile'], 'form').form)) },
  // Layer on layer: 'potatis+lok+laxbit', 'kottfars+lasagneplattor'.
  varva: { form: SKAL, make: (s, id) => iForm(s, varva(id.split('+'))) },
  iUgnen: { looks: null, make: (s) => { const till = s.form ?? stro('ost', GRATANG()).form; for (const l of till.lager) s.klara[l.id] = 1; return iForm(s, iUgnen(till)) } },
  airfryer: ensam({ form: [...BITAR, 'hel'] }, airfryer),
  // --- the stove
  stekVand: { form: ['hel', 'brod'], make: (s, id) => { nyPanna(s, []); if (I_SAS[id]) s.klara[I_SAS[id]] = 1; return (s.scene = stekVand(id)) } },
  stekAgg: ensam({ looks: null }, () => stekAgg()),
  // The pan is ready for something after this, also with nothing else in it: currypasta fried in oil.
  fett: { looks: ['smor', 'olja'], make: (s, id) => { s.redo = true; return fett(id) } },
  pannkaka: ensam({ looks: null }, () => pannkaka()),
  redning: { looks: null, make: (s, _, colour) => { nyPanna(s, []); s.sas = tones(colour ?? '#f3e6c4'); return (s.scene = redning(colour && tones(colour))) } },
  lock: { form: BITAR, valfri: true, make: (s, id, colour) => lock(colour ? tones(colour) : s.sas, id?.split('+')[0] ?? s.inne[0]) },
  mixa: { form: BITAR, valfri: true, make: (s, id, colour) => { const clip = mixa(colour ? tones(colour) : s.sas, id?.split('+')[0]); if (s.scene) Object.assign(s, { inne: [], stekt: {}, ...(colour ? { sas: tones(colour) } : {}) }); return clip } },
  kokaAgg: ensam({ looks: null }, () => kokaAgg()),
  hallAv: { form: ['ror', 'lang', 'korn', 'bit'], make: (_, id) => hallAv(id) },
  // Everything on the plate, a part each: 'biff+potatis+sallad'.
  servera: { form: [...SKAL, 'hel', 'ror', 'lang', 'korn', 'limpa', 'brod', 'lagad'], make: (s, id) => { s.tallrik = id.split('+').slice(0, 3); return servera(s.tallrik) } },
  // --- what only some dishes need
  slowcooker: { form: [...BITAR, 'hel'], make: (_, id) => slowcooker(id.split('+')) },
  sjudKorv: ensam({ looks: null }, () => sjudKorv()),
  varmBrod: ensam({ looks: null }, () => varmBrod()),
  // The bread first: 'hamburgerbrod+hamburgare+ost+lok'.
  bygga: { form: [...BITAR, 'klick', 'hel', 'brod', 'limpa', 'lagad'], make: (_, id) => { const ids = id.split('+'); return bygga(BYGGBAS.includes(ids[0]) ? ids : ['brodskiva', ...ids]) } },
  // Without what it is about: what lies in the pan.
  soppa: { form: [...BITAR, 'lang', 'agg'], valfri: true, make: (s, id, colour) => soppa(id?.split('+') ?? s.inne, colour ? tones(colour) : s.sas) },
  doppa: ensam({ looks: null }, (_, colour) => doppa(colour && tones(colour))),
  mikro: ensam({ looks: null }, () => mikro()),
  skalla: ensam({ looks: null }, () => skalla()),
  limpa: ensam({ looks: null }, () => limpa()),
  stuva: { form: [...BITAR, 'ror'], make: (_, id, colour) => stuva(id.split('+'), colour && tones(colour)) },
  // The loaf on the baking tray has its cuts from then on.
  snitta: { looks: ['korv', 'baguette'], make: (s, id) => { if (s.form) s.form = { ...s.form, lager: s.form.lager.map((l) => (l.id === 'baguettedeg' ? { ...l, id: 'baguette' } : l)) }; return skara(id, true) } },
  fyllKorv: { looks: null, make: (s) => iForm(s, fyllKorv(s.form?.lager.some((l) => l.id === 'falukorv') ? s.form : laggForm(['falukorv'], 'form').form)) },
}
export const SCENER = Object.keys(SCENES)
/** The scenes that show several things together ('lok+morot'); the others take one at a time. */
const FLERA = ['bryna', 'laggI', 'blanda', 'vispa', 'rulla', 'laggForm', 'laggPlat', 'varva', 'lock', 'mixa', 'servera', 'slowcooker', 'bygga', 'soppa', 'stuva']
/** The looks a scene can show; null when it is about nothing in particular. */
export function looksFor(name) {
  const scene = SCENES[name]
  if (!scene || (!scene.looks && !scene.form)) return null
  // Minced already.
  if (name === 'hacka') return Object.keys(UTSEENDE).filter((id) => scene.form.includes(look(id).form) && id !== 'kottfars')
  return scene.looks ?? [...Object.keys(UTSEENDE), ...HELA].filter((id) => scene.form.includes(look(id).form))
}
/** Whether it can be left out what the scene is about. */
export const needsNoFood = (name) => looksFor(name) === null || SCENES[name].valfri === true || ['hallOver', 'laggUppRatt'].includes(name)

/** `what` with the dish's base in place of till-servering; left out of a plate with more on it when it is not drawn. */
function withSide(what, side) {
  if (!what?.includes(SIDE)) return what
  return what.split('+').map((w) => (w === SIDE ? side : w)).filter(Boolean).join('+') || null
}
/** One clip per small step, null where there is none (or it shows something not drawn yet). */
export function buildClips(specs, side) {
  const s = START()
  const one = (spec) => {
    if (!spec) return null
    const scene = SCENES[spec.scene], id = withSide(spec.what, side)
    // A clip chosen for one step only stands on its own, so what lies in the pan before it is no condition here.
    if (!scene || (spec.what && !id) || problem({ ...spec, what: id }, s, false)) return null
    return scene.make(s, id, spec.colour)
  }
  return specs.map((spec) => (Array.isArray(spec) ? chain(spec.map(one).filter(Boolean)) : one(spec)))
}
/** How long the finished food is seen before the next clip of the same step. */
const PAUS = 0.7
/** Several clips as one, each in its own cut of the picture. */
function chain(clips) {
  if (clips.length < 2) return clips[0] ?? null
  const starts = [], langd = clips.reduce((at, c, i) => { starts.push(at); return at + c.langd + (i < clips.length - 1 ? PAUS : 0) }, 0)
  return { langd, ruta: [0, 0, 1], draw(ctx, t, w) {
    const i = starts.findLastIndex((at) => t >= at), clip = clips[Math.max(0, i)], [left, top, side] = clip.ruta, k = w / side
    ctx.save(); ctx.translate(-left * k, -top * k); clip.draw(ctx, Math.min(t - starts[Math.max(0, i)], clip.langd), k, (k * 16) / 9); ctx.restore()
  } }
}
/** Why a step's clip cannot be drawn after the ones before it, in words; null when it can. */
function problem(spec, s, inOrder = true) {
  const scene = SCENES[spec.scene]
  if (!scene) return `okänd scen "${spec.scene}"`
  if (spec.what?.includes('+') && !FLERA.includes(spec.scene)) return `${spec.scene}: tar en sak i taget, inte "${spec.what}"`
  const looks = (spec.what ?? '').split('+').map(look)
  if (scene.looks !== null && !scene.valfri && !['hallOver', 'laggUppRatt'].includes(spec.scene) && !spec.what) return `${spec.scene}: what saknas`
  if (spec.what && !scene.looks?.includes(spec.what) && looks.some((l) => !l)) return `${spec.scene}: "${spec.what}" har inget utseende`
  if (scene.looks && !scene.looks.includes(spec.what)) return `${spec.scene}: kan inte visa "${spec.what}"`
  if (scene.form && looks.some((l) => l && !scene.form.includes(l.form))) return `${spec.scene}: "${spec.what}" är ${looks.map((l) => l?.form).join('/')}, scenen visar ${scene.form.join('/')}`
  if (inOrder && scene.pan && !s.scene && !s.redo && !(spec.scene === 'laggI' && spec.colour)) return `${spec.scene}: inget ligger i pannan än`
  if (inOrder && scene.sauce && !s.sas && !spec.colour) return `${spec.scene}: ingen sås i pannan än`
  return null
}
/** For validate: what is wrong with a clip chosen for an ordinary step, which stands on its own. */
export const clipProblem = (spec, side = 'potatis') => problem({ ...spec, what: withSide(spec.what, side) }, START(), false)
/** For validate: every problem in a recipe's clips, with the step it is in (from 1); `side` stands for what it is eaten with. */
export function clipProblems(specs, side = 'korta-ror') {
  const s = START(), out = []
  specs.forEach((spec, i) => {
    if (!spec || Array.isArray(spec)) return
    const real = { ...spec, what: withSide(spec.what, side) }, why = problem(real, s)
    if (why) out.push(`små steg ${i + 1}: ${why}`)
    else SCENES[spec.scene].make(s, real.what, spec.colour)
  })
  return out
}
