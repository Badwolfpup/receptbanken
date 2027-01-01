/** What only some dishes need: fried eggs, the slow cooker, a burger or a sandwich put together, a bowl of soup, bread dipped, the microwave. */
import { COL, P, W, camera, clamp, css, lerp, limb, mixRgb, path, px, random, range, rgb, size, smooth, span } from './bas.mjs'
import { hand, klump, ring, scen } from './hander.mjs'
import { TOP, WATER, circle, piece } from './kastrull.mjs'
import { blobs, inut, mix3, shapeOf } from './panna.mjs'
import { at, fist, jug, soft, spatula, steam, strand, stream, wobble } from './redskap.mjs'
import { bowlBack, bowlInside } from './skal.mjs'
import { OLJA, grepp, lock, pan, pol, pot, skum, varv, yta } from './spis.mjs'
import { plate, table } from './tallrik.mjs'
import { HEL, hel, innehall, karl, nypa, stektAgg } from './ugn.mjs'
import { UTSEENDE } from './utseende.mjs'

const VATTEN = { base: rgb('#bcd6d2'), light: rgb('#f4fcfa'), shade: rgb('#8fb0ac') }
/** What falls: how far it has come at t, and its height over where it lands. */
const fall = (t, born, hojd = 2.4) => { const f = clamp((t - born) / 0.34); return [f, (1 - f * f) * hojd] }
const pil = (rnd, r) => { const a = rnd() * 7, q = Math.sqrt(rnd()) * r; return [q * Math.cos(a), q * Math.sin(a)] }

/** Eggs into the pan one after another; the white sets and gets a crisp edge. */
export function stekAgg() {
  const plats = [[-0.78, 0.52], [0.8, 0.42], [0.02, -0.82]], born = (i) => 0.35 + i * 0.75
  return pan(5, 0.85, (ctx, t) => {
    pol(ctx, mix3(UTSEENDE.smor, OLJA, 0.4), 1.78, { a: 0.55 }); skum(ctx, t, 1.75, 0.8)
    plats.forEach(([x, y], i) => { if (t < born(i)) return; const [f, z] = fall(t, born(i), 1.7), s = smooth(clamp((t - born(i) - 0.3) / 0.5)); stektAgg(ctx, [x, y, 0.08 + z], i * 2, smooth(span(t, born(i) + 0.5, born(i) + 2.6)), { m: lerp(0.55, 1.25, f < 1 ? 0 : s) }) })
  }, (ctx, t) => steam(ctx, t, P([0, 0.2, 0.4]), 2.4, 0.5 * span(t, 1, 3)))
}

/** The slow cooker filled, the lid on, and hours go by. */
export function slowcooker(ids = ['lok', 'karre']) {
  const rnd = random(61), H = 1.45, oval = (m, z, n = 60) => range(0, Math.PI * 2, n).slice(0, -1).map((a) => P([2.25 * m * Math.cos(a), 1.62 * m * Math.sin(a), z]))
  const sma = ids.flatMap((id, i) => HEL[id] ? [] : Array.from({ length: Math.min(60, UTSEENDE[id].antal) }, () => { const [x, y] = pil(rnd, 1); return { id, x: x * 1.75, y: y * 1.18, z: 0.85 + i * 0.07 + rnd() * 0.08, r: lerp(...UTSEENDE[id].storlek, rnd()) * 1.15, n: Math.floor(rnd() * 40), rot: rnd() * 7, born: 0.2 + i * 0.75 + rnd() * 0.6 } }))
  return scen(5.6, (ctx, t) => {
    const k = P([0, 0, 0])[3], ner = smooth(span(t, 2.3, 3.1)), kokt = smooth(span(t, 3.2, 5.3))
    path(ctx, oval(1.05, 0).map(([x, y]) => [x + 0.25 * k, y + 0.18 * k])); ctx.fillStyle = 'rgba(80,46,14,0.42)'; ctx.fill()
    const g = ctx.createLinearGradient(P([-2.3, 0, 0.6])[0], 0, P([2.3, 0, 0.6])[0], 0); for (const [s, c] of [[0, '#5e6a6d'], [0.22, '#dfe7e7'], [0.5, '#a9b6ba'], [1, '#59666a']]) g.addColorStop(s, c)
    for (let i = 0; i <= 22; i++) { path(ctx, oval(1, (H * i) / 22)); ctx.fillStyle = i < 3 ? '#1b2422' : g; ctx.fill() }
    for (const m of [-1, 1]) { const q = [[2.2, 0.35], [2.6, 0.3], [2.6, -0.3], [2.2, -0.35]].map(([x, y]) => P([x * m, y, 1.05])); limb(ctx, q, [0.12, 0.13, 0.13, 0.12], '#1b2422', 1.2 * px()) }
    const kn = P([0, -1.62, 0.55]); ctx.beginPath(); ctx.ellipse(kn[0], kn[1], 0.3 * k, 0.27 * k, 0, 0, 7); ctx.fillStyle = '#1b2422'; ctx.fill(); limb(ctx, [[kn[0], kn[1], 0, k], [kn[0] - 0.14 * k, kn[1] - 0.14 * k, 0, k]], [0.04, 0.04], '#f2ede0')
    if (ner >= 1) { const l = P([0.55, -1.6, 0.6]); ctx.beginPath(); ctx.arc(l[0], l[1], 0.07 * k, 0, 7); ctx.fillStyle = '#ffb45e'; ctx.fill() }
    path(ctx, oval(1.03, H)); ctx.fillStyle = '#efe4cc'; ctx.fill(); ctx.save(); path(ctx, oval(0.95, H)); ctx.clip()
    for (let i = 0; i <= 8; i++) { path(ctx, oval(lerp(0.95, 0.88, i / 8), lerp(H, 0.8, i / 8))); ctx.fillStyle = css(mixRgb([112, 78, 52], [150, 108, 74], i / 8)); ctx.fill() }
    const spad = mix3(UTSEENDE.buljong, UTSEENDE.sas, 0.5); if (kokt > 0) { ctx.globalAlpha = kokt * 0.75; path(ctx, oval(0.87, 0.95)); ctx.fillStyle = css(spad.base); ctx.fill(); ctx.globalAlpha = 1 }
    const luft = []
    const lista = sma.filter((b) => t >= b.born).map((b) => { const [f, z] = fall(t, b.born), u = UTSEENDE[b.id], p = P([b.x, b.y, b.z + z]); return { x: p[0], y: p[1], k: p[3], r: b.r, shape: shapeOf(u.form, b.n), rot: b.rot, col: mix3(u, u.stekt ?? u, kokt * 0.8), d: b.y, f } }).sort((a, b) => b.d - a.d)
    blobs(ctx, lista.filter((b) => b.f >= 1))
    ids.forEach((id, i) => { if (!HEL[id]) return; const b = 0.3 + i * 0.85; if (t < b) return; const [f, z] = fall(t, b), rita = () => hel(ctx, id, [0, 0, 1.0 + z], 0.12, kokt * 0.7, { m: Math.min(1.2, 1.25 / HEL[id].l), tjock: 0.34 }); f < 1 ? luft.push(rita) : rita() })
    ctx.restore(); blobs(ctx, lista.filter((b) => b.f < 1)); luft.forEach((r) => r())
    if (t > 2.2) { // the glass lid
      const z = H + 0.05 + (1 - ner) * 2.4, dx = (1 - ner) * 1.4 * k, lay = (m, h) => oval(m, z + h).map(([x, y]) => [x + dx, y])
      path(ctx, lay(1.0, 0)); ctx.fillStyle = 'rgba(214,232,232,0.2)'; ctx.fill(); ctx.strokeStyle = '#dfe7e7'; ctx.lineWidth = 0.08 * k; ctx.stroke(); path(ctx, lay(0.7, 0.24)); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill()
      soft(ctx, wobble(2, 20, 0.02).map(([a, q]) => { const p = P([-0.95 + 0.4 * q * Math.cos(a), 0.6 + 0.2 * q * Math.sin(a), z + 0.2]); return [p[0] + dx, p[1]] })); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill()
      const kp = P([0, 0, z + 0.45]), q = [kp[0] + dx, kp[1], 0, k]; limb(ctx, [[q[0], q[1] + 0.12 * k, 0, k], q], [0.16, 0.28], '#0c1110', 1.2 * px()); limb(ctx, [q, [q[0] + 1, q[1], 0, k]], [0.2, 0.2], '#46524f', 0, -0.03 * k, -0.05 * k)
      const bort = smooth(span(t, 3.15, 3.65)); if (bort < 1) { const h = [q[0] + (0.1 + bort * 3.4) * k, q[1] - (0.12 + bort) * k, 0, k], f = fist(h, [h[0] - k, h[1] + 0.12 * k], [h[0] + 3 * k, h[1] + 1.1 * k]); f.under(ctx); f.over(ctx) }
      if (ner >= 1) for (const m of [-1, 1]) steam(ctx, t + m, P([m * 1.9, 0, H]), 0.4, 0.5 * kokt)
    }
  })
}

/** Sausages let down into water that only just simmers. */
export function sjudKorv() {
  const korvar = [[-0.62, 0.1], [-0.02, -0.25], [0.6, 0.15]], u = { base: rgb('#c0573c'), light: rgb('#eb9a78'), shade: rgb('#7c2c1c') }, born = (i) => 0.45 + i * 0.6
  const rita = (ctx, i, t, z) => { const [x, y] = korvar[i], g = 0.03 * Math.sin(t * 2.2 + i * 2), q = range(-1, 1, 6).map((v) => P([x + 0.16 * (1 - v * v) * (i - 1 || 0.6), y + v * 1.05, z + g])); const r = q.map((_, j) => (j === 0 || j === 6 ? 0.17 : 0.235)), k = q[0][3]; limb(ctx, q, r, css(u.shade), 1 * px()); limb(ctx, q, r.map((v) => v * 0.86), css(u.base), 0, -0.02 * k, -0.02 * k); limb(ctx, q, r.map((v) => v * 0.26), css(u.light), 0, -0.09 * k, -0.04 * k) }
  return pot(5, 0.35, (ctx, t) => {
    path(ctx, circle(1.9, WATER)); ctx.fillStyle = '#7f9c9b'; ctx.fill(); path(ctx, circle(1.55, WATER - 0.12)); ctx.fillStyle = '#93b0ae'; ctx.fill()
    korvar.forEach((_, i) => { if (t >= born(i) + 0.34) rita(ctx, i, t, WATER - 0.05) })
    path(ctx, circle(1.9, WATER)); ctx.fillStyle = 'rgba(176,204,200,0.38)'; ctx.fill()
    const r = random(6), k = P([0, 0, WATER])[3]; for (let i = 0; i < 34; i++) { const [x, y] = pil(r, 1.75), life = ((t + r() * 3) / (0.8 + r())) % 1, p = P([x, y, WATER + 0.03]), g = (0.02 + r() * 0.04) * (0.5 + life) * k; ctx.beginPath(); ctx.ellipse(p[0], p[1], g, g * 0.8, 0, 0, 7); ctx.strokeStyle = `rgba(255,255,255,${0.85 * (1 - life ** 3)})`; ctx.lineWidth = 1.4 * px(); ctx.stroke() }
  }, (ctx, t) => { steam(ctx, t, P([0, 0.2, TOP]), 2.6, 0.6); korvar.forEach((_, i) => { if (t >= born(i) && t < born(i) + 0.34) rita(ctx, i, t, WATER - 0.05 + fall(t, born(i))[1]) }) })
}
/** Buns made soft on the lid, over the steam. */
export function varmBrod() {
  const under = lock(VATTEN), u = HEL.korvbrod
  return { ...under, langd: 5.2, draw(ctx, t, w, h) {
    under.draw(ctx, Math.min(4.4, t + 0.9), w, h); ctx.save(); ctx.lineJoin = 'round'
    ;[[-0.62, 0.05], [0.68, -0.08]].forEach(([x, y], i) => { const b = 1.5 + i * 0.7; if (t < b) return; const z = fall(t, b)[1]; hel(ctx, 'korvbrod', [x, y, TOP + 0.42 + z], Math.PI / 2 + 0.12 * (i ? 1 : -1), 0, { tjock: 0.3, m: 0.85 / u.l }) })
    if (t > 2.6) for (const m of [-1, 1]) steam(ctx, t + m, P([m * 1.9, 0.1, TOP + 0.1]), 0.5, 0.5); ctx.restore()
  } }
}

// --- put together, layer on layer -----------------------------------------------------
const BRUN = { base: rgb('#c98a42'), light: rgb('#f0c07a'), shade: rgb('#8a5520') }, INKRAM = { base: rgb('#f7e8c4'), light: rgb('#fffaea'), shade: rgb('#d8bd86') }
/** The bread at the bottom: half its length and width, and its outline. */
const BAS = {
  hamburgerbrod: { X: 1.2, Y: 1.16, lock: true, form: wobble(3, 40, 0.012).map(([a, q]) => [Math.cos(a) * q, Math.sin(a) * q]) },
  brodskiva: { X: 1.5, Y: 1.2, form: [[-1, -0.85], [-0.6, -0.92], [0.6, -0.92], [1, -0.85], [1.02, 0.1], [1.05, 0.6], [0.75, 0.95], [-0.75, 0.95], [-1.05, 0.6], [-1.02, 0.1]] },
  baguette: { X: 2.15, Y: 0.72, form: [[-1, 0], [-0.9, -0.75], [-0.5, -0.98], [0.5, -0.98], [0.9, -0.75], [1, 0], [0.9, 0.75], [0.5, 0.98], [-0.5, 0.98], [-0.9, 0.75]] },
  tortilla: { X: 1.5, Y: 1.45, platt: true, form: wobble(3, 40, 0.012).map(([a, q]) => [Math.cos(a) * q, Math.sin(a) * q]) },
  korvbrod: { X: 1.75, Y: 0.72, ficka: true, form: [[-1, 0], [-0.93, -0.75], [-0.6, -0.98], [0.6, -0.98], [0.93, -0.75], [1, 0], [0.93, 0.75], [0.6, 0.98], [-0.6, 0.98], [-0.93, 0.75]] },
}
export const BYGGBAS = Object.keys(BAS)
function brod(ctx, b, z, h, skal = BRUN, snitt = INKRAM) {
  const lay = (m, dz) => b.form.map(([x, y]) => P([x * b.X * m, y * b.Y * m, z + dz]))
  for (let i = 0; i <= 6; i++) { soft(ctx, lay(0.95 + 0.05 * Math.sin((i / 6) * Math.PI), (h * i) / 6)); ctx.fillStyle = css(mixRgb(skal.shade, skal.base, i / 6)); ctx.fill() }
  if (snitt) { soft(ctx, lay(0.92, h + 0.01)); ctx.fillStyle = css(snitt.base); ctx.fill(); const r = random(8); for (let i = 0; i < 50; i++) { const [x, y] = pil(r, 0.82), p = P([x * b.X, y * b.Y, h + z + 0.01]); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.045 * p[3] * (0.5 + r()), 0.03 * p[3], 0, 0, 7); ctx.fillStyle = css(snitt.shade); ctx.globalAlpha = 0.5; ctx.fill() } ctx.globalAlpha = 1 }
}
/** Built from the bread up; a burger gets its lid last, a bun its sausage in the slit. */
export function bygga(ids) {
  const b = BAS[ids[0]], delar = ids.slice(1), PER = 0.8, LANGD = 0.5 + PER * (delar.length + (b.lock ? 1 : 0)) + 0.9, H0 = b.ficka ? 0.5 : b.platt ? 0.07 : 0.36, rnd = random(71)
  const lager = [], tak = delar.reduce((z, id) => { lager.push({ id, z }); const u = UTSEENDE[id]; return z + (b.ficka ? 0.02 : HEL[id] ? 0.27 : id === 'ost' ? 0.06 : u?.form === 'klick' ? 0.05 : 0.13) }, b.ficka ? 0.32 : H0)
  const spritt = lager.map(({ id }) => HEL[id] || !UTSEENDE[id].storlek ? null : Array.from({ length: Math.round(Math.min(46, UTSEENDE[id].antal * 0.55)) }, () => { const [x, y] = pil(rnd, 0.86); return { x: x * b.X, y: y * b.Y, n: Math.floor(rnd() * 40), rot: rnd() * 7, h: rnd(), r: lerp(...UTSEENDE[id].storlek, rnd()) * 0.95 } }))
  return scen(LANGD, (ctx, t) => {
    if (!b.ficka && b.X < 2) plate(ctx); const k = P([0, 0, 0])[3], z0 = b.X < 2 && !b.ficka ? 0.12 : 0.02
    soft(ctx, b.form.map(([x, y]) => { const p = P([x * b.X, y * b.Y, z0]); return [p[0] + 0.14 * k, p[1] + 0.12 * k] })); ctx.fillStyle = 'rgba(90,52,16,0.35)'; ctx.fill()
    brod(ctx, b, z0, H0, b.platt ? HEL.tortilla.stekt : BRUN, b.ficka ? null : b.platt ? HEL.tortilla : INKRAM)
    if (b.ficka) { const s = (m) => range(-1, 1, 16).map((v) => P([v * b.X * 0.93, m * 0.3 * (1 - v ** 4), z0 + H0 + 0.02])); soft(ctx, [...s(1), ...s(-1).reverse()]); ctx.fillStyle = css(INKRAM.shade); ctx.fill() }
    lager.forEach(({ id, z }, i) => {
      const born = 0.45 + PER * i; if (t < born) return
      const [, dz] = fall(t, born), u = UTSEENDE[id], zz = z0 + z + dz, g = smooth(clamp((t - born) / 0.6))
      if (b.ficka && id === 'korv') { const c = { base: rgb('#b8502f'), light: rgb('#ea9a72'), shade: rgb('#732814') }, q = range(-1, 1, 6).map((v) => P([v * 1.85, 0.03 * Math.sin(v * 3), z0 + 0.62 + dz])), r = q.map((_, j) => (j % 6 ? 0.29 : 0.2)); limb(ctx, q, r, css(c.shade), 1 * px()); limb(ctx, q, r.map((v) => v * 0.86), css(c.base), 0, 0, -0.03 * k); limb(ctx, q, r.map((v) => v * 0.24), css(c.light), 0, 0, -0.13 * k); return }
      if (b.ficka && u?.form === 'klick') { const till = clamp((t - born) / 0.7), q = range(-1, lerp(-1, 1, till), 46).map((v) => P([v * 1.6, 0.13 * Math.sin(v * 15 + i * 2.2) + (i % 2 ? -0.05 : 0.06), z0 + 0.93])); if (till > 0.03) { limb(ctx, q, q.map(() => 0.075), css(u.shade), 0, 0, 0.02 * k); limb(ctx, q, q.map(() => 0.065), css(u.base)); limb(ctx, q, q.map(() => 0.02), css(u.light), 0, 0, -0.025 * k) } return }
      if (HEL[id]) { const e = HEL[id], n = b.X > 2 ? 3 : 1, m = n > 1 ? 1 : Math.min(id === 'stektagg' ? 1.75 : 9, (b.X * 0.98) / e.l); for (let j = 0; j < n; j++) hel(ctx, id, [n > 1 ? (j - 1) * 1.25 : 0, 0, zz], 0.2, 1, { m, tjock: 0.24 }); return }
      if (id === 'ost') { const n = b.X > 2 ? 3 : 1, s = n > 1 ? 0.6 : 1.02, a = 0.5; for (let j = 0; j < n; j++) { const hx = n > 1 ? (j - 1) * 1.25 : 0, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [hx + (x * Math.cos(a) - y * Math.sin(a)) * s, (x * Math.sin(a) + y * Math.cos(a)) * s * 0.95]); path(ctx, c.map(([x, y]) => P([x, y, zz + 0.0]))); ctx.fillStyle = css(u.shade); ctx.fill(); path(ctx, c.map(([x, y]) => P([x, y, zz + 0.06]))); ctx.fillStyle = '#f7c948'; ctx.fill(); ctx.strokeStyle = '#fde08a'; ctx.lineWidth = 0.03 * k; ctx.stroke() } return }
      if (u.form === 'klick') { if (t < born + 0.12) return; const kant = wobble(i + 6, 40, 0.07), lay = (m, d) => kant.map(([a, q]) => P([b.X * 0.82 * g * q * m * Math.cos(a), b.Y * 0.82 * g * q * m * Math.sin(a), z0 + z + d])); soft(ctx, lay(1, 0.01)); ctx.fillStyle = css(u.shade); ctx.fill(); soft(ctx, lay(0.95, 0.05)); ctx.fillStyle = css(u.base); ctx.fill(); soft(ctx, lay(0.4, 0.07).map(([x, y]) => [x - 0.25 * k, y - 0.1 * k])); ctx.fillStyle = css(u.light); ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1; return }
      blobs(ctx, spritt[i].map((q) => { const p = P([q.x, q.y, zz + 0.05 + q.h * 0.1]); return { x: p[0], y: p[1], k: p[3], r: q.r, shape: shapeOf(u.form, q.n), rot: q.rot, col: u, d: q.y } }).sort((a, c) => c.d - a.d))
    })
    if (b.lock) { const born = 0.45 + PER * lager.length; if (t < born) return; const z = z0 + tak + 0.05 + fall(t, born)[1], lay = (m, dz) => ring(b.X * m, z + dz); for (let i = 0; i <= 12; i++) { const v = i / 12; path(ctx, lay(1.02 * Math.sqrt(1 - v * v * 0.88), 0.78 * v)); ctx.fillStyle = css(mixRgb(BRUN.shade, BRUN.base, Math.min(1, v * 1.8))); ctx.fill() }
      soft(ctx, wobble(4, 20, 0.05).map(([a, q]) => P([-0.35 + 0.45 * q * Math.cos(a), 0.35 + 0.28 * q * Math.sin(a), z + 0.74]))); ctx.fillStyle = css(BRUN.light); ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1 }
  })
}

/** A bowl of soup: noodles first, the soup over them, the rest on top. */
export function soppa(ids, colour) {
  const s = colour ?? UTSEENDE.buljong, rnd = random(81), langa = ids.filter((id) => UTSEENDE[id].form === 'lang'), ovan = ids.filter((id) => !langa.includes(id)), T0 = langa.length ? 1.2 : 0, HALL = T0 + 1.9, Z = 0.86
  const nud = langa.flatMap((id) => Array.from({ length: 90 }, () => { const [x, y] = pil(rnd, 1.15); return { id, x, y, a: rnd() * 7, h: rnd(), born: 0.1 + rnd() * 0.9 } }))
  const bitar = ovan.flatMap((id, i) => { const agg = id === 'agg', n = agg ? 2 : Math.round(clamp(UTSEENDE[id].antal * 0.4, 9, 40)), a0 = (i / ovan.length) * 6.283 + 0.6; return Array.from({ length: n }, (_, j) => { const eget = langa.length > 0, [x, y] = eget ? pil(rnd, 0.5) : pil(rnd, 1.45); return { id, agg, x: eget ? x + 0.88 * Math.cos(a0) + (agg ? (j - 0.5) * 0.75 : 0) : x, y: eget ? y * (agg ? 0.2 : 1) + 0.8 * Math.sin(a0) : y, r: agg ? 0.4 : lerp(...UTSEENDE[id].storlek, rnd()), n: Math.floor(rnd() * 40), rot: rnd() * 7, h: rnd(), born: eget ? HALL + 0.2 + i * 0.5 + rnd() * 0.25 : T0 + 0.75 + rnd() * 1.1 } }) })
  const LANGD = langa.length ? HALL + 0.5 * ovan.length + 1 : 3.4, slide = (t) => inut(t - T0, 0, 0.45, 1.75, 2.2)
  return scen(LANGD, (ctx, t) => {
    const k = P([0, 0, Z])[3], fyllt = smooth(span(t, T0 + 0.7, T0 + 1.8)), z = lerp(0.35, Z, fyllt), R = lerp(1.3, 1.82, fyllt)
    bowlBack(ctx); ctx.save(); bowlInside(ctx, 0.35)
    const nudel = (q) => { const [, dz] = fall(t, q.born), u = { ...UTSEENDE[q.id], ...UTSEENDE[q.id].stekt }; strand(ctx, [q.x, q.y, 0.45 + 0.42 * q.h * (1 - (q.x * q.x + q.y * q.y) * 0.4) + dz], [Math.cos(q.a), Math.sin(q.a)], 0.6, 0.05, u, q.a * 9) }
    nud.filter((q) => t >= q.born && q.h < 0.6).forEach(nudel)
    if (fyllt > 0) { path(ctx, ring(R, z - 0.02)); ctx.fillStyle = css(s.shade); ctx.fill(); path(ctx, ring(R * 0.975, z)); ctx.fillStyle = css(s.base); ctx.globalAlpha = langa.length ? 0.86 : 1; ctx.fill(); ctx.globalAlpha = 1; const r = random(4); for (let i = 0; i < 16; i++) { const [x, y] = pil(r, R * 0.9), p = P([x, y, z + 0.01]); ctx.beginPath(); ctx.ellipse(p[0], p[1], (0.05 + r() * 0.08) * k, (0.04 + r() * 0.05) * k, 0, 0, 7); ctx.strokeStyle = css(s.light); ctx.lineWidth = 1.6 * px(); ctx.stroke() } }
    nud.filter((q) => t >= q.born && q.h >= 0.6).forEach(nudel); ctx.restore()
    for (const q of bitar.filter((x) => t >= x.born).sort((a, b) => b.y - a.y)) {
      const [, dz] = fall(t, q.born, 1.8), u = UTSEENDE[q.id], p = P([q.x, q.y, (langa.length ? Z + 0.08 : z + 0.02) + q.h * 0.06 + dz])
      if (q.agg) { blobs(ctx, [{ x: p[0], y: p[1], k, r: q.r, shape: wobble(3, 24, 0.03).map(([a, m]) => [a, m * (1 + 0.14 * Math.cos(a))]), rot: 0.4, col: UTSEENDE.aggvita }, { x: p[0], y: p[1] - 0.02 * k, k, r: q.r * 0.52, shape: wobble(5, 24, 0.02), rot: 0, col: { base: rgb('#f3a32c'), light: rgb('#ffd27a'), shade: rgb('#c97a14') } }]); continue }
      blobs(ctx, [{ x: p[0], y: p[1], k: p[3], r: q.r, shape: shapeOf(u.form, q.n), rot: q.rot, col: langa.length ? (['orter', 'pakchoi', 'salladslok'].includes(q.id) ? u : { ...u, ...u.stekt }) : mix3({ ...u, ...u.stekt }, s, 0.25) }])
    }
    if (slide(t) < 1) { const l = at(0.4 + slide(t) * 0.85, 0.42 - slide(t) * 0.1, 0.17); jug(ctx, l, 0.25 + 0.95 * smooth(span(t, T0 + 0.35, T0 + 0.7)) - 0.9 * smooth(span(t, T0 + 1.7, T0 + 1.95)), s, 0.9 - 0.8 * span(t, T0 + 0.7, T0 + 1.7)); stream(ctx, [l[0], l[1] + 0.012 * W, 0, l[3]], P([-0.3, 0.1, z]), s, t, { head: span(t, T0 + 0.65, T0 + 0.85), tail: span(t, T0 + 1.7, T0 + 1.9), wide: 0.13 }) }
    steam(ctx, t, P([0, 0.3, 1.2]), 2.6, 0.75 * fyllt)
  })
}

/** Bread turned in the batter, one side and then the other, and lifted to drip. */
export function doppa(colour) {
  const s = colour ?? UTSEENDE.aggsmet, PER = 2.3
  return scen(PER * 2 + 0.2, (ctx, t) => {
    plate(ctx); const k = P([0, 0, 0.2])[3], i = Math.min(1, Math.floor(t / PER)), f = t - i * PER, inn = smooth(span(f, 0, 0.4)), ut = smooth(span(f, 1.75, 2.2)), v = smooth(span(f, 0.8, 1.25)), lyft = Math.sin(v * Math.PI) + (1 - inn) * 1.6 + ut * 1.6, x = (1 - inn) * 3 - ut * 3.6
    path(ctx, ring(1.75, 0.16)); ctx.fillStyle = css(s.shade); ctx.fill(); path(ctx, ring(1.72, 0.2)); ctx.fillStyle = css(s.base); ctx.fill()
    for (let j = 0; j < 3; j++) { const g = clamp((f - 0.4 - j * 0.12) / 0.7); if (g <= 0 || g >= 1) continue; ctx.beginPath(); const p = P([0, 0, 0.21]); ctx.ellipse(p[0], p[1], (0.9 + g * 0.8) * k, (0.7 + g * 0.55) * k, 0, 0, 7); ctx.strokeStyle = css(s.light); ctx.globalAlpha = 0.8 * (1 - g); ctx.lineWidth = 0.05 * k; ctx.stroke(); ctx.globalAlpha = 1 }
    const vat = f > 0.45 ? { ...s, on: 0.55 + 0.25 * v } : null, z = 0.2 + lyft * 0.8, m = 1.3
    if (ut > 0 && ut < 0.95) for (let j = 0; j < 4; j++) { const g = (t * 1.8 + j / 4) % 1, a = P([x + (j - 1.5) * 0.45, -0.75, z]), y = lerp(a[1], P([0, -0.75, 0.2])[1], g * g); limb(ctx, [[a[0], y, 0, k], [a[0], y + 0.12 * k, 0, k]], [0.03, 0.05], css(s.base)) }
    const h = P([x + 0.95, 0.15, z + 0.2]), arm = at(1.35, h[1] / W + 0.25), g = fist([h[0] + 0.5 * k, h[1], 0, k], [h[0] - k, h[1]], arm, { mirror: -1 })
    g.under(ctx); hel(ctx, 'brodskiva', [x, 0, z], 0.08, 0, { m, tjock: 0.2, smet: vat, vik: Math.max(0.12, Math.abs(Math.cos(v * Math.PI))) }); g.over(ctx)
  })
}

/** Into the microwave, the door shut, and round it goes. */
export function mikro() {
  const C = { az: 0, el: 30, zoom: 0.165, target: [0, 0, 1.15], middle: 0.5 }
  return { langd: 5, ruta: [-0.083, 0.29, 1.167], draw(ctx, t, w, h) {
    size(w, h); camera(C); ctx.save(); ctx.lineJoin = 'round'; table(ctx)
    const inn = smooth(span(t, 0.2, 1.1)), stang = smooth(span(t, 1.25, 1.8)), pa = stang >= 1 && t < 4.6, k = P([0, 0, 0])[3], F = -1.2, yta4 = (q, c) => { path(ctx, q.map(P)); ctx.fillStyle = c; ctx.fill() }
    yta4([[-2.5, F, 0], [2.7, F - 0.1, 0], [2.85, 1.4, 0], [-2.3, 1.4, 0]], 'rgba(80,46,14,0.4)')
    yta4([[-2.5, F, 2.4], [2.5, F, 2.4], [2.5, 1.3, 2.4], [-2.5, 1.3, 2.4]], '#fbfaf5'); yta4([[-2.5, F, 0.08], [2.5, F, 0.08], [2.5, F, 2.4], [-2.5, F, 2.4]], '#dcdfdb')
    yta4([[-2.25, F, 0.3], [1.35, F, 0.3], [1.35, F, 2.15], [-2.25, F, 2.15]], css(mixRgb(rgb('#3a4341'), rgb('#e9b45c'), pa || stang < 1 ? 0.75 : 0.1)))
    yta4([[-2.25, F, 0.3], [1.35, F, 0.3], [1.0, 0.7, 0.45], [-1.9, 0.7, 0.45]], css(mixRgb(rgb('#59625f'), rgb('#f6d48f'), pa || stang < 1 ? 0.75 : 0.1)))
    for (let i = 0; i < 9; i++) { const p = P([1.65 + (i % 3) * 0.28, F, 1.25 - Math.floor(i / 3) * 0.3]); ctx.beginPath(); ctx.arc(p[0], p[1], 0.09 * k, 0, 7); ctx.fillStyle = '#9aa39f'; ctx.fill() }
    yta4([[1.55, F, 1.6], [2.35, F, 1.6], [2.35, F, 2.0], [1.55, F, 2.0]], '#17201d'); const d = P([1.95, F, 1.8]); ctx.fillStyle = '#8df0b0'; ctx.font = `600 ${0.3 * k}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t < 1.8 ? '0:00' : t > 4.6 ? '0:00' : `${Math.max(0, Math.ceil(3 - (t - 1.8)))}:${pa ? String((59 - Math.floor(((t - 1.8) * 21) % 60)) % 60).padStart(2, '0') : '00'}`, d[0], d[1])
    // The dish on its round glass plate.
    const y = lerp(-3.4, -0.1, inn), x = -0.45, z = lerp(0.9, 0.42, inn), a = pa ? (t - 1.8) * 1.6 : 0, ell = (r, zz) => range(0, 6.283, 40).slice(0, -1).map((v) => P([x + r * Math.cos(v), y + r * 0.8 * Math.sin(v), zz]))
    if (inn > 0.7) { path(ctx, range(0, 6.283, 40).slice(0, -1).map((v) => P([x + 1.35 * Math.cos(v), -0.1 + 0.85 * Math.sin(v), 0.38]))); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fill() }
    const lada = [[-1, -0.72], [1, -0.72], [1, 0.72], [-1, 0.72]].map(([p, q]) => [p * Math.cos(a) - q * Math.sin(a), p * Math.sin(a) + q * Math.cos(a)]), lay = (m, zz) => lada.map(([p, q]) => P([x + p * m, y + q * 0.8 * m, zz]))
    for (let i = 0; i <= 5; i++) { path(ctx, lay(0.92 + 0.016 * i, z + i * 0.06)); ctx.fillStyle = css(mixRgb([20, 26, 24], [52, 62, 58], i / 5)); ctx.fill() } path(ctx, lay(0.92, z + 0.3)); ctx.fillStyle = '#c4622f'; ctx.fill()
    const r = random(5); for (let i = 0; i < 26; i++) { const p0 = (r() - 0.5) * 1.6, q0 = (r() - 0.5) * 1.1, p = P([x + p0 * Math.cos(a) - q0 * Math.sin(a), y + (p0 * Math.sin(a) + q0 * Math.cos(a)) * 0.8, z + 0.33]); ctx.beginPath(); ctx.arc(p[0], p[1], (0.05 + r() * 0.07) * k, 0, 7); ctx.fillStyle = ['#f2d27a', '#7fb055', '#e58a4a'][i % 3]; ctx.fill() }
    if (inn < 1) { const g = P([x + 1.05, y, z + 0.15]), f = fist([g[0] + 0.35 * k, g[1], 0, k], [g[0] - k, g[1]], at(1.3, g[1] / W + 0.4), { mirror: -1 }); f.under(ctx); f.over(ctx) }
    // The door, hinged at the left.
    const v = (1 - stang) * 1.9, X = (s) => -2.4 + 3.85 * s * Math.cos(v), Y = (s) => F - 0.02 - 3.85 * s * Math.sin(v) * 0.75, dorr = (s0, s1, z0, z1) => [[X(s0), Y(s0), z0], [X(s1), Y(s1), z0], [X(s1), Y(s1), z1], [X(s0), Y(s0), z1]]
    path(ctx, dorr(0, 1, 0.15, 2.3).map(P)); ctx.fillStyle = 'rgba(236,238,233,0.25)'; ctx.fill(); ctx.strokeStyle = '#eceee9'; ctx.lineWidth = 0.2 * k; ctx.stroke(); path(ctx, dorr(0.07, 0.93, 0.32, 2.13).map(P)); ctx.fillStyle = `rgba(20,28,25,${pa ? 0.22 : 0.4})`; ctx.fill()
    if (pa) for (let i = 0; i < 3; i++) { const u = (t * 0.9 + i / 3) % 1; path(ctx, range(-0.9, 0.9, 16).map((q) => P([x + q, F - 0.05, 1.0 + u * 0.9 + 0.06 * Math.sin(q * 8 + t * 5)])), false); ctx.strokeStyle = `rgba(255,226,160,${0.6 * Math.sin(u * Math.PI)})`; ctx.lineWidth = 0.05 * k; ctx.lineCap = 'round'; ctx.stroke() }
    ctx.restore()
  } }
}

/** Small onions in hot water: the skins let go and slip off. */
export function skalla() {
  const SK = { base: rgb('#c8873e'), light: rgb('#efbf7c'), shade: rgb('#84501f') }, u = UTSEENDE.steklok, rnd = random(91), lokar = Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, q = Math.sqrt(i / 11) * 1.3; return { x: q * Math.cos(a), y: q * Math.sin(a), s: 2.5 + rnd() * 1.5, d: rnd() * 7 } }), slide = (t) => inut(t, 0, 0.45, 1.6, 2.05), RUND = wobble(3, 26, 0.03)
  return scen(5, (ctx, t) => {
    bowlBack(ctx); ctx.save(); const full = smooth(span(t, 0.7, 1.7)), Z = lerp(0.3, 0.75, full), k = P([0, 0, 0.6])[3]; bowlInside(ctx, 0.3)
    if (full > 0) { path(ctx, ring(lerp(1.2, 1.75, full), Z)); ctx.fillStyle = 'rgba(176,208,204,0.85)'; ctx.fill() }
    for (const b of [...lokar].sort((a, c) => c.y - a.y)) { const g = 0.03 * full * Math.sin(t * 2 + b.d), p = P([b.x, b.y, 0.55 + 0.2 * full + g]), s = smooth(clamp((t - b.s) / 0.8))
      blobs(ctx, [{ x: p[0], y: p[1], k, r: 0.34, shape: RUND, rot: 0, col: s > 0 ? u : SK }]); limb(ctx, [[p[0], p[1] - 0.28 * k, 0, k], [p[0] + 0.02 * k, p[1] - 0.46 * k, 0, k]], [0.07, 0.03], css(s > 0.3 ? u.shade : SK.shade))
      if (s > 0 && s < 1.01) for (const m of [-1, 1]) { const c = [p[0] + m * (0.1 + s * 0.38) * k, p[1] + s * 0.12 * k]; ctx.save(); ctx.translate(...c); ctx.rotate(m * s * 0.9); ctx.beginPath(); ctx.ellipse(0, 0, 0.2 * k * (1 - s * 0.35), 0.35 * k * (1 - s * 0.2), 0, m > 0 ? -1.57 : 1.57, m > 0 ? 1.57 : 4.71); ctx.fillStyle = css(SK.base); ctx.fill(); ctx.strokeStyle = css(SK.shade); ctx.lineWidth = 1.4 * px(); ctx.stroke(); ctx.restore() } }
    if (full > 0) { path(ctx, ring(1.75, 0.76)); ctx.fillStyle = 'rgba(214,236,232,0.2)'; ctx.fill() } ctx.restore()
    if (slide(t) < 1) { const l = at(0.42 + slide(t) * 0.85, 0.42 - slide(t) * 0.1, 0.17); jug(ctx, l, 0.25 + 0.95 * smooth(span(t, 0.35, 0.7)) - 0.9 * smooth(span(t, 1.55, 1.8)), VATTEN, 0.9 - 0.8 * span(t, 0.7, 1.6)); stream(ctx, [l[0], l[1] + 0.012 * W, 0, l[3]], P([-0.2, 0.1, Z]), VATTEN, t, { head: span(t, 0.65, 0.85), tail: span(t, 1.55, 1.75), wide: 0.13 }) }
    steam(ctx, t, P([0, 0.3, 1.1]), 2.6, 0.9 * full)
  })
}

/** Dough drawn out into a long loaf, gently, from the middle and out. */
export function limpa() {
  return scen(4.6, (ctx, t) => {
    const r = random(3); ctx.fillStyle = 'rgba(255,253,246,0.85)'; for (let i = 0; i < 150; i++) { const [x, y] = pil(r, 1), p = P([x * 2.7, y * 1.5, 0]); ctx.beginPath(); ctx.arc(p[0], p[1], (0.012 + r() * 0.03) * p[3], 0, 7); ctx.fill() }
    const m = smooth(span(t, 0.6, 3.7)), g = 0.03 * Math.sin(t * 7) * span(t, 0.6, 1) * (1 - span(t, 3.4, 3.8)), rx = lerp(1.15, 2.3, m), ry = lerp(0.9, 0.46, m); klump(ctx, rx + g, ry, lerp(0.75, 0.55, m), { n: 5, buckla: 0.02 })
    const inn = smooth(span(t, 0, 0.5)), ut = smooth(span(t, 3.8, 4.4)), v = (t * 0.55) % 1, drag = lerp(0.35, 0.95, smooth(v)); if (ut < 1) for (const s of [-1, 1]) { const c = P([s * (rx * drag + (1 - inn + ut) * 3), -0.1 - 0.05 * Math.sin(t * 7), 0.6]), k = c[3]; hand(ctx, [c[0] + s * 0.15 * k, c[1] + 0.2 * k, 0, k], -Math.PI / 2 - s * 0.25, at(0.5 + s * 0.5, 1.5), { m: s, spread: 0.4 }) }
  })
}

/** Down into the thick sauce in the saucepan, and turned in it. */
export function stuva(ids, colour) {
  const sas = colour ?? { base: rgb('#f7eccd'), light: rgb('#fffaf0'), shade: rgb('#cfbf94') }, rnd = random(95)
  const bitar = ids.flatMap((id, i) => { const u = UTSEENDE[id], liten = ['orter'].includes(id), n = liten ? 70 : u.form === 'ror' ? 62 : 46; return Array.from({ length: n }, () => ({ u, q: Math.sqrt(rnd()) * 1.6, a: rnd() * 7, d: rnd() * 7, tip: (rnd() - 0.5) * 0.5, n: Math.floor(rnd() * 40), h: rnd(), liten, born: 0.25 + i * 0.9 + rnd() * 0.9, r: u.storlek ? lerp(...u.storlek, rnd()) : 0 })) })
  const LANGD = 4.6 + 0.6 * (ids.length - 1), rita = (ctx, b, t, z, on) => { const a = b.a + Math.max(0, t - 1.6) * 0.8, c = [b.q * Math.cos(a), b.q * Math.sin(a), WATER + 0.02 + b.h * 0.1 + z], col = mix3(b.u.form === 'ror' ? { ...b.u, ...b.u.stekt } : b.u, sas, b.liten ? 0.05 : on); if (b.u.form === 'ror') return piece(ctx, b.u, c, [Math.cos(b.d), Math.sin(b.d), b.tip], col, b.n); const p = P(c); blobs(ctx, [{ x: p[0], y: p[1], k: p[3], r: b.liten ? 0.07 : b.r, shape: shapeOf(b.u.form, b.n), rot: b.d + a, col }]) }
  return pot(LANGD, 0.4, (ctx, t) => { yta(ctx, sas, t, { bubblor: 0.35 }); const on = 0.35 + 0.25 * smooth(span(t, 1.6, LANGD - 1)); bitar.filter((b) => t >= b.born + 0.34).sort((a, b) => a.liten - b.liten || b.q * Math.sin(b.a) - a.q * Math.sin(a.a)).forEach((b) => rita(ctx, b, t, 0, on)) }, (ctx, t) => {
    bitar.filter((b) => t >= b.born && t < b.born + 0.34).forEach((b) => rita(ctx, b, t, fall(t, b.born)[1], 0)); steam(ctx, t, P([0, 0.2, TOP]), 2.6, 0.6)
    const s = varv(1.7, LANGD - 0.7, 2, WATER + 0.12)(t); if (s) spatula(ctx, s, grepp(s))
  })
}

/** Onion and mustard down in the slits of the whole sausage. */
export function fyllKorv(form) {
  const rnd = random(97), F = { ...form, lager: [{ id: 'falukorvfylld' }] }, skivor = Array.from({ length: 22 }, (_, i) => ({ x: -1.25 + (i % 11) * 0.25, y: (rnd() - 0.5) * 0.4, born: 0.5 + i * 0.11, rot: rnd() * 7, n: Math.floor(rnd() * 40) })), u = UTSEENDE.lok
  return { clip: scen(4.4, (ctx, t) => {
    const m = clamp((t - 0.7) / 2.5); karl(ctx, form.slag); innehall(ctx, { ...form, lager: [{ id: 'falukorv' }] }, [0, 0, 0])
    if (m > 0) { ctx.save(); const a = P([-1.8, -1.4, 0]), b = P([lerp(-1.7, 1.8, m), 1.5, 1]); ctx.beginPath(); ctx.rect(a[0], b[1] - 0.5 * W, b[0] - a[0], W); ctx.clip(); innehall(ctx, F, [0, 0, 0]); ctx.restore() }
    blobs(ctx, skivor.filter((s) => t >= s.born && t < s.born + 0.34).map((s) => { const p = P([s.x, s.y, 0.6 + fall(t, s.born, 1.6)[1]]); return { x: p[0], y: p[1], k: p[3], r: 0.2, shape: shapeOf('strimla', s.n), rot: s.rot, col: u } }))
    const out = 1 - smooth(span(t, 0, 0.45)) + smooth(span(t, 3.4, 3.9)); if (out < 1) { const p = P([lerp(-1.4, 1.5, m) + out * 3.4, 0.05, 1.9]); nypa(ctx, [p[0], p[1], 0, p[3]], t) }
  }), form: F }
}
