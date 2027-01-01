/** Hands with something in them, the hob, steam: what the scenes at the stove share. */
import { COL, H, P, W, clamp, css, flesh, ground, lerp, limb, mixRgb, path, poly, px, random, range, rgb, sleeve, smooth } from './bas.mjs'

/** A place on the screen given in parts of the width, as a point limb() takes; k is pixels per unit. */
export const at = (x, y, k = 0.2) => [x * W, y * W, 0, k * W]
const turn = (o, a, k) => { const c = Math.cos(a), s = Math.sin(a); return (x, y) => [o[0] + k * (x * c - y * s), o[1] + k * (x * s + y * c), 0, k] }

/**
 * A right hand closed round a stick: `from` is where it holds, `to` where the stick points, `arm`
 * where the forearm leaves the picture. Under is drawn before the thing held, over after it.
 */
export function fist(from, to, arm, { wrist = [-1.0, -0.22], k = from[3], mirror = 1 } = {}) {
  const L0 = turn(from, Math.atan2(to[1] - from[1], to[0] - from[0]), k), L = (a, b) => L0(a, b * mirror)
  const w = L(...wrist), elbow = [arm[0], arm[1], 0, k * 1.1]
  const part = (t) => [lerp(w[0], elbow[0], t), lerp(w[1], elbow[1], t), 0, k]
  const as = [-0.44, -0.17, 0.1, 0.36], r = [0.125, 0.142, 0.15, 0.146]
  const roots = as.map((a) => L(a - 0.05, -0.3)), lift = [-0.02 * k, -0.03 * k]
  return {
    under(ctx) {
      sleeve(ctx, part(0.3), elbow, 0.45, 0.62)
      flesh(ctx, [part(0.36), w], [0.33, 0.29])
      roots.forEach((m) => limb(ctx, [w, m], [0.29, 0.2], COL.skinLine, 1.6 * px()))
      roots.forEach((m) => limb(ctx, [w, m], [0.29, 0.2], COL.skinShade))
    },
    over(ctx, { thumb = true } = {}) {
      roots.forEach((m) => limb(ctx, [part(0.36), w, m], [0.28, 0.26, 0.18], COL.skin, 0, ...lift))
      as.forEach((a, i) => {
        flesh(ctx, [L(a + 0.02, 0.26), L(a + 0.07, 0.02), roots[i]], [r[i] * 0.88, r[i], r[i] * 1.12])
        limb(ctx, [roots[i], w], [r[i] * 1.06, 0.25], COL.skin, 0, ...lift)
      })
      if (thumb) {
        flesh(ctx, [L(0.78, -0.06), L(0.5, -0.24), L(0.02, -0.38)], [0.11, 0.135, 0.16])
        limb(ctx, [L(0.02, -0.38), w], [0.15, 0.24], COL.skin, 0, ...lift)
      }
      roots.slice(0, 3).forEach((m) => {
        ctx.fillStyle = COL.skinLight
        ctx.beginPath(); ctx.ellipse(m[0], m[1] - 0.04 * k, 0.07 * k, 0.042 * k, -0.4, 0, 7); ctx.fill()
      })
    },
  }
}

const WOOD = { line: '#8a5a2b', shade: '#b98347', base: '#d3a062', light: '#e8c08a' }
/** A wooden spatula: `head` in the food (world), the hand up to the right. */
export function spatula(ctx, head, { hand = [head[0] * 0.5 + 1.95, head[1] * 0.4 - 1.75, 1.75], arm = at(1.2, 1.75) } = {}) {
  const h = P(head), g = P(hand), d = Math.hypot(h[0] - g[0], h[1] - g[1]), ux = (h[0] - g[0]) / d, uy = (h[1] - g[1]) / d, k = h[3]
  const along = (n, side = 0) => [h[0] + (ux * n - uy * side) * k, h[1] + (uy * n + ux * side) * k, 0, k]
  const back = [g[0] - ux * 0.95 * k, g[1] - uy * 0.95 * k, 0, g[3]]
  const grip = fist(g, h, arm, { mirror: -1 })
  grip.under(ctx)
  const stick = (r, col, dx = 0, dy = 0, grow = 0) => limb(ctx, [along(-0.6), back], [r, r * 1.25], col, grow, dx, dy)
  stick(0.085, WOOD.line, 0, 0, 1.4 * px()); stick(0.085, WOOD.shade); stick(0.06, WOOD.base, -0.012 * k, -0.018 * k)
  // The blade: broad, cut straight at the front.
  const blade = (w, a, b) => [along(b, -w), along(b, w), along(a * 0.4, w * 0.98), along(-0.5, w * 0.5), along(a, 0.07), along(a, -0.07), along(-0.5, -w * 0.5), along(a * 0.4, -w * 0.98)]
  path(ctx, blade(0.27, -0.78, 0.2)); ctx.lineJoin = 'round'
  ctx.strokeStyle = WOOD.line; ctx.lineWidth = 0.07 * k; ctx.stroke()
  ctx.fillStyle = ctx.strokeStyle = WOOD.shade; ctx.lineWidth = 0.045 * k; ctx.fill(); ctx.stroke()
  path(ctx, blade(0.22, -0.7, 0.14).map((p) => [p[0] - 0.015 * k, p[1] - 0.025 * k])); ctx.fillStyle = WOOD.base; ctx.fill()
  path(ctx, [along(-0.42, -0.06), along(0.05, -0.1)], false); ctx.strokeStyle = WOOD.light; ctx.lineWidth = 0.035 * k; ctx.lineCap = 'round'; ctx.stroke()
  grip.over(ctx)
}

/** A balloon whisk: its round end at `head` (world), the hand up to the right as for the spatula. */
export function whisk(ctx, head, { hand = [head[0] * 0.5 + 1.95, head[1] * 0.4 - 1.75, 1.75], arm = at(1.2, 1.75), spin = 0 } = {}) {
  const h = P(head), g = P(hand), d = Math.hypot(h[0] - g[0], h[1] - g[1]), ux = (h[0] - g[0]) / d, uy = (h[1] - g[1]) / d, k = h[3]
  const along = (n, side = 0) => [h[0] + (ux * n - uy * side) * k, h[1] + (uy * n + ux * side) * k, 0, k]
  const back = [g[0] - ux * 0.95 * k, g[1] - uy * 0.95 * k, 0, g[3]], grip = fist(g, h, arm, { mirror: -1 })
  grip.under(ctx)
  limb(ctx, [along(-1.45), back], [0.09, 0.115], COL.steelDark, 1.4 * px()); limb(ctx, [along(-1.45), back], [0.085, 0.105], COL.steel); limb(ctx, [along(-1.45), back], [0.03, 0.04], COL.steelLight, 0, -0.03 * k, -0.045 * k)
  for (const [col, w] of [[COL.steelDark, 0.06], [COL.steelLight, 0.03]]) for (let i = 0; i < 5; i++) {
    const s = Math.sin(spin + (i * Math.PI) / 5) * 0.46
    path(ctx, range(0, Math.PI * 2, 30).map((v) => { const n = (1 - Math.cos(v)) / 2; return along(-1.5 + 1.68 * n, s * Math.sin(v) * (0.25 + 1.15 * n ** 1.4)) }), false)
    ctx.strokeStyle = col; ctx.lineWidth = w * k; ctx.lineCap = 'round'; ctx.stroke()
  }
  grip.over(ctx)
}

/** Cut a screen polygon to what is below y (the liquid in a tilted jug). */
function below(q, y) {
  const out = []
  q.forEach((a, i) => {
    const b = q[(i + 1) % q.length]
    if (a[1] >= y) out.push(a)
    if (a[1] >= y !== b[1] >= y) { const t = (y - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, y]) }
  })
  return out
}
/** A litre jug of glass, its lip at `lip` on the screen, tilted `a` radians to the left. Returns nothing; pours when `level` is at the lip. */
export function jug(ctx, lip, a, colour, full = 1) {
  const k = lip[3], L = turn(lip, -a, k)
  const body = [[0, 0], [0.16, 0.2], [0.2, 1.42], [0.34, 1.56], [1.1, 1.56], [1.24, 1.42], [1.36, 0.02]].map(([x, y]) => L(x, y))
  const grip = L(1.72, 0.72), hand = fist(grip, L(1.72, 0.0), at(1.25, 1.25), { wrist: [-0.35, -1.0], k: k * 1.02, mirror: -1 })
  hand.under(ctx)
  // The handle.
  const loop = [L(1.3, 0.2), L(1.7, 0.22), L(1.74, 0.75), L(1.62, 1.22), L(1.26, 1.22)]
  limb(ctx, loop, [0.075, 0.08, 0.08, 0.08, 0.075], '#7f9a93', 1.2 * px()); limb(ctx, loop, [0.075, 0.08, 0.08, 0.08, 0.075], '#cfe0da')
  path(ctx, body); ctx.fillStyle = 'rgba(226,240,235,0.26)'; ctx.fill()
  const bottom = Math.max(...body.map((p) => p[1])), top = lip[1] + 0.02 * k
  const wet = below(body, lerp(bottom, top, full))
  if (wet.length > 2) {
    path(ctx, wet); ctx.fillStyle = css(colour.shade); ctx.fill()
    ctx.save(); path(ctx, wet); ctx.clip()
    path(ctx, wet.map((p) => [p[0] - 0.13 * k, p[1] - 0.05 * k])); ctx.fillStyle = css(colour.base); ctx.fill()
    ctx.restore()
  }
  path(ctx, body); ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(240,250,246,0.85)'; ctx.lineWidth = 0.045 * k; ctx.stroke()
  for (const y of [0.5, 0.8, 1.1]) { path(ctx, [L(0.95, y), L(1.18, y)], false); ctx.strokeStyle = 'rgba(200,60,50,0.75)'; ctx.lineWidth = 0.03 * k; ctx.stroke() }
  path(ctx, [L(0.34, 0.3), L(0.38, 1.3)], false); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.06 * k; ctx.lineCap = 'round'; ctx.stroke()
  hand.over(ctx, { thumb: false })
}
/** What runs from the lip to where it lands (both on the screen); on, 0–1, is how wide it runs, head and tail where it has got to. */
export function stream(ctx, lip, to, colour, t, { head = 1, tail = 0, wide = 0.11 } = {}) {
  if (head <= tail) return
  const k = lip[3], pts = range(tail, head, 18).map((s) => [lerp(lip[0], to[0], 1 - (1 - s) ** 2.2) , lerp(lip[1], to[1], s * s * 0.75 + s * 0.25), s])
  const edge = (side, w) => pts.map(([x, y, s]) => [x + side * w * k * (1.15 - 0.4 * s) * (1 + 0.13 * Math.sin(s * 9 - t * 16 + side)), y])
  const ribbon = (w, col, dx) => { path(ctx, [...edge(-1, w), ...edge(1, w).reverse()].map(([x, y]) => [x + dx * k, y])); ctx.fillStyle = col; ctx.fill() }
  ribbon(wide, css(colour.shade), 0); ribbon(wide * 0.7, css(colour.base), -0.03); ribbon(wide * 0.18, css(colour.light), -0.05)
}

/** A small bowl held from below on the right, tipped `a` radians to the left; the lip is where things leave it. */
export function bowl(ctx, lip, a, inside) {
  const k = lip[3], L = turn(lip, -a, k)
  const hold = L(1.55, 0.42), w = [hold[0] + 0.55 * k, hold[1] + 0.35 * k, 0, k], arm = at(1.28, 1.2)
  const part = (t) => [lerp(w[0], arm[0], t), lerp(w[1], arm[1], t), 0, k]
  sleeve(ctx, part(0.3), arm, 0.45, 0.6)
  flesh(ctx, [part(0.36), w], [0.33, 0.3])
  for (const [x, y] of [[1.0, 0.9], [1.2, 0.78], [1.36, 0.62]]) flesh(ctx, [L(x - 0.35, y + 0.06), L(x, y), w], [0.12, 0.15, 0.27])
  const cup = range(0, Math.PI, 20).map((v) => L(0.8 + 0.8 * Math.cos(v), 0.72 * Math.sin(v) ** 0.8))
  path(ctx, cup); ctx.fillStyle = '#c9bd9f'; ctx.fill()
  ctx.save(); path(ctx, cup); ctx.clip()
  path(ctx, cup.map((p) => [p[0] - 0.1 * k, p[1] - 0.12 * k])); ctx.fillStyle = '#f6efdc'; ctx.fill()
  path(ctx, range(0, Math.PI, 20).map((v) => L(0.8 + 0.8 * Math.cos(v), 0.2 + 0.72 * Math.sin(v) ** 0.8)), false); ctx.strokeStyle = COL.counter; ctx.lineWidth = 0.05 * k; ctx.stroke()
  ctx.restore()
  const rim = (rx, ry) => range(0, Math.PI * 2, 40).map((v) => L(0.8 + rx * Math.cos(v), ry * Math.sin(v)))
  path(ctx, rim(0.8, 0.25)); ctx.fillStyle = '#e4dabf'; ctx.fill()
  ctx.save(); path(ctx, rim(0.74, 0.21)); ctx.clip(); ctx.fillStyle = '#b8ac8c'; ctx.fillRect(0, 0, W, H); inside?.(L, k); ctx.restore()
  path(ctx, rim(0.77, 0.23)); ctx.strokeStyle = '#fbf6e9'; ctx.lineWidth = 0.05 * k; ctx.stroke()
  flesh(ctx, [L(1.28, 0.08), L(1.5, 0.12), w], [0.12, 0.15, 0.27])
  limb(ctx, [part(0.36), w], [0.28, 0.26], COL.skin, 0, -0.02 * k, -0.03 * k)
}

/** A tablespoon or a ladle, its bowl at `head` on the screen; what it carries is drawn by `load`. */
export function spoon(ctx, head, hand, load, { r = 0.34, arm = at(1.25, 1.35) } = {}) {
  const k = head[3], g = [hand[0], hand[1], 0, k], hold = fist(g, head, arm, { mirror: -1 }), ang = Math.atan2(head[1] - g[1], head[0] - g[0])
  hold.under(ctx)
  const back = [g[0] - Math.cos(ang) * 0.75 * k, g[1] - Math.sin(ang) * 0.75 * k, 0, k]
  limb(ctx, [head, back], [0.05, 0.075], COL.steelDark, 1.2 * px()); limb(ctx, [head, back], [0.045, 0.06], COL.steel, 0, -0.01 * k, -0.015 * k)
  const oval = (s, dy = 0) => { ctx.beginPath(); ctx.ellipse(head[0], head[1] + dy * k, r * 1.3 * s * k, r * 0.8 * s * k, ang, 0, 7) }
  oval(1, 0.05); ctx.fillStyle = COL.steelDark; ctx.fill()
  oval(1); ctx.fillStyle = COL.steelLight; ctx.fill()
  oval(0.86); ctx.fillStyle = '#a9b6ba'; ctx.fill()
  load?.(k)
  hold.over(ctx)
}

/** The pepper mill, upside down over the food, turning. */
export function mill(ctx, tip, t) {
  const k = tip[3], a = -0.42 + 0.05 * Math.sin(t * 9), L = turn(tip, a, k)
  const hand = fist(L(0, -1.0), L(0, 0.2), at(1.3, 0.95), { wrist: [-0.55, -0.95], k: k * 1.02, mirror: 1 })
  hand.under(ctx)
  const half = [[0.2, 0], [0.24, -0.1], [0.24, -0.34], [0.17, -0.5], [0.15, -1.0], [0.2, -1.5], [0.27, -1.62], [0.27, -1.82], [0.14, -1.95]]
  const shape = (s) => [...half.map(([x, y]) => L(x * s, y)), ...[...half].reverse().map(([x, y]) => L(-x * s, y))]
  path(ctx, shape(1)); ctx.fillStyle = '#5d3a22'; ctx.fill()
  path(ctx, shape(0.72).map((p) => [p[0] - 0.05 * k, p[1]])); ctx.fillStyle = '#7d5232'; ctx.fill()
  path(ctx, [L(-0.12, -0.12), L(-0.1, -0.9)], false); ctx.strokeStyle = '#a5754c'; ctx.lineWidth = 0.05 * k; ctx.lineCap = 'round'; ctx.stroke()
  path(ctx, [L(-0.21, 0), L(0.21, 0), L(0.21, -0.07), L(-0.21, -0.07)]); ctx.fillStyle = COL.steel; ctx.fill()
  hand.over(ctx, { thumb: false })
}

// --- the stove ----------------------------------------------------------------
export function hob(ctx, heat = 0, r = 2.3) {
  ctx.fillStyle = COL.counter; ground(ctx)
  const g = ctx.createRadialGradient(W * 0.45, H * 0.4, W * 0.2, W * 0.5, H * 0.5, H * 0.72)
  g.addColorStop(0, 'rgba(70,122,96,0.5)'); g.addColorStop(1, 'rgba(16,36,28,0.55)')
  ctx.fillStyle = g; ground(ctx)
  const slab = (z, m = 0) => {
    const pts = [], X = 3.05 - m, Y0 = -3.2 + m, Y1 = 2.75 - m, c = 0.25
    for (const [cx, cy, a0] of [[X - c, Y0 + c, -90], [X - c, Y1 - c, 0], [c - X, Y1 - c, 90], [c - X, Y0 + c, 180]]) for (let i = 0; i <= 6; i++) { const a = ((a0 + i * 15) * Math.PI) / 180; pts.push([cx + c * Math.cos(a), cy + c * Math.sin(a), z]) }
    return pts
  }
  poly(ctx, slab(-0.12), 'rgba(6,18,13,0.5)')
  poly(ctx, slab(0), '#8f9c9a'); poly(ctx, slab(0, 0.05), '#16211f')
  const ring = (rr) => range(0, Math.PI * 2, 60).map((a) => P([rr * Math.cos(a), rr * Math.sin(a), 0]))
  path(ctx, ring(r)); ctx.fillStyle = css(mixRgb(rgb('#1c2a28'), rgb('#d5532a'), heat * 0.75)); ctx.fill()
  path(ctx, ring(r)); ctx.strokeStyle = css(mixRgb(rgb('#5d6d6a'), rgb('#ff9a5c'), heat)); ctx.lineWidth = 0.035 * P([0, 0, 0])[3]; ctx.stroke()
}
/** Steam: ribbons that rise, bend and thin out. It goes round in `loop` seconds. */
export function steam(ctx, t, [x, y], wide, amount, loop = 3) {
  const rnd = random(5), k = 0.145 * W
  for (let i = 0; i < 9; i++) {
    const x0 = x + (rnd() - 0.5) * wide * k, y0 = y + (rnd() - 0.5) * 0.9 * k, life = (t / loop + rnd()) % 1, p = rnd() * 7, h = (1.7 + rnd()) * k, w = (0.1 + rnd() * 0.09) * k
    const at = (s) => [x0 + Math.sin(s * 3.4 + p + life * 2.5) * 0.24 * k * (0.3 + s), y0 - (life * 1.5 + s) * h]
    const pts = range(0, 1, 16).map((s) => [...at(s), w * Math.sin(s * Math.PI)])
    path(ctx, [...pts.map(([a, b, r]) => [a - r, b]), ...pts.reverse().map(([a, b, r]) => [a + r, b])])
    ctx.fillStyle = `rgba(255,250,240,${amount * 0.2 * Math.sin(life * Math.PI)})`; ctx.fill()
  }
}
/** An irregular round shape on a surface: a pool of sauce, a lump. */
export const wobble = (seed, n = 40, rough = 0.06) => {
  const rnd = random(seed), w = Array.from({ length: 4 }, (_, i) => [rnd() * 7, (rough * (0.6 + rnd())) / (1 + i * 0.35), i + 2])
  return range(0, Math.PI * 2, n).slice(0, -1).map((a) => [a, 1 + w.reduce((s, [p, r, f]) => s + r * Math.sin(a * f + p), 0)])
}
export { clamp, smooth }

/** A short tube of pasta: c is its middle, d its direction (world); ridged, hollow at the end that faces you. */
export function tube(ctx, c, d, len, r, col) {
  const e = [-1, 1].map((m) => P(c.map((v, i) => v + d[i] * len * m * 0.5))), near = e[0][2] < e[1][2] ? 0 : 1, a = e[near], b = e[1 - near], k = a[3]
  const n = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, ux = (a[0] - b[0]) / n, uy = (a[1] - b[1]) / n, w = r * k
  const side = Math.min(1, n / (len * k)), open = Math.sqrt(Math.max(0.08, 1 - side * side)) * w, ang = Math.atan2(uy, ux)
  const body = (m, dx = 0, dy = 0) => {
    ctx.beginPath(); ctx.ellipse(a[0] + dx, a[1] + dy, open, w * m, ang, -Math.PI / 2, Math.PI / 2); ctx.ellipse(b[0] + dx, b[1] + dy, open, w * m, ang, Math.PI / 2, Math.PI * 1.5); ctx.closePath()
  }
  const up = -uy * 0 + (ux < 0 ? 1 : -1)
  body(1); ctx.fillStyle = css(col.shade); ctx.fill()
  ctx.save(); body(1); ctx.clip(); body(1, uy * up * -0.22 * w, ux * up * 0.22 * w); ctx.fillStyle = css(col.base); ctx.fill()
  for (const q of [-0.5, -0.12, 0.26]) { path(ctx, [[a[0] - uy * w * q * -up, a[1] + ux * w * q * -up], [b[0] - uy * w * q * -up, b[1] + ux * w * q * -up]], false); ctx.strokeStyle = css(q < -0.3 ? col.light : col.shade); ctx.globalAlpha = q < -0.3 ? 0.95 : 0.4; ctx.lineWidth = w * (q < -0.3 ? 0.26 : 0.1); ctx.stroke(); ctx.globalAlpha = 1 }
  ctx.restore()
  ctx.beginPath(); ctx.ellipse(a[0], a[1], open, w, ang, 0, 7); ctx.fillStyle = css(col.light); ctx.fill()
  ctx.beginPath(); ctx.ellipse(a[0], a[1], open * 0.68, w * 0.68, ang, 0, 7); ctx.fillStyle = css(mixRgb(col.shade, [70, 40, 10], 0.35)); ctx.fill()
}
/** Long pasta or a noodle: a thin thread that bends; c is its middle, d its direction (world). */
export function strand(ctx, c, d, len, r, col, seed = 0) {
  const n = Math.hypot(d[0], d[1]) || 1, ux = d[0] / n, uy = d[1] / n, a = 0.1 + 0.05 * (Math.abs(Math.floor(seed)) % 4)
  const pts = range(-1, 1, 9).map((s) => { const b = a * Math.sin(s * 3.1 + seed); return P([c[0] + ux * len * s - uy * b, c[1] + uy * len * s + ux * b, c[2]]) }), k = pts[4][3]
  ctx.lineCap = ctx.lineJoin = 'round'; path(ctx, pts, false); ctx.strokeStyle = css(col.shade); ctx.lineWidth = r * 2 * k + 1.2 * px(); ctx.stroke()
  ctx.strokeStyle = css(col.base); ctx.lineWidth = r * 1.55 * k; ctx.stroke(); path(ctx, pts.map(([x, y]) => [x - 0.15 * r * k, y - 0.4 * r * k]), false); ctx.strokeStyle = css(col.light); ctx.lineWidth = r * 0.55 * k; ctx.stroke()
}
/** A round path through the points instead of straight between them. */
export function soft(ctx, pts) {
  ctx.beginPath()
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; i ? ctx.quadraticCurveTo(p[0], p[1], ...m) : (() => { const l = pts.at(-1); ctx.moveTo((p[0] + l[0]) / 2, (p[1] + l[1]) / 2); ctx.quadraticCurveTo(p[0], p[1], ...m) })() })
  ctx.closePath()
}
