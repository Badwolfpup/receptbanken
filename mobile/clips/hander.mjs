/** What the hands do on the table: forming, breading, kneading, rolling, spreading, peeling, and waiting. */
import { COL, P, W, camera, clamp, css, flesh, lerp, limb, mixRgb, path, px, random, range, rgb, size, sleeve, smooth, span } from './bas.mjs'
import { blobs, inut, mix3, shapeOf } from './panna.mjs'
import { at, fist, jug, mill, soft, steam, strand, stream, wobble } from './redskap.mjs'
import { bowlBack, bowlInside } from './skal.mjs'
import { plate, table } from './tallrik.mjs'
import { HEL, hel, nypa, ugnsfarg } from './ugn.mjs'
import { UTSEENDE } from './utseende.mjs'

const CAMERA = { az: 0, el: 50, zoom: 0.182, target: [0, 0, 0.3], middle: 0.58 }, RUTA = [-0.083, 0.29, 1.167]
export const scen = (langd, rita) => ({ langd, ruta: RUTA, draw(ctx, t, w, h) { size(w, h); camera(CAMERA); ctx.save(); ctx.lineJoin = 'round'; table(ctx); rita(ctx, t); ctx.restore() } })
export const ring = (r, z, x = 0, y = 0, n = 44) => range(0, Math.PI * 2, n).slice(0, -1).map((a) => P([x + r * Math.cos(a), y + r * Math.sin(a), z]))
const DEG = { base: rgb('#f3e2ba'), light: rgb('#fff6de'), shade: rgb('#c6ab75') }, MJOL = UTSEENDE.mjol
/** An open hand, back upwards: `mid` is the middle of the palm, the fingers point along `ang` (on the screen). */
export function hand(ctx, mid, ang, arm, { m = 1, spread = 1 } = {}) {
  const k = mid[3], c = Math.cos(ang), s = Math.sin(ang), L = (x, y) => [mid[0] + (x * c - y * m * s) * k, mid[1] + (x * s + y * m * c) * k, 0, k], w = L(-0.85, 0), part = (v) => [lerp(w[0], arm[0], v), lerp(w[1], arm[1], v), 0, k], lift = [-0.02 * k, -0.03 * k]
  sleeve(ctx, part(0.3), arm, 0.45, 0.62); flesh(ctx, [part(0.36), w], [0.33, 0.3])
  const ys = [-0.42, -0.15, 0.13, 0.39], len = [0.86, 1.06, 1.12, 1.0], roots = ys.map((y) => L(0.12, y * 0.98))
  flesh(ctx, [L(0.55, 0.78), L(0.12, 0.7), L(-0.45, 0.34)], [0.115, 0.145, 0.19]); limb(ctx, [w, L(-0.05, 0)], [0.31, 0.46], COL.skinLine, 1.6 * px()); limb(ctx, [w, L(-0.05, 0)], [0.31, 0.46], COL.skinShade)
  ys.forEach((y, i) => flesh(ctx, [L(len[i], y * (1 + 0.22 * spread)), L(0.6, y * (1 + 0.1 * spread)), roots[i]], [0.108, 0.13, 0.16]))
  limb(ctx, [part(0.36), w, L(-0.05, 0)], [0.3, 0.29, 0.44], COL.skin, 0, ...lift); roots.forEach((r) => limb(ctx, [r, L(-0.2, 0)], [0.158, 0.3], COL.skin, 0, ...lift)); limb(ctx, [L(0.12, 0.66), L(-0.4, 0.32)], [0.13, 0.18], COL.skin, 0, ...lift)
  ctx.fillStyle = COL.skinLight; roots.forEach((r) => { ctx.beginPath(); ctx.ellipse(r[0] + 0.02 * k, r[1] - 0.05 * k, 0.07 * k, 0.045 * k, -0.4, 0, 7); ctx.fill() })
}
const mjolat = (ctx, r = 2.2) => { const rnd = random(3); ctx.fillStyle = 'rgba(255,252,242,0.55)'; soft(ctx, wobble(6, 40, 0.1).map(([a, q]) => P([r * 1.05 * q * Math.cos(a), r * 0.8 * q * Math.sin(a), 0]))); ctx.fill(); for (let i = 0; i < 130; i++) { const a = rnd() * 7, q = Math.sqrt(rnd()) * r * 1.25, p = P([q * Math.cos(a), q * 0.8 * Math.sin(a), 0]); ctx.beginPath(); ctx.arc(p[0], p[1], (0.012 + rnd() * 0.03) * p[3], 0, 7); ctx.fillStyle = 'rgba(255,253,246,0.85)'; ctx.fill() } }
/** A lump of dough: radii, height, dents. */
export function klump(ctx, rx, ry, h, { x = 0, y = 0, z = 0, n = 5, buckla = 0.03, col = DEG } = {}) {
  const k = P([x, y, z])[3], r = (a) => 1 + buckla * (Math.sin(2 * a + n) + 0.6 * Math.sin(3 * a + 2 * n)), lager = (v) => range(0, Math.PI * 2, 40).slice(0, -1).map((a) => { const m = Math.sqrt(1 - v * v * 0.82) * r(a); return P([x + rx * m * Math.cos(a), y + ry * m * Math.sin(a), z + h * v]) })
  path(ctx, lager(0).map(([a, b]) => [a + 0.13 * k, b + 0.1 * k])); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill()
  for (let i = 0; i <= 10; i++) { path(ctx, lager(i / 10)); ctx.fillStyle = css(mixRgb(col.shade, col.base, Math.min(1, (i / 10) ** 0.7 * 1.1))); ctx.fill() }
  soft(ctx, wobble(n, 20, 0.05).map(([a, q]) => P([x + rx * (-0.22 + 0.42 * q * Math.cos(a)), y + ry * (0.18 + 0.32 * q * Math.sin(a)), z + h]))); ctx.fillStyle = css(col.light); ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1
}

/** Mince rolled between the palms and laid with the others: meatballs, or patties pressed flat. */
export function forma(id = 'kottbulle') {
  const u = HEL[id], boll = id === 'kottbulle' || id === 'brod', PER = 1.9, plats = (boll ? [[-1.5, 0.75], [-0.75, 0.95], [0, 1.0], [0.75, 0.95], [1.5, 0.75], [-1.15, 0.2]] : [[-1.3, 0.85], [0, 1.0], [1.3, 0.85]]), fore = plats.length - 2
  return scen(4.3, (ctx, t) => {
    const n = clamp(Math.floor(t / PER), 0, 2), f = t - n * PER
    ctx.save(); const k0 = P([0, 0.7, 0])[3]; path(ctx, ring(2.3, 0, 0, 0.65).map(([x, y]) => [x + 0.12 * k0, y + 0.1 * k0])); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill(); path(ctx, ring(2.3, 0.06, 0, 0.65)); ctx.fillStyle = '#e4d9be'; ctx.fill(); path(ctx, ring(2.24, 0.1, 0, 0.65)); ctx.fillStyle = '#fffaf0'; ctx.fill(); path(ctx, ring(1.85, 0.08, 0, 0.65)); ctx.fillStyle = '#f3ead4'; ctx.fill(); ctx.restore()
    plats.slice(0, fore + n).forEach(([x, y], i) => hel(ctx, id, [x, y, 0.1], i, 0, { tjock: boll ? 0.34 : 0.2 }))
    if (n > 1) return
    const lagg = smooth(span(f, 1.25, 1.65)), bort = smooth(span(f, 1.65, PER)), inn = smooth(span(f, 0, 0.3)), mal = plats[fore + n], va = f * 9, tryck = boll ? 0 : smooth(span(f, 0.75, 1.15)), dx = 0.17 * Math.cos(va) * (1 - lagg), dy = 0.12 * Math.sin(va) * (1 - lagg)
    const x = lerp(0, mal[0], lagg), y = lerp(-1.25, mal[1], lagg), z = lerp(0.75, 0.14, lagg), c = P([x, y, z]), k = c[3], ut = (1 - inn) + bort
    hand(ctx, [c[0] - (0.12 + ut * 3) * k - dx * k, c[1] + 0.3 * k + lagg * 0.35 * k, 0, k], -0.12, at(-0.3, c[1] / W + 0.42), { m: 1 })
    if (ut < 0.5 || bort > 0) hel(ctx, id, [x + dx * 0.4, y, z], va * 0.4, 0, { tjock: lerp(boll ? 0.4 : 0.42, boll ? 0.34 : 0.2, tryck), m: boll ? 1.25 - 0.25 * lagg : lerp(0.78, 1, tryck) })
    hand(ctx, [c[0] + (0.2 + ut * 3) * k + dx * k + lagg * 0.9 * k, c[1] - (0.72 - 0.25 * tryck) * k + dy * k - lagg * 0.5 * k, 0, k], Math.PI + 0.12, at(1.3, c[1] / W + 0.32), { m: -1 })
  })
}
/** An egg cracked on the rim, opened over the bowl. */
export function knacka() {
  const SK = { base: rgb('#e9b98f'), light: rgb('#fbe0c3'), shade: rgb('#b98257') }, gul = UTSEENDE.agg, vita = UTSEENDE.aggvita
  return scen(4, (ctx, t) => {
    bowlBack(ctx); ctx.save(); bowlInside(ctx, 0.5); const k = P([0, 0, 0.5])[3], fall = clamp((t - 1.75) / 0.38), land = smooth(span(t, 2.05, 2.5))
    const agg = (x, y, r, a) => { const p = P([x, y, 0.55]); ctx.globalAlpha = a * 0.92; blobs(ctx, [{ x: p[0], y: p[1], k, r: r * 1.15, shape: wobble(21, 26, 0.09), rot: 0, col: vita }]); ctx.globalAlpha = a; blobs(ctx, [{ x: p[0], y: p[1] - 0.04 * k, k, r: 0.36, shape: wobble(3, 24, 0.02), rot: 0, col: gul }]); ctx.globalAlpha = 1 }
    agg(-0.75, 0.3, 0.72, 1); if (land > 0) agg(0.3, -0.25, 0.4 + 0.38 * land, 1); ctx.restore()
    const out = 1 - smooth(span(t, 0, 0.4)) + smooth(span(t, 2.7, 3.3)); if (out >= 1) return
    const knack = t < 1.15 ? Math.max(0, Math.sin(span(t, 0.4, 1.1) * Math.PI * 2 - 0.6)) : 0, upp = smooth(span(t, 1.1, 1.55)), a = P([lerp(1.95, 0.3, upp) + 0 + out * 3, -0.25, lerp(1.5, 2.3, upp) + 0.55 * (1 - knack) * (1 - upp)]), kk = a[3], op = smooth(span(t, 1.5, 1.95))
    if (fall > 0 && fall < 1) { const q = P([0.3, -0.25, 0.55]), y = lerp(a[1], q[1], fall * fall); limb(ctx, [[a[0], a[1], 0, kk], [a[0], y, 0, kk]], [0.12, 0.3], 'rgba(243,240,223,0.85)'); blobs(ctx, [{ x: a[0], y, k: kk, r: 0.34, shape: wobble(3, 24, 0.02), rot: 0, col: gul }]) }
    for (const m of [-1, 1]) { // the two halves with the hand behind each
      const d = op * 0.52 * m - (m < 0 ? out * 6 : 0), vr = op * 0.75 * m, c = [a[0] + d * kk, a[1] - op * 0.05 * kk], pt = (x, y) => [c[0] + (x * Math.cos(vr) - y * Math.sin(vr)) * kk, c[1] + (x * Math.sin(vr) + y * Math.cos(vr)) * kk]
      const half = range(0, Math.PI, 16).map((v) => pt(0.46 * Math.sin(v) * m, -0.36 * Math.cos(v) * (1 + 0.12 * Math.cos(v)))), kant = [pt(-0.06 * m, 0.2), pt(0.07 * m, 0.08), pt(-0.05 * m, -0.04), pt(0.06 * m, -0.17), pt(-0.04 * m, -0.28)]
      if (op > 0 || m > 0) { const arm = m > 0 ? at(1.3, a[1] / W + 0.42) : at(-0.3, a[1] / W + 0.42), h = [a[0] + (0.62 * m + d) * kk, a[1] + 0.16 * kk, 0, kk], g = fist(h, [h[0] - m * kk, h[1] - 0.1 * kk], arm, { mirror: m }); if (m > 0 || op > 0.02) { g.under(ctx); path(ctx, op > 0 ? [...half, ...kant] : ring2(a, kk)); ctx.fillStyle = css(SK.shade); ctx.fill(); path(ctx, (op > 0 ? [...half, ...kant] : ring2(a, kk)).map(([x, y]) => [a[0] + d * kk + (x - a[0] - d * kk) * 0.93 - 0.02 * kk, a[1] + (y - a[1]) * 0.93 - 0.02 * kk])); ctx.fillStyle = css(SK.base); ctx.fill(); ctx.beginPath(); ctx.ellipse(c[0] + (op > 0 ? 0.2 * m : -0.12) * kk, c[1] - 0.12 * kk, 0.09 * kk, 0.06 * kk, 0, 0, 7); ctx.fillStyle = css(SK.light); ctx.fill(); g.over(ctx) } }
      if (!op && t > 0.95 && m > 0) { path(ctx, [[0, -0.3], [0.08, -0.12], [-0.05, 0], [0.07, 0.14], [-0.02, 0.32]].map(([x, y]) => [a[0] + (x - 0.1) * kk, a[1] + y * kk]), false); ctx.strokeStyle = css(SK.shade); ctx.lineWidth = 0.035 * kk; ctx.stroke() }
    }
  })
}
const ring2 = (a, k) => range(0, Math.PI * 2, 32).slice(0, -1).map((v) => [a[0] + 0.46 * Math.cos(v) * k, a[1] + 0.37 * Math.sin(v) * k])

/** Three plates: flour, egg, crumbs; the piece goes through them all. */
export function panera(id = 'fiskfile') {
  const T = [[-1.95, 0.75], [0, -0.55], [1.95, 0.75]], C = [MJOL, mix3(UTSEENDE.agg, UTSEENDE.aggvita, 0.25), UTSEENDE.strobrod], rnd = random(13), korn = Array.from({ length: 110 }, () => [rnd() * 7, Math.sqrt(rnd()), rnd()])
  return scen(5.6, (ctx, t) => {
    T.forEach(([x, y], i) => {
      const k = P([x, y, 0])[3]; path(ctx, ring(1.22, 0, x, y).map(([a, b]) => [a + 0.1 * k, b + 0.08 * k])); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill(); path(ctx, ring(1.22, 0.05, x, y)); ctx.fillStyle = '#e4d9be'; ctx.fill(); path(ctx, ring(1.18, 0.09, x, y)); ctx.fillStyle = '#fffaf0'; ctx.fill()
      soft(ctx, wobble(i + 3, 36, i === 1 ? 0.02 : 0.06).map(([a, q]) => P([x + 0.95 * q * Math.cos(a), y + 0.95 * q * Math.sin(a), 0.1]))); ctx.fillStyle = css(C[i].shade); ctx.fill(); soft(ctx, wobble(i + 3, 36, i === 1 ? 0.02 : 0.06).map(([a, q]) => P([x + 0.9 * q * Math.cos(a), y + 0.9 * q * Math.sin(a), 0.16]))); ctx.fillStyle = css(C[i].base); ctx.fill()
      if (i !== 1) for (const [a, q, n] of korn) { const p = P([x + 0.86 * q * Math.cos(a), y + 0.86 * q * Math.sin(a), 0.18]); ctx.beginPath(); ctx.arc(p[0], p[1], (0.018 + n * 0.03) * k, 0, 7); ctx.fillStyle = css(n < 0.5 ? C[i].light : C[i].shade); ctx.fill() }
    })
    const g = clamp((t - 0.5) / 1.6, 0, 2.99), i = Math.floor(g), f = g - i, over = smooth(span(f, 0.72, 1)), nx = T[Math.min(2, i + 1)], a = T[i], bort = smooth(span(t, 4.95, 5.4)), inn = 1 - smooth(span(t, 0, 0.45)), doppa = Math.abs(Math.sin(clamp(f / 0.7) * Math.PI * 2))
    const x = lerp(a[0], nx[0], i < 2 ? over : 0) + inn * 1.5, y = lerp(a[1], nx[1], i < 2 ? over : 0), z = 0.22 + 0.35 * doppa * (i < 2 || t < 4.9 ? 1 : 0) + Math.sin(over * Math.PI) * 0.7 * (i < 2 ? 1 : 0) + inn * 1.6
    const kladd = [0.75, 0.6, 1][i], fram = smooth(clamp(f / 0.6)), fore = i === 0 ? null : i === 1 ? { ...MJOL, on: 0.75 } : { ...mix3(MJOL, C[1], 0.7), on: 0.65 }, nu = { ...(fore ? mix3(fore, C[i], fram) : C[i]), on: fore ? lerp(fore.on, kladd, fram) : kladd * fram }
    hel(ctx, id, [x, y, t > 4.9 ? 0.2 : z], 0.05, 0, { smet: nu, tjock: 0.18 })
    if (i === 2 && fram > 0.2) for (const [a2, q, n] of korn.slice(0, 80)) { const p = P([x + 0.68 * q * Math.cos(a2), y + 0.32 * q * Math.sin(a2), z + 0.24]); if (n > fram) continue; ctx.beginPath(); ctx.arc(p[0], p[1], (0.02 + n * 0.025) * p[3], 0, 7); ctx.fillStyle = css(n < 0.5 ? C[2].light : C[2].shade); ctx.fill() }
    if (bort < 1) { const p = P([x + 0.62 + bort * 3, y, z + 0.2 + bort]); nypa(ctx, [p[0], p[1], 0, p[3]], 0) }
  })
}
/** Half a citrus pressed over the bowl. */
export function pressa(id = 'citron') {
  const lime = id === 'lime', S = lime ? { base: rgb('#8dbb3a'), light: rgb('#cbe586'), shade: rgb('#5b8420') } : id === 'apelsin' ? { base: rgb('#f09a2e'), light: rgb('#fdcb83'), shade: rgb('#b8661a') } : { base: rgb('#f2cf3c'), light: rgb('#fdeE92'.toLowerCase()), shade: rgb('#bd9a1c') }, saft = lime ? { base: rgb('#dbe9a5'), light: rgb('#f7fcd9'), shade: rgb('#a9bd62') } : UTSEENDE.citron
  return scen(3.8, (ctx, t) => {
    bowlBack(ctx); ctx.save(); bowlInside(ctx, 0.35); const m = smooth(span(t, 0.8, 3.2)); path(ctx, ring(0.5 + 0.75 * m, 0.37)); ctx.fillStyle = css(saft.shade); ctx.fill(); path(ctx, ring(0.46 + 0.75 * m, 0.39)); ctx.fillStyle = css(saft.base); ctx.fill()
    for (let i = 0; i < 3; i++) { const g = (t * 1.8 + i / 3) % 1, p = P([0, 0, 0.4]); ctx.beginPath(); ctx.ellipse(p[0], p[1], (0.1 + g * 0.8) * p[3], (0.07 + g * 0.6) * p[3], 0, 0, 7); ctx.strokeStyle = css(saft.light); ctx.globalAlpha = (1 - g) * (m > 0 && m < 1 ? 0.9 : 0); ctx.lineWidth = 0.04 * p[3]; ctx.stroke() } ctx.globalAlpha = 1; ctx.restore()
    const out = 1 - smooth(span(t, 0, 0.45)) + smooth(span(t, 3.15, 3.6)); if (out >= 1) return
    const p = P([out * 3.2, 0, 2.15 + out * 0.4]), k = p[3], kram = 0.5 + 0.5 * Math.sin(t * 5), bx = 0.62 - 0.06 * kram, end = P([0, 0, 0.4])
    for (let i = 0; i < 5; i++) { const v = (t * 1.9 + i / 5) % 1, x = p[0] + (i % 2 ? 0.1 : -0.12) * k; if (t < 0.7 || t > 3.1) break; limb(ctx, [[x, lerp(p[1] + 0.3 * k, end[1], v * v), 0, k], [x, lerp(p[1] + 0.3 * k, end[1], v * v) + 0.1 * k, 0, k]], [0.035, 0.06], css(saft.shade)) }
    const f = fist([p[0] + 0.35 * k, p[1] - 0.28 * k, 0, k], [p[0] - k, p[1] - 0.2 * k], at(1.3, p[1] / W + 0.2)); f.under(ctx)
    path(ctx, range(0, Math.PI, 24).map((a) => [p[0] - Math.cos(a) * bx * k, p[1] + 0.12 * k - Math.sin(a) * 0.68 * k])); ctx.fillStyle = css(S.shade); ctx.fill(); path(ctx, range(0, Math.PI, 24).map((a) => [p[0] - 0.02 * k - Math.cos(a) * bx * 0.94 * k, p[1] + 0.1 * k - Math.sin(a) * 0.62 * k])); ctx.fillStyle = css(S.base); ctx.fill()
    ctx.beginPath(); ctx.ellipse(p[0], p[1] + 0.12 * k, bx * k, 0.24 * k, 0, 0, 7); ctx.fillStyle = css(S.light); ctx.fill(); ctx.beginPath(); ctx.ellipse(p[0], p[1] + 0.12 * k, bx * 0.86 * k, 0.19 * k, 0, 0, 7); ctx.fillStyle = css(saft.base); ctx.fill(); for (let i = 0; i < 9; i++) { const a = i * 0.698; ctx.beginPath(); ctx.moveTo(p[0], p[1] + 0.12 * k); ctx.lineTo(p[0] + Math.cos(a) * bx * 0.84 * k, p[1] + 0.12 * k + Math.sin(a) * 0.185 * k); ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = 0.03 * k; ctx.stroke() }
    f.over(ctx, { thumb: false })
  })
}
/** Kneading: both hands press the dough from them, fold, and again. */
export const knada = () => scen(4.8, (ctx, t) => {
  mjolat(ctx); const p = (t % 1.2) / 1.2, press = Math.sin(clamp(p / 0.6) * Math.PI), vik = smooth(span(p, 0.6, 0.85)) * (1 - smooth(span(p, 0.85, 1))), slat = smooth(t / 4.8)
  const vrid = Math.floor(t / 1.2) * 1.3; klump(ctx, 1.45 - 0.05 * press + 0.1 * vik, 1.1 + 0.32 * press - 0.12 * vik, 0.85 - 0.3 * press + 0.18 * vik, { y: 0.1 + 0.22 * press, n: 5 + vrid, buckla: lerp(0.06, 0.012, slat) })
  const c = P([0, -0.25 + 0.65 * press - 0.3 * vik, 0.95 - 0.3 * press + 0.3 * vik]), k = c[3]
  for (const m of [-1, 1]) hand(ctx, [c[0] + m * 0.66 * k, c[1] + 0.1 * k, 0, k], -Math.PI / 2 - m * 0.22, at(0.5 + m * 0.42, 1.55), { m, spread: 0.4 })
})
/** The dough rising in its bowl, the clock beside it. */
export const jasa = () => scen(4.6, (ctx, t) => {
  const m = smooth(span(t, 0.3, 4.2)); ctx.save(); ctx.translate(-0.13 * W, 0.04 * W); bowlBack(ctx); ctx.save(); const z = lerp(0.45, 1.05, m); path(ctx, ring(2.0, 1.3)); ctx.clip(); bowlInside(ctx, 0.3); ctx.restore(); klump(ctx, lerp(1.2, 1.88, m), lerp(1.15, 1.8, m), lerp(0.5, 0.75, m), { z: z - 0.1, n: 3, buckla: 0.012 }); ctx.restore()
  klocka(ctx, t / 4.4, at(0.83, 0.52, 0.2))
})
/** A clock whose hand goes round, the time passed filled in. */
export function klocka(ctx, v, [x, y, , k]) {
  const R0 = 0.82 * k; ctx.beginPath(); ctx.arc(x + 0.08 * k, y + 0.1 * k, R0, 0, 7); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, R0, 0, 7); ctx.fillStyle = '#b8412c'; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, R0 * 0.86, 0, 7); ctx.fillStyle = '#fffaf0'; ctx.fill()
  const a = -Math.PI / 2 + clamp(v) * Math.PI * 2 * 0.97; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R0 * 0.72, -Math.PI / 2, a); ctx.closePath(); ctx.fillStyle = 'rgba(47,107,79,0.28)'; ctx.fill()
  for (let i = 0; i < 12; i++) { const b = (i * Math.PI) / 6; ctx.beginPath(); ctx.moveTo(x + Math.cos(b) * R0 * 0.72, y + Math.sin(b) * R0 * 0.72); ctx.lineTo(x + Math.cos(b) * R0 * 0.8, y + Math.sin(b) * R0 * 0.8); ctx.strokeStyle = '#39423f'; ctx.lineWidth = (i % 3 ? 0.03 : 0.06) * k; ctx.stroke() }
  ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * R0 * 0.66, y + Math.sin(a) * R0 * 0.66); ctx.strokeStyle = '#173127'; ctx.lineWidth = 0.075 * k; ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 0.08 * k, 0, 7); ctx.fillStyle = '#b8412c'; ctx.fill()
}
/** Left to rest or cool: pieces on the board, or nothing named, and the clock. */
export function vila(id) {
  return scen(4.2, (ctx, t) => {
    const k = P([0, 0, 0])[3], bx = [[-2.75, -1.35], [0.95, -1.35], [0.95, 1.3], [-2.75, 1.3]]; path(ctx, bx.map(([x, y]) => P([x + 0.12, y - 0.12, 0]))); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill(); path(ctx, bx.map(([x, y]) => P([x, y, 0]))); ctx.fillStyle = '#8d5f2c'; ctx.fill(); path(ctx, bx.map(([x, y]) => P([x, y, 0.14]))); ctx.fillStyle = '#c08a4c'; ctx.fill()
    ctx.strokeStyle = 'rgba(100,60,20,0.35)'; ctx.lineWidth = 0.025 * k; for (const y of [-0.7, 0, 0.65]) { path(ctx, [P([-2.7, y, 0.14]), P([0.9, y, 0.14])], false); ctx.stroke() }
    if (id && HEL[id]) { const u = HEL[id], n = u.l > 0.55 ? 2 : 4; for (let i = 0; i < n; i++) hel(ctx, id, n === 2 ? (u.b > 0.48 ? [-1.65 + i * 1.5, 0.1 - i * 0.3, 0.16] : [-0.9, 0.55 - i * 1.15, 0.16]) : [-1.6 + (i % 2) * 1.35, 0.55 - Math.floor(i / 2) * 1.15, 0.16], 0.12 * (i ? -1 : 1), 1, { tjock: 0.24, m: n === 2 ? (u.b > 0.48 ? 1.15 : 1.35) : 1.15 }) } 
    else { ctx.save(); ctx.translate(-0.16 * W, 0.03 * W); klump(ctx, 1.3, 0.95, 0.75, { z: 0.16, buckla: 0.01, col: HEL.brod.stekt }); ctx.restore() }
    const v = P([-0.9, 0.2, 0.5]); steam(ctx, t, v, 2, 0.95 * (1 - smooth(span(t, 0.5, 4)))); klocka(ctx, t / 4, at(0.84, 0.62, 0.2))
  })
}
/** Rolled out with the pin until it is thin and round. */
export const kavla = () => scen(4.6, (ctx, t) => {
  mjolat(ctx, 2.4); const m = smooth(span(t, 0.4, 4.1)), y = 0.15 + 0.95 * Math.sin(t * 4.1) * (0.5 + 0.5 * m) * smooth(span(t, 0.3, 0.8)), h = lerp(0.62, 0.1, m), ut = smooth(span(t, 4.1, 4.5))
  klump(ctx, lerp(0.95, 2.05, m), lerp(0.8, 1.55, m), h, { y: 0.1, buckla: 0.02 }); const z = h + 0.24 + ut * 1.2, yy = y - ut * 1.8, k = P([0, yy, z])[3], e = (x) => P([x, yy, z])
  limb(ctx, [P([-1.6, yy - 0.12, h]), P([1.6, yy - 0.12, h])], [0.24, 0.24], 'rgba(90,52,16,0.25)')
  for (const s of [-1, 1]) { limb(ctx, [e(1.6 * s), e(2.35 * s)], [0.1, 0.12], '#7a4c20', 1.3 * px()); limb(ctx, [e(1.6 * s), e(2.35 * s)], [0.09, 0.11], '#b98347') }
  limb(ctx, [e(-1.55), e(1.55)], [0.27, 0.27], '#8a5a2b', 1.4 * px()); limb(ctx, [e(-1.55), e(1.55)], [0.26, 0.26], '#d3a062'); limb(ctx, [e(-1.5), e(1.5)], [0.07, 0.07], '#f0d0a0', 0, 0, -0.1 * k)
  for (let i = 0; i < 5; i++) { const x = -1.3 + i * 0.62, d = ((t * 4 + i) % 1) * 0.3 - 0.12; path(ctx, [e(x), e(x + 0.35)].map(([a, b]) => [a, b + d * k]), false); ctx.strokeStyle = 'rgba(140,92,40,0.5)'; ctx.lineWidth = 0.025 * k; ctx.stroke() }
  for (const s of [-1, 1]) { const c = e(2.12 * s), f = fist(c, [c[0] - s * k, c[1]], at(0.5 + s * 0.52, 1.5), { mirror: s, wrist: [-0.55, -0.95] }); f.under(ctx); f.over(ctx, { thumb: false }) }
})
/** A tortilla filled, its sides folded in, and rolled. */
export function rulla(ids = ['kottfars', 'sallad', 'tomat']) {
  const T = { base: rgb('#f2dfb0'), light: rgb('#fff3d3'), shade: rgb('#c5a667') }, rnd = random(26), prick = Array.from({ length: 40 }, () => [rnd() * 7, Math.sqrt(rnd()) * 1.75, rnd()])
  return scen(5.4, (ctx, t) => {
    const f = smooth(span(t, 2.1, 2.9)), v = smooth(span(t, 3, 4.6)), rr = 1.95, k = P([0, 0, 0])[3], xe = lerp(rr, 1.18, f)
    const kontur = (m, z) => range(0, Math.PI * 2, 60).slice(0, -1).map((a) => { const x = rr * m * Math.cos(a), y = rr * m * Math.sin(a); return [clamp(x, -xe, xe), Math.max(y, lerp(-rr, rr * 0.86, v)), z] })
    if (v < 1) { path(ctx, kontur(1, 0).map(P).map(([x, y]) => [x + 0.08 * k, y + 0.07 * k])); ctx.fillStyle = 'rgba(90,52,16,0.32)'; ctx.fill(); path(ctx, kontur(1, 0.02).map(P)); ctx.fillStyle = css(T.shade); ctx.fill(); path(ctx, kontur(0.98, 0.06).map(P)); ctx.fillStyle = css(T.base); ctx.fill()
      for (const [a, q, n] of prick) { const x = q * Math.cos(a), y = q * Math.sin(a); if (Math.abs(x) > xe || y < lerp(-rr, rr, v)) continue; const p = P([x, y, 0.08]); ctx.beginPath(); ctx.ellipse(p[0], p[1], (0.05 + n * 0.09) * k, (0.035 + n * 0.06) * k, a, 0, 7); ctx.fillStyle = 'rgba(176,112,48,0.45)'; ctx.fill() } }
    const lista = [], r2 = random(8); ids.forEach((id, i) => { const u = UTSEENDE[id], n = Math.round(Math.min(60, u.antal) * (0.9 - i * 0.1)); for (let j = 0; j < n; j++) { const born = 0.35 + i * 0.55 + r2() * 0.35, x = (r2() - 0.5) * 2.1, y = -0.45 + (r2() - 0.5) * 0.75, fall = clamp((t - born) / 0.28), rad = lerp(...u.storlek, r2()), sh = shapeOf(u.form, j), rot = r2() * 7; if (t < born) continue; const p = P([x, y, 0.14 + i * 0.1 + (1 - fall * fall) * 1.8]); lista.push({ x: p[0], y: p[1], k, r: rad, shape: sh, rot, col: id === 'kottfars' ? UTSEENDE.kottfars.stekt : u, d: y - i * 0.4 }) } })
    if (v < 0.35) blobs(ctx, lista.sort((a, b) => b.d - a.d))
    for (const s of [-1, 1]) if (f > 0 && v < 1) { const w = (rr - 1.18) * f, pts = range(-1, 1, 16).map((q) => { const y = q * rr * 0.8, d = Math.sqrt(Math.max(0, rr * rr - y * y)) - 1.18; return [s * (xe - Math.max(0, Math.min(d, w)) * 1.05), Math.max(y, lerp(-rr, rr, v)), 0.2] }); path(ctx, [...pts, [s * xe, rr * 0.8, 0.1], [s * xe, Math.max(-rr * 0.8, lerp(-rr, rr, v)), 0.1]].map(P)); ctx.fillStyle = css(T.light); ctx.fill(); ctx.strokeStyle = css(T.shade); ctx.lineWidth = 1.4 * px(); ctx.stroke() }
    if (v > 0) { const y = lerp(-1.75, 0.95, v), r = lerp(0.12, 0.47, v ** 0.6), z = r, e = (x) => P([x, y, z]); limb(ctx, [e(-1.05), e(1.05)].map(([a, b, c, d]) => [a + 0.12 * k, b + 0.12 * k, c, d]), [r, r], 'rgba(90,52,16,0.3)'); limb(ctx, [e(-1.05), e(1.05)], [r, r], css(T.shade), 1.4 * px()); limb(ctx, [e(-1.05), e(1.05)], [r * 0.97, r * 0.97], css(T.base), 0, -0.01 * k, -0.02 * k); limb(ctx, [e(-1), e(1)], [r * 0.25, r * 0.25], css(T.light), 0, 0, -r * 0.45 * k); for (const [a, , n] of prick.slice(0, 16)) { const p = P([Math.cos(a * 3) * 1.1, y, z]); ctx.beginPath(); ctx.ellipse(p[0], p[1] + (n - 0.5) * r * 1.3 * k, 0.09 * k, 0.05 * k, 0, 0, 7); ctx.fillStyle = 'rgba(176,112,48,0.5)'; ctx.fill() } }
    const inn = smooth(span(t, 1.75, 2.15)), ut = smooth(span(t, 4.7, 5.2)); if (inn > 0 && ut < 1) for (const s of [-1, 1]) { const y = lerp(-0.5, lerp(-1.95, 0.75, v), smooth(span(t, 2.75, 3.05))), x = lerp(lerp(1.95, 1.2, f), 0.72, smooth(span(t, 2.75, 3.05))), c = P([s * (x + (1 - inn + ut) * 3), y - (ut * 1.5), 0.45 + 0.3 * v]); hand(ctx, [c[0] + s * 0.25 * k, c[1] + 0.3 * k, 0, k], -Math.PI / 2 - s * 0.45, at(0.5 + s * 0.55, 1.5), { m: s, spread: 0.3 }) }
  })
}
/** Spread over a slice of bread with the knife. */
export function bre(id = 'smor') { // the mince too, on a slice that is to be fried
  const u = UTSEENDE[id], skorpa = { base: rgb('#b87a3c'), shade: rgb('#7f4d1e') }, form = [[-1.45, -0.95], [1.45, -0.95], [1.5, 0.35], [1.62, 0.75], [1.35, 1.15], [0.6, 1.28], [-0.6, 1.28], [-1.35, 1.15], [-1.62, 0.75], [-1.5, 0.35]], rnd = random(2)
  return scen(4, (ctx, t) => {
    const k = P([0, 0, 0])[3], lager = (m, z) => form.map(([x, y]) => P([x * m, y * m + 0.05, z])); soft(ctx, lager(1, 0).map(([x, y]) => [x + 0.14 * k, y + 0.12 * k])); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill()
    for (let i = 0; i <= 5; i++) { soft(ctx, lager(1, 0.32 * (i / 5))); ctx.fillStyle = css(i < 5 ? skorpa.shade : skorpa.base); ctx.fill() } soft(ctx, lager(0.9, 0.34)); ctx.fillStyle = '#f5e4bd'; ctx.fill(); for (let i = 0; i < 60; i++) { const p = P([(rnd() - 0.5) * 2.5, (rnd() - 0.4) * 1.8, 0.35]); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.05 * k * (0.5 + rnd()), 0.03 * k, 0, 0, 7); ctx.fillStyle = 'rgba(205,170,105,0.6)'; ctx.fill() }
    const g = clamp((t - 0.6) / 2.6), kn = g * 5, x = -1.0 + 2 * Math.abs(((kn + 0) % 2) - 1), rad = Math.min(4, Math.floor(kn)), y = lerp(0.95, -0.65, g)
    if (g > 0) { ctx.save(); soft(ctx, lager(0.86, 0.35)); ctx.clip(); for (let i = 0; i <= rad; i++) { const yy = lerp(0.95, -0.65, (i + 0.5) / 5), a = i % 2 ? -1.6 : 1.6, till = i < rad ? -a : x; const b = [P([a, yy + 0.1, 0.38]), P([(a + till) / 2, yy, 0.38]), P([till, yy - 0.05, 0.38])]; limb(ctx, b, [0.27, 0.29, 0.27], css(u.shade), 0, 0, 0.05 * k); limb(ctx, b, [0.26, 0.28, 0.26], css(u.base)); limb(ctx, b, [0.05, 0.06, 0.05], css(u.light), 0, 0, -0.1 * k) } ctx.restore() }
    const out = 1 - smooth(span(t, 0, 0.5)) + smooth(span(t, 3.3, 3.8)); if (out >= 1) return
    const c = P([x + out * 3.4, y - 0.1, 0.45 + out * 0.9]), h = [c[0] + 1.75 * k, c[1] + 0.75 * k, 0, k], a = Math.atan2(c[1] - h[1], c[0] - h[0]), L = (n, s) => [h[0] + (n * Math.cos(a) - s * Math.sin(a)) * k, h[1] + (n * Math.sin(a) + s * Math.cos(a)) * k, 0, k], f = fist(h, c, at(1.25, 1.35), { mirror: -1 }); f.under(ctx)
    limb(ctx, [L(0.6, 0), L(-1, 0)], [0.1, 0.14], COL.handle, 1.3 * px()); limb(ctx, [L(0.5, -0.03), L(-0.9, -0.03)], [0.03, 0.04], COL.handleLight)
    path(ctx, [L(0.6, -0.09), L(1.5, -0.2), L(2.25, -0.2), L(2.42, -0.02), L(2.2, 0.14), L(0.6, 0.1)]); ctx.fillStyle = COL.steel; ctx.fill(); ctx.strokeStyle = COL.steelDark; ctx.lineWidth = 1.3 * px(); ctx.stroke(); limb(ctx, [L(1.7, 0.06), L(2.25, 0.04)], [0.1, 0.13], css(u.base)); f.over(ctx)
  })
}
/** Peeled: strip after strip off the potato, the carrot. */
export function skala(id = 'potatis') {
  const lang = ['morot', 'gurka', 'zucchini', 'selleri', 'palsternacka', 'aubergine'].includes(id), S = { potatis: ['#b98a50', '#dcb67e', '#80592c'], morot: ['#d8702a', '#f3a260', '#9c4a14'], sotpotatis: ['#a9563c', '#d28a6c', '#713122'], gurka: ['#4f8f3a', '#8cc26a', '#2e5f24'], zucchini: ['#4f8f3a', '#8cc26a', '#2e5f24'], apple: ['#c23a2e', '#ee8573', '#7f1d18'], selleri: ['#8fbf55', '#c5e594', '#5b8431'], palsternacka: ['#d9c48c', '#f3e6bd', '#a38a50'], rodbetor: ['#6d2338', '#a34d63', '#3d0f1d'], rotfrukter: ['#b89a63', '#dcc592', '#7d6335'], aubergine: ['#4a2558', '#80538f', '#2a1233'] }[id] ?? ['#b98a50', '#dcb67e', '#80592c'], skal = { base: rgb(S[0]), light: rgb(S[1]), shade: rgb(S[2]) }, inne = UTSEENDE[id === 'apple' ? 'potatis' : id] ?? UTSEENDE.potatis, a = lang ? 2.0 : 1.35, b = lang ? 0.42 : 0.85, N = 4, PER = 0.85, LANGD = 0.5 + N * PER + 0.4
  return scen(LANGD, (ctx, t) => {
    const c = P([-0.1, 0.05, 0.85]), k = c[3], E = (m) => range(0, Math.PI * 2, 48).slice(0, -1).map((v) => [c[0] + a * m * Math.cos(v) * k * (lang ? 1 : 1 + 0.04 * Math.sin(2 * v)), c[1] + b * m * Math.sin(v) * k * (lang ? 1 - 0.25 * Math.cos(v) : 1)]), g = (t - 0.45) / PER, i = Math.floor(g), f = smooth(clamp((g - i) / 0.75))
    const rn = random(6); for (let j = 0; j < Math.min(N, i); j++) { const p = P([-1.5 + j * 0.85, -1.6 + rn() * 0.4, 0.05]); const q = range(0, 1, 10).map((v) => [p[0] + (v - 0.5) * 1.1 * k, p[1] + Math.sin(v * 5 + j) * 0.13 * k, 0, k]); limb(ctx, q, q.map(() => 0.1), css(skal.shade), 0, 0.02 * k, 0.05 * k); limb(ctx, q, q.map(() => 0.1), css(j % 2 ? inne.base : skal.base)) }
    const arm = at(-0.3, c[1] / W + 0.32); { const h = [c[0] - (a * 0.62) * k, c[1] + 0.35 * k, 0, k], q = fist(h, [h[0], h[1] - k], arm, { wrist: [-0.7, -0.5] }); q.under(ctx) }
    path(ctx, E(1).map(([x, y]) => [x + 0.05 * k, y + 0.08 * k])); ctx.fillStyle = 'rgba(90,52,16,0.3)'; ctx.fill(); path(ctx, E(1)); ctx.fillStyle = css(skal.shade); ctx.fill(); path(ctx, E(0.95).map(([x, y]) => [x - 0.02 * k, y - 0.03 * k])); ctx.fillStyle = css(skal.base); ctx.fill()
    ctx.save(); path(ctx, E(0.97)); ctx.clip(); for (let j = 0; j <= Math.min(N - 1, i); j++) { const y = c[1] + b * (-0.72 + 0.42 * j) * k, x1 = c[0] + a * 1.05 * k, x0 = j < i ? c[0] - a * 0.72 * k : lerp(x1, c[0] - a * 0.72 * k, f), q = [[x1, y, 0, k], [x0, y, 0, k]], r = b * 0.27; limb(ctx, q, [r, r], css(inne.shade), 0, 0, 0.03 * k); limb(ctx, q, [r, r], css(inne.base)); limb(ctx, q, [r * 0.3, r * 0.3], css(inne.light), 0, 0, -r * 0.4 * k) } ctx.restore()
    { const h = [c[0] - (a * 0.62) * k, c[1] + 0.35 * k, 0, k]; for (let j = 0; j < 4; j++) flesh(ctx, [[h[0] + (0.36 - j * 0.2) * k, c[1] - b * 0.35 * k + j * 0.03 * k, 0, k], [h[0] + (0.2 - j * 0.24) * k, c[1] + 0.05 * k, 0, k], [h[0] - (0.1 + j * 0.2) * k, c[1] + b * 0.7 * k, 0, k]], [0.11, 0.13, 0.155]) }
    const out = 1 - smooth(span(t, 0, 0.4)) + smooth(span(t, 0.45 + N * PER, LANGD - 0.05)); if (out >= 1) return
    const j = Math.min(N - 1, Math.max(0, i)), y = c[1] + b * (-0.72 + 0.42 * j) * k, back = smooth(clamp((g - i - 0.75) / 0.25)), x = lerp(c[0] + a * 0.95 * k, c[0] - a * 0.72 * k, i < 0 || i >= N ? 0 : f * (1 - back)) + out * 3 * k, h = [x + 1.25 * k, y + 0.55 * k, 0, k], q = fist(h, [x, y], at(1.3, y / W + 0.55), { mirror: -1 })
    if (i >= 0 && i < N && f > 0.05 && back < 0.1) { const s = range(0, f, 8).map((v) => [x + (0.1 + 0.28 * Math.sin(v * 5)) * k, y - (0.1 + v * 0.95) * k, 0, k]); limb(ctx, s, s.map(() => 0.1), css(skal.shade)); limb(ctx, s, s.map(() => 0.075), css(skal.base)) }
    q.under(ctx); limb(ctx, [[x + 0.35 * k, y + 0.16 * k, 0, k], [x + 2 * k, y + 0.88 * k, 0, k]], [0.1, 0.14], '#1b392d', 1.3 * px()); limb(ctx, [[x + 0.35 * k, y + 0.16 * k, 0, k], [x + 2 * k, y + 0.88 * k, 0, k]], [0.09, 0.13], '#4f8a6b'); path(ctx, [[x + 0.42 * k, y + 0.2 * k], [x + 0.1 * k, y - 0.3 * k], [x - 0.12 * k, y - 0.22 * k], [x + 0.05 * k, y + 0.28 * k]]); ctx.fillStyle = COL.steel; ctx.fill(); ctx.strokeStyle = COL.steelDark; ctx.lineWidth = 1.4 * px(); ctx.stroke(); q.over(ctx)
  })
}
/** Salt and pepper on whole pieces, before they are cooked. */
export function kryddaKott(id = 'biff') {
  const u = HEL[id], n = u.n === 1 ? 1 : u.l > 0.55 ? 3 : 6, rnd = random(12), korn = Array.from({ length: 170 }, () => ({ b: 0.5 + rnd() * 1.95, i: Math.floor(rnd() * n), x: (rnd() - 0.5) * 1.5, y: (rnd() - 0.5) * 1.4, r: 0.014 + rnd() * 0.018, ljus: rnd() < 0.5 })), plats = Array.from({ length: n }, (_, i) => n === 1 ? [0, 0] : n === 3 ? [(i - 1) * 1.72, 0.1 - (i % 2) * 0.5] : [((i % 3) - 1) * 1.35, 0.55 - Math.floor(i / 3) * 1.2]), tip = (t) => { const s = inut(t, 0, 0.45, 2.6, 3.1); return [s, at(lerp(0.28, 0.72, span(t, 0.5, 2.5)) + s * 0.85, 0.52 - s * 0.1, 0.18)] }
  return scen(3.7, (ctx, t) => {
    const bx = [[-2.85, -1.5], [2.85, -1.5], [2.85, 1.45], [-2.85, 1.45]]; path(ctx, bx.map(([x, y]) => P([x + 0.12, y - 0.12, 0]))); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill(); path(ctx, bx.map(([x, y]) => P([x, y, 0]))); ctx.fillStyle = '#8d5f2c'; ctx.fill(); path(ctx, bx.map(([x, y]) => P([x, y, 0.14]))); ctx.fillStyle = '#c08a4c'; ctx.fill()
    plats.forEach(([x, y], i) => hel(ctx, id, [x, y, 0.16], u.ben ? Math.PI / 2 : 0.15 * (i % 2 ? 1 : -1), 0, { tjock: 0.24, m: 1.15 }))
    for (const g of korn) { const b = 0.45 + ((plats[g.i][0] + g.x * u.l) / 5 + 0.5) * 1.9 + g.r * 6, f = clamp((t - b) / 0.35); if (f <= 0) continue; const from = tip(Math.min(t, b))[1], to = P([plats[g.i][0] + g.x * u.l * 0.9, plats[g.i][1] + g.y * u.b * (u.ben ? 1.2 : 0.9), 0.46]); ctx.beginPath(); ctx.arc(lerp(from[0], to[0], f), lerp(from[1], to[1], f * f), g.r * 1.35 * to[3], 0, 7); ctx.fillStyle = g.ljus ? '#fffdf6' : '#2a211b'; ctx.fill() }
    const [s, p] = tip(t); if (s < 1) mill(ctx, p, t)
  })
}
/** Slow-cooked meat pulled apart with two forks. */
export function draIsar(id = 'flask') {
  const u = UTSEENDE[id], kokt = u.stekt ?? u, rnd = random(44), bitar = Array.from({ length: 95 }, () => { const a = rnd() * 7, q = Math.sqrt(rnd()); return { x: q * Math.cos(a), y: q * Math.sin(a), n: Math.floor(rnd() * 40), r: 0.15 + rnd() * 0.07, h: rnd(), rot: (rnd() - 0.5) * 1.2, f: rnd() } })
  return scen(4.6, (ctx, t) => {
    plate(ctx); const m = smooth(span(t, 0.6, 4)), drag = 0.5 + 0.5 * Math.sin(t * 5 - 1.4), k = P([0, 0, 0.2])[3]
    const l = bitar.map((b) => { const isar = smooth(clamp((m - b.f * 0.55) / 0.35)), p = P([b.x * lerp(1.0, 1.75, isar) + Math.sign(b.x) * 0.12 * drag * isar, b.y * lerp(0.62, 1.25, isar), 0.22 + b.h * lerp(0.6, 0.35, isar)]); return { x: p[0], y: p[1], k, r: b.r * lerp(1.35, 1, isar), shape: shapeOf('strimla', b.n), rot: b.rot + isar * b.f * 3, col: mix3(kokt, u.mellan ?? u, isar * b.f * 0.8), d: b.y - b.h * 0.3 } }).sort((a, b) => b.d - a.d); blobs(ctx, l)
    const out = 1 - smooth(span(t, 0, 0.5)) + smooth(span(t, 4, 4.4)); if (out < 1) for (const s of [-1, 1]) {
      const c = P([s * (0.25 + 0.75 * drag * (0.5 + 0.5 * m) + out * 3.2), -0.05, 0.6 + out * 0.5]), h = [c[0] + s * 1.75 * k, c[1] - 0.55 * k, 0, k], ux = (c[0] - h[0]) / Math.hypot(c[0] - h[0], c[1] - h[1]), uy = (c[1] - h[1]) / Math.hypot(c[0] - h[0], c[1] - h[1]), L = (n, d) => [c[0] + (ux * n - uy * d) * k, c[1] + (uy * n + ux * d) * k, 0, k], f = fist(h, c, at(0.5 + s * 0.8, h[1] / W + 0.45), { mirror: -s }); f.under(ctx)
      for (const [col, g, w] of [[COL.steelDark, 1.4 * px(), 1], [COL.steel, 0, 0.92]]) { limb(ctx, [L(-0.6, 0), L(-2.7, 0)], [0.06 * w, 0.1 * w], col, g); limb(ctx, [L(-0.42, -0.16), L(-0.6, 0), L(-0.42, 0.16)], [0.055 * w, 0.12 * w, 0.055 * w], col, g); for (const d of [-0.17, -0.057, 0.057, 0.17]) limb(ctx, [L(-0.45, d), L(0.12, d)], [0.036 * w, 0.026 * w], col, g) }
      f.over(ctx)
    }
  })
}
/** The air fryer: the basket with the food in it goes in, hot air round it, and it browns. */
export function airfryer(id = 'potatis') {
  const C = { az: 0, el: 34, zoom: 0.165, target: [0, 0, 1.1], middle: 0.5 }, u = HEL[id] ?? ugnsfarg(UTSEENDE[id]), stor = !!HEL[id], rnd = random(16), bitar = Array.from({ length: stor ? 6 : 42 }, (_, i) => stor ? { x: ((i % 3) - 1) * 0.92, y: i < 3 ? 0.42 : -0.52, r: rnd() } : { x: (rnd() - 0.5) * 2.7, y: (rnd() - 0.5) * 1.75, h: rnd(), r: lerp(...u.storlek, rnd()), n: Math.floor(rnd() * 40), rot: rnd() * 7, fart: rnd() })
  return { langd: 5.2, ruta: RUTA, draw(ctx, t, w, h) {
    size(w, h); camera(C); ctx.save(); ctx.lineJoin = 'round'; table(ctx)
    const inn = smooth(span(t, 0.5, 1.4)), ut = smooth(span(t, 3.7, 4.6)), y0 = lerp(-2.7, 0, inn - ut), s = smooth(span(t, 1.5, 3.8)), pa = inn - ut > 0.98, k = P([0, 0, 0])[3], lada = (x0, x1, y1, y2, z0, z1, fram, topp, sida) => { path(ctx, [[x1, y1, z0], [x1, y2, z0], [x1, y2, z1], [x1, y1, z1]].map(P)); ctx.fillStyle = sida; ctx.fill(); path(ctx, [[x0, y1, z1], [x1, y1, z1], [x1, y2, z1], [x0, y2, z1]].map(P)); ctx.fillStyle = topp; ctx.fill(); path(ctx, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]].map(P)); ctx.fillStyle = fram; ctx.fill() }
    path(ctx, [[-1.95, -1.35, 0], [2.2, -1.5, 0], [2.3, 1.5, 0], [-1.7, 1.5, 0]].map(P)); ctx.fillStyle = 'rgba(80,46,14,0.4)'; ctx.fill()
    lada(-1.95, 1.95, -1.3, 1.6, 0, 2.95, '#2a3533', '#465350', '#1b2422')
    path(ctx, [[-1.7, -1.31, 0.12], [1.7, -1.31, 0.12], [1.7, -1.31, 1.62], [-1.7, -1.31, 1.62]].map(P)); ctx.fillStyle = css(mixRgb(rgb('#0c1110'), rgb('#b5501d'), pa ? 0.8 : 0.35)); ctx.fill()
    path(ctx, [[-1.25, -1.31, 1.95], [1.25, -1.31, 1.95], [1.25, -1.31, 2.65], [-1.25, -1.31, 2.65]].map(P)); ctx.fillStyle = '#0c1110'; ctx.fill(); for (let i = 0; i < 6; i++) { const p = P([-0.9 + i * 0.36, -1.32, 2.3]); ctx.beginPath(); ctx.arc(p[0], p[1], 0.09 * k, 0, 7); ctx.fillStyle = pa && s * 6 > i ? '#ffb45e' : '#46524f'; ctx.fill() }
    // The basket.
    const Y1 = y0 - 1.35, Y2 = y0 + 1.1, hel0 = inn - ut < 0.98
    if (hel0) { ctx.save(); path(ctx, [[-1.62, Y1, 1.35], [1.62, Y1, 1.35], [1.62, Math.min(Y2, -1.32), 1.35], [-1.62, Math.min(Y2, -1.32), 1.35]].map(P)); ctx.fillStyle = '#55625f'; ctx.fill(); path(ctx, [[-1.5, Y1 + 0.1, 1.35], [1.5, Y1 + 0.1, 1.35], [1.5, Math.min(Y2, -1.32), 1.35], [-1.5, Math.min(Y2, -1.32), 1.35]].map(P)); ctx.fillStyle = '#161d1b'; ctx.fill(); ctx.clip()
      const y = (v) => y0 + v; if (stor) for (const b of [...bitar].sort((a, c) => c.y - a.y)) hel(ctx, id, [b.x, y(b.y) - 0.1, 0.85], u.ben ? Math.PI / 2 : 0.1, s, { m: 0.62 / Math.max(0.55, u.l), tjock: 0.2 }); else blobs(ctx, bitar.map((b) => { const p = P([b.x, y(b.y) - 0.1, 0.8 + b.h * 0.3]); return { x: p[0], y: p[1], k: p[3], r: b.r, shape: shapeOf(u.form, b.n), rot: b.rot, col: mix3(u, u.stekt ?? u, s), d: b.y } }).sort((a, b) => b.d - a.d)); ctx.restore() }
    path(ctx, [[-1.7, Y1, 0.12], [1.7, Y1, 0.12], [1.7, Y1, 1.55], [-1.7, Y1, 1.55]].map(P)); ctx.fillStyle = '#3a4744'; ctx.fill(); ctx.strokeStyle = '#1b2422'; ctx.lineWidth = 2 * px(); ctx.stroke()
    if (pa) for (let i = 0; i < 8; i++) { const v = (t * 1.4 + i / 8) % 1, p = P([0, -1.4, 0.85]), a = i * 0.785 + t * 5; ctx.beginPath(); ctx.arc(p[0], p[1], (0.35 + v * 0.5) * k, a, a + 0.55); ctx.strokeStyle = `rgba(255,190,110,${0.75 * Math.sin(v * Math.PI)})`; ctx.lineWidth = 0.06 * k; ctx.lineCap = 'round'; ctx.stroke() }
    const g = [P([0, Y1 - 0.1, 0.95]), P([0, Y1 - 1.0, 0.95])], bort = smooth(span(t, 1.45, 1.85)) * (1 - smooth(span(t, 3.3, 3.65))); limb(ctx, g, [0.2, 0.22], '#0c1110', 1.4 * px()); limb(ctx, g, [0.19, 0.21], '#5b6866'); limb(ctx, g, [0.05, 0.06], '#93a19e', 0, -0.07 * k)
    if (bort < 1) { const c = P([0, Y1 - 0.75, 0.95 - bort * 1.8]), q = fist([c[0], c[1], 0, k], [c[0], c[1] - k], at(0.95, 1.5), { wrist: [-0.9, -0.5] }); q.under(ctx); q.over(ctx, { thumb: false }) }
    if (ut > 0.4) steam(ctx, t, P([0, Y1 + 1, 1.5]), 2, ut); ctx.restore()
  } }
}
/** Everything on the plate: each thing in its own part of it, one after another; `topp` strewn over what lies there. */
export function servera(ids, topp) {
  const rnd = random(52), n = ids.length, plats = n === 1 ? [[0, 0]] : n === 2 ? [[-0.62, 0.15], [0.68, -0.1]] : [[-0.65, 0.45], [0.7, 0.42], [0.05, -0.62]], PER = n === 1 ? 1.2 : 0.95, till = topp ? 3.4 : 0.4 + PER * n + 0.9, vidd = n === 1 ? 1.15 : 0.72
  const delar = ids.flatMap((id, i) => {
    const [cx, cy] = plats[i] ?? [0, 0], big = HEL[id], u = big ?? UTSEENDE[id], start = topp ? -9 : 0.35 + PER * i
    if (big) { const m = big.l < 0.4 ? 6 : big.b > 0.48 || n > 1 ? 1 : 2; return Array.from({ length: m }, (_, j) => ({ id, x: m === 6 ? cx + 0.48 * Math.cos(j * 1.257) * (j < 5 ? 1 : 0) : cx, y: m === 6 ? cy + 0.42 * Math.sin(j * 1.257) * (j < 5 ? 1 : 0) : cy + (m === 2 ? 0.45 - j * 0.9 : 0), z: 0.12 + (j === 5 ? 0.25 : 0), born: start + j * 0.12, hel: true, rot: big.ben ? 1.2 : 0.15 })) }
    if (!u.storlek && !['ror', 'korn'].includes(u.form)) return [{ id, x: cx, y: cy, born: start, pol: true }]
    const antal = u.form === 'korn' ? 260 : u.form === 'ror' ? 46 : Math.round(Math.min(110, Math.max(u.form === 'bit' ? 14 : 24, u.antal * (n === 1 ? 0.8 : 0.42))))
    return Array.from({ length: antal }, (_, j) => { const f = j / antal, q = Math.sqrt(rnd()) * vidd * (1 - 0.35 * f), a = rnd() * 7; return { id, x: cx + q * Math.cos(a), y: cy + q * 0.85 * Math.sin(a), z: 0.14 + 0.45 * f * (1 - (q / vidd) ** 2 * 0.6), born: start + f * 0.6, d: rnd() * 7, n: Math.floor(rnd() * 40), r: u.storlek ? lerp(...u.storlek, rnd()) : 0 } })
  })
  const flis = topp ? Array.from({ length: 90 }, () => { const q = Math.sqrt(rnd()) * 1.15, a = rnd() * 7; return { x: q * Math.cos(a), y: q * 0.85 * Math.sin(a), rot: rnd() * 7, l: 0.05 + rnd() * 0.08, born: 0.55 + rnd() * 1.6 } }) : []
  return scen(till, (ctx, t) => {
    plate(ctx); const live = delar.filter((d) => t >= d.born).map((d) => { const f = clamp((t - d.born) / 0.35); return { ...d, f, zz: (d.z ?? 0) + (1 - f * f) * 2.6 } }).sort((a, b) => (a.pol ? 0 : 1) - (b.pol ? 0 : 1) || b.y - b.z * 0.7 - (a.y - a.z * 0.7))
    for (const d of live) {
      if (d.pol) { const u = UTSEENDE[d.id], g = smooth(clamp((t - d.born) / 0.7)), kant = wobble(6, 40, 0.07), lager = (m, z) => kant.map(([a, q]) => P([d.x + vidd * 0.95 * g * q * m * Math.cos(a), d.y + vidd * 0.8 * g * q * m * Math.sin(a), z])); soft(ctx, lager(1, 0.13)); ctx.fillStyle = css(u.shade); ctx.fill(); soft(ctx, lager(0.95, 0.2)); ctx.fillStyle = css(u.base); ctx.fill(); soft(ctx, lager(0.45, 0.22).map(([x, y]) => [x - 0.12 * vidd * 60, y - 6])); ctx.fillStyle = css(u.light); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1; continue }
      if (d.hel) { const big = HEL[d.id], s = P([d.x + 0.08, d.y - 0.06, 0.12]); if (!big.rund) { ctx.beginPath(); ctx.ellipse(s[0], s[1], big.l * 1.1 * s[3], big.b * s[3], 0, 0, 7); ctx.fillStyle = 'rgba(120,84,40,0.28)'; ctx.fill() } hel(ctx, d.id, [d.x, d.y, d.zz], d.rot, 1, { tjock: 0.22, m: big.l < 0.4 ? 1 : Math.min(1.15, 1.2 / big.l) }); continue }
      if (UTSEENDE[d.id].form === 'lang') { strand(ctx, [d.x, d.y, d.zz], [Math.cos(d.d), Math.sin(d.d)], 0.42, 0.045, { ...UTSEENDE[d.id], ...UTSEENDE[d.id].stekt }, d.d * 9); continue }
      const u = ugnsfarg(UTSEENDE[d.id]), kokt = u.form === 'bit' && d.id === 'potatis' ? { ...u, ...UTSEENDE.potatis.stekt } : { ...u, ...u.stekt }, col = ['sallad', 'gurka', 'tomat', 'orter', 'paprika', 'rodlok', 'rodbetor'].includes(d.id) ? u : kokt, p = P([d.x, d.y, d.zz + 0.06]), k = p[3], a = d.d + (1 - d.f) * 4
      if (u.storlek && !['ror', 'korn'].includes(u.form)) { blobs(ctx, [{ x: p[0], y: p[1], k, r: d.r, shape: shapeOf(u.form, d.n), rot: a, col }]); continue }
      const [l, r] = u.form === 'korn' ? [0.09, 0.042] : u.form === 'ror' ? [0.22, 0.13] : [0.1, 0.1], q = [[p[0] - Math.cos(a) * l * k, p[1] - Math.sin(a) * l * 0.8 * k, 0, k], [p[0] + Math.cos(a) * l * k, p[1] + Math.sin(a) * l * 0.8 * k, 0, k]]; limb(ctx, q, [r, r], css(col.shade), 0.6 * px()); limb(ctx, q, [r * 0.85, r * 0.85], css(col.base), 0, -0.008 * k, -0.014 * k); limb(ctx, q, [r * 0.3, r * 0.3], css(col.light), 0, 0, -r * 0.4 * k)
    }
    for (const x of flis) { if (t < x.born) continue; const v = UTSEENDE[topp], f = clamp((t - x.born) / 0.4), p = P([x.x, x.y, 0.55 + (1 - f * f) * 2.4]), k = p[3], a = x.rot + (1 - f) * 5, q = [[p[0] - Math.cos(a) * x.l * k, p[1] - Math.sin(a) * x.l * 0.7 * k], [p[0] + Math.cos(a) * x.l * k, p[1] + Math.sin(a) * x.l * 0.7 * k]]; ctx.lineCap = 'round'; path(ctx, q.map(([m, o]) => [m, o + 0.02 * k]), false); ctx.strokeStyle = css(v.shade); ctx.lineWidth = 0.065 * k; ctx.stroke(); path(ctx, q, false); ctx.strokeStyle = css(x.l > 0.09 ? v.light : v.base); ctx.lineWidth = 0.045 * k; ctx.stroke() }
    if (topp) { const out = 1 - smooth(span(t, 0.1, 0.5)) + smooth(span(t, 2.3, 2.8)); if (out < 1) { const p = P([lerp(-0.7, 0.8, 0.5 + 0.5 * Math.sin(t * 2.6 - 1)) + out * 3.4, 0.1, 2.5]); nypa(ctx, [p[0], p[1], 0, p[3]], t) } }
    steam(ctx, t, P([0, 0.3, 0.9]), 2, 0.55 * smooth(span(t, 0.8, 2)))
  })
}
