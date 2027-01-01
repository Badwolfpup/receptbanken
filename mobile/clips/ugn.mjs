/**
 * Everything to do with the oven: turning it on, laying things in a dish or on a tray, layers, what is strewn,
 * poured or brushed over, and the time in there. A form remembers what lies in it from one scene to the next.
 */
import { COL, H, P, W, camera, clamp, css, flesh, ground, lerp, limb, mixRgb, path, poly, px, random, range, rgb, size, sleeve, smooth, span } from './bas.mjs'
import { blobs, colour, inut, mix3, shapeOf } from './panna.mjs'
import { at, bowl, fist, jug, soft, stream, wobble } from './redskap.mjs'
import { table } from './tallrik.mjs'
import { UTSEENDE } from './utseende.mjs'

const CAMERA = { az: 0, el: 52, zoom: 0.172, target: [0, 0, 0.2], middle: 0.6 }, RUTA = [-0.083, 0.29, 1.167]
/** A gratin dish is deep, a tray wide and flat. X, Y half its size, Z its rim. */
export const KARL = { form: { X: 2.1, Y: 1.5, Z: 0.75, c: 0.45 }, plat: { X: 2.55, Y: 1.85, Z: 0.2, c: 0.2 } }
export const corner = ({ X, Y, c }, z, m = 0) => {
  const x = X - m, y = Y - m, r = Math.max(0.05, c - m * 0.6), out = []
  for (const [cx, cy, a0] of [[x - r, r - y, -90], [x - r, y - r, 0], [r - x, y - r, 90], [r - x, r - y, 180]]) for (let i = 0; i <= 6; i++) { const a = ((a0 + i * 15) * Math.PI) / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]) }
  return out
}
const DISH = { ute: rgb('#b8412c'), ljus: rgb('#d9654a'), inne: rgb('#f6ecd6'), innes: rgb('#d8c9a8') }
/** The dish or the tray; `off` moves it (into the oven), returns the clip path of its inside at height z. */
export function karl(ctx, slag, off = [0, 0, 0], { shadow = true } = {}) {
  const f = KARL[slag], to = (q) => q.map(([x, y, z]) => P([x + off[0], y + off[1], z + off[2]])), k = P(off)[3]
  if (shadow) { path(ctx, to(corner(f, 0)).map(([x, y]) => [x + 0.2 * k, y + 0.17 * k])); ctx.fillStyle = 'rgba(80,46,14,0.4)'; ctx.fill() }
  const metal = slag === 'plat'
  if (!metal) for (const m of [-1, 1]) { const q = [[f.X - 0.1, 0.55], [f.X + 0.42, 0.5], [f.X + 0.42, -0.5], [f.X - 0.1, -0.55]].map(([x, y]) => P([x * m + off[0], y + off[1], f.Z - 0.12 + off[2]])); limb(ctx, q, [0.13, 0.13, 0.13, 0.13], css(mixRgb(DISH.ute, [60, 10, 0], 0.3)), 1.2 * px()); limb(ctx, q, [0.1, 0.1, 0.1, 0.1], css(DISH.ljus), 0, -0.01 * k, -0.02 * k) }
  for (let i = 0; i <= 10; i++) { path(ctx, to(corner(f, (f.Z * i) / 10, 0.22 * (1 - i / 10)))); ctx.fillStyle = metal ? css(mixRgb([44, 48, 48], [92, 98, 98], i / 10)) : css(mixRgb(mixRgb(DISH.ute, [50, 8, 0], 0.35), DISH.ute, i / 10)); ctx.fill() }
  path(ctx, to(corner(f, f.Z))); ctx.fillStyle = metal ? '#a3adac' : css(DISH.ljus); ctx.fill()
  ctx.save(); path(ctx, to(corner(f, f.Z, 0.13))); ctx.clip()
  for (let i = 0; i <= 8; i++) { path(ctx, to(corner(f, lerp(f.Z, 0.08, i / 8), lerp(0.13, 0.28, i / 8)))); ctx.fillStyle = metal ? css(mixRgb([60, 66, 66], [78, 85, 84], i / 8)) : css(mixRgb(DISH.innes, DISH.inne, i / 8)); ctx.fill() }
  if (metal) { path(ctx, to(corner(f, 0.09, 0.42))); ctx.fillStyle = '#f1e8d4'; ctx.fill() } // baking paper
  ctx.restore()
}
const inside = (ctx, slag, off) => { const f = KARL[slag]; path(ctx, corner(f, f.Z, 0.13).map(([x, y, z]) => P([x + off[0], y + off[1], z + off[2]]))) }

/** The large pieces: half length, half width and height, an outline with its corners, and how they are laid. */
export const HEL = {
  kycklingfile: { ...UTSEENDE.kyckling, l: 0.78, b: 0.44, n: 4, form: [[-1, -0.1], [-0.6, -0.75], [0.1, -1], [0.75, -0.8], [1, -0.1], [0.8, 0.7], [0.1, 0.95], [-0.6, 0.6]] },
  klubba: { ...UTSEENDE.kyckling, l: 0.8, b: 0.42, n: 6, ben: true, form: [[-0.35, -0.35], [0.1, -0.9], [0.7, -0.95], [1, -0.3], [1, 0.35], [0.65, 0.95], [0.05, 0.85], [-0.35, 0.35]], stekt: { base: rgb('#c9782f'), light: rgb('#f0b169'), shade: rgb('#85471a') } },
  laxfile: { ...UTSEENDE.laxbit, l: 0.74, b: 0.4, n: 4, rand: true, form: [[-1, -0.7], [-0.2, -0.95], [0.9, -0.85], [1, 0], [0.9, 0.85], [-0.2, 0.95], [-1, 0.7]] },
  fiskfile: { ...UTSEENDE.fisk, l: 0.78, b: 0.4, n: 4, form: [[-1, -0.4], [-0.3, -0.95], [0.8, -0.8], [1, 0], [0.8, 0.8], [-0.3, 0.9], [-1, 0.4]] },
  biff: { ...UTSEENDE.notkott, l: 0.62, b: 0.54, n: 4, form: [[-1, 0], [-0.7, -0.8], [0, -1], [0.75, -0.75], [1, 0], [0.7, 0.8], [0, 1], [-0.75, 0.75]] },
  flaskkotlett: { ...UTSEENDE.flask, l: 0.7, b: 0.52, n: 4, form: [[-1, -0.3], [-0.6, -0.95], [0.3, -0.9], [1, -0.4], [0.9, 0.5], [0.2, 0.75], [-0.5, 1], [-1, 0.5]] },
  farsbiff: { ...UTSEENDE.kottfars, l: 0.52, b: 0.5, n: 6, form: [[-1, 0], [-0.7, -0.72], [0, -1], [0.7, -0.72], [1, 0], [0.7, 0.72], [0, 1], [-0.7, 0.72]] },
  kottbulle: { ...UTSEENDE.kottfars, l: 0.31, b: 0.31, n: 15, rund: true, form: [[-1, 0], [-0.7, -0.72], [0, -1], [0.7, -0.72], [1, 0], [0.7, 0.72], [0, 1], [-0.7, 0.72]] },
  schnitzel: { ...UTSEENDE.strobrod, l: 0.82, b: 0.55, n: 4, form: [[-1, -0.2], [-0.6, -0.9], [0.2, -0.85], [0.9, -0.7], [1, 0.2], [0.6, 0.85], [-0.2, 0.95], [-0.85, 0.7]], stekt: { base: rgb('#c98431'), light: rgb('#f0bd70'), shade: rgb('#84501a') } },
  brod: { l: 0.6, b: 0.5, n: 6, form: [[-1, 0], [-0.75, -0.7], [0, -1], [0.75, -0.7], [1, 0], [0.75, 0.7], [0, 1], [-0.75, 0.7]], base: rgb('#f0dfb8'), light: rgb('#fdf4dc'), shade: rgb('#c4aa74'), stekt: { base: rgb('#cf8f45'), light: rgb('#f1c384'), shade: rgb('#8c5721') } },
}
/** A fried egg: the white with its crisp edge, the yolk on top. stekt: how far it has set. */
export function stektAgg(ctx, [x, y, z], rot, stekt, { m = 1 } = {}) {
  const k = P([x, y, z])[3], vit = UTSEENDE.aggvita, gul = UTSEENDE.agg, kant = wobble(21, 28, 0.13), lay = (q, dz) => kant.map(([a, r]) => P([x + 0.56 * m * q * r * Math.cos(a + rot), y + 0.52 * m * q * r * Math.sin(a + rot), z + dz]))
  soft(ctx, lay(1.03, 0)); ctx.fillStyle = css(mixRgb(vit.shade, [196, 138, 62], stekt * 0.8)); ctx.globalAlpha = lerp(0.55, 1, stekt); ctx.fill()
  soft(ctx, lay(0.95, 0.03)); ctx.fillStyle = css(mixRgb([238, 236, 214], [255, 253, 245], stekt)); ctx.globalAlpha = lerp(0.6, 1, stekt); ctx.fill(); ctx.globalAlpha = 1
  const p = P([x + 0.03, y, z + 0.12]); blobs(ctx, [{ x: p[0], y: p[1], k, r: 0.225 * m ** 0.7, shape: RUND, rot: 0, col: gul }]); ctx.beginPath(); ctx.ellipse(p[0] - 0.08 * k, p[1] - 0.09 * k, 0.05 * k, 0.03 * k, -0.4, 0, 7); ctx.fillStyle = 'rgba(255,255,240,0.85)'; ctx.fill()
}
/** A long thing with slits across it: the whole sausage, the baguette. */
function skarad(ctx, u, [x, y, z], stekt, { m = 1, fyllt = false }) {
  const k = P([x, y, z])[3], c = mix3(u, u.stekt, stekt), R = u.b * m, q = range(-1, 1, 10).map((v) => P([x + v * (u.l * m - R * 0.6), y + u.boj * Math.sin(v * 2.4), z + R * 0.72])), r = q.map((_, i) => R * (i === 0 || i === 10 ? u.spets : i === 1 || i === 9 ? (1 + u.spets) / 2 : 1))
  limb(ctx, q, r, css(c.shade), 1.2 * px()); limb(ctx, q, r.map((v) => v * 0.87), css(c.base), 0, 0, -0.045 * k); limb(ctx, q, r.map((v) => v * 0.25), css(c.light), 0, 0, -R * 0.52 * k)
  for (let i = 0; i < u.snitt; i++) { const v = -1 + (2 * (i + 0.75)) / (u.snitt + 0.5), a = u.sned, X = x + v * u.l * m * 0.9, pt = (s) => P([X + a * s, y + s * R * 0.95 + u.boj * Math.sin(v * 2.4), z + R * (0.72 + 0.86 * Math.sqrt(Math.max(0, 1 - s * s)))]), arc = range(-0.95, 0.75, 8).map(pt)
    if (fyllt) { const l = UTSEENDE.lok, s = UTSEENDE.senap; limb(ctx, arc, arc.map(() => 0.085), css(l.shade)); limb(ctx, arc, arc.map(() => 0.07), css(mix3(l, l.stekt ?? l, stekt).base), 0, 0, -0.03 * k); limb(ctx, arc.slice(2, 7), arc.slice(2, 7).map(() => 0.045), css(s.base), 0, 0.05 * k, -0.02 * k) }
    else { limb(ctx, arc, arc.map((_, j) => 0.05 * Math.sin(((j + 0.6) / 9.2) * Math.PI)), css(u.inne ?? c.shade)); limb(ctx, arc, arc.map((_, j) => 0.02 * Math.sin(((j + 0.6) / 9.2) * Math.PI)), css(c.shade), 0, 0.02 * k) } }
  if (fyllt) { const s = UTSEENDE.senap, w = range(-0.92, 0.92, 40).map((v) => P([x + v * u.l * m * 0.9, y + 0.1 * Math.sin(v * 20) - 0.1, z + R * 1.55])); limb(ctx, w, w.map(() => 0.035), css(s.base)) }
}
const RUTIG = [[-1, -0.9], [-0.5, -1], [0.5, -1], [1, -0.9], [1.02, 0], [1.05, 0.65], [0.7, 0.98], [-0.7, 0.98], [-1.05, 0.65], [-1.02, 0]], CIRKEL = wobble(3, 24, 0.015).map(([a, q]) => [Math.cos(a) * q, Math.sin(a) * q]), FARG = (a, b, c) => ({ base: rgb(a), light: rgb(b), shade: rgb(c) }), BRODF = FARG('#f7e6c0', '#fff8e4', '#c99a56')
const KORVF = { form: [], l: 1.62, b: 0.42, n: 1, boj: 0.1, spets: 0.72, snitt: 8, sned: 0.05, ...FARG('#c4583f', '#ec9a7a', '#7f2d20'), stekt: FARG('#a8432a', '#e08a5e', '#662012'), inne: rgb('#f3b9a9') }
/** `sort`: what is not to be fried, breaded or seasoned like a piece of meat — bread, whole loaves, things ready to eat. */
Object.assign(HEL, {
  medaljong: { ...UTSEENDE.flask, l: 0.44, b: 0.42, n: 6, form: CIRKEL },
  karre: { ...UTSEENDE.flask, l: 1.05, b: 0.68, n: 1, form: [[-1, -0.2], [-0.75, -0.8], [0, -1], [0.7, -0.85], [1, -0.2], [0.9, 0.6], [0.3, 0.95], [-0.5, 0.9], [-0.95, 0.4]] },
  hamburgare: { ...UTSEENDE.kottfars, l: 1.02, b: 1.0, n: 1, form: HEL.farsbiff.form },
  blodpudding: { l: 0.56, b: 0.5, n: 6, form: RUTIG, ...FARG('#5e2a24', '#8f5349', '#33120f'), stekt: FARG('#43190f', '#7d4230', '#240a05') },
  'sotpotatis-halva': { l: 0.78, b: 0.4, n: 6, form: HEL.laxfile.form.map(([x, y]) => [x * (Math.abs(y) < 0.2 ? 1 : 0.9), y]), ...FARG('#ee8d42', '#fbbf8a', '#a3532f'), stekt: FARG('#d0702a', '#f3a45e', '#74351a') },
  'sotpotatis-nedat': { l: 0.78, b: 0.4, n: 6, form: HEL.laxfile.form.map(([x, y]) => [x * (Math.abs(y) < 0.2 ? 1 : 0.9), y]), ...FARG('#b0603e', '#dd9570', '#703319'), stekt: FARG('#8f4527', '#c67a50', '#54230f') },
  brodskiva: { l: 0.58, b: 0.5, n: 4, form: RUTIG, ...BRODF, stekt: FARG('#d9983f', '#f7cd84', '#94601f') },
  farsmacka: { l: 0.58, b: 0.5, n: 4, form: RUTIG, ...BRODF, stekt: UTSEENDE.kottfars.stekt },
  tortilla: { sort: 'brod', l: 1.5, b: 1.46, n: 1, form: CIRKEL, ...FARG('#f4e2b6', '#fff5d8', '#c9ab6e'), stekt: FARG('#eccf92', '#fcebc0', '#a8773a') },
  hamburgerbrod: { sort: 'brod', l: 0.72, b: 0.7, n: 2, form: CIRKEL, ...FARG('#f7e6c0', '#fff8e4', '#b87a3a'), stekt: FARG('#dca054', '#f8d293', '#94601f') },
  korvbrod: { sort: 'brod', l: 0.85, b: 0.36, n: 2, form: [[-1, 0], [-0.9, -0.8], [0, -1], [0.9, -0.8], [1, 0], [0.9, 0.8], [0, 1], [-0.9, 0.8]], ...FARG('#dfa658', '#f8d79c', '#a56c2c') },
  falukorv: { sort: 'limpa', ...KORVF, rita: (ctx, o, _r, s, v) => skarad(ctx, KORVF, o, s, v) },
  falukorvfylld: { sort: 'limpa', gomd: true, ...KORVF, rita: (ctx, o, _r, s, v) => skarad(ctx, KORVF, o, s, { ...v, fyllt: true }) },
  stektagg: { sort: 'lagad', l: 0.56, b: 0.5, n: 3, form: [], rita: (ctx, o, r, _s, v) => stektAgg(ctx, o, r, 1, v) },
})
HEL.baguette = { sort: 'limpa', l: 2.05, b: 0.4, n: 1, form: [], boj: 0, spets: 0.45, snitt: 5, sned: 0.28, ...FARG('#f3e2ba', '#fff6de', '#c6ab75'), stekt: FARG('#cf8a3c', '#f3c078', '#875018'), inne: rgb('#fbf0d2'), rita: (ctx, o, _r, s, v) => skarad(ctx, HEL.baguette, o, s, v) }
HEL.baguettedeg = { ...HEL.baguette, snitt: 0, rita: (ctx, o, _r, s, v) => skarad(ctx, HEL.baguettedeg, o, s, v) }
const RUND = wobble(3, 24, 0.012)
export const HELA = Object.keys(HEL).filter((id) => !HEL[id].gomd)
/** A whole piece at a place in the world: a body with a thickness, lit from the upper left. */
export function hel(ctx, id, [x, y, z], rot, stekt, { m = 1, smet = null, tjock = 0.16, vik = 1 } = {}) {
  if (HEL[id].rita) return HEL[id].rita(ctx, [x, y, z], rot, stekt, { m })
  const u = HEL[id], col0 = u.stekt ? (u.mellan && stekt < 0.5 ? mix3(u, u.mellan, stekt * 2) : mix3(u.mellan ?? u, u.stekt, u.mellan ? stekt * 2 - 1 : stekt)) : u, col = smet ? mix3(col0, smet, smet.on ?? 0.6) : col0
  const c = Math.cos(rot), s = Math.sin(rot), k = P([x, y, z])[3], pt = (a, b, h) => P([x + (a * u.l * c - b * u.b * s * vik) * m, y + (a * u.l * s + b * u.b * c * vik) * m, z + h])
  if (u.ben) { const a = pt(-0.3, 0, 0.12), b = pt(-1.05, 0, 0.12); limb(ctx, [a, b], [0.1, 0.085], '#b9a887', 1.2 * px()); limb(ctx, [a, b], [0.09, 0.075], '#f6ecd6'); for (const d of [-0.18, 0.18]) { const q = pt(-1.12, d, 0.12); ctx.beginPath(); ctx.arc(q[0], q[1], 0.085 * k, 0, 7); ctx.fillStyle = '#f6ecd6'; ctx.fill() } }
  if (u.rund) { const p = P([x, y, z + u.l * 0.72 * m]); blobs(ctx, [{ x: p[0], y: p[1], k, r: u.l * m, shape: RUND, rot, col }]); if (stekt > 0.35) { const q = random(Math.round(x * 90 + y * 50)); ctx.globalAlpha = Math.min(1, (stekt - 0.35) * 1.5) * 0.55; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(p[0] + (q() - 0.5) * u.l * 1.2 * k, p[1] + (q() - 0.5) * u.l * k, 0.075 * k, 0.05 * k, q() * 3, 0, 7); ctx.fillStyle = css(col.shade); ctx.fill() } ctx.globalAlpha = 1 } return }
  for (let i = 0; i <= 4; i++) { soft(ctx, u.form.map(([a, b]) => pt(a, b, (tjock * i) / 4))); ctx.fillStyle = css(mixRgb(col.shade, col.base, i / 7)); ctx.fill() }
  soft(ctx, u.form.map(([a, b]) => pt(a * 0.93, b * 0.92, tjock + 0.03))); ctx.fillStyle = css(col.base); ctx.fill()
  soft(ctx, u.form.map(([a, b]) => { const q = pt(a * 0.5, b * 0.42, tjock + 0.06); return [q[0] - 0.09 * k * m, q[1] - 0.07 * k * m] })); ctx.fillStyle = css(col.light); ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1
  if (u.rand) for (const a of [-0.6, -0.25, 0.1, 0.45, 0.78]) { path(ctx, [-0.75, -0.3, 0.1, 0.5, 0.78].map((b) => pt(a - 0.12 * Math.cos(b * 1.6), b, tjock + 0.05)), false); ctx.strokeStyle = css(col.light); ctx.lineWidth = 0.04 * k; ctx.lineCap = 'round'; ctx.stroke() }
  if (stekt > 0.35 && !u.rand) { const r = random(id.length * 7 + Math.round(x * 9)); ctx.globalAlpha = Math.min(1, (stekt - 0.35) * 1.4) * 0.5; for (let i = 0; i < 7; i++) { const q = pt((r() - 0.5) * 1.5, (r() - 0.5) * 1.4, tjock + 0.05), w = 0.05 + r() * 0.09; ctx.beginPath(); ctx.ellipse(q[0], q[1], w * k * 1.4, w * k * 0.8, r() * 3, 0, 7); ctx.fillStyle = css(col.shade); ctx.fill() } ctx.globalAlpha = 1 }
}
/** Where n large pieces lie, in rows, turned a little each. */
function rader(id, slag) {
  const { X, Y } = KARL[slag], u = HEL[id], rnd = random(19), plat = slag === 'plat'
  if (u.n === 1) return [{ x: 0, y: 0, rot: 0 }]
  if (u.ben) return Array.from({ length: plat ? 8 : 4 }, (_, i) => ({ x: ((i % 4) - 1.5) * (plat ? 1.12 : 0.92), y: plat ? (i < 4 ? 0.78 : -0.82) - 0.1 : -0.12, rot: Math.PI / 2 + (rnd() - 0.5) * 0.3 }))
  const n = plat && u.n < 8 ? u.n + 2 : u.n, cols = u.l > 0.55 ? (n > 4 ? 3 : 2) : u.l > 0.4 ? 3 : 5, rows = Math.ceil(n / cols)
  return Array.from({ length: n }, (_, i) => ({ x: (((i % cols) + 0.5) / cols - 0.5) * 2 * (X - 0.35), y: (0.5 - (Math.floor(i / cols) + 0.5) / rows) * 2 * (Y - 0.3), rot: (rnd() - 0.5) * 0.35 }))
}
/** Small pieces spread over the bottom. */
function spritt(id, slag, share, seed) {
  const { X, Y } = KARL[slag], u = UTSEENDE[id], rnd = random(seed), bx = X - 0.42, by = Y - 0.42, r0 = (u.storlek[0] + u.storlek[1]) / 2
  const n = Math.round(clamp((bx * by * 4 * share * (slag === 'plat' ? 0.62 : 0.95)) / (3.4 * r0 * r0), 8, 260)), cols = Math.ceil(Math.sqrt((n * bx) / by)), rows = Math.ceil(n / cols)
  return Array.from({ length: n }, (_, i) => ({ id, x: (((i % cols) + 0.5 + (rnd() - 0.5) * 0.9) / cols - 0.5) * 2 * bx, y: ((Math.floor(i / cols) + 0.5 + (rnd() - 0.5) * 0.9) / rows - 0.5) * 2 * by, h: rnd(), r: lerp(...u.storlek, rnd()), n: Math.floor(rnd() * 50), rot: rnd() * 7, fart: rnd(), i: rnd() }))
}

/** How it looks when roasted, where that is not how it looks boiled. */
export const ugnsfarg = (u) => (u === UTSEENDE.potatis ? { ...u, stekt: { base: rgb('#d8943c'), light: rgb('#f8cf80'), shade: rgb('#96591c') } } : u)

/** What a dish holds, as drawn: { slag, lager: [{ id }…], sas, ost, stekt }. */
const TOM = (slag) => ({ slag, lager: [], sas: null, topp: null, stekt: 0, glans: null })
export function innehall(ctx, f, off, { t = 9, nytt = null } = {}) {
  const { Z } = KARL[f.slag], k = P(off)[3], z0 = 0.1
  ctx.save(); if (f.slag === 'form') { inside(ctx, f.slag, off); ctx.clip() }
  const O = (x, y, z) => P([x + off[0], y + off[1], z + off[2]])
  const sas = () => { // sauce, up to its level; what is thick lies over the rest
    const g = f.sas.r ?? 1, lvl = f.sas.over ? 0.56 : lerp(0.12, 0.42, g), c0 = KARL[f.slag], browned = mix3(f.sas.colour, UTSEENDE.ost.stekt, (f.stekt ?? 0) * 0.45)
    const edge = g >= 1 ? corner(c0, lvl, 0.2) : wobble(31, 44, 0.08).map(([a, q]) => [Math.cos(a) * (c0.X - 0.2) * g * q, Math.sin(a) * (c0.Y - 0.2) * g * q, lvl])
    soft(ctx, edge.map(([x, y, z]) => O(x, y, z - 0.03))); ctx.fillStyle = css(browned.shade); ctx.fill()
    soft(ctx, edge.map(([x, y, z]) => O(x * 0.985, y * 0.98, z))); ctx.fillStyle = css(browned.base); ctx.fill()
    const r = random(9); ctx.lineCap = 'round'
    for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * 3.2 * g, y = (r() - 0.5) * 2.1 * g, w = 0.1 + r() * 0.24; path(ctx, range(-w, w, 6).map((v) => O(x + v, y + 0.05 * Math.sin(v * 9 + i), lvl + 0.02)), false); ctx.strokeStyle = css(browned.light); ctx.globalAlpha = 0.6; ctx.lineWidth = 0.045 * k; ctx.stroke() } ctx.globalAlpha = 1
  }
  if (f.sas && !f.sas.over) sas()
  const list = [], fallande = [], pa = f.lager.some((l) => !HEL[l.id]) ? 0.3 : 0 // whole pieces lie on the small ones
  for (const l of f.lager) {
    const big = HEL[l.id], under = f.sas && !l.ovan ? 0.5 : 0
    if (big) for (const [i, b] of rader(l.id, f.slag).entries()) {
      const born = l.nytt ? 0.3 + i * (big.n > 8 ? 0.12 : 0.4) : -9, fall = clamp((t - born) / 0.32); if (t < born) continue
      ;(fall < 1 ? fallande : list).push({ d: b.y - (pa ? 9 : 0), rita: () => { const p = O(b.x + 0.1, b.y - 0.08, z0 + pa); ctx.beginPath(); ctx.ellipse(p[0], p[1], big.l * 1.05 * k * fall, big.b * 0.95 * k * fall, 0, 0, 7); ctx.fillStyle = 'rgba(80,46,14,0.25)'; ctx.fill(); hel(ctx, l.id, [b.x + off[0], b.y + off[1], z0 + off[2] + (f.sas ? 0.24 : 0) + pa + (1 - fall * fall) * 2.6], b.rot, f.stekt ?? 0, { smet: f.glans, tjock: 0.2 * (1 - under * 0.5) }) } })
    } else for (const b of spritt(l.id, f.slag, l.andel ?? 1, l.fro ?? 7)) {
      const born = l.nytt ? 0.65 + b.i * 1.2 : -9, fall = clamp((t - born) / 0.3); if (t < born || (fall < 1 && l.ur)) continue
      const u = UTSEENDE[b.id], p = O(b.x, b.y, z0 + (f.sas ? 0.28 : 0.05) + b.h * 0.22 * (f.slag === 'form' ? 1.5 : 0.5) + (1 - fall * fall) * 1.6)
      const col = colour(b, ugnsfarg(u), f.stekt ?? 0, f.glans ? { on: f.glans.on, colour: f.glans } : null)
      ;(fall < 1 ? fallande : list).push({ x: p[0], y: p[1], k: p[3], r: b.r, shape: shapeOf(u.form, b.n), rot: b.rot, col, d: b.y - b.h * 0.12 })
    }
  }
  blobs(ctx, list.sort((a, b) => b.d - a.d))
  if (f.sas?.over && f.sas.r > 0.02) sas()
  for (const [i, topp] of [...(f.toppar ?? []), f.topp].filter(Boolean).entries()) {
  if (UTSEENDE[topp.id].storlek && UTSEENDE[topp.id].form !== 'riven') { // pieces, lying as they are
    const u = ugnsfarg(UTSEENDE[topp.id]), r = random(51 + i * 3), c0 = KARL[f.slag]
    blobs(ctx, Array.from({ length: Math.min(150, Math.round(u.antal * 1.2)) }, () => ({ x: (r() - 0.5) * 2 * (c0.X - 0.4), y: (r() - 0.5) * 2 * (c0.Y - 0.38), rot: r() * 7, n: r(), h: r() })).sort((a, b) => b.y - a.y).flatMap((b) => {
      const born = topp.nytt ? 0.5 + (b.x / (2 * c0.X) + 0.5) * 1.9 + b.n * 0.35 : -9, fall = clamp((t - born) / 0.4); if (t < born) return []
      const p = O(b.x, b.y, z0 + 0.5 + b.h * 0.1 + (1 - fall * fall) * 1.9)
      return [{ x: p[0], y: p[1], k: p[3], r: lerp(...u.storlek, b.n), shape: shapeOf(u.form, Math.floor(b.n * 50)), rot: b.rot + (1 - fall) * 5, col: u.stekt && ['bacon', 'lok'].includes(topp.id) ? u.stekt : u }]
    }))
  } else { // cheese or crumbs, melting to a browned lid
    const u = UTSEENDE[topp.id], s = f.stekt ?? 0, r = random(51 + i * 3), c0 = KARL[f.slag], z = z0 + 0.42
    if (s > 0.02 && u.stekt) { const lid = corner(c0, z - 0.06, 0.24); ctx.globalAlpha = smooth(s * 1.6) * 0.95; soft(ctx, lid.map((q) => O(...q))); ctx.fillStyle = css(mix3(u, u.stekt, s * 0.55).base); ctx.fill(); for (let i = 0; i < 46; i++) { const q = O((r() - 0.5) * 2 * (c0.X - 0.45), (r() - 0.5) * 2 * (c0.Y - 0.42), z), w = 0.08 + r() * 0.17; ctx.beginPath(); ctx.ellipse(q[0], q[1], w * 1.5 * k, w * k * 0.8, r() * 3, 0, 7); ctx.fillStyle = css(i % 3 ? u.stekt.base : u.stekt.light); ctx.globalAlpha = 0.75 * smooth(s * 1.3); ctx.fill() } ctx.globalAlpha = 1 }
    const korn = Array.from({ length: topp.id === 'strobrod' ? 420 : 240 }, () => ({ x: (r() - 0.5) * 2 * (c0.X - 0.4), y: (r() - 0.5) * 2 * (c0.Y - 0.38), rot: r() * 7, n: r(), h: r() }))
    ctx.lineCap = 'round'
    for (const b of korn) {
      const born = topp.nytt ? 0.5 + (b.x / (2 * c0.X) + 0.5) * 1.9 + b.n * 0.35 : -9, fall = clamp((t - born) / 0.4); if (t < born) continue
      const p = O(b.x, b.y, z + b.h * 0.1 + (1 - fall * fall) * 1.9), l = u.storlek ? 0.1 + b.n * 0.06 : 0.02, a = b.rot + (1 - fall) * 5, c = mix3(u, u.stekt ?? u, s)
      ctx.globalAlpha = u.storlek ? 1 - smooth(s * 1.2) * 0.75 : 1
      const q = [[p[0] - Math.cos(a) * l * k, p[1] - Math.sin(a) * l * 0.7 * k], [p[0] + Math.cos(a) * l * k, p[1] + Math.sin(a) * l * 0.7 * k]]
      path(ctx, q.map(([m, n]) => [m, n + 0.02 * k]), false); ctx.strokeStyle = css(c.shade); ctx.lineWidth = 0.06 * k; ctx.stroke(); path(ctx, q, false); ctx.strokeStyle = css(b.n < 0.5 ? c.light : c.base); ctx.lineWidth = 0.042 * k; ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  }
  ctx.restore()
  blobs(ctx, fallande.sort((a, b) => b.d - a.d))
}
const scen = (langd, rita) => ({ langd, ruta: RUTA, draw(ctx, t, w, h) { size(w, h); camera(CAMERA); ctx.save(); ctx.lineJoin = 'round'; table(ctx); rita(ctx, t); ctx.restore() } })

/** Laid in the dish or on the tray: whole pieces one by one, small ones out of a bowl. Returns the clip and what then lies there. */
export function laggForm(ids, slag, fore) {
  const f = fore ?? TOM(slag), nya = ids.map((id, i) => ({ id, nytt: true, andel: HEL[id] ? 1 : 1 / Math.min(2, ids.length), fro: 7 + i * 13 + f.lager.length * 5 })), sma = nya.some((l) => !HEL[l.id])
  const nu = { ...f, lager: [...f.lager, ...nya] }, slide = (t) => inut(t, 0, 0.5, 1.95, 2.4)
  const clip = scen(sma ? 3.2 : Math.max(2.4, 1 + 0.4 * (HEL[ids[0]]?.n ?? 4)), (ctx, t) => {
    karl(ctx, f.slag); innehall(ctx, nu, [0, 0, 0], { t })
    if (sma && slide(t) < 1) {
      const rn = random(4), left = 1 - span(t, 0.7, 1.9), looks = nya.filter((l) => !HEL[l.id]).map((l) => UTSEENDE[l.id])
      bowl(ctx, at(0.45 + slide(t) * 0.8 + 0.12 * Math.sin(span(t, 0.6, 1.9) * 6), 0.56 - slide(t) * 0.12, 0.17), 0.18 + 0.95 * smooth(span(t, 0.45, 1.2)) - 0.7 * smooth(span(t, 1.85, 2.1)), (L, k) => blobs(ctx, Array.from({ length: Math.round(46 * left) }, () => { const p = L(0.2 + rn() * 1.2 * lerp(0.5, 1, left), -0.14 + rn() * 0.32), u = looks[Math.floor(rn() * looks.length)]; return { x: p[0], y: p[1], k, r: Math.min(0.2, u.storlek[1]), shape: shapeOf(u.form, Math.floor(rn() * 50)), rot: rn() * 7, col: u } })))
    }
  })
  return { clip, form: { ...nu, lager: nu.lager.map(({ nytt, ...l }) => l) } }
}
/** Something liquid poured over: a gratin's cream, a sauce. */
export function hallForm(id, fore, colour0) {
  const u = colour0 ?? UTSEENDE[id], slide = (t) => inut(t, 0, 0.5, 2.5, 3)
  const nu = (t) => ({ ...fore, sas: { over: UTSEENDE[id].form === 'klick', colour: fore.sas ? mix3(fore.sas.colour, u, smooth(span(t, 0.9, 2.5))) : u, r: fore.sas ? 1 : smooth(span(t, 0.85, 2.5)) } })
  return { clip: scen(3.6, (ctx, t) => {
    karl(ctx, fore.slag); innehall(ctx, nu(t), [0, 0, 0])
    if (slide(t) >= 1) return
    const l = at(0.4 + slide(t) * 0.85 + 0.12 * Math.sin(span(t, 0.8, 2.3) * 5), 0.6 - slide(t) * 0.1, 0.16), left = 1 - span(t, 0.8, 2.35), end = P([(l[0] / W - 0.5) * 5.2, 0.1, 0.3])
    jug(ctx, l, Math.max(0.1, 0.25 + 0.75 * smooth(span(t, 0.4, 0.75)) + 0.55 * span(t, 0.8, 2.2) - 1.2 * smooth(span(t, 2.35, 2.6))), u, lerp(0.05, 0.98, left ** 0.8))
    stream(ctx, [l[0], l[1] + 0.012 * W, 0, l[3]], end, u, t, { head: span(t, 0.75, 0.95), tail: span(t, 2.35, 2.55) })
  }), form: nu(9) }
}
/** Cheese or crumbs over it, out of the hand. */
export function stro(id, fore) {
  const toppar = [...(fore.toppar ?? []), fore.topp].filter(Boolean), nu = { ...fore, toppar, topp: { id, nytt: true } }
  return { clip: scen(3.4, (ctx, t) => {
    karl(ctx, fore.slag); innehall(ctx, nu, [0, 0, 0], { t })
    const out = 1 - smooth(span(t, 0, 0.45)) + smooth(span(t, 2.7, 3.15)); if (out >= 1) return
    const x = lerp(-1.7, 1.6, span(t, 0.45, 2.6)) + out * 3.4, p = P([x, 0.1 + 0.25 * Math.sin(t * 5), 2.2]), k = p[3]
    nypa(ctx, [p[0], p[1], 0, k], t)
    if (out < 0.2) { const r = random(Math.floor(t * 14)), u = UTSEENDE[id]; ctx.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = r() * 7, q = [p[0] + (r() - 0.5) * 0.9 * k, p[1] + (0.2 + r() * 0.9) * k]; path(ctx, [q, [q[0] + Math.cos(a) * 0.13 * k, q[1] + Math.sin(a) * 0.13 * k]], false); ctx.strokeStyle = css(u.base); ctx.lineWidth = 0.05 * k; ctx.stroke() } }
  }), form: { ...fore, toppar, topp: { id } } }
}
/** A hand from the right with its fingertips together, letting something fall. */
export function nypa(ctx, tip, t) {
  const k = tip[3], q = (x, y) => [tip[0] + x * k, tip[1] + y * k, 0, k], w = q(1.45, -0.75), arm = at(1.3, tip[1] / W - 0.25), part = (m) => [lerp(w[0], arm[0], m), lerp(w[1], arm[1], m), 0, k], rub = 0.05 * Math.sin(t * 16)
  sleeve(ctx, part(0.35), arm, 0.45, 0.6); flesh(ctx, [part(0.42), w], [0.33, 0.31])
  const roots = [[0.62, -0.95], [0.78, -0.78], [0.86, -0.56], [0.88, -0.34]]
  roots.forEach(([x, y]) => limb(ctx, [w, q(x, y)], [0.32, 0.2], COL.skinShade)); roots.forEach(([x, y]) => limb(ctx, [part(0.42), w, q(x, y)], [0.29, 0.28, 0.18], COL.skin, 0, -0.02 * k, -0.03 * k))
  flesh(ctx, [q(0.2, 0.1 + rub), q(0.62, 0.08), q(1.05, -0.12)], [0.1, 0.13, 0.17])
  roots.toReversed().forEach(([x, y], i) => flesh(ctx, [q(0.06 + i * 0.03 + rub, 0.02 - i * 0.05), q(x - 0.42, y - 0.06), q(x, y)], [0.095, 0.125, 0.155]))
}
/** Brushed with a glaze or an egg: the brush goes over it, and what it has passed shines. */
export function pensla(colour0, fore) {
  const u = colour0, LANGD = 3.8
  return { clip: scen(LANGD, (ctx, t) => {
    const g = smooth(span(t, 0.7, 3)); karl(ctx, fore.slag); innehall(ctx, { ...fore, glans: { ...u, on: 0.62 * g } }, [0, 0, 0])
    const out = 1 - smooth(span(t, 0, 0.45)) + smooth(span(t, 3.1, 3.6)); if (out >= 1) return
    const v = span(t, 0.5, 3.05), row = v * 3, x = Math.sin(row * Math.PI * 1.0 - Math.PI / 2) * 1.3 + out * 3, y = lerp(0.95, -0.95, v), h = P([x, y, 0.42 + 0.06 * Math.sin(t * 12)]), k = h[3], hand = [h[0] + 1.55 * k, h[1] - 0.75 * k, 0, k], ang = Math.atan2(h[1] - hand[1], h[0] - hand[0])
    const hold = fist(hand, h, at(1.25, 1.3), { mirror: -1 }), pt = (n, s) => [h[0] + (Math.cos(ang) * n - Math.sin(ang) * s) * k, h[1] + (Math.sin(ang) * n + Math.cos(ang) * s) * k]
    hold.under(ctx)
    limb(ctx, [[...pt(-0.6, 0), 0, k], [...pt(-2.5, 0), 0, k]], [0.09, 0.12], '#8a5a2b', 1.3 * px()); limb(ctx, [[...pt(-0.6, 0), 0, k], [...pt(-2.5, 0), 0, k]], [0.075, 0.1], '#d3a062', 0, 0, -0.02 * k)
    path(ctx, [pt(-0.75, -0.2), pt(-0.42, -0.24), pt(-0.42, 0.24), pt(-0.75, 0.2)]); ctx.fillStyle = COL.steel; ctx.fill()
    path(ctx, [pt(-0.42, -0.24), pt(0.1, -0.2), pt(0.16, 0), pt(0.1, 0.2), pt(-0.42, 0.24)]); ctx.fillStyle = '#efe2c4'; ctx.fill(); path(ctx, [pt(-0.12, -0.22), pt(0.1, -0.2), pt(0.16, 0), pt(0.1, 0.2), pt(-0.12, 0.22)]); ctx.fillStyle = css(u.base); ctx.fill()
    for (const s of [-0.12, 0, 0.12]) { path(ctx, [pt(-0.4, s), pt(0.08, s)], false); ctx.strokeStyle = 'rgba(90,60,30,0.35)'; ctx.lineWidth = 0.02 * k; ctx.stroke() }
    hold.over(ctx)
  }), form: { ...fore, glans: { ...u, on: 0.62 } } }
}
/** Layer upon layer in the dish: the ids in turn, twice, or once when none is in slices. Large slices are laid, the rest is spread. */
export function varva(ids, fore) {
  const skiva = (id) => ['potatis', 'zucchini', 'lasagneplattor', 'aubergine', 'sotpotatis'].includes(id)
  const turer = ids.length > 1 && !ids.some(skiva) ? ids : [...ids, ...ids].slice(0, Math.max(3, ids.length * 2)), PER = 1.05, LANGD = 0.5 + PER * turer.length + 0.3, rnd = random(3)
  const f = fore ?? TOM('form'), { X, Y } = KARL.form
  const platser = turer.map((id, i) => id === 'lasagneplattor' ? [-1, 0, 1].map((a) => ({ x: a * 1.22, y: 0, n: a + 2, rot: 0 })) : range(0, 27, 27).map((_, j) => ({ x: (((j % 7) + 0.5) / 7 - 0.5) * 2 * (X - 0.32) + (i % 2) * 0.14, y: (0.5 - (Math.floor(j / 7) + 0.5) / 4) * 2 * (Y - 0.3), n: j, rot: (rnd() - 0.5) * 0.5 })))
  const look = (id) => (id === 'kottfars' ? { ...UTSEENDE.kottfars, ...mix3(UTSEENDE.kottfars.stekt, UTSEENDE['krossade-tomater'], 0.4) } : UTSEENDE[id])
  return { clip: scen(LANGD, (ctx, t) => {
    karl(ctx, 'form'); ctx.save(); inside(ctx, 'form', [0, 0, 0]); ctx.clip()
    turer.forEach((id, i) => {
      const g = (t - 0.4 - PER * i) / PER; if (g <= 0) return
      const z = 0.12 + 0.52 * ((i + 1) / turer.length) * 0.95, u = look(id), k = P([0, 0, z])[3]
      if (skiva(id)) for (const b of platser[i]) {
        const f = clamp((g - (b.n / 28) * 0.75) / 0.2); if (f <= 0) continue
        const zz = z + (1 - f * f) * 1.4, lasagne = id === 'lasagneplattor', ring = lasagne ? [[-0.58, -Y + 0.28], [0.58, -Y + 0.28], [0.58, Y - 0.28], [-0.58, Y - 0.28]] : range(0, Math.PI * 2, 18).map((a) => [0.36 * Math.cos(a), 0.34 * Math.sin(a)])
        const pts = (m, dz) => ring.map(([x, y]) => P([b.x + x * m, b.y + y * m, zz + dz])), draw = lasagne ? path : soft
        draw(ctx, pts(1.02, -0.04)); ctx.fillStyle = css(u.shade); ctx.fill(); draw(ctx, pts(0.96, 0.02)); ctx.fillStyle = css(u.base); ctx.fill()
        if (!lasagne) { draw(ctx, pts(0.6, 0.03).map(([x, y]) => [x - 0.03 * k, y - 0.03 * k])); ctx.fillStyle = css(u.light); ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1 }
        else for (const a of [-0.3, 0, 0.3]) { path(ctx, [P([b.x + a, b.y - 1.1, zz + 0.03]), P([b.x + a, b.y + 1.1, zz + 0.03])], false); ctx.strokeStyle = css(u.light); ctx.lineWidth = 0.05 * k; ctx.stroke() }
      } else { // spread from the left to the right
        const r = smooth(clamp(g / 0.85)), kant = wobble(i + 5, 40, 0.05), ring = (m, dz) => kant.map(([a, q]) => P([clamp(lerp(-X, 0, r) + Math.cos(a) * X * lerp(0.2, 1, r) * q * m, -X, X), Math.sin(a) * (Y - 0.1) * q * m * 1.06, z + dz]))
        soft(ctx, ring(1, -0.04)); ctx.fillStyle = css(u.shade); ctx.fill(); soft(ctx, ring(0.97, 0.01)); ctx.fillStyle = css(u.base); ctx.fill()
        const rr = random(i + 40)
        if (u.storlek) blobs(ctx, Array.from({ length: Math.round(Math.min(190, u.antal) * 1.1) }, () => { const x = (rr() - 0.5) * 2 * (X - 0.35), y = (rr() - 0.5) * 2 * (Y - 0.35), p = P([x, y, z + 0.03]); return { x: p[0], y: p[1], k, r: lerp(...u.storlek, rr()), shape: shapeOf(u.form, Math.floor(rr() * 50)), rot: rr() * 7, col: u, d: y, v: x } }).filter((p) => (p.v + X) / (2 * X) < r * 1.05).sort((a, b) => b.d - a.d))
        else { ctx.lineCap = 'round'; for (let j = 0; j < 12; j++) { const x = (rr() - 0.5) * 3.4, y = (rr() - 0.5) * 2, w = 0.15 + rr() * 0.35; if ((x + X) / (2 * X) > r) continue; path(ctx, range(-w, w, 6).map((v) => P([x + v, y + 0.06 * Math.sin(v * 7 + j), z + 0.03])), false); ctx.strokeStyle = css(u.light); ctx.globalAlpha = 0.7; ctx.lineWidth = 0.07 * k; ctx.stroke(); ctx.globalAlpha = 1 } }
      }
    })
    ctx.restore()
  }), form: { ...f, slag: 'form', lager: [], sas: { colour: look(turer.at(-1)), r: 1 }, skivor: skiva(turer.at(-1)) ? turer.at(-1) : null } }
}

// --- the oven itself --------------------------------------------------------------
export const UGN = { az: 0, el: 15, zoom: 0.158, target: [0, -0.4, 1.95], middle: 0.49 }, BX = 2.7, Z0 = 0.35, Z1 = 3.1, DJUP = 3.4
function luckan(ctx, open, heat) { // the door, hinged at its lower edge; open 0–1
  const a = (open * Math.PI) / 2, h = Z1 - Z0, pt = (x, v, out = 0) => P([x, -Math.sin(a) * v - Math.cos(a) * out, Z0 + Math.cos(a) * v - Math.sin(a) * out * -1]), q = (x0, x1, v0, v1, out) => [pt(x0, v0, out), pt(x1, v0, out), pt(x1, v1, out), pt(x0, v1, out)]
  const ram = q(-BX, BX, 0, h + 0.12, 0.1), glas = q(-BX + 0.42, BX - 0.42, 0.35, h - 0.62, 0.11), line = (c, m) => { c.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (m) ctx.closePath() }
  ctx.beginPath(); line(ram, 1); line(glas, 1); ctx.fillStyle = open > 0.5 ? '#39423f' : '#dfe5e3'; ctx.fill('evenodd')
  path(ctx, ram); ctx.strokeStyle = '#6f7a77'; ctx.lineWidth = 2 * px(); ctx.stroke()
  path(ctx, glas); ctx.fillStyle = open > 0.5 ? '#141c1a' : `rgba(22,16,12,${0.55 - 0.45 * heat})`; ctx.fill(); ctx.lineWidth = 4 * px(); ctx.strokeStyle = '#5a6562'; ctx.stroke()
  if (open < 0.5) { ctx.save(); path(ctx, q(-BX + 0.42, BX - 0.42, 0.35, h - 0.62, 0.11)); ctx.clip(); path(ctx, [pt(-1.9, 0.3), pt(-1.1, 0.3), pt(0.1, h), pt(-0.7, h)]); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill(); ctx.restore() }
  const hs = [pt(-1.9, h - 0.3, 0.34), pt(1.9, h - 0.3, 0.34)]; if (open < 0.95) { limb(ctx, hs, [0.1, 0.1], '#6f7d81', 1.4 * px()); limb(ctx, hs, [0.08, 0.08], '#eef3f3', 0, 0, -0.02 * hs[0][3]) }
}
function skap(ctx, heat, vred, inne) { // the front, the panel with its knobs and the cavity
  const g = ctx.createLinearGradient(0, H * 0.1, 0, H); g.addColorStop(0, '#2c5746'); g.addColorStop(1, '#1b392d'); ctx.fillStyle = g; ground(ctx)
  const flat = (x0, x1, z0, z1, y = 0) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]
  poly(ctx, flat(-3.2, 3.2, -0.2, 4.35), '#dfe5e3'); poly(ctx, flat(-3.2, 3.2, 3.32, 4.35), '#f2f5f4'); poly(ctx, flat(-3.2, 3.2, 3.28, 3.34), '#a9b3b0')
  // The cavity in perspective, glowing.
  const [mork, glod] = [rgb('#1d1a18'), rgb('#c9571f')], bak = flat(-2.3, 2.3, 0.7, 2.75, DJUP), fram = flat(-BX, BX, Z0, Z1)
  for (const [i, j, m] of [[0, 1, 0.5], [1, 2, 0.32], [2, 3, 0.7], [3, 0, 0.32]]) poly(ctx, [fram[i], fram[j], bak[j], bak[i]], css(mixRgb(mork, glod, heat * m)), 1)
  poly(ctx, bak, css(mixRgb(rgb('#26211e'), rgb('#e2762c'), heat * 0.6)))
  for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) { const q = [P([x, 0.2, Z1 - 0.12]), P([x * 0.9, DJUP, 2.65])]; limb(ctx, q, [0.05, 0.05], css(mixRgb(rgb('#4a403a'), rgb('#ffb45e'), heat))) }
  inne?.()
  for (const [x, v] of [[-1.9, vred], [1.9, vred * 0.6]]) { const p = P([x, -0.12, 3.84]), k = p[3]; ctx.beginPath(); ctx.arc(p[0] + 0.03 * k, p[1] + 0.05 * k, 0.36 * k, 0, 7); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill(); ctx.beginPath(); ctx.arc(p[0], p[1], 0.34 * k, 0, 7); ctx.fillStyle = '#39423f'; ctx.fill(); ctx.beginPath(); ctx.arc(p[0] - 0.02 * k, p[1] - 0.03 * k, 0.27 * k, 0, 7); ctx.fillStyle = '#5a6562'; ctx.fill(); const a = -Math.PI / 2 + v * 3.6; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + Math.cos(a) * 0.3 * k, p[1] + Math.sin(a) * 0.3 * k); ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 0.07 * k; ctx.lineCap = 'round'; ctx.stroke(); for (let i = 0; i < 9; i++) { const b = -Math.PI / 2 + i * 0.45; ctx.beginPath(); ctx.arc(p[0] + Math.cos(b) * 0.46 * k, p[1] + Math.sin(b) * 0.46 * k, 0.022 * k, 0, 7); ctx.fillStyle = '#5a6562'; ctx.fill() } }
  const d = flat(-0.75, 0.75, 3.62, 4.06, -0.02); poly(ctx, d, '#17211f'); const l = P([-0.5, -0.03, 3.84]); ctx.beginPath(); ctx.arc(l[0], l[1], 0.09 * l[3], 0, 7); ctx.fillStyle = heat > 0.03 ? css(mixRgb(rgb('#7a2a14'), rgb('#ff7a3a'), Math.min(1, heat * 3))) : '#3a2a24'; ctx.fill()
  for (let i = 0; i < 5; i++) poly(ctx, flat(-0.2 + i * 0.17, -0.09 + i * 0.17, 3.72, 3.72 + 0.24 * clamp(heat * 5 - i * 0.8 + 0.1), -0.03), css(mixRgb(rgb('#7a3a1c'), rgb('#ffb45e'), clamp(heat * 5 - i))))
}
export const bild = (langd, rita) => ({ langd, ruta: RUTA, draw(ctx, t, w, h) { size(w, h); camera(UGN); ctx.save(); ctx.lineJoin = 'round'; rita(ctx, t); ctx.restore() } })

/** Turning the oven on: the hand turns the knob, and it glows behind the glass. */
export const ugnenPa = () => bild(4, (ctx, t) => {
  const v = smooth(span(t, 0.7, 1.7)), heat = smooth(span(t, 1.5, 3.8)), out = 1 - smooth(span(t, 0, 0.55)) + smooth(span(t, 1.95, 2.5))
  skap(ctx, heat, v * 0.62); luckan(ctx, 0, heat)
  if (out >= 1) return
  const c = P([-1.9, -0.3, 3.84]), k = c[3], a = -0.9 + v * 1.3, q = (x, y) => [c[0] + (x + out * 4) * k, c[1] + (y + out * 1.2) * k, 0, k], w = q(1.5, 1.05), arm = at(0.95 + out, 1.25), part = (m) => [lerp(w[0], arm[0], m), lerp(w[1], arm[1], m), 0, k]
  sleeve(ctx, part(0.3), arm, 0.42, 0.58); flesh(ctx, [part(0.36), w], [0.31, 0.29])
  const tips = [a, a + 0.42, a + 0.84].map((b) => q(0.36 * Math.cos(b), 0.36 * Math.sin(b))), roots = [q(1.0, 0.25), q(1.12, 0.45), q(1.15, 0.68)]
  roots.forEach((r) => limb(ctx, [part(0.36), w, r], [0.28, 0.27, 0.17], COL.skin, 0, -0.02 * k, -0.03 * k))
  roots.forEach((r, i) => flesh(ctx, [tips[i], q(0.72 + i * 0.05, -0.12 + i * 0.22), r], [0.1, 0.125, 0.155]))
  flesh(ctx, [q(0.36 * Math.cos(a + 2.3), 0.36 * Math.sin(a + 2.3)), q(0.35, 0.72), q(0.95, 0.95)], [0.11, 0.135, 0.17]); limb(ctx, [q(0.95, 0.95), w], [0.16, 0.25], COL.skin, 0, -0.02 * k, -0.03 * k)
})
/** Into the oven, the door closed, and it browns behind the glass. Out again in the next step's hands. */
export function iUgnen(fore) {
  const f = fore ?? { ...TOM('form'), sas: { colour: UTSEENDE.gradde, r: 1 }, topp: { id: 'ost' } }
  return { clip: bild(5.4, (ctx, t) => {
    const inn = smooth(span(t, 0.1, 1.1)), stang = smooth(span(t, 1.2, 1.9)), heat = 0.75 + 0.12 * Math.sin(t * 2.2), s = smooth(span(t, 2, 5.2)), z = 1.25, y = lerp(-3.1, 1.5, inn)
    const inuti = () => { for (const m of [-1, 1]) limb(ctx, [P([-2.5, 0.2 + m, z - 0.05]), P([2.5, 0.2 + m, z - 0.05])], [0.03, 0.03], '#8d9b9f'); karl(ctx, f.slag, [0, y, z], { shadow: false }); innehall(ctx, { ...f, stekt: s }, [0, y, z]) }
    skap(ctx, heat, 0.62, inn > 0.55 ? inuti : null)
    if (stang < 1) luckan(ctx, 1 - stang, heat)
    if (inn <= 0.55) inuti()
    if (stang >= 1) luckan(ctx, 0, heat)
    if (stang >= 1) { // the warm air behind the glass
      const r = random(5); for (let i = 0; i < 7; i++) { const x = -1.9 + i * 0.63, v = (t * 0.5 + r()) % 1; path(ctx, range(0, 1, 10).map((q) => P([x + 0.12 * Math.sin(q * 7 + t * 3 + i), -0.12, 1.55 + v * 0.5 + q * 0.6])), false); ctx.strokeStyle = `rgba(255,214,150,${0.28 * Math.sin(v * Math.PI)})`; ctx.lineWidth = 0.06 * P([0, 0, 1])[3]; ctx.lineCap = 'round'; ctx.stroke() }
    }
    if (inn < 1) for (const m of [-1, 1]) { const g = P([m * (KARL[f.slag].X + 0.2), y - 0.4, z + 0.3]), k = g[3]; vante(ctx, [g[0], g[1], 0, k], m, smooth(span(t, 0.75, 1.2))) }
  }), form: { ...f, stekt: 1 } }
}
function vante(ctx, g, m, away) { // an oven glove, holding from below at one side
  const k = g[3], q = (x, y) => [g[0] + (x + away * 2.2) * m * k, g[1] + (y + away * 1.5) * k, 0, k]
  limb(ctx, [q(0.05, 0.1), q(0.5, 0.75), q(1.0, 1.9)], [0.3, 0.42, 0.44], '#173127', 1.6 * px()); limb(ctx, [q(0.05, 0.1), q(0.5, 0.75), q(1.0, 1.9)], [0.29, 0.41, 0.43], '#4f8a6b'); limb(ctx, [q(0.02, 0.05), q(0.45, 0.7)], [0.15, 0.22], '#6fa888', 0, -0.05 * k, -0.06 * k)
  limb(ctx, [q(-0.35, -0.02), q(0.15, 0.35)], [0.17, 0.24], '#173127', 1.6 * px()); limb(ctx, [q(-0.35, -0.02), q(0.15, 0.35)], [0.165, 0.235], '#4f8a6b')
}
export { TOM }
