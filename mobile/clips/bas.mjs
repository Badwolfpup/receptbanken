/** What every scene shares: colours, a camera, hands, tools, the stove. */
export const COL = {
  counter: '#24493a', counterDark: '#1b392d',
  board: '#dba761', boardDark: '#c48e49', boardEdge: '#a8743a', boardLight: '#e6b978',
  skin: '#eeb08a', skinShade: '#d98f6a', skinLine: '#b56a4a', skinLight: '#f8c8a6',
  sleeve: '#f3e9d2', sleeveShade: '#d9cbac',
  steel: '#c9d3d6', steelLight: '#f3f7f7', steelDark: '#8d9b9f', handle: '#3a2a24', handleLight: '#5d463c',
}

// --- small helpers ------------------------------------------------------------
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t) }
export const span = (t, a, b) => clamp((t - a) / (b - a))
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export const mixRgb = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], clamp(t))))
export const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`
export const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let r = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296
}

// --- camera -------------------------------------------------------------------
export let W = 720, H = 1280, FWD, RIGHT, UP
let target = [0, 0, 0], dist = 13, zoom = 0.26, middle = 0.5
/** Where the viewer stands: turned az and raised el degrees; zoom is the share of the width one unit takes. */
export function camera({ az = 0, el = 48, zoom: z = 0.2, target: to = [0, 0, 0], middle: m = 0.5 }) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180
  FWD = [-Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)]
  RIGHT = [Math.cos(a), Math.sin(a), 0]
  UP = [-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), Math.cos(e)]
  target = to; zoom = z; middle = m
}
export function size(w, h) { W = w; H = h }
/** [screen x, screen y, depth, pixels per unit] */
export function P(p) {
  const d = [p[0] - target[0], p[1] - target[1], p[2] - target[2]]
  const z = dot(d, FWD) + dist, s = (W * zoom * dist) / z
  return [W / 2 + dot(d, RIGHT) * s, H * middle - dot(d, UP) * s, z, s]
}
/** Fill the whole picture, wide enough for any crop of it. */
export const ground = (ctx) => ctx.fillRect(-W, -W, 3 * W, 3 * H)
export const px = () => W / 720
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export function path(ctx, pts, close = true) {
  ctx.beginPath()
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
  if (close) ctx.closePath()
}
export function poly(ctx, world, fill, seam = 0) {
  path(ctx, world.map(P))
  ctx.fillStyle = fill
  ctx.fill()
  if (seam) { ctx.strokeStyle = fill; ctx.lineWidth = seam; ctx.stroke() }
}
/** Seen from the front: the projected corners run counter-clockwise on screen. */
export const area = (q) => q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1] }, 0)

export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n))
const scaleOf = (p) => (p.length === 4 ? p[3] : P(p)[3])
/** A rounded limb through points in space; r in world units, one per point. */
export function limb(ctx, pts, r, fill, grow = 0, dx = 0, dy = 0) {
  // Points with four numbers are already on the screen: x, y, -, pixels per unit.
  const q = pts.map((p) => (p.length === 4 ? p : P(p)))
  ctx.fillStyle = fill
  if (q.length === 2) { // straight: two round ends and the lines that touch both
    let [a, b] = q, ra = Math.max(0.5, r[0] * a[3] + grow), rb = Math.max(0.5, r[1] * b[3] + grow)
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (rb > ra) { [a, b] = [b, a]; [ra, rb] = [rb, ra] }
    ctx.beginPath()
    if (d <= ra - rb) ctx.arc(a[0] + dx, a[1] + dy, ra, 0, Math.PI * 2)
    else {
      const way = Math.atan2(b[1] - a[1], b[0] - a[0]), open = Math.acos((ra - rb) / d)
      ctx.arc(a[0] + dx, a[1] + dy, ra, way + open, way - open + Math.PI * 2)
      ctx.arc(b[0] + dx, b[1] + dy, rb, way - open, way + open)
      ctx.closePath()
    }
    ctx.fill()
    return
  }
  const curve = []
  const n = q.length
  for (let i = 0; i < n - 1; i++) {
    const p0 = q[Math.max(0, i - 1)], p1 = q[i], p2 = q[i + 1], p3 = q[Math.min(n - 1, i + 2)]
    const steps = 16
    for (let k = 0; k < steps; k++) {
      const t = k / steps, f = (j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3)
      curve.push([f(0), f(1), lerp(r[i] * p1[3], r[i + 1] * p2[3], t)])
    }
  }
  curve.push([q[n - 1][0], q[n - 1][1], r[n - 1] * q[n - 1][3]])
  ctx.beginPath()
  for (let i = 0; i < curve.length; i++) {
    const [x, y, rr] = curve[i], R = Math.max(0.5, rr + grow)
    ctx.moveTo(x + dx + R, y + dy); ctx.arc(x + dx, y + dy, R, 0, Math.PI * 2)
    if (i) {
      const [x0, y0, r0] = curve[i - 1], R0 = Math.max(0.5, r0 + grow), d = Math.hypot(x - x0, y - y0) || 1, nx = -(y - y0) / d, ny = (x - x0) / d
      ctx.moveTo(x0 + dx + nx * R0, y0 + dy + ny * R0); ctx.lineTo(x0 + dx - nx * R0, y0 + dy - ny * R0)
      ctx.lineTo(x + dx - nx * R, y + dy - ny * R); ctx.lineTo(x + dx + nx * R, y + dy + ny * R); ctx.closePath()
    }
  }
  ctx.fill('nonzero')
}
/** Line, shade and lit side of a finger or an arm. */
export function flesh(ctx, pts, r, { line = true, base = COL.skin, shade = COL.skinShade, light = null } = {}) {
  if (line) limb(ctx, pts, r, COL.skinLine, 1.6 * px())
  limb(ctx, pts, r, shade)
  const k = scaleOf(pts[0])
  limb(ctx, pts, r.map((v) => v * 0.86), base, 0, -0.022 * k, -0.026 * k)
  if (light) limb(ctx, pts, r.map((v) => v * 0.3), light, 0, -0.055 * k, -0.07 * k)
}
export function sleeve(ctx, a, b, ra, rb) {
  limb(ctx, [a, b], [ra, rb], '#b7a983', 1.6 * px())
  limb(ctx, [a, b], [ra, rb], COL.sleeveShade)
  const k = scaleOf(a)
  limb(ctx, [a, b], [ra * 0.88, rb * 0.88], COL.sleeve, 0, -0.03 * k, -0.05 * k)
}
