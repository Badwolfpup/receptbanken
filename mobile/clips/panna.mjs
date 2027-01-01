/**
 * Everything that happens in a frying pan, one machine for all of it: pieces lie in the pan and are
 * pushed by the spatula, things are added, a sauce rises, colours turn. The scenes at the end only say
 * what is in the pan, what comes in and when.
 */
import { P, W, camera, clamp, css, lerp, limb, mixRgb, path, px, random, range, size, smooth, span } from './bas.mjs'
import { at, bowl, hob, jug, mill, spatula, soft, spoon, steam, strand, stream, tube, wobble } from './redskap.mjs'
import { UTSEENDE } from './utseende.mjs'

export const R = 1.86, FPS = 30
/** The square of the picture the app shows: left, top and side, in widths. */
const RUTA = [-0.083, 0.31, 1.167]
export const PAN_CAMERA = { az: 0, el: 50, zoom: 0.192, target: [0, 0, 0], middle: 0.615 }

export const mix3 = (a, b, t) => ({ base: mixRgb(a.base, b.base, t), light: mixRgb(a.light, b.light, t), shade: mixRgb(a.shade, b.shade, t) })
/** Corners given as x, y become the angle and distance the pieces are drawn from. */
const corners = (pts) => pts.map(([x, y]) => [Math.atan2(y, x), Math.hypot(x, y)])
const varied = (n, seed, make) => Array.from({ length: n }, (_, i) => { const r = random(seed + i); return corners(make(() => 0.85 + r() * 0.3)) })
const SHAPES = {
  bit: Array.from({ length: 8 }, (_, i) => wobble(i + 60, 9, 0.17)),
  strimla: varied(5, 90, (r) => [[-1.45 * r(), -0.42 * r()], [1.45 * r(), -0.46 * r()], [1.5 * r(), 0.4 * r()], [-1.4 * r(), 0.44 * r()]]),
  riven: varied(6, 70, (r) => [[-1.7 * r(), -0.1], [-0.6, -0.34 * r()], [0.7, -0.3 * r()], [1.7 * r(), 0.12 * r()], [0.6, 0.12], [-0.6, 0.1]]),
  svamp: varied(4, 80, (r) => [[-0.24, 1], [-0.27, 0.25], [-0.95 * r(), 0.3], [-1.02, -0.05], [-0.72 * r(), -0.62], [0, -0.86 * r()], [0.72 * r(), -0.62], [1.02, -0.05], [0.95 * r(), 0.3], [0.27, 0.25], [0.24, 1]]),
  blad: varied(6, 110, (r) => [[-1.25 * r(), 0], [-0.7, -0.5 * r()], [0, -0.42 * r()], [0.6, -0.55 * r()], [1.2 * r(), -0.05], [0.65, 0.5 * r()], [0.05, 0.4], [-0.65, 0.52 * r()]]),
  lang: [corners([[-1, -0.4], [1, -0.4], [1, 0.4], [-1, 0.4]])],
  ror: [corners([[-1, -0.4], [1, -0.4], [1, 0.4], [-1, 0.4]])],
  smula: Array.from({ length: 12 }, (_, i) => wobble(i + 1, 10, 0.24)),
  tarning: Array.from({ length: 5 }, (_, i) => { const r = random(i + 40); return [0.7, 2.35, 3.85, 5.5].map((a) => [a + (r() - 0.5) * 0.35, 1 + (r() - 0.5) * 0.25]) }),
}

// --- where every piece is, worked out once per scene ----------------------------
function simulate({ inne, till, sked, langd, efter }) {
  const rnd = random(21), rf = random(22), parts = [], before = efter?.slut?.()
  const add = (id, fall) => {
    const u = UTSEENDE[id], n = u.antal ?? 0
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, spread = fall?.hog ?? 1, q = Math.sqrt(rnd()) * (R - 0.16) * spread
      const p = { id, x: q * Math.cos(a) + (fall?.x ?? 0), y: q * Math.sin(a) + (fall?.y ?? 0), z: 0, h: rnd(), r: lerp(...u.storlek, rnd()), form: Math.floor(rnd() * 50), rot: rnd() * 7, fart: rnd(), born: fall ? fall.fran + fall.tid * Math.min(1, (i + rf() * 6) / n) : -1 }
      parts.push(p)
    }
  }
  inne.forEach((id) => add(id, null))
  for (const x of till) if (UTSEENDE[x.id].antal) add(x.id, x.fall)
  const cell = 0.36, frames = [], N = Math.round(langd * FPS)
  const settle = (live, spoonAt, move) => {
    if (spoonAt) for (const p of live) {
      const dx = p.x - spoonAt[0], dy = p.y - spoonAt[1], d = Math.hypot(dx, dy) || 0.01, reach = 0.48
      if (d < reach) { const f = (reach - d) * 0.75; p.x += (dx / d) * f + move[0] * 0.45; p.y += (dy / d) * f + move[1] * 0.45; p.rot += (move[0] - move[1]) * 1.2; p.h = (p.h + 0.05) % 1 }
    }
    const grid = new Map()
    for (const p of live) { const key = Math.round(p.x / cell) * 99 + Math.round(p.y / cell); (grid.get(key) ?? grid.set(key, []).get(key)).push(p) }
    // Large pieces fall back towards the middle, small ones lie where the spatula left them.
    for (const p of live) if (p.r > 0.15) { p.x *= 0.9975; p.y *= 0.9975 }
    for (const p of live) {
      const gx = Math.round(p.x / cell), gy = Math.round(p.y / cell); let near = 0
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get((gx + i) * 99 + gy + j) ?? []) {
        if (o === p) continue
        const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 0.01, min = (p.r + o.r) * 0.66
        if (d < 0.3) near++
        if (d < min) { const f = ((min - d) / d) * 0.17; p.x += dx * f; p.y += dy * f }
      }
      const q = Math.hypot(p.x, p.y), max = R - p.r * 0.7
      if (q > max) { p.x *= max / q; p.y *= max / q }
      p.z += (p.r * 0.4 + p.h * Math.min(0.42, near * 0.026) - p.z) * 0.3
    }
  }
  const start = parts.filter((p) => p.born < 0)
  // Straight after another scene, everything lies where that one left it.
  if (before) start.forEach((p, i) => { [p.x, p.y, p.z, p.rot] = before.frames.at(-1).subarray(i * 4, i * 4 + 4); p.h = before.parts[i].h })
  else for (let i = 0; i < 26; i++) settle(start, null)
  let last = null
  for (let f = 0; f <= N; f++) {
    const t = f / FPS, s = sked?.(t), live = parts.filter((p) => p.born + 0.42 <= t)
    const pushing = s && s[2] < 0.3
    settle(live, pushing ? s : null, last && s ? [s[0] - last[0], s[1] - last[1]] : [0, 0])
    last = s
    frames.push(Float32Array.from(parts.flatMap((p) => [p.x, p.y, p.z, p.rot])))
  }
  return { parts, frames }
}

// --- drawing ------------------------------------------------------------------
const circle = (r, z, n = 64) => range(0, Math.PI * 2, n).slice(0, -1).map((a) => P([r * Math.cos(a), r * Math.sin(a), z]))
export function panBack(ctx) {
  const k = P([0, 0, 0])[3]
  // The shadow on the hob, the handle, the side.
  path(ctx, circle(2.12, 0).map(([x, y]) => [x + 0.16 * k, y + 0.12 * k])); ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fill()
  const hs = [P([-1.45, -1.45, 0.52]), P([-2.3, -2.55, 0.72]), P([-3.6, -4.1, 0.86])]
  limb(ctx, hs, [0.17, 0.2, 0.25], '#0c1110', 1.5 * px()); limb(ctx, hs, [0.17, 0.2, 0.25], '#232b2a'); limb(ctx, hs, [0.05, 0.07, 0.09], '#46524f', 0, -0.05 * k, -0.07 * k)
  for (let i = 0; i <= 8; i++) { path(ctx, circle(lerp(1.96, 2.2, i / 8), lerp(0, 0.55, i / 8))); ctx.fillStyle = css(mixRgb([14, 18, 18], [44, 53, 51], i / 8)); ctx.fill() }
  path(ctx, circle(2.2, 0.55)); ctx.fillStyle = '#5b6866'; ctx.fill()
  path(ctx, circle(2.13, 0.55)); ctx.fillStyle = '#1b2221'; ctx.fill()
}
export const inPan = (ctx) => { path(ctx, circle(2.13, 0.55)); ctx.clip() }
export function panFloor(ctx) {
  for (let i = 0; i <= 8; i++) { path(ctx, circle(lerp(2.13, 1.95, i / 8), lerp(0.55, 0.02, i / 8))); ctx.fillStyle = css(mixRgb([50, 60, 58], [27, 33, 32], i / 8)); ctx.fill() }
  const c = P([-0.5, 0.6, 0]), g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 2.2 * c[3])
  g.addColorStop(0, 'rgba(120,136,130,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)')
  path(ctx, circle(1.95, 0.02)); ctx.fillStyle = g; ctx.fill()
}
export const shapeOf = (form, n) => SHAPES[form][n % SHAPES[form].length]
export function blobs(ctx, list) {
  for (const { x, y, k, r, shape, rot, col, rita } of list) {
    if (rita) { rita(); continue }
    const c = Math.cos(rot), s = Math.sin(rot)
    const pts = (m, dx, dy) => shape.map(([a, q]) => { const u = Math.cos(a) * q * r * m, v = Math.sin(a) * q * r * m; return [x + (u * c - v * s + dx * r) * k, y + ((u * s + v * c) * 0.86 + dy * r) * k] })
    const draw = shape.length > 5 ? soft : path // dice keep their corners
    draw(ctx, pts(1.04, 0, 0.1)); ctx.fillStyle = css(col.shade); ctx.fill()
    draw(ctx, pts(0.86, -0.06, -0.12)); ctx.fillStyle = css(col.base); ctx.fill()
    draw(ctx, pts(shape.length > 5 ? 0.36 : 0.44, -0.26, -0.38)); ctx.fillStyle = css(col.light); ctx.fill()
  }
}
/** The colour of a piece: how far it has fried, and the sauce on it. */
export function colour(p, u, stekt, sas) {
  const s = clamp(stekt * 1.35 - p.fart * 0.35)
  let col = u.stekt ? (u.mellan ? (s < 0.45 ? mix3(u, u.mellan, s / 0.45) : mix3(u.mellan, u.stekt, (s - 0.45) / 0.55)) : mix3(u, u.stekt, s)) : u
  if (sas?.on) col = mix3(col, sas.kladd ?? sas.colour, sas.on * (0.42 + 0.2 * p.fart))
  return col
}
function sauce(ctx, s, t) {
  // s: { colour, r (0–1 of the pan), z, x, y }
  const edge = wobble(9, 60, 0.035 * (2 - s.r)), rr = s.r * 1.99, full = smooth((s.r - 0.8) / 0.2)
  const ring = (m, dz = 0) => edge.map(([a, q]) => P([s.x * (1 - full) + Math.cos(a) * rr * m * lerp(q, 1, full), s.y * (1 - full) + Math.sin(a) * rr * m * lerp(q, 1, full), s.z + dz]))
  path(ctx, ring(1)); ctx.fillStyle = css(s.colour.shade); ctx.fill()
  path(ctx, ring(0.965, 0.03)); ctx.fillStyle = css(s.colour.base); ctx.fill()
  const rnd = random(31)
  ctx.lineCap = 'round'
  for (let i = 0; i < 16; i++) { // light on the surface
    const a = rnd() * 7, q = Math.sqrt(rnd()) * rr * 0.88, w = 0.16 + rnd() * 0.3, d = t * 0.12
    const pts = range(-w, w, 8).map((v) => P([s.x * (1 - full) + q * Math.cos(a + d + v / (q + 0.3)), s.y * (1 - full) + q * Math.sin(a + d + v / (q + 0.3)), s.z + 0.03]))
    path(ctx, pts, false); ctx.strokeStyle = css(s.colour.light); ctx.globalAlpha = 0.55; ctx.lineWidth = (0.025 + rnd() * 0.035) * pts[0][3]; ctx.stroke()
  }
  ctx.globalAlpha = 1
}
function bubbles(ctx, s, t, amount) {
  const rnd = random(77)
  for (let i = 0; i < 46 * amount; i++) {
    const a = rnd() * 7, q = Math.sqrt(rnd()) * 1.75, r = 0.05 + rnd() * 0.1, period = 0.7 + rnd() * 0.9, life = ((t + rnd() * 3) / period) % 1, p = P([q * Math.cos(a), q * Math.sin(a), s.z + 0.05]), k = p[3]
    if (life < 0.7) {
      const g = r * Math.sqrt(life / 0.7) * k
      ctx.beginPath(); ctx.ellipse(p[0], p[1], g, g * 0.82, 0, 0, 7); ctx.fillStyle = css(s.colour.shade); ctx.fill()
      ctx.beginPath(); ctx.ellipse(p[0] - g * 0.06, p[1] - g * 0.14, g * 0.84, g * 0.66, 0, 0, 7); ctx.fillStyle = css(mixRgb(s.colour.base, s.colour.light, 0.35)); ctx.fill()
      ctx.beginPath(); ctx.ellipse(p[0] - g * 0.32, p[1] - g * 0.36, g * 0.26, g * 0.15, -0.5, 0, 7); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill()
    } else {
      const o = (life - 0.7) / 0.3, g = r * (1 + o * 0.7) * k
      ctx.beginPath(); ctx.ellipse(p[0], p[1], g, g * 0.78, 0, 0, 7); ctx.strokeStyle = css(s.colour.shade); ctx.globalAlpha = 1 - o; ctx.lineWidth = 0.03 * k; ctx.stroke(); ctx.globalAlpha = 1
    }
  }
}

/**
 * A scene in the pan. inne: what lies there already; till: what comes in, [{ id, med: 'skal'|'sked'|'kanna', … }];
 * sked(t): the spatula [x, y, lift] or null; stekt(t): { id: 0–1 }; sas(t): the sauce or null.
 */
export function panScene(def) {
  let sim
  const full = { inne: [], till: [], varme: 0.8, anga: 0.6, ...def }
  return {
    langd: full.langd, ruta: RUTA,
    slut: () => (sim ??= simulate(full)),
    draw(ctx, t, w, h) {
      size(w, h); camera(PAN_CAMERA)
      sim ??= simulate(full)
      const f = clamp(t * FPS, 0, sim.frames.length - 1.001), i = Math.floor(f), a = sim.frames[i], b = sim.frames[i + 1] ?? a, m = f - i
      const stekt = full.stekt?.(t) ?? {}, s = full.sas?.(t) ?? null, spade = full.sked?.(t)
      ctx.save(); ctx.lineJoin = 'round'
      hob(ctx, full.varme)
      panBack(ctx)
      ctx.save(); inPan(ctx); panFloor(ctx)
      const low = [], high = [], shade = [], falling = []
      sim.parts.forEach((p, n) => {
        const u = UTSEENDE[p.id], shape = SHAPES[u.form][p.form % SHAPES[u.form].length]
        // What has just come in takes the sauce's colour little by little.
        const wet = s?.on === undefined ? null : p.born < 0 ? s : { ...s, on: s.on * smooth((t - p.born - 0.5) / 2.2) }
        const col = colour(p, u, stekt[p.id] ?? 0, wet), j = n * 4
        if (t < p.born) return
        let x = lerp(a[j], b[j], m), y = lerp(a[j + 1], b[j + 1], m), z = lerp(a[j + 2], b[j + 2], m), rot = lerp(a[j + 3], b[j + 3], m) + p.rot * 0
        const k = clamp((t - p.born) / 0.42)
        const q = P([x, y, z])
        const ror = (u.form === 'ror' && ((c, d) => () => tube(ctx, c, d, p.r * 1.9, p.r * 0.7, col))) || (u.form === 'lang' && ((c, d) => () => strand(ctx, c, d, 0.62, 0.05, col, p.form)))
        if (k < 1) {
          const from = full.lapp(t), sx = lerp(from[0] + (p.h - 0.5) * 0.4 * q[3], q[0], k), sy = lerp(from[1], q[1], k * k)
          // Back from the screen to a place in the air, at the depth where it lands.
          const dy = (q[1] - sy) / q[3], rita = ror && ror([x + (sx - q[0]) / q[3], y + dy * 0.766, z + dy * 0.643], [Math.cos(rot + k * 5), Math.sin(rot + k * 5) * 0.6, 0.5])
          falling.push({ x: sx, y: sy, k: q[3], r: p.r, shape, rot: rot + k * 5, col, d: y, rita }); return
        }
        shade.push([q[0], q[1], p.r * q[3], z])
        // A large piece sticks up through the sauce though it stands on the bottom.
        const top = z + Math.max(0, p.r - 0.11) * 1.6 * p.fart
        ;(s && s.r > 0.02 && top < s.z && Math.hypot(x - s.x * (1 - smooth((s.r - 0.8) / 0.2)), y - s.y * (1 - smooth((s.r - 0.8) / 0.2))) < s.r * 1.99 ? low : high).push({ x: q[0], y: q[1], k: q[3], r: p.r, shape, rot, col, d: y - z * 0.6, rita: ror && ror([x, y, z + 0.06], [Math.cos(rot), Math.sin(rot), (p.fart - 0.5) * 0.5]) })
      })
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath()
      for (const [x, y, r] of shade) { ctx.moveTo(x + r * 1.35, y + r * 0.35); ctx.ellipse(x + r * 0.2, y + r * 0.35, r * 1.15, r * 0.9, 0, 0, 7) }
      ctx.fill()
      const order = (l) => l.sort((p, q) => q.d - p.d)
      blobs(ctx, order(low))
      if (s && s.r > 0.02) { sauce(ctx, s, t); if (s.bubblor) bubbles(ctx, s, t, s.bubblor) }
      // The spatula stands among the pieces: those behind it first.
      blobs(ctx, order(high))
      full.over?.(ctx, t)
      ctx.restore()
      if (full.anga) steam(ctx, t, P([0, 0.2, 0.5]), 2.6, full.anga, full.angvarv ?? 3)
      blobs(ctx, order(falling))
      if (spade) spatula(ctx, [spade[0], spade[1], 0.14 + spade[2]])
      full.fram?.(ctx, t)
      // The near rim, over what stands in the pan.
      ctx.restore()
    },
  }
}

// --- movements ----------------------------------------------------------------
/** Round and round, now wide, now narrow; lifted before `fran` and after `till`. */
export const ror = (fran, till, varv = 1.7) => (t) => {
  const a = ((t - fran) / varv) * Math.PI * 2, q = 0.95 + 0.45 * Math.sin(a * 0.37 + 1), inn = smooth(span(t, fran - 0.45, fran)), ut = smooth(span(t, till, till + 0.5)), lift = Math.max(1 - inn, ut)
  if (lift >= 1) return null
  return [lerp(q * Math.cos(a), 3.6, lift), q * 0.86 * Math.sin(a) - lift * 1.2, lift * 1.5]
}
/** Something on its way in, held still, and out again to the right. */
export const inut = (t, a, b, c, d) => 1 - smooth(span(t, a, b)) + smooth(span(t, c, d))

// --- the scenes ---------------------------------------------------------------
export const bryna = (...ids) => panScene({
  langd: 5.2, varme: 1, inne: ids, sked: ror(0.4, 4.6, 1.75), anga: 0.75,
  stekt: (t) => Object.fromEntries(ids.map((id) => [id, smooth(span(t, 0.5, 4.5))])),
  // Fat spitting round the pieces.
  over(ctx, t) {
    const rnd = random(8)
    for (let i = 0; i < 34; i++) {
      const a = rnd() * 7, q = 1.2 + rnd() * 0.62, life = (t * (1.6 + rnd()) + rnd()) % 1, p = P([q * Math.cos(a), q * Math.sin(a), 0.05 + 0.2 * Math.sin(life * Math.PI)])
      ctx.beginPath(); ctx.arc(p[0], p[1], (0.012 + 0.022 * rnd()) * p[3] * Math.sin(life * Math.PI), 0, 7); ctx.fillStyle = 'rgba(255,232,186,0.9)'; ctx.fill()
    }
  },
})

/** Chopped things from a bowl into what is in the pan, then stirred. */
/** klara: how fried what comes in is already, when it has been in the pan before. */
export function laggI(ids, inne, stekt, efter, sas = null, varme = 0.8, klara = {}) {
  const looks = ids.map((id) => UTSEENDE[id]), slide = (t) => inut(t, 0, 0.5, 1.7, 2.15)
  const lapp = (t) => at(0.44 + slide(t) * 0.75, 0.62 - slide(t) * 0.12, 0.175)
  return panScene({
    langd: 5, varme, inne, efter, till: ids.map((id) => ({ id, fall: { fran: 0.6, tid: 0.95, hog: 0.62, x: -0.15, y: 0.25 } })), lapp, sked: ror(2.2, 4.4, 1.5), anga: 0.6,
    stekt: (t) => ({ ...stekt, ...Object.fromEntries(ids.map((id) => [id, klara[id] ?? (sas ? 0 : smooth(span(t, 1.9, 4.6)) * 0.75)])) }),
    ...(sas && { sas: () => ({ colour: sas, r: 1, z: 0.25, x: 0, y: 0, on: 0.95, bubblor: 0.5 }) }),
    fram(ctx, t) {
      if (slide(t) >= 1) return
      const left = 1 - span(t, 0.6, 1.55), tip = 0.18 + 0.95 * smooth(span(t, 0.45, 1.2)) - 0.7 * smooth(span(t, 1.6, 1.9)), rnd = random(4)
      bowl(ctx, lapp(t), tip, (L) => blobs(ctx, Array.from({ length: Math.round(70 * left) }, () => {
        const p = L(0.2 + rnd() * 1.2 * lerp(0.5, 1, left), -0.14 + rnd() * 0.32), u = looks[Math.floor(rnd() * looks.length)], form = SHAPES[u.form]
        return { x: p[0], y: p[1], k: p[3], r: Math.min(0.17, u.storlek[0] * 1.1), shape: form[Math.floor(rnd() * form.length)], rot: rnd() * 7, col: u }
      })))
    },
  })
}

/**
 * A spoonful of something thick or of a spice, dropped in and stirred until everything has its colour;
 * with a sauce there already (fore), the sauce turns to `sas`.
 */
export function rorNer(id, inne, stekt, efter, fore = null, sas = null) {
  const u = UTSEENDE[id], slide = (t) => inut(t, 0, 0.45, 1.3, 1.75), spot = [-0.15, 0.2], pulver = UTSEENDE[id].form === 'pulver'
  const rk = random(15), korn = Array.from({ length: pulver ? 260 : 0 }, () => { const a = rk() * 7, q = Math.sqrt(rk()) * 0.95; return { b: 0.6 + rk() * 0.75, x: spot[0] + q * Math.cos(a), y: spot[1] + q * 0.9 * Math.sin(a), r: 0.014 + rk() * 0.022, n: rk() } })
  const head = (t) => at(0.49 + slide(t) * 0.8, 0.86 - slide(t) * 0.2, 0.19)
  return panScene({
    langd: 4.8, varme: 0.7, inne, efter, sked: ror(1.8, 4.2, 1.4), anga: 0.5, stekt: () => stekt,
    sas: (t) => (fore
      ? { colour: mix3(fore, sas, smooth(span(t, 2, 4.3))), r: 1, z: 0.25, x: 0, y: 0, on: 0.95, bubblor: 0.3 }
      // In a pan with nothing but the fat it is spread out over the bottom.
      : { colour: u, r: inne.length ? 0 : 0.7 * smooth(span(t, 1.9, 4)), z: inne.length ? 0 : 0.03, x: 0, y: 0, on: smooth(span(t, 1.9, 4.2)) * (pulver ? 0.6 : 0.9) }),
    over(ctx, t) {
      const fall = span(t, 0.75, 1.05), gone = smooth(span(t, 1.9, 3.2)), s = ror(1.8, 4.2, 1.4)(t)
      if (pulver) {
        for (const g of korn) if (t > g.b + 0.35) { const p = P([g.x, g.y, 0.36]); ctx.beginPath(); ctx.arc(p[0], p[1], g.r * p[3], 0, 7); ctx.globalAlpha = 1 - gone; ctx.fillStyle = css(g.n < 0.3 ? u.light : g.n < 0.75 ? u.base : u.shade); ctx.fill() }
        ctx.globalAlpha = 1; return
      }
      if (fall < 1 || gone >= 1) return
      // The dollop, dragged out by the spatula.
      const x = spot[0] + (s ? s[0] - spot[0] : 0) * gone * 0.5, y = spot[1] + (s ? s[1] - spot[1] : 0) * gone * 0.5, p = P([x, y, 0.36])
      blobs(ctx, [{ x: p[0], y: p[1], k: p[3], r: 0.5 * (1 - 0.75 * gone) * (1 + 0.16 * Math.sin(span(t, 1.05, 1.3) * Math.PI)), shape: wobble(14, 26, 0.07 + gone * 0.2), rot: 0.4 + gone * 2, col: u }])
    },
    fram(ctx, t) {
      if (slide(t) >= 1) return
      const h = head(t), turn = smooth(span(t, 0.55, 0.8)), fall = span(t, 0.75, 1.05), hand = [h[0] + 0.36 * W, h[1] + (0.06 - 0.02 * turn) * W]
      const blob = (x, y, r) => blobs(ctx, [{ x, y, k: h[3], r, shape: wobble(14, 26, 0.07), rot: 0.4, col: u }])
      const end = P([...spot, 0.36])
      if (pulver) {
        for (const g of korn) { const f = (t - g.b) / 0.35; if (f <= 0 || f >= 1) continue; const e = P([g.x, g.y, 0.36]); ctx.beginPath(); ctx.arc(lerp(h[0] + (g.n - 0.5) * 0.5 * h[3], e[0], f), lerp(h[1], e[1], f * f), Math.max(1, g.r * h[3]), 0, 7); ctx.fillStyle = css(g.n < 0.3 ? u.light : u.base); ctx.fill() }
        const left = 1 - span(t, 0.6, 1.3)
        spoon(ctx, h, hand, () => { if (left > 0.03) blobs(ctx, [{ x: h[0], y: h[1] - 0.01 * W, k: h[3], r: 0.3 * Math.sqrt(left), shape: wobble(14, 26, 0.04), rot: 0, col: u }]) })
        return
      }
      if (fall > 0 && fall < 1) blob(lerp(h[0], end[0], fall), lerp(h[1], end[1], fall * fall), 0.42)
      spoon(ctx, h, hand, () => { if (fall <= 0) blob(h[0] - 0.03 * turn * W, h[1] - (0.02 - 0.03 * turn) * W, 0.4) })
    },
  })
}

/** Something liquid from the jug: the sauce spreads, and stirring mixes it. `fore` is what coats the pieces before. */
export function hallI(id, inne, stekt, fore, sas, efter, redan = null, utbredd = false) {
  const u = UTSEENDE[id], slide = (t) => inut(t, 0, 0.5, 2.3, 2.8), land = [-0.25, 0.35]
  const lip = (t) => at(0.41 + slide(t) * 0.85, 0.63 - slide(t) * 0.1, 0.165)
  return panScene({
    langd: 5.2, varme: 0.45, inne, efter, sked: ror(2.8, 4.7, 1.45), anga: 0.5, stekt: () => stekt,
    sas(t) {
      const r = smooth(span(t, 0.85, 2.4)), blandat = smooth(span(t, 2.9, 4.6))
      if (redan) return { colour: mix3(redan, sas, 0.35 * r + 0.65 * blandat), r: 1, z: 0.25, x: 0, y: 0, on: 0.95 }
      // Over something fried by itself in the pan (currypasta), which lies there from the start.
      if (utbredd) return { colour: mix3(mix3(fore, u, 0.75 * r), sas, blandat), r: 0.7 + 0.3 * r, z: 0.03 + 0.22 * r, x: 0, y: 0, on: 0.9 }
      return { colour: mix3(u, sas, blandat), kladd: mix3(fore, mix3(u, sas, blandat), r * 0.75 + blandat * 0.25), r: r ** 0.6, z: 0.05 + 0.2 * r, x: land[0], y: land[1], on: 0.9 }
    },
    fram(ctx, t) {
      if (slide(t) >= 1) return
      const l = lip(t), left = 1 - span(t, 0.75, 2.15), tilt = 0.25 + 0.75 * smooth(span(t, 0.4, 0.75)) + 0.55 * span(t, 0.8, 2.1) - 1.2 * smooth(span(t, 2.15, 2.4)), end = P([...land, 0.2])
      jug(ctx, l, Math.max(0.1, tilt), u, lerp(0.05, 0.98, left ** 0.8) * (t < 0.75 ? 0.86 + 0.14 * span(t, 0.4, 0.75) : 1))
      stream(ctx, [l[0] + 0.004 * W, l[1] + 0.012 * W, 0, l[3]], end, u, t, { head: span(t, 0.75, 0.95), tail: span(t, 2.15, 2.35) })
      if (t > 0.95 && t < 2.3) for (let i = 0; i < 2; i++) { const g = ((t * 2.2 + i / 2) % 1), k = end[3]; ctx.beginPath(); ctx.ellipse(end[0], end[1], (0.12 + g * 0.3) * k, (0.09 + g * 0.23) * k, 0, 0, 7); ctx.strokeStyle = css(u.shade); ctx.globalAlpha = 0.7 * (1 - g); ctx.lineWidth = 0.03 * k; ctx.stroke(); ctx.globalAlpha = 1 }
    },
  })
}

/** Simmering, low heat, a slow stir now and then. */
export const puttra = (inne, stekt, fore, sas, efter) => panScene({
  langd: 5, varme: 0.25, inne, efter, anga: 0.9, sked: ror(0.9, 3.6, 2.4), stekt: () => stekt,
  sas: (t) => ({ colour: mix3(fore, sas, smooth(t / 5)), r: 1, z: 0.25, x: 0, y: 0, on: 0.95, bubblor: 1 }),
})

/** Salt and pepper over what is in the pan. */
export function krydda(inne, stekt, sas, efter) {
  const slide = (t) => inut(t, 0, 0.45, 2.5, 3), tip = (t) => at(0.5 + slide(t) * 0.85 + 0.05 * Math.sin(t * 2.4), 0.72 - slide(t) * 0.1, 0.18)
  const rnd = random(12), korn = Array.from({ length: 130 }, () => ({ b: 0.5 + rnd() * 1.95, x: (rnd() - 0.5) * 1.7, y: (rnd() - 0.5) * 1.5 + 0.1, r: 0.012 + rnd() * 0.02, ljus: rnd() < 0.3 }))
  return panScene({
    langd: 3.6, varme: 0.2, inne, efter, anga: 0.6, stekt: () => stekt, sas: () => ({ colour: sas, r: 1, z: 0.25, x: 0, y: 0, on: 0.95, bubblor: 0.4 }),
    fram(ctx, t) {
      for (const g of korn) {
        const f = clamp((t - g.b) / 0.4)
        if (f <= 0) continue
        const from = tip(Math.min(t, g.b)), to = P([g.x + 0.25 * Math.sin(g.b * 2.4), g.y, 0.4])
        ctx.beginPath(); ctx.arc(lerp(from[0], to[0], f), lerp(from[1], to[1], f * f), Math.max(1, g.r * to[3]), 0, 7); ctx.fillStyle = g.ljus ? '#fffdf6' : '#2a211b'; ctx.fill()
      }
      if (slide(t) < 1) mill(ctx, tip(t), t)
    },
  })
}
