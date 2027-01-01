/** More at the stove: whole pieces fried and turned, butter, pancakes, a sauce thickened, the lid, the blender, the colander. */
import { COL, P, W, camera, clamp, css, lerp, limb, mixRgb, path, px, random, range, rgb, size, smooth, span } from './bas.mjs'
import { CAMERA as POT, TOP, WATER, circle, potBack, potInside } from './kastrull.mjs'
import { PAN_CAMERA, blobs, inPan, inut, mix3, panBack, panFloor, shapeOf } from './panna.mjs'
import { at, fist, hob, jug, soft, spatula, steam, strand, stream, whisk, wobble } from './redskap.mjs'
import { HEL, hel } from './ugn.mjs'
import { UTSEENDE } from './utseende.mjs'

const RUTA = [-0.083, 0.31, 1.167]
export const pan = (langd, varme, golv, over) => ({ langd, ruta: RUTA, draw(ctx, t, w, h) {
  size(w, h); camera(PAN_CAMERA); ctx.save(); ctx.lineJoin = 'round'
  hob(ctx, varme); panBack(ctx); ctx.save(); inPan(ctx); panFloor(ctx); golv(ctx, t); ctx.restore(); over?.(ctx, t); ctx.restore()
} })
/** A pool on the floor of the pan. */
export function pol(ctx, col, r, { x = 0, y = 0, z = 0.05, n = 4, kant = 0.06, a = 1 } = {}) {
  if (r <= 0.02) return
  const ring = (m, dz) => range(0, Math.PI * 2, 44).slice(0, -1).map((b) => [b, 1 + kant * (Math.sin(2 * b + n) + 0.6 * Math.sin(3 * b + 2 * n))]).map(([b, q]) => P([x + Math.cos(b) * r * q * m, y + Math.sin(b) * r * q * m, z + dz]))
  ctx.globalAlpha = a; soft(ctx, ring(1, 0)); ctx.fillStyle = css(col.shade); ctx.fill(); soft(ctx, ring(0.95, 0.025)); ctx.fillStyle = css(col.base); ctx.fill(); ctx.globalAlpha = 1
}
export function skum(ctx, t, r, amount, seed = 3) { // butter foaming, fat spitting
  const rnd = random(seed)
  for (let i = 0; i < 70 * amount; i++) { const a = rnd() * 7, q = Math.sqrt(rnd()) * r, life = (t * (1.2 + rnd()) + rnd()) % 1, p = P([q * Math.cos(a), q * Math.sin(a), 0.09]); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.06 * p[3] * Math.sin(life * Math.PI), 0.045 * p[3] * Math.sin(life * Math.PI), 0, 0, 7); ctx.fillStyle = 'rgba(255,244,206,0.75)'; ctx.fill() }
}
export const OLJA = { base: rgb('#d9b04a'), light: rgb('#f5dc8c'), shade: rgb('#8c6820') }

/** Whole pieces fried on one side, turned with the spatula, and fried on the other. */
export function stekVand(id) {
  const u = HEL[id], torr = u.sort === 'brod', sma = u.l < 0.4, n = u.n < 3 ? u.n : sma ? 11 : u.l < 0.6 ? 4 : 3, rnd = random(14)
  const plats = Array.from({ length: n }, (_, i) => n < 3 ? { x: n === 1 ? 0 : (i - 0.5) * 1.62, y: n === 1 ? 0 : 0.1 - i * 0.2 } : sma ? (i < 3 ? { x: 0.42 * Math.cos(i * 2.1), y: 0.42 * Math.sin(i * 2.1) } : { x: 1.25 * Math.cos(i * 0.785), y: 1.2 * Math.sin(i * 0.785) }) : n === 4 ? { x: (i % 2 ? 1 : -1) * 0.72, y: (i < 2 ? 1 : -1) * 0.66 } : u.ben ? { x: (i - 1) * 0.98, y: 0.12 } : { x: [0.05, -0.12, 0.1][i], y: 0.98 - i * 0.98 }).map((p) => ({ ...p, rot: (u.ben ? Math.PI / 2 : 0) + (rnd() - 0.5) * 0.3 }))
  const T0 = 1.5, STEG = 2.2 / n, LANGD = 5.4, tid = (i) => T0 + STEG * i
  return pan(LANGD, 0.95, (ctx, t) => {
    if (!torr) { pol(ctx, OLJA, 1.78, { a: 0.4 }); skum(ctx, t, 1.75, 1) }
    const order = plats.map((p, i) => ({ ...p, i, v: clamp((t - tid(i)) / 0.42) })).sort((a, b) => (a.v > 0 && a.v < 1 ? 1 : 0) - (b.v > 0 && b.v < 1 ? 1 : 0) || b.y - a.y)
    for (const p of order) {
      const lift = Math.sin(p.v * Math.PI), under = smooth(span(t, 0, tid(p.i))), andra = 0.12 + 0.3 * under
      const s = P([p.x + 0.08, p.y - 0.05, 0.05]); ctx.beginPath(); ctx.ellipse(s[0], s[1], u.l * 0.95 * s[3], u.b * 0.95 * s[3], 0, 0, 7); ctx.fillStyle = 'rgba(0,0,0,0.3)'; if (!u.ben) ctx.fill()
      hel(ctx, id, [p.x, p.y, 0.08 + lift * 0.95], p.rot, p.v < 0.5 ? andra : 0.95, { vik: Math.max(0.12, Math.abs(Math.cos(p.v * Math.PI))), tjock: torr && n === 1 ? 0.05 : 0.2, m: sma ? 1 : 1.02 })
    }
    if (id === 'hamburgare' && t > 3.7) { const u2 = UTSEENDE.ost, f = clamp((t - 3.7) / 0.34), z = 0.36 + (1 - f * f) * 1.8, a = 0.5, s = 0.86 + 0.08 * smooth(span(t, 4, 5.2)), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => P([(x * Math.cos(a) - y * Math.sin(a)) * s, (x * Math.sin(a) + y * Math.cos(a)) * s, z])); path(ctx, c.map(([x, y]) => [x, y + 0.02 * W])); ctx.fillStyle = css(u2.shade); ctx.fill(); path(ctx, c); ctx.fillStyle = '#f7c948'; ctx.fill() }
  }, (ctx, t) => {
    steam(ctx, t, P([0, 0.2, 0.5]), 2.6, 0.6)
    const g = (t - T0 + 0.3) / STEG, i = clamp(Math.floor(g), 0, n - 1), f = clamp(g - i), a = plats[i], b = plats[Math.min(n - 1, i + 1)], m = smooth(span(f, 0.55, 1)), out = 1 - smooth(span(t, T0 - 0.75, T0 - 0.25)) + smooth(span(t, T0 + 2.35, T0 + 2.85))
    if (out < 1) spatula(ctx, [lerp(a.x, b.x, m) + 0.45 + out * 3.2, lerp(a.y, b.y, m) - 0.15 - out, 0.12 + out * 1.4 + 0.45 * Math.sin(clamp(f / 0.5) * Math.PI)])
  })
}
/** Fat in the pan: butter that melts and foams, or oil from the jug. */
export function fett(id = 'smor') {
  const u = UTSEENDE[id]
  if (id !== 'smor') { const slide = (t) => inut(t, 0, 0.45, 1.7, 2.2); return pan(3.6, 0.7, (ctx, t) => { pol(ctx, OLJA, 1.7 * smooth(span(t, 0.8, 3)), { a: 0.75, kant: 0.05 }) }, (ctx, t) => {
    if (slide(t) < 1) { const l = at(0.42 + slide(t) * 0.85, 0.66 - slide(t) * 0.1, 0.15); jug(ctx, l, 0.25 + 0.95 * smooth(span(t, 0.4, 0.75)) - 0.9 * smooth(span(t, 1.55, 1.8)), OLJA, 0.3); stream(ctx, [l[0], l[1] + 0.012 * W, 0, l[3]], P([0, 0, 0.06]), OLJA, t, { head: span(t, 0.7, 0.9), tail: span(t, 1.55, 1.75), wide: 0.06 }) }
    steam(ctx, t, P([0, 0.2, 0.4]), 2, 0.25 * span(t, 2, 3))
  }) }
  return pan(4.4, 0.75, (ctx, t) => {
    const m = smooth(span(t, 0.7, 3.8)), x = lerp(-0.1, 0.25, m), y = 0.1 - 0.2 * m, fall = clamp((t + 0.2) / 0.35)
    pol(ctx, mix3(u, OLJA, 0.35), 1.72 * m ** 0.7, { a: 0.9, kant: 0.07 }); skum(ctx, t, 1.65 * m ** 0.7, smooth(span(t, 1.4, 3)) * (1 - 0.4 * m))
    if (m < 0.985) { // the piece of butter, a brick that sinks together
      const s = 1 - 0.75 * m, z = 0.06 + (1 - fall * fall) * 2.4, bx = 0.52 * s, by = 0.36 * s, bz = 0.42 * (1 - m), c = (sx, sy, dz) => P([x + sx * bx, y + sy * by, z + dz])
      path(ctx, [c(-1, -1, 0), c(1, -1, 0), c(1, -1, bz), c(-1, -1, bz)]); ctx.fillStyle = css(u.shade); ctx.fill(); path(ctx, [c(1, -1, 0), c(1, 1, 0), c(1, 1, bz), c(1, -1, bz)]); ctx.fillStyle = css(mixRgb(u.shade, u.base, 0.5)); ctx.fill(); path(ctx, [c(-1, -1, bz), c(1, -1, bz), c(1, 1, bz), c(-1, 1, bz)]); ctx.fillStyle = css(u.light); ctx.fill()
    }
  }, (ctx, t) => steam(ctx, t, P([0, 0.2, 0.4]), 2, 0.3 * span(t, 2, 4)))
}
/** A pancake: the batter poured and spread, then turned. */
export function pannkaka() {
  const smet = { base: rgb('#f6e2a4'), light: rgb('#fff6d2'), shade: rgb('#cbb06a') }, stekt = { base: rgb('#dd9f4c'), light: rgb('#f6cd8b'), shade: rgb('#9a6325') }, slide = (t) => inut(t, 0, 0.45, 1.6, 2.05), rnd = random(23), prick = Array.from({ length: 60 }, () => { const a = rnd() * 7, q = Math.sqrt(rnd()) * 1.55; return [q * Math.cos(a), q * Math.sin(a), 0.05 + rnd() * 0.12] })
  return pan(5.4, 0.8, (ctx, t) => {
    const r = 1.7 * smooth(span(t, 0.75, 2.2)), v = clamp((t - 3.1) / 0.55), lift = Math.sin(v * Math.PI), vik = Math.max(0.06, Math.abs(Math.cos(v * Math.PI))), satt = smooth(span(t, 2, 3)), col = v < 0.5 ? mix3(smet, stekt, satt * 0.3) : stekt
    pol(ctx, OLJA, 1.8, { a: 0.35 }); skum(ctx, t, 1.8, 0.4)
    if (r < 0.03) return
    const ring = (m, dz) => wobble(8, 44, 0.03).map(([a, q]) => P([Math.cos(a) * r * q * m, Math.sin(a) * r * q * m * vik, 0.07 + dz + lift * 1.1]))
    soft(ctx, ring(1, 0)); ctx.fillStyle = css(col.shade); ctx.fill(); soft(ctx, ring(0.97, 0.05)); ctx.fillStyle = css(col.base); ctx.fill()
    if (v >= 0.5 || satt > 0.2) for (const [x, y, s] of prick) { const p = P([x, y * vik, 0.13 + lift * 1.1]); if (Math.hypot(x, y) > r * 0.92) continue; ctx.beginPath(); ctx.ellipse(p[0], p[1], s * p[3] * (v < 0.5 ? 0.45 : 1.3), s * p[3] * 0.8 * vik * (v < 0.5 ? 0.45 : 1.3), x, 0, 7); ctx.fillStyle = css(v < 0.5 ? col.shade : mixRgb(stekt.base, stekt.shade, 0.35)); ctx.globalAlpha = 0.6 * (v < 0.5 ? satt : 1); ctx.fill() } ctx.globalAlpha = 1
  }, (ctx, t) => {
    steam(ctx, t, P([0, 0.2, 0.4]), 2.4, 0.5 * span(t, 1.5, 3))
    if (slide(t) < 1) { const l = at(0.41 + slide(t) * 0.85, 0.64 - slide(t) * 0.1, 0.165); jug(ctx, l, 0.25 + 0.95 * smooth(span(t, 0.4, 0.75)) - 0.9 * smooth(span(t, 1.5, 1.75)), smet, 0.75 - 0.45 * span(t, 0.7, 1.5)); stream(ctx, [l[0], l[1] + 0.012 * W, 0, l[3]], P([0, 0, 0.1]), smet, t, { head: span(t, 0.7, 0.9), tail: span(t, 1.5, 1.7) }) }
    const out = 1 - smooth(span(t, 2.4, 2.9)) + smooth(span(t, 3.7, 4.2)); if (out < 1) spatula(ctx, [0.8 + out * 3, -0.35 - out, 0.12 + out * 1.4 + 0.9 * Math.sin(clamp((t - 3) / 0.7) * Math.PI)])
  })
}

// --- in the saucepan ----------------------------------------------------------------
export const pot = (langd, varme, inne, over) => ({ langd, ruta: [-0.14, 0.24, 1.28], draw(ctx, t, w, h) {
  size(w, h); camera(POT); ctx.save(); ctx.lineJoin = 'round'
  hob(ctx, varme, 2.35); potBack(ctx); ctx.save(); potInside(ctx); inne(ctx, t); ctx.restore(); over?.(ctx, t); ctx.restore()
} })
export function yta(ctx, col, t, { bubblor = 0, z = WATER } = {}) {
  path(ctx, circle(1.91, z - 0.02)); ctx.fillStyle = css(col.shade); ctx.fill(); path(ctx, circle(1.86, z)); ctx.fillStyle = css(col.base); ctx.fill()
  const r = random(5), k = P([0, 0, z])[3]; ctx.lineCap = 'round'
  for (let i = 0; i < 15; i++) { const q = 0.25 + r() * 1.45, a = r() * 7 + t * 0.35, l = 0.25 + r() * 0.5; path(ctx, range(0, l, 8).map((v) => P([q * Math.cos(a + v), q * Math.sin(a + v), z + 0.02])), false); ctx.strokeStyle = css(col.light); ctx.globalAlpha = 0.55; ctx.lineWidth = 0.05 * k; ctx.stroke() } ctx.globalAlpha = 1
  for (let i = 0; i < 40 * bubblor; i++) { const a = r() * 7, q = Math.sqrt(r()) * 1.7, life = ((t + r() * 3) / (0.7 + r() * 0.8)) % 1, p = P([q * Math.cos(a), q * Math.sin(a), z + 0.04]), g = (0.06 + r() * 0.1) * Math.sqrt(life) * k; ctx.beginPath(); ctx.ellipse(p[0], p[1], g, g * 0.8, 0, 0, 7); ctx.fillStyle = css(mixRgb(col.base, col.light, 0.4)); ctx.globalAlpha = 1 - life ** 4; ctx.fill(); ctx.strokeStyle = css(col.shade); ctx.lineWidth = 1.4 * px(); ctx.stroke(); ctx.globalAlpha = 1 }
}
export const varv = (fran, till, tid, z) => (t) => { const inn = smooth(span(t, fran - 0.4, fran)), ut = smooth(span(t, till, till + 0.45)), lift = Math.max(1 - inn, ut), a = ((t - fran) / tid) * 6.283; return lift >= 1 ? null : [lerp(0.85 * Math.cos(a), 3.6, lift), 0.7 * Math.sin(a) - lift, z + lift * 1.5] }
export const grepp = (s) => ({ hand: [s[0] * 0.5 + 1.95, s[1] * 0.4 - 1.6, 2.6] })

/** Butter melted, flour whisked in, milk poured on, and it thickens. */
export function redning(slut) {
  const smor = mix3(UTSEENDE.smor, OLJA, 0.3), mjol = UTSEENDE.mjol, mjolk = UTSEENDE.mjolk, till = slut ?? { base: rgb('#f7eccd'), light: rgb('#fffaf0'), shade: rgb('#cfbf94') }, slide = (t) => inut(t, 2.5, 2.95, 4.2, 4.65)
  return pot(6.4, 0.55, (ctx, t) => {
    path(ctx, circle(1.82, 0.12)); ctx.fillStyle = '#93a1a4'; ctx.fill()
    const vispad = smooth(span(t, 1.5, 2.6)), mjolkad = smooth(span(t, 3.1, 4.4)), slat = smooth(span(t, 4.3, 5.8)), z = lerp(0.18, WATER * 0.82, mjolkad)
    const botten = mix3(smor, mjol, 0.45 * vispad)
    if (mjolkad < 0.02) { pol(ctx, botten, 1.6, { z: 0.2 }); skum(ctx, t, 1.4, 0.5 * (1 - vispad))
      const r = random(9); for (let i = 0; i < 260; i++) { const born = 0.45 + r() * 0.8, a = r() * 7, q = Math.sqrt(r()) * 1.05, f = clamp((t - born) / 0.3); if (t < born) continue; const p = P([q * Math.cos(a), q * Math.sin(a), 0.26 + (1 - f * f) * 1.9]); ctx.globalAlpha = 1 - vispad; ctx.beginPath(); ctx.arc(p[0], p[1], (0.04 + r() * 0.05) * p[3], 0, 7); ctx.fillStyle = css(i % 4 ? mjol.base : mjol.shade); ctx.fill() } ctx.globalAlpha = 1 }
    else { const c = mix3(mix3(botten, mjolk, 0.7 * mjolkad), till, slat); path(ctx, circle(lerp(1.75, 1.88, mjolkad), z)); ctx.fillStyle = css(c.shade); ctx.fill(); yta(ctx, c, t * (1 + 2 * (1 - slat)), { z, bubblor: slat }) 
      const r = random(12); for (let i = 0; i < 26; i++) { const a = r() * 7 + t * 2.4, q = r() * 1.5, p = P([q * Math.cos(a), q * Math.sin(a), z + 0.03]); ctx.globalAlpha = (1 - slat) * 0.8; blobs(ctx, [{ x: p[0], y: p[1], k: p[3], r: 0.07 + r() * 0.08, shape: shapeOf('smula', i), rot: a, col: botten }]) } ctx.globalAlpha = 1 }
  }, (ctx, t) => {
    steam(ctx, t, P([0, 0.2, TOP]), 2.4, 0.2 + 0.5 * span(t, 4, 6))
    const s = varv(1.6, 5.8, 0.72, 0)(t), z = lerp(0.35, WATER, smooth(span(t, 3.1, 4.4)))
    if (s) whisk(ctx, [s[0], s[1], z + s[2]], { ...grepp(s), spin: t * 6 })
    if (slide(t) < 1) { const l = at(0.3 - slide(t) * 0 + slide(t) * 0.95, 0.5 - slide(t) * 0.1, 0.17), left = 1 - span(t, 3.1, 4.1); jug(ctx, l, 0.25 + 0.75 * smooth(span(t, 2.85, 3.1)) + 0.5 * span(t, 3.1, 4.1) - 1.2 * smooth(span(t, 4.15, 4.4)), mjolk, lerp(0.05, 0.95, left ** 0.8)); stream(ctx, [l[0], l[1] + 0.012 * W, 0, l[3]], P([-1.05, 0.2, z]), mjolk, t, { head: span(t, 3.05, 3.2), tail: span(t, 4.1, 4.3) }) }
  })
}
/** The lid put on, the heat turned down, and it simmers under it. */
export function lock(colour0, id) {
  const col = colour0 ?? UTSEENDE.sas, u = id && UTSEENDE[id], rnd = random(18), bitar = u ? Array.from({ length: 34 }, () => ({ a: rnd() * 7, q: Math.sqrt(rnd()) * 1.6, r: lerp(...u.storlek, rnd()), n: Math.floor(rnd() * 40) })) : []
  return pot(4.4, 0.35, (ctx, t) => { yta(ctx, col, t, { bubblor: 1 }); const c = u && mix3(u.stekt ?? u, col, 0.4); blobs(ctx, bitar.map((b) => { const p = P([b.q * Math.cos(b.a), b.q * Math.sin(b.a), WATER + 0.06 + 0.03 * Math.sin(t * 5 + b.a)]); return { x: p[0], y: p[1], k: p[3], r: b.r, shape: shapeOf(u.form, b.n), rot: b.a, col: c, d: p[1] } }).sort((a, b) => a.d - b.d)) }, (ctx, t) => {
    const ner = smooth(span(t, 0.5, 1.4)), hopp = ner >= 1 ? 0.02 * Math.abs(Math.sin(t * 11)) * (Math.sin(t * 2.3) > 0 ? 1 : 0.3) : 0, z = TOP + 0.03 + (1 - ner) * 2.2 + hopp, x = (1 - ner) * 1.5
    steam(ctx, t, P([0, 0.2, TOP]), 2.6, 0.8 * (1 - ner))
    if (ner >= 0.95) for (const m of [-1, 1]) steam(ctx, t + m, P([m * 2.1, 0, TOP + 0.1]), 0.35, 0.45)
    const k = P([x, 0, z])[3], ring = (r, dz) => range(0, Math.PI * 2, 56).slice(0, -1).map((a) => P([x + r * Math.cos(a), r * Math.sin(a), z + dz]))
    path(ctx, ring(2.08, -0.03)); ctx.fillStyle = '#6d7b7f'; ctx.fill()
    for (let i = 0; i <= 10; i++) { const v = i / 10; path(ctx, ring(2.06 * Math.sqrt(1 - v * v * 0.86), 0.42 * v)); ctx.fillStyle = css(mixRgb([140, 154, 158], [214, 224, 226], v)); ctx.fill() }
    soft(ctx, wobble(2, 20, 0.02).map(([a, q]) => { const p = P([x - 0.7 + 0.42 * q * Math.cos(a), 0.5 + 0.2 * q * Math.sin(a), z + 0.4]); return p })); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill()
    const kn = [P([x, 0, z + 0.4]), P([x, 0, z + 0.72])]; limb(ctx, kn, [0.14, 0.27], COL.handle, 1.4 * px()); limb(ctx, [P([x, 0, z + 0.74]), P([x + 0.01, 0, z + 0.75])], [0.2, 0.2], COL.handleLight, 0, -0.03 * k, -0.05 * k)
    const bort = smooth(span(t, 1.55, 2.1)); if (bort < 1) { const h = P([x + 0.05 + bort * 3.4, -0.02, z + 0.86 + bort * 0.8]), f = fist(h, [h[0] - k, h[1] + 0.12 * k], [h[0] + 3 * k, h[1] + 1.1 * k]); f.under(ctx); f.over(ctx) }
  })
}
/** The stick blender: a soup in pieces becomes smooth. */
export function mixa(colour0, id) {
  const till = colour0 ?? { base: rgb('#e8a04a'), light: rgb('#fbd49a'), shade: rgb('#b06c22') }, u = UTSEENDE[id ?? 'rotfrukter'], rnd = random(28), buljong = mix3(till, UTSEENDE['vitt-vin'], 0.35)
  const bitar = Array.from({ length: 40 }, () => ({ a: rnd() * 7, q: Math.sqrt(rnd()) * 1.65, r: 0.2 + rnd() * 0.1, n: Math.floor(rnd() * 40), g: rnd() }))
  return pot(5, 0, (ctx, t) => {
    const m = smooth(span(t, 0.8, 4.2)); yta(ctx, mix3(buljong, till, m), t * (1 + 2 * m), {})
    blobs(ctx, bitar.map((b) => { const f = 1 - smooth(clamp((m - b.g * 0.55) / 0.4)), a = b.a + Math.max(0, t - 0.8) * 1.3, q = b.q * lerp(0.75, 1, f), p = P([q * Math.cos(a), q * Math.sin(a), WATER + 0.05]); return { x: p[0], y: p[1], k: p[3], r: b.r * f, shape: shapeOf('bit', b.n), rot: a, col: mix3(u.stekt ?? u, till, m * 0.6), d: p[1] } }).filter((p) => p.r > 0.03).sort((a, b) => a.d - b.d))
  }, (ctx, t) => {
    const out = 1 - smooth(span(t, 0, 0.6)) + smooth(span(t, 4.3, 4.8)); if (out >= 1) return
    const a = t * 2.1, x = 0.75 * Math.cos(a) + out * 3.4, y = 0.55 * Math.sin(a), z = WATER + 0.02 + out * 2, k = P([x, y, z])[3], j = (h, dx = 0) => P([x + dx + h * 0.16, y, z + h]), skak = Math.sin(t * 60) * 0.008 * k
    if (out < 0.05) for (let i = 0; i < 3; i++) { const g = ((t * 2.6 + i / 3) % 1), p = P([x, y, WATER + 0.03]); ctx.beginPath(); ctx.ellipse(p[0], p[1], (0.35 + g * 0.55) * k, (0.27 + g * 0.42) * k, 0, 0, 7); ctx.strokeStyle = css(till.light); ctx.globalAlpha = 0.8 * (1 - g); ctx.lineWidth = 0.06 * k; ctx.stroke(); ctx.globalAlpha = 1 }
    limb(ctx, [j(0.02), j(0.4)], [0.33, 0.13], COL.steelDark, 1.3 * px(), skak); limb(ctx, [j(0.02), j(0.4)], [0.31, 0.11], COL.steel, 0, skak); limb(ctx, [j(0.3), j(1.7)], [0.12, 0.14], COL.steelDark, 1.3 * px(), skak); limb(ctx, [j(0.3), j(1.7)], [0.11, 0.13], COL.steel, 0, skak); limb(ctx, [j(0.3), j(1.7)], [0.035, 0.04], COL.steelLight, 0, skak - 0.05 * k)
    const h = j(2.35), f = fist([h[0], h[1], 0, k], j(0), at(1.25, 0.62), { wrist: [-0.3, 0.95], mirror: 1 }); f.under(ctx)
    limb(ctx, [j(1.7), j(3.1)], [0.25, 0.29], '#1b2221', 1.4 * px(), skak); limb(ctx, [j(1.7), j(3.1)], [0.24, 0.28], '#f2ede0', 0, skak); limb(ctx, [j(1.78), j(3.05)], [0.07, 0.09], '#ffffff', 0, skak - 0.1 * k)
    f.over(ctx, { thumb: false })
  })
}
/** The water poured off: pasta or potatoes over into the colander. */
export function hallAv(id) {
  const u = UTSEENDE[id], kokt = mix3(u, u.stekt ?? u, 0.9), rnd = random(37), n = u.form === 'korn' ? 260 : u.form === 'ror' ? 60 : u.form === 'lang' ? 70 : 24
  const bitar = Array.from({ length: n }, (_, i) => { const q = Math.sqrt(rnd()) * 1.4, a = rnd() * 7; return { x: q * Math.cos(a), y: q * Math.sin(a), h: rnd(), rot: rnd() * 7, n: Math.floor(rnd() * 40), born: 0.9 + 1.5 * (i / n), v: rnd() } })
  const C = { az: 0, el: 50, zoom: 0.18, target: [0, 0, 0.55], middle: 0.67 }, T = 1.15, rad = (z) => lerp(1.05, 2, (z / T) ** 0.6), vatten = { base: rgb('#cfe3df'), light: rgb('#ffffff'), shade: rgb('#9fbdb8') }
  const slide = (t) => inut(t, 0, 0.55, 2.9, 3.4)
  return { langd: 4.6, ruta: [-0.14, 0.2, 1.28], draw(ctx, t, w, h) {
    size(w, h); camera(C); ctx.save(); ctx.lineJoin = 'round'; const k = P([0, 0, 0])[3]
    // The sink.
    ctx.fillStyle = COL.counter; ctx.fillRect(-W, -W, 3 * W, 4 * W); const ho = [[-3, -2.4], [3, -2.4], [3, 2.6], [-3, 2.6]].map(([x, y]) => P([x, y, -0.5])); path(ctx, ho); ctx.lineWidth = 0.5 * k; ctx.strokeStyle = '#dfe7e7'; ctx.stroke(); ctx.lineWidth = 0.3 * k; ctx.strokeStyle = '#a9b6b9'; ctx.stroke(); ctx.fillStyle = '#b9c5c8'; ctx.fill()
    const rin = span(t, 0.9, 1.4) * (1 - 0.8 * span(t, 2.8, 4.2)); ctx.globalAlpha = rin; for (let i = 0; i < 4; i++) { const g = (t * 1.2 + i / 4) % 1, p = P([0.2, -1.1, -0.5]); ctx.beginPath(); ctx.ellipse(p[0], p[1], (1.3 + g * 1.5) * k, (0.5 + g * 0.8) * k, 0, 0, 7); ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - g)})`; ctx.lineWidth = 0.05 * k; ctx.stroke() } ctx.globalAlpha = 1
    const ring = (r, z) => circle(r, z)
    path(ctx, ring(1.4, -0.45).map(([x, y]) => [x + 0.2 * k, y + 0.15 * k])); ctx.fillStyle = 'rgba(30,50,50,0.3)'; ctx.fill()
    for (const m of [-1, 1]) { const q = [[1.9, 0.4], [2.45, 0.35], [2.45, -0.35], [1.9, -0.4]].map(([x, y]) => P([x * m, y, T - 0.05])); limb(ctx, q, [0.08, 0.09, 0.09, 0.08], '#6d7b7f', 1.4 * px()); limb(ctx, q, [0.06, 0.07, 0.07, 0.06], '#e6eded') }
    const l = P([-2, 0, 0.6])[0], r = P([2, 0, 0.6])[0], g = ctx.createLinearGradient(l, 0, r, 0); for (const [s, c] of [[0, '#7f8c90'], [0.2, '#eef3f3'], [0.6, '#a9b6ba'], [1, '#75848a']]) g.addColorStop(s, c)
    for (let i = 0; i <= 16; i++) { const z = (T * i) / 16; path(ctx, ring(rad(z), z)); ctx.fillStyle = g; ctx.fill() }
    for (let row = 0; row < 3; row++) for (let i = 0; i < 15; i++) { const z = 0.3 + row * 0.27, a = Math.PI + ((i + 0.5 + (row % 2) * 0.5) / 15) * Math.PI, p = P([rad(z) * Math.cos(a), rad(z) * Math.sin(a), z]); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.06 * k * Math.max(0.3, -Math.sin(a)), 0.06 * k, 0, 0, 7); ctx.fillStyle = '#4d5a5e'; ctx.fill()
      if (rin > 0.05 && (i + row) % 2) { const v = (t * 2.4 + i * 0.37 + row * 0.2) % 1; limb(ctx, [[p[0], p[1] + v * 0.5 * k, 0, k], [p[0], p[1] + (v * 0.5 + 0.2) * k, 0, k]], [0.025, 0.035], `rgba(226,242,240,${rin})`) } }
    path(ctx, ring(2.06, T)); ctx.fillStyle = '#eef3f3'; ctx.fill(); ctx.save(); path(ctx, ring(1.95, T)); ctx.clip(); for (let i = 0; i <= 8; i++) { const z = lerp(T, 0.45, i / 8); path(ctx, ring(rad(z) - 0.05, z)); ctx.fillStyle = css(mixRgb([120, 134, 138], [170, 183, 186], i / 8)); ctx.fill() }
    for (let i = 0; i < 40; i++) { const a = i * 2.4, q = Math.sqrt(i / 40) * 1.6, p = P([q * Math.cos(a), q * Math.sin(a), 0.5]); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.06 * k, 0.045 * k, 0, 0, 7); ctx.fillStyle = '#5a686c'; ctx.fill() }
    const lip = at(0.52 + slide(t) * 0.9, 0.5 - slide(t) * 0.1, 0.18), lagda = [], faller = []
    for (const b of bitar) { const f = clamp((t - b.born) / 0.4); if (t < b.born) continue; const z = 0.6 + b.h * 0.5 * (1 - Math.hypot(b.x, b.y) / 2), p = P([b.x, b.y, z]), x = lerp(lip[0], p[0], f), y = lerp(lip[1], p[1], f * f); (f < 1 ? faller : lagda).push({ b, x, y, k: p[3], d: b.y - z * 0.6, a: b.rot + (1 - f) * 5 }) }
    const rita = (q) => { if (u.form === 'lang') return strand(ctx, [(q.x - P([0, 0, 0.6])[0]) / q.k, (P([0, 0, 0.6])[1] - q.y) / q.k / 0.766, 0.6], [Math.cos(q.a), Math.sin(q.a)], 0.55, 0.05, kokt, q.b.n); if (u.form === 'bit') return blobs(ctx, [{ x: q.x, y: q.y, k: q.k, r: 0.34, shape: shapeOf('bit', q.b.n), rot: q.a, col: kokt }]); const s = u.form === 'korn' ? [0.17, 0.05] : [0.24, 0.16], e = [[q.x - Math.cos(q.a) * s[0] * q.k, q.y - Math.sin(q.a) * s[0] * 0.8 * q.k, 0, q.k], [q.x + Math.cos(q.a) * s[0] * q.k, q.y + Math.sin(q.a) * s[0] * 0.8 * q.k, 0, q.k]]; limb(ctx, e, [s[1], s[1]], css(kokt.shade), 0.8 * px()); limb(ctx, e, [s[1] * 0.85, s[1] * 0.85], css(kokt.base), 0, -0.01 * k, -0.02 * k); limb(ctx, e, [s[1] * 0.3, s[1] * 0.3], css(kokt.light), 0, -0.02 * k, -s[1] * 0.4 * k) }
    lagda.sort((a, b) => b.d - a.d).forEach(rita); ctx.restore()
    steam(ctx, t, P([0, 0.3, T]), 3, 0.9 * span(t, 1, 1.8))
    if (t > 0.75 && t < 2.7) stream(ctx, [lip[0], lip[1], 0, lip[3]], P([0, 0.2, 0.7]), vatten, t, { head: span(t, 0.75, 0.95), tail: span(t, 2.4, 2.65), wide: 0.3 })
    faller.forEach(rita)
    if (slide(t) < 1) { // the saucepan, tipped
      const a = -0.35 - 0.75 * smooth(span(t, 0.45, 0.9)) - 0.25 * span(t, 0.9, 2.4) + 0.9 * smooth(span(t, 2.6, 2.95)), kk = 0.18 * W, L = (x, y) => [lip[0] + (x * Math.cos(a) - y * Math.sin(a)) * kk, lip[1] + (x * Math.sin(a) + y * Math.cos(a)) * kk, 0, kk], gg = ctx.createLinearGradient(L(0, 0)[0], L(0, 0)[1], L(2.7, 0)[0], L(2.7, 0)[1]); for (const [s, c] of [[0, '#8b989c'], [0.25, '#eef3f3'], [0.7, '#9aa8ac'], [1, '#6f7d81']]) gg.addColorStop(s, c)
      const hand = L(3.6, 0.42), f = fist(hand, L(2.6, 0.42), at(1.35, 0.6)); f.under(ctx)
      limb(ctx, [L(2.6, 0.42), L(4.5, 0.42)], [0.13, 0.17], '#0c1110', 1.3 * px()); limb(ctx, [L(2.6, 0.42), L(4.5, 0.42)], [0.12, 0.16], '#232b2a')
      path(ctx, [L(0, 0), L(2.7, 0), L(2.62, 1.5), L(2.4, 1.72), L(0.3, 1.72), L(0.08, 1.5)]); ctx.fillStyle = gg; ctx.fill(); ctx.strokeStyle = '#5f6d71'; ctx.lineWidth = 1.6 * px(); ctx.stroke()
      ctx.beginPath(); const m = L(1.35, 0); ctx.ellipse(m[0], m[1], 1.38 * kk, 0.36 * kk, a, 0, 7); ctx.fillStyle = '#6b797d'; ctx.fill(); ctx.strokeStyle = '#eef3f3'; ctx.lineWidth = 0.07 * kk; ctx.stroke()
      f.over(ctx)
    }
    ctx.restore()
  } }
}
/** Whole eggs boiling. */
export function kokaAgg() {
  const skal = { base: rgb('#edc39a'), light: rgb('#fde6cd'), shade: rgb('#bd8a5c') }, rnd = random(6), agg = [[-0.7, 0.5], [0.55, 0.62], [0, -0.1], [-0.95, -0.55], [0.9, -0.5]].map(([x, y]) => ({ x, y, r: rnd() * 6 }))
  return pot(4.6, 1, (ctx, t) => {
    const boil = smooth(span(t, 0.8, 2.2)); path(ctx, circle(1.9, WATER)); ctx.fillStyle = '#7f9c9b'; ctx.fill(); path(ctx, circle(1.55, WATER - 0.12)); ctx.fillStyle = '#93b0ae'; ctx.fill()
    for (const a of [...agg].sort((p, q) => q.y - p.y)) { const p = P([a.x + 0.05 * boil * Math.sin(t * 7 + a.r), a.y + 0.04 * boil * Math.cos(t * 6 + a.r), WATER - 0.1 + 0.05 * boil * Math.sin(t * 9 + a.r)]); blobs(ctx, [{ x: p[0], y: p[1], k: p[3], r: 0.44, shape: range(0, 6.283, 24).slice(0, -1).map((v) => [v, 0.86 + 0.14 * Math.cos(2 * v) + 0.06 * Math.cos(v)]), rot: a.r + 0.15 * boil * Math.sin(t * 3 + a.r), col: skal }]) }
    path(ctx, circle(1.9, WATER)); ctx.fillStyle = 'rgba(176,204,200,0.42)'; ctx.fill()
    const r = random(6); for (let i = 0; i < 130; i++) { const nar = r(), a = r() * 7, q = Math.sqrt(r()) * 1.8, life = ((t + r() * 3) / (0.35 + r() * 0.5)) % 1, s = 0.03 + r() * 0.085; if (nar > boil) continue; const p = P([q * Math.cos(a), q * Math.sin(a), WATER + 0.03]), g = s * (0.4 + 0.8 * life) * p[3]; ctx.beginPath(); ctx.ellipse(p[0], p[1], g, g * 0.82, 0, 0, 7); ctx.fillStyle = `rgba(236,248,246,${0.5 * (1 - life)})`; ctx.fill(); ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - life ** 3)})`; ctx.lineWidth = 1.5 * px(); ctx.stroke() }
  }, (ctx, t) => steam(ctx, t, P([0, 0.2, TOP]), 2.8, 0.25 + 0.75 * smooth(span(t, 0.8, 2.2))))
}
