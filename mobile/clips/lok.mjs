/**
 * "Hacka lök", drawn with code: a small 3D scene projected and painted on a 2D canvas.
 * draw(ctx, t, w, h) needs nothing but a canvas context. World: x right, y away from the cook, z up; the board is z = 0.
 */
import { COL, FWD, H, P, W, area, camera, clamp, css, dot, flesh, ground, lerp, limb, mixRgb, path, poly, px, random, range, rgb, size, sleeve, smooth, span } from './bas.mjs'


// --- the onion ----------------------------------------------------------------
const A = 1.3, TIP = 0.84 * A
const radius = (u) => { const s = clamp(u / A, -1, 1); return 1.04 * Math.pow(1 - s * s, 0.47) * (1 - 0.1 * s) }
const LONG = [0.75, 0.5, 0.25, 0, -0.25, -0.5, -0.75] // the cuts towards the root, right to left
const EDGES = [-9, ...[...LONG].reverse(), 9]
export const LIGHT = (() => { const l = [-0.42, -0.42, 0.8], n = Math.hypot(...l); return l.map((v) => v / n) })()
const ONION = { light: rgb('#fffef8'), mid: rgb('#f5f2e0'), shade: rgb('#d3d0b0'), vein: rgb('#c3cc9c'), face: rgb('#fbf9ec'), side: rgb('#b9bd92') }

/** Where a point of the onion is on the board: turned by phi, each strip pushed out by the cuts beside it. */
function placer(phi, gaps) {
  const c = Math.cos(phi), s = Math.sin(phi)
  const total = gaps.reduce((a, b) => a + b, 0)
  const push = EDGES.slice(1).map((_, i) => gaps.slice(LONG.length - i).reduce((a, b) => a + b, 0) - total / 2)
  return (u, v, z, strip) => {
    const w = v + push[strip] * smooth((u + A * 0.85) / (1.5 * A)) // the root holds it together
    return [u * c - w * s, u * s + w * c, z]
  }
}
/** Keep the part of a polygon (in u, v, z) between two values of one coordinate. */
function clip(q, axis, lo, hi) {
  for (const [sign, lim] of [[1, lo], [-1, -hi]]) {
    const out = []
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], da = sign * a[axis] - lim, db = sign * b[axis] - lim
      if (da >= 0) out.push(a)
      if (da >= 0 !== db >= 0) { const k = da / (da - db); out.push(a.map((v, j) => v + (b[j] - v) * k)) }
    }
    q = out
    if (q.length < 3) return []
  }
  return q
}
const NU = 44, NA = 108
const SHELL = (() => {
  const quads = []
  for (let i = 0; i < NU; i++) for (let j = 0; j < NA; j++) {
    // Closer together at the ends, where the curve is.
    const at = (k) => -A * Math.cos((k / NU) * Math.PI)
    const u0 = at(i), u1 = at(i + 1), a0 = (j / NA) * Math.PI, a1 = ((j + 1) / NA) * Math.PI
    const pt = (u, a) => [u, radius(u) * Math.cos(a), radius(u) * Math.sin(a)]
    const um = (u0 + u1) / 2, am = (a0 + a1) / 2, slope = (radius(um + 0.01) - radius(um - 0.01)) / 0.02
    const n = [-slope, Math.cos(am), Math.sin(am)], len = Math.hypot(...n)
    const q = [pt(u0, a0), pt(u1, a0), pt(u1, a1), pt(u0, a1)], vs = q.map((p) => p[1])
    quads.push({ q, u0, u1, v0: Math.min(...vs), v1: Math.max(...vs), n: n.map((v) => v / len), um, vein: j % 9 === 4 ? 0.75 : j % 9 === 8 ? 0.3 : 0 })
  }
  return quads
})()

function onionStrip(ctx, strip, place, phi, from, to, gaps) {
  const lo = EDGES[strip], hi = EDGES[strip + 1], c = Math.cos(phi), s = Math.sin(phi)
  // The cut sides, seen only where the strips have parted.
  for (const [v, dir, gap] of [[hi, 1, gaps[LONG.length - 1 - strip]], [lo, -1, gaps[LONG.length - strip]]]) {
    if (Math.abs(v) > 2 || !gap) continue
    const facing = dot([-s * dir, c * dir, 0], FWD) < 0
    if (!facing) continue
    const top = []
    for (let i = 0; i <= 24; i++) {
      const u = lerp(from, to, i / 24), z2 = radius(u) ** 2 - v * v
      if (z2 > 0) top.push([u, Math.sqrt(z2)])
    }
    if (top.length > 1) poly(ctx, [...top.map(([u, z]) => place(u, v, z, strip)), place(top.at(-1)[0], v, 0, strip), place(top[0][0], v, 0, strip)], css(ONION.side))
  }
  for (const { q, n, um, vein, u0, u1, v0, v1 } of SHELL) {
    // Most of the shell is in another strip, already cut off or turned away: seen without cutting anything.
    if (v1 < lo || v0 > hi || u1 < from || u0 > to || (n[0] * c - n[1] * s) * FWD[0] + (n[0] * s + n[1] * c) * FWD[1] + n[2] * FWD[2] > 0.12) continue
    const cut = v0 >= lo && v1 <= hi && u0 >= from && u1 <= to ? q : clip(clip(q, 1, lo, hi), 0, from, to)
    if (cut.length < 3) continue
    const pts = cut.map((p) => P(place(p[0], p[1], p[2], strip)))
    const world = [n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2]]
    if (area(pts) > 0.0) { /* back side */ if (dot(world, FWD) > 0.05) continue }
    const l = dot(world, LIGHT)
    let col = l > 0.5 ? mixRgb(ONION.mid, ONION.light, (l - 0.5) / 0.35) : mixRgb(ONION.shade, ONION.mid, (l + 0.25) / 0.75)
    col = mixRgb(col, ONION.vein, vein * 0.6)
    if (um < -0.8 * A) col = mixRgb(col, rgb('#b98d55'), (-um / A - 0.8) / 0.17)
    path(ctx, pts)
    ctx.fillStyle = ctx.strokeStyle = css(col)
    ctx.lineWidth = 0.9 * (W / 720)
    ctx.fill(); ctx.stroke()
  }
  // The end that has been cut, with the onion's layers.
  if (dot([c, s, 0], FWD) > 0) return
  const r = radius(to), a = Math.max(lo, -r), b = Math.min(hi, r)
  if (b <= a) return
  const arc = (rr) => {
    const pts = []
    for (let i = 0; i <= 90; i++) { const th = (i / 90) * Math.PI, v = rr * Math.cos(th); if (v >= a - 1e-6 && v <= b + 1e-6) pts.push(place(to, v, rr * Math.sin(th), strip)) }
    return pts
  }
  const outer = []
  for (let i = 0; i <= 16; i++) { const v = lerp(b, a, i / 16); outer.push(place(to, v, Math.sqrt(Math.max(0, r * r - v * v)), strip)) }
  poly(ctx, [...outer, place(to, a, 0, strip), place(to, b, 0, strip)], css(ONION.face), 0.8)
  ctx.lineCap = 'round'
  for (let k = 1; k <= 6; k++) {
    const pts = arc((r * (k - 0.08)) / 6 )
    if (pts.length < 2) continue
    path(ctx, pts.map(P), false)
    ctx.strokeStyle = k === 6 ? '#c3cc98' : '#d9dcb8'
    ctx.lineWidth = (k === 6 ? 4.5 : 2.6) * (W / 720)
    ctx.stroke()
  }
}
function onion(ctx, st, from, to, strips) {
  if (to - from < 0.01) return
  const place = placer(st.phi, st.gaps)
  const order = strips.map((i) => {
    const v = clamp((EDGES[i] + EDGES[i + 1]) / 2, -1, 1), p = place(0, v, 0, i)
    return [i, P(p)[2]]
  }).sort((a, b) => b[1] - a[1])
  if (from <= -A && strips.includes(0)) { // the root's threads
    const root = P(place(-A * 0.99, 0, 0.1, 4)), rnd = random(3)
    ctx.strokeStyle = '#a77b45'; ctx.lineCap = 'round'; ctx.lineWidth = 0.022 * root[3]
    for (let i = 0; i < 11; i++) {
      const e = P(place(-A - 0.12 - rnd() * 0.12, (rnd() - 0.5) * 0.36, rnd() * 0.24, 4))
      path(ctx, [root, e], false); ctx.stroke()
    }
  }
  for (const [i] of order) onionStrip(ctx, i, place, st.phi, from, to, st.gaps)
}

// --- timeline -----------------------------------------------------------------
const A0 = 0.35, PA = 0.33, TURN0 = A0 + PA * LONG.length + 0.1, TURN1 = TURN0 + 0.75
const B0 = TURN1 + 0.1, PB = 0.46
const CROSS = Array.from({ length: 8 }, (_, i) => TIP - 0.2 * (i + 1)) // the cuts across
const ENDB = B0 + PB * CROSS.length
export const DOWN = 0.42 // when in a stroke the blade meets the board
export const stroke = (p) => (p < DOWN ? 1 - Math.pow(p / DOWN, 2.2) : p < 0.52 ? 0 : smooth((p - 0.52) / 0.48))

function state(t) {
  const gaps = LONG.map((_, i) => 0.032 * smooth(span(t, A0 + PA * (i + DOWN) - 0.03, A0 + PA * (i + DOWN) + 0.12)))
  const phi = (-Math.PI / 2) * (1 - smooth(span(t, TURN0 + 0.1, TURN1 - 0.05)))
  const st = { t, gaps, phi, knifeX: 0, knifeY: 0, lift: 1, uMax: TIP, slab: 0, phase: 'a', cut: 0 }
  const turnX = 1.75
  if (t < TURN0) {
    const f = Math.max(0, (t - A0) / PA), i = Math.min(LONG.length - 1, Math.floor(f)), p = Math.min(1, f - i)
    const pushed = 0.016 * i
    st.cut = i
    st.knifeX = lerp(LONG[i], LONG[Math.min(i + 1, LONG.length - 1)], smooth((p - 0.72) / 0.28)) - pushed
    st.lift = t < A0 ? 1 : stroke(p)
    st.knifeY = -0.95
    if (p > 0.72 && i < LONG.length - 1) st.cut = i + (p > 0.86 ? 1 : 0)
    const enter = smooth(span(t, 0, A0))
    st.lift = lerp(1.25, st.lift, enter)
  } else if (t < B0) {
    const k = span(t, TURN0, B0), out = smooth(k / 0.4), back = smooth((k - 0.6) / 0.4)
    st.phase = 'turn'
    st.knifeX = lerp(lerp(LONG.at(-1) - 0.1, turnX, out), CROSS[0], back)
    st.knifeY = lerp(-0.95, 0, smooth(k))
    st.lift = 1 + 0.35 * Math.sin(Math.PI * k)
  } else {
    st.phase = 'b'
    const f = (t - B0) / PB, i = Math.min(CROSS.length - 1, Math.floor(f)), p = Math.min(1, f - i)
    st.cut = i
    st.knifeX = lerp(CROSS[i], CROSS[Math.min(i + 1, CROSS.length - 1)], smooth((p - 0.7) / 0.3))
    st.lift = stroke(p)
    const released = i + (p >= DOWN ? 1 : 0)
    st.uMax = released ? CROSS[released - 1] : TIP
    if (t > ENDB) { // the knife is taken away and what is chopped is seen
      const k = smooth(span(t, ENDB, ENDB + 0.8))
      st.knifeX -= 1.2 * k; st.lift = 1 + 0.5 * k; st.knifeY = -3.8 * k; st.leaving = k
    }
  }
  return st
}

// --- the knife ----------------------------------------------------------------
const TIPY = 1.72
export const LEN = 3.05
export function knifePoint(st, s, h, dx = 0) {
  // s from the heel, h over the edge. It rocks on its tip as it rises.
  const lift = Math.max(0, st.lift), ang = 0.2 * lift, y = s - LEN
  return [st.knifeX + dx, TIPY + st.knifeY + y * Math.cos(ang) - h * -Math.sin(ang) * 0.4, 0.015 + 0.72 * lift - y * Math.sin(ang) + h * Math.cos(ang)]
}
export const edge = (s) => (s < 1.7 ? 0 : 0.36 * Math.pow((s - 1.7) / (LEN - 1.7), 2.1))
export const spine = (s) => (s < 1.2 ? 0.74 : 0.74 - 0.38 * Math.pow((s - 1.2) / (LEN - 1.2), 1.7))
export function blade(ctx, st) {
  const K = (s, h) => knifePoint(st, s, h)
  const low = range(0, LEN, 26).map((s) => K(s, edge(s))), high = range(LEN, 0, 26).map((s) => K(s, spine(s)))
  const a = P(K(0, 0.4)), b = P(K(LEN, 0.4)), g = ctx.createLinearGradient(a[0], a[1], b[0], b[1])
  g.addColorStop(0, '#aab7bb'); g.addColorStop(0.3, COL.steel); g.addColorStop(0.46, COL.steelLight); g.addColorStop(0.58, COL.steel); g.addColorStop(1, '#b3c0c4')
  poly(ctx, [...low, ...high], g)
  // The ground edge catches the light.
  const bevel = range(0, LEN, 26)
  poly(ctx, [...bevel.map((s) => K(s, edge(s))), ...bevel.reverse().map((s) => K(s, edge(s) + 0.13 * (1 - 0.7 * (s / LEN))))], COL.steelLight)
  path(ctx, range(0, LEN, 26).map((s) => P(K(s, spine(s)))), false)
  ctx.strokeStyle = COL.steelDark; ctx.lineWidth = 0.035 * a[3]; ctx.lineCap = 'butt'; ctx.stroke()
}
export function handle(ctx, st) {
  const K = (s, h, dx = 0) => knifePoint(st, s, h, dx)
  poly(ctx, [K(0.02, 0.05), K(0.02, 0.76), K(-0.16, 0.76), K(-0.16, 0.3)], COL.steelDark)
  const shape = [[-0.14, 0.74], [-0.7, 0.78], [-1.3, 0.75], [-1.62, 0.7], [-1.68, 0.5], [-1.55, 0.36], [-1.1, 0.46], [-0.6, 0.42], [-0.14, 0.36]]
  poly(ctx, shape.map(([s, h]) => K(s, h, 0.08)), COL.handle, 0.09 * P(K(0, 0))[3])
  path(ctx, [[-0.2, 0.7], [-0.7, 0.73], [-1.5, 0.68]].map(([s, h]) => P(K(s, h, 0.1))), false)
  ctx.strokeStyle = COL.handleLight; ctx.lineWidth = 0.05 * P(K(0, 0))[3]; ctx.lineCap = 'round'; ctx.stroke()
}

// --- hands --------------------------------------------------------------------
function leftHand(ctx, st) {
  const t = st.t
  // The fingertips keep just ahead of the blade, on the onion.
  let hx = st.knifeX - 0.36
  if (st.phase === 'turn') {
    const k = span(t, TURN0, B0)
    hx = lerp(LONG.at(-1) - 0.46, CROSS[0] - 0.36, smooth(k))
  }
  if (t < A0) hx = LONG[0] - 0.36
  // It moves evenly, not in the knife's steps.
  if (st.phase === 'a' && t >= A0) hx = lerp(LONG[0] - 0.36, LONG.at(-1) - 0.46, span(t, A0, TURN0))
  if (st.phase === 'b') hx = lerp(CROSS[0] - 0.36, CROSS.at(-1) - 0.42, span(t, B0, ENDB))
  const away = st.leaving ?? 0
  hx -= away * 3
  const c = Math.cos(st.phi), s = Math.sin(st.phi)
  const top = (x, y) => { const u = x * c + y * s, v = -x * s + y * c, r = radius(u); return Math.abs(u) < A ? Math.sqrt(Math.max(0.02, r * r - v * v)) : 0.12 }
  holdingHand(ctx, hx, away, top)
}
/** The left hand on what is cut: fingertips at hx, taken away to the left as `away` goes to 1; top(x, y) is how high the food is there. */
export function holdingHand(ctx, hx, away, top) {
  const ys = [0.5, 0.2, -0.12, -0.42], size = [0.135, 0.15, 0.155, 0.15], reach = [-0.1, 0, 0.03, -0.03]
  const level = 0.55 * top(hx, 0) + 0.45 * Math.min(1, top(hx - 0.25, 0)) + away * 0.5
  const tips = ys.map((y, i) => [hx + reach[i], y * 0.86, Math.max(0.14, Math.min(level + 0.04, top(hx + reach[i], y * 0.86) + 0.1 + away * 0.5))])
  const wrist = [hx - 1.62, -0.72, level + 0.32], elbow = [hx - 4.6, -3.1, level + 0.1]
  const palm = ys.map((y, i) => [hx - 0.72 + reach[i], y * 1.02 - 0.06, level + 0.62])
  sleeve(ctx, [lerp(wrist[0], elbow[0], 0.16), lerp(wrist[1], elbow[1], 0.16), wrist[2]], elbow, 0.47, 0.6)
  flesh(ctx, [[lerp(wrist[0], elbow[0], 0.34), lerp(wrist[1], elbow[1], 0.34), wrist[2]], wrist], [0.36, 0.31])
  limb(ctx, [wrist, ...palm.slice(1, 3)], [0.33, 0.3, 0.27], COL.skinShade)
  palm.forEach((m) => limb(ctx, [wrist, m], [0.3, 0.2], COL.skinShade))
  const start = [lerp(wrist[0], elbow[0], 0.34), lerp(wrist[1], elbow[1], 0.34), wrist[2]]
  palm.forEach((m) => limb(ctx, [start, wrist, m], [0.3, 0.27, 0.18], COL.skin, 0, -0.02 * P(wrist)[3], -0.03 * P(wrist)[3]))
  for (let i = 0; i < 4; i++) {
    const knuckle = [hx + 0.1 + reach[i], ys[i] * 0.95, Math.max(level + 0.42, tips[i][2] + 0.4)]
    const pts = [tips[i], knuckle, palm[i]]
    flesh(ctx, pts, [size[i] * 0.86, size[i], size[i] * 1.16])
    limb(ctx, [palm[i], wrist], [size[i] * 1.12, 0.27], COL.skin, 0, -0.02 * P(wrist)[3], -0.03 * P(wrist)[3])
    // The light on the middle joint, which the blade slides along.
    const k = P(knuckle); ctx.fillStyle = COL.skinLight
    ctx.beginPath(); ctx.ellipse(k[0] - 0.03 * k[3], k[1] - 0.05 * k[3], 0.075 * k[3], 0.045 * k[3], -0.5, 0, 7); ctx.fill()
  }
  const thumb = [[wrist[0] + 0.25, wrist[1] - 0.12, wrist[2] - 0.05], [hx - 0.72, -0.86, level + 0.18], [hx - 0.34, -0.8, Math.max(0.2, level - 0.12)]]
  flesh(ctx, thumb, [0.22, 0.17, 0.13])
  limb(ctx, [wrist, thumb[0]], [0.26, 0.2], COL.skin, 0, -0.02 * P(wrist)[3], -0.03 * P(wrist)[3])
}
export function rightHand(ctx, st) {
  const K = (s, h, dx) => knifePoint(st, s, h, dx)
  const wrist = K(-2.2, 0.86, 0.26), elbow = [wrist[0] + 0.7, wrist[1] - 3.2, wrist[2] + 0.3]
  const arm = (k) => wrist.map((v, i) => lerp(v, elbow[i], k))
  sleeve(ctx, arm(0.2), elbow, 0.42, 0.58)
  flesh(ctx, [arm(0.24), wrist], [0.32, 0.28])
  const at = [-1.52, -1.27, -1.01, -0.75], size = [0.115, 0.13, 0.137, 0.135]
  const roots = at.map((s, i) => K(s - 0.1, 0.9 + 0.02 * i, 0.16)), skin = [-0.02 * P(wrist)[3], -0.03 * P(wrist)[3]]
  // The thumb lies along the far side of the handle.
  flesh(ctx, [K(-1.5, 0.86, -0.12), K(-0.85, 0.86, -0.16), K(-0.42, 0.74, -0.12)], [0.17, 0.13, 0.105])
  roots.forEach((m) => limb(ctx, [wrist, m], [0.28, 0.19], COL.skinLine, 1.6 * px()))
  roots.forEach((m) => limb(ctx, [wrist, m], [0.28, 0.19], COL.skinShade))
  roots.forEach((m) => limb(ctx, [arm(0.24), wrist, m], [0.27, 0.25, 0.17], COL.skin, 0, ...skin))
  limb(ctx, [K(-1.62, 0.6, 0.3), K(-1.8, 0.68, 0.3), wrist], [0.13, 0.17, 0.23], COL.skin, 0, ...skin)
  // Farthest first: they close round the handle, tips under it.
  for (const i of [3, 2, 1, 0]) {
    const pts = [K(at[i] + 0.14, 0.3, 0.14), K(at[i] + 0.11, 0.58, 0.32), roots[i]]
    flesh(ctx, pts, [size[i] * 0.88, size[i], size[i] * 1.15])
    limb(ctx, [roots[i], wrist], [size[i] * 1.1, 0.25], COL.skin, 0, ...skin)
  }
  for (const i of [3, 2, 1, 0]) {
    const k = P(roots[i]); ctx.fillStyle = COL.skinLight
    ctx.beginPath(); ctx.ellipse(k[0], k[1] - 0.05 * k[3], 0.07 * k[3], 0.042 * k[3], -0.6, 0, 7); ctx.fill()
  }
}

// --- the dice -----------------------------------------------------------------
const DICE = (() => {
  const rnd = random(11), dice = [], heap = new Map()
  const cell = (x, y) => `${Math.round(x / 0.15)},${Math.round(y / 0.15)}`
  const place = placer(0, LONG.map(() => 0.032))
  CROSS.forEach((k, i) => {
    const old = i ? CROSS[i - 1] : TIP, u = (k + old) / 2, r = radius(u), born = B0 + PB * (i + DOWN)
    const slab = []
    for (let s = 0; s < EDGES.length - 1; s++) {
      const a = Math.max(EDGES[s], -r), b = Math.min(EDGES[s + 1], r)
      if (b - a < 0.07) continue
      const v = (a + b) / 2, top = Math.sqrt(Math.max(0, r * r - v * v)), n = Math.max(1, Math.round(top / 0.165))
      for (let z = 0; z < n; z++) slab.push({ from: place(u, v, ((z + 0.5) * top) / n, s), half: [0.092, (b - a) / 2 - 0.008, top / n / 2 - 0.006], outer: z === n - 1 })
    }
    slab.sort((a, b) => a.from[2] - b.from[2])
    for (const d of slab) {
      // Falls to the right, higher pieces farther; a full spot sends it to the side.
      let x, y, h, tries = 0
      do {
        x = d.from[0] + 0.26 + d.from[2] * 0.42 + (rnd() - 0.35) * (0.4 + tries * 0.12)
        y = d.from[1] * 1.06 + (rnd() - 0.5) * (0.3 + tries * 0.12)
        h = heap.get(cell(x, y)) ?? 0
      } while (h > 0.3 && ++tries < 9)
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        const key = cell(x + gx * 0.15, y + gy * 0.15)
        heap.set(key, Math.max(heap.get(key) ?? 0, gx || gy ? h + 0.05 : h + 0.13))
      }
      const flat = h < 0.04
      dice.push({ ...d, to: [x, y, h + 0.075], born: born + (1 - d.from[2]) * 0.05, spin: [flat ? 0 : (rnd() - 0.5) * 1.1, flat ? 0 : (rnd() - 0.5) * 1.1, (rnd() - 0.5) * 3], tint: rnd() })
    }
  })
  return dice
})()
function rotate([x, y, z], [a, b, c]) {
  let s = Math.sin(a), k = Math.cos(a); [y, z] = [y * k - z * s, y * s + z * k]
  s = Math.sin(b); k = Math.cos(b); [x, z] = [x * k + z * s, -x * s + z * k]
  s = Math.sin(c); k = Math.cos(c); [x, y] = [x * k - y * s, x * s + y * k]
  return [x, y, z]
}
const FACES = [[[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, 1, -1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1]]], [[0, 1, 0], [[1, 1, -1], [-1, 1, -1], [-1, 1, 1], [1, 1, 1]]], [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]], [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [[0, 0, -1], [[-1, 1, -1], [1, 1, -1], [1, -1, -1], [-1, -1, -1]]]]
function dice(ctx, t) {
  const live = DICE.filter((d) => t >= d.born - 0.04 && t >= 0).map((d) => {
    const dur = 0.26 + 0.12 * d.from[2], k = span(t, d.born, d.born + dur), after = t - d.born - dur
    const hop = after > 0 && after < 0.13 ? 0.05 * Math.sin((after / 0.13) * Math.PI) : 0
    const pos = [lerp(d.from[0], d.to[0], k), lerp(d.from[1], d.to[1], k), lerp(d.from[2], d.to[2], k * k) + 0.12 * Math.sin(k * Math.PI) * (1 - d.from[2] * 0.5) + hop]
    return { d, pos, k, depth: P(pos)[2] }
  }).sort((a, b) => b.depth - a.depth)
  ctx.fillStyle = 'rgba(96,56,18,0.26)'
  ctx.beginPath()
  for (const { pos } of live) {
    if (pos[2] > 0.5) continue
    const p = P([pos[0] + 0.05 + pos[2] * 0.4, pos[1] + 0.05 + pos[2] * 0.4, 0])
    ctx.moveTo(p[0] + 0.15 * p[3], p[1]); ctx.ellipse(p[0], p[1], 0.15 * p[3], 0.1 * p[3], 0, 0, Math.PI * 2)
  }
  ctx.fill()
  for (const { d, pos, k } of live) {
    const spin = d.spin.map((v) => v * smooth(k))
    for (const [n, corners] of FACES) {
      const wn = rotate(n, spin)
      if (dot(wn, FWD) > -0.02) continue
      const pts = corners.map((c) => { const o = rotate(c.map((v, i) => v * d.half[i]), spin); return P([pos[0] + o[0], pos[1] + o[1], pos[2] + o[2]]) })
      const l = dot(wn, LIGHT)
      let col = l > 0.45 ? mixRgb(rgb('#f6f3e2'), rgb('#fffefa'), (l - 0.45) / 0.4) : mixRgb(rgb('#ccc9a6'), rgb('#f0edd6'), (l + 0.45) / 0.9)
      if (d.outer) col = mixRgb(col, rgb('#c4d096'), n[2] ? 0.4 : 0.18)
      col = mixRgb(col, rgb('#e6e6c6'), d.tint * 0.3)
      path(ctx, pts); ctx.fillStyle = css(col); ctx.fill()
      ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(140,136,96,0.6)'; ctx.lineWidth = 0.9 * px(); ctx.stroke()
    }
  }
}

// --- the table ----------------------------------------------------------------
export const BOARD = [-3.4, 2.75, -2.55, 2.5]
const GRAIN = (() => {
  const rnd = random(7)
  return Array.from({ length: 34 }, () => ({ y: lerp(BOARD[2], BOARD[3], rnd()), a: 0.015 + rnd() * 0.05, f: 0.6 + rnd() * 1.3, p: rnd() * 7, w: 0.008 + rnd() * 0.022, dark: rnd() > 0.35, x0: rnd() * 3.5, len: 1.6 + rnd() * 5 }))
})()
export function table(ctx) {
  ctx.fillStyle = COL.counter; ground(ctx)
  const g = ctx.createRadialGradient(W * 0.42, H * 0.42, W * 0.2, W * 0.5, H * 0.5, H * 0.72)
  g.addColorStop(0, 'rgba(70,122,96,0.5)'); g.addColorStop(1, 'rgba(16,36,28,0.55)')
  ctx.fillStyle = g; ground(ctx)
  const [x0, x1, y0, y1] = BOARD, D = -0.3, r = 0.28
  const outline = (z, ox = 0, oy = 0) => {
    const pts = []
    for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
      for (let i = 0; i <= 8; i++) { const a = ((a0 + i * 11.25) * Math.PI) / 180; pts.push([cx + r * Math.cos(a) + ox, cy + r * Math.sin(a) + oy, z]) }
    return pts
  }
  poly(ctx, outline(D, 0.28, 0.2), 'rgba(8,24,17,0.42)')
  for (let i = 10; i >= 0; i--) poly(ctx, outline((D * i) / 10), i > 8 ? '#8d5f2c' : COL.boardEdge)
  const a = P([x0, y0, 0]), b = P([x1, y1, 0]), wood = ctx.createLinearGradient(a[0], a[1], b[0], b[1])
  wood.addColorStop(0, COL.boardLight); wood.addColorStop(0.6, COL.board); wood.addColorStop(1, '#d09a53')
  poly(ctx, outline(0), wood)
  ctx.save(); path(ctx, outline(0).map(P)); ctx.clip()
  // Three planks glued together, each with its grain.
  for (const y of [-0.95, 0.85]) { path(ctx, [P([x0, y, 0]), P([x1, y, 0])], false); ctx.strokeStyle = 'rgba(140,92,40,0.4)'; ctx.lineWidth = 1.6 * px(); ctx.stroke() }
  for (const q of GRAIN) {
    const pts = range(x0 + q.x0, Math.min(x1, x0 + q.x0 + q.len), 26).map((x) => P([x, q.y + q.a * Math.sin(x * q.f + q.p), 0]))
    path(ctx, pts, false); ctx.lineCap = 'round'
    ctx.strokeStyle = q.dark ? 'rgba(168,112,52,0.42)' : 'rgba(246,211,154,0.55)'; ctx.lineWidth = q.w * pts[0][3]; ctx.stroke()
  }
  ctx.restore()
}
/** The peel, left at the back of the board: this is a yellow onion. */
function peel(ctx) {
  for (const [x, y, a, l, w, col, dark] of [[1.95, 1.55, 0.5, 0.62, 0.3, '#c9803a', '#96541f'], [1.45, 2.0, -0.35, 0.5, 0.25, '#d99a4e', '#a9672b'], [2.25, 0.95, 1.5, 0.42, 0.2, '#b96f2e', '#874a1b']]) {
    const c = Math.cos(a), s = Math.sin(a), at = (u, v, z) => [x + u * c - v * s, y + u * s + v * c, z]
    const side = (k, z) => range(-1, 1, 20).map((u) => at(u * l, k * w * Math.pow(1 - u * u, 0.7), z * (1 - u * u * 0.6)))
    poly(ctx, [...side(1.05, 0), ...side(-1.05, 0).reverse()].map(([a0, b0]) => [a0 + 0.07, b0 + 0.06, 0]), 'rgba(96,56,18,0.32)')
    poly(ctx, [...side(1, 0.16), ...side(-1, 0.05).reverse()], dark)
    poly(ctx, [...side(0.72, 0.1), ...side(-1, 0.05).reverse()], col)
    for (const k of [-0.6, -0.2, 0.2, 0.5]) { path(ctx, side(k, 0.09).map(P), false); ctx.strokeStyle = dark; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.2 * px(); ctx.stroke(); ctx.globalAlpha = 1 }
  }
}
/** What stands in the light darkens the board behind it. */
function shadows(ctx, st) {
  const board = [[BOARD[0], BOARD[2]], [BOARD[1], BOARD[2]], [BOARD[1], BOARD[3]], [BOARD[0], BOARD[3]]].map(([x, y]) => P([x, y, 0]))
  const drop = ([x, y, z]) => P([x + (z * 0.42) / 0.8, y + (z * 0.42) / 0.8, 0])
  ctx.save(); path(ctx, board); ctx.clip()
  ctx.fillStyle = 'rgba(96,56,18,0.3)'
  const place = placer(st.phi, st.gaps)
  ctx.beginPath()
  for (let i = 0; i < 40; i++) { // the onion, as the shadows of its slices
    const u = lerp(-A, st.uMax, i / 39), r = radius(u)
    range(0, Math.PI, 18).forEach((a, j) => { const p = drop(place(u, r * Math.cos(a) * 1.04, r * Math.sin(a), 4)); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]) })
    ctx.closePath()
  }
  ctx.fill('nonzero')
  ctx.fillStyle = `rgba(96,56,18,${0.26 - 0.2 * clamp(st.lift)})`
  path(ctx, [...range(-1.5, LEN, 26).map((s) => drop(knifePoint(st, s, s < 0 ? 0.36 : edge(s)))), ...range(LEN, -1.5, 26).map((s) => drop(knifePoint(st, s, s < 0 ? 0.76 : spine(s))))])
  ctx.fill()
  ctx.restore()
}

function draw(ctx, t, w, h) {
  size(w, h)
  camera({ az: 34, el: 40, zoom: 0.262, target: [0.12, 0.05, 0.3] })
  const st = state(t), all = EDGES.slice(1).map((_, i) => i)
  ctx.save()
  ctx.lineJoin = 'round'
  table(ctx)
  peel(ctx)
  shadows(ctx, st)
  if (st.phase === 'a') {
    // Strips to the right of the blade are nearer than it, the hand and the rest farther.
    const split = LONG.length - st.cut
    onion(ctx, st, -A, TIP, all.filter((i) => i < split))
    leftHand(ctx, st)
    blade(ctx, st)
    onion(ctx, st, -A, TIP, all.filter((i) => i >= split))
  } else if (st.phase === 'turn') {
    onion(ctx, st, -A, TIP, all)
    leftHand(ctx, st)
    blade(ctx, st)
  } else {
    const k = Math.min(st.uMax, CROSS[st.cut])
    onion(ctx, st, -A, k, all)
    leftHand(ctx, st)
    if (st.leaving === undefined) blade(ctx, st)
    if (st.uMax > k) onion(ctx, st, k, st.uMax, all)
    dice(ctx, t)
    if (st.leaving !== undefined) blade(ctx, st)
  }
  handle(ctx, st)
  rightHand(ctx, st)
  ctx.restore()
}

/** Drawn at a calm pace and played faster: a clip should be about five seconds. */
const PACE = 1.6
export const hackaLok = () => ({ langd: (ENDB + 0.85) / PACE, ruta: [-0.02, 0.36, 1.1], draw: (ctx, t, w, h) => draw(ctx, t * PACE, w, h) })
