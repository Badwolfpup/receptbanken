/**
 * The bowl on the table: everything that is stirred, whisked or turned together in it. The first food named is
 * what the others go down in; each lies in a part of its own until the spoon or the whisk has been round.
 */
import { COL, P, W, camera, clamp, css, lerp, limb, mixRgb, path, px, random, range, rgb, size, smooth, span } from './bas.mjs'
import { blobs, colour, mix3, shapeOf } from './panna.mjs'
import { at, fist, soft, spatula, whisk, wobble } from './redskap.mjs'
import { table } from './tallrik.mjs'
import { UTSEENDE } from './utseende.mjs'

const CAMERA = { az: 0, el: 50, zoom: 0.182, target: [0, 0, 0.5], middle: 0.6 }, RUTA = [-0.083, 0.29, 1.167]
const TOP = 1.3, wide = (z) => lerp(1.15, 2.04, clamp(z / TOP) ** 0.6)
const circle = (r, z, n = 64) => range(0, Math.PI * 2, n).slice(0, -1).map((a) => P([r * Math.cos(a), r * Math.sin(a), z]))

export function bowlBack(ctx) {
  const k = P([0, 0, 0])[3]
  path(ctx, circle(1.75, 0).map(([x, y]) => [x + 0.3 * k, y + 0.2 * k])); ctx.fillStyle = 'rgba(90,52,16,0.4)'; ctx.fill()
  const l = P([-2, 0, 0.6])[0], r = P([2, 0, 0.6])[0], g = ctx.createLinearGradient(l, 0, r, 0)
  for (const [s, c] of [[0, '#c9bd9f'], [0.25, '#fffaf0'], [0.6, '#eee4cb'], [1, '#b3a786']]) g.addColorStop(s, c)
  for (let i = 0; i <= 24; i++) { const z = (TOP * i) / 24; path(ctx, circle(wide(z) + 0.07, z)); ctx.fillStyle = z > 0.72 && z < 0.95 ? COL.counter : g; ctx.fill() }
  path(ctx, circle(wide(TOP) + 0.09, TOP)); ctx.fillStyle = '#fffaf0'; ctx.fill()
}
/** The inside down to z, and what is drawn in it cannot leave it. */
export function bowlInside(ctx, z) {
  path(ctx, circle(wide(TOP) - 0.04, TOP)); ctx.clip()
  for (let i = 0; i <= 10; i++) { const h = lerp(TOP, z, i / 10); path(ctx, circle(wide(h) - 0.04, h)); ctx.fillStyle = css(mixRgb(rgb('#d9ceb2'), rgb('#f3ead4'), i / 10)); ctx.fill() }
}
/** Round and round; in from the right before `fran`, out again after `till`. */
const round = (fran, till, varv, q0 = 0.82) => (t) => {
  const a = ((t - fran) / varv) * Math.PI * 2, q = q0 + 0.28 * Math.sin(a * 0.31 + 1), inn = smooth(span(t, fran - 0.45, fran)), ut = smooth(span(t, till, till + 0.5)), lift = Math.max(1 - inn, ut)
  return lift >= 1 ? null : [lerp(q * Math.cos(a), 3.6, lift), q * 0.8 * Math.sin(a) - lift, lift * 1.5]
}

/** ids together; `till` is the colour they come to. visp: the whisk, quicker; luft: it becomes light and stands up. */
export function blanda(ids, till, { visp = false, luft = false } = {}) {
  const rnd = random(33), looks = ids.map((id) => UTSEENDE[id]), solid = (u) => !!u.storlek, base = solid(looks[0]) ? null : looks[0], n = ids.length
  const wet = looks.filter((u) => !solid(u)), slut = till ?? (wet.length ? wet.slice(1).reduce((a, u, i) => mix3(a, u, 1 / (i + 2)), wet[0]) : null)
  const LANGD = visp ? 4.6 : 5, FRAN = 0.75, TILL = LANGD - 0.6, varv = visp ? 0.62 : 1.35, tool = round(FRAN, TILL, varv, visp ? 0.62 : 0.85)
  const sector = (i) => (base ? (i - 1) / Math.max(1, n - 1) : i / n) * Math.PI * 2 + 0.9
  const pieces = looks.flatMap((u, i) => (solid(u) ? Array.from({ length: Math.round(u.antal * (n > 2 ? 0.75 : 0.95)) }, () => {
    const alone = looks.filter(solid).length === 1 && !base, q = Math.sqrt(rnd()) * (alone ? 1.55 : 0.78), a = rnd() * 7, m = alone ? 0 : 0.85, x = m * Math.cos(sector(i)) + q * Math.cos(a), y = m * Math.sin(sector(i)) + q * Math.sin(a)
    return { u, q: Math.min(1.62, Math.hypot(x, y)), a: Math.atan2(y, x), q2: Math.sqrt(rnd()) * 1.6, a2: rnd() * 7 - 3.5, h: rnd(), r: lerp(...u.storlek, rnd()), n: Math.floor(rnd() * 50), rot: rnd() * 7, v: 0.75 + rnd() * 0.5, fart: rnd() }
  }) : []))
  const patches = looks.map((u, i) => ({ u, i, a: sector(i) })).filter((p) => !solid(p.u) && p.u !== base)
  const eggs = Array.from({ length: 3 }, (_, i) => [0.42 * Math.cos(i * 2.1 + 0.4), 0.36 * Math.sin(i * 2.1 + 0.4)])
  return {
    langd: LANGD, ruta: RUTA,
    draw(ctx, t, w, h) {
      size(w, h); camera(CAMERA)
      const s = tool(t), m = smooth(span(t, FRAN + 0.1, TILL - 0.4)), turn = Math.max(0, Math.min(t, TILL) - FRAN) * (visp ? 3.2 : 2), Z = (pieces.length ? 0.62 : 0.72) + (luft ? 0.28 * m : 0)
      ctx.save(); ctx.lineJoin = 'round'
      table(ctx); bowlBack(ctx)
      ctx.save(); bowlInside(ctx, Z)
      const k = P([0, 0, Z])[3], egg = base?.form === 'agg'
      if (base) {
        const start = egg ? UTSEENDE.aggvita : base, now = slut ? mix3(start, slut, smooth(m * 1.15)) : start, R = wide(Z) - 0.05
        path(ctx, circle(R, Z - 0.03)); ctx.fillStyle = css(now.shade); ctx.fill()
        path(ctx, circle(R * 0.975, Z)); ctx.fillStyle = css(now.base); ctx.fill()
        // The path of the spoon, as lighter and darker lines.
        const r2 = random(5); ctx.lineCap = 'round'
        for (let i = 0; i < 20; i++) {
          const q = (0.2 + r2() * 0.78) * R, a = r2() * 7 + turn * (1.2 - 0.5 * (q / R)), l = (0.25 + r2() * 0.7) * (t > FRAN ? 1 : 0.6)
          path(ctx, range(0, l, 9).map((v) => P([q * Math.cos(a + v), q * Math.sin(a + v), Z + 0.02 + (luft ? 0.12 * m : 0)])), false)
          ctx.strokeStyle = css(i % 3 ? now.light : now.shade); ctx.globalAlpha = i % 3 ? 0.75 : 0.35; ctx.lineWidth = (0.03 + r2() * (luft ? 0.14 * m + 0.03 : 0.05)) * k; ctx.stroke()
        }
        ctx.globalAlpha = 1
        if (luft && m > 0.55) { // soft peaks
          const r3 = random(8), up = smooth(span(m, 0.55, 1))
          blobs(ctx, Array.from({ length: 16 }, () => { const a = r3() * 7 + turn * 0.1, q = Math.sqrt(r3()) * 1.35, p = P([q * Math.cos(a), q * Math.sin(a), Z + 0.1]); return { x: p[0], y: p[1], k, r: (0.2 + r3() * 0.2) * up, shape: wobble(Math.floor(r3() * 40), 14, 0.1), rot: a, col: { ...now, shade: mixRgb(now.shade, now.base, 0.15) }, d: p[1] } }).sort((a, b) => a.d - b.d))
        }
        if (egg) for (const [x, y] of eggs) { // yolks, broken by the whisk
          const o = smooth(span(t, FRAN - 0.05, FRAN + 0.5)), c = Math.cos(turn * o), z = Math.sin(turn * o), p = P([x * c - y * z, x * z + y * c, Z + 0.06])
          if (o < 1) { ctx.globalAlpha = 1 - o; blobs(ctx, [{ x: p[0], y: p[1], k, r: 0.36 * (1 + o * 0.6), shape: wobble(3, 24, 0.02 + o * 0.25), rot: turn, col: base }]); ctx.globalAlpha = 1 }
          else if (m < 0.75) { path(ctx, range(0, 1.6, 12).map((v) => { const a = Math.atan2(y, x) + turn * 1.1 - v, q = 0.6 + v * 0.35; return P([q * Math.cos(a), q * Math.sin(a), Z + 0.04]) }), false); ctx.strokeStyle = css(base.base); ctx.globalAlpha = 1 - m / 0.75; ctx.lineWidth = 0.13 * k; ctx.stroke(); ctx.globalAlpha = 1 }
        }
      }
      const live = pieces.map((p) => {
        const a = lerp(p.a, p.a2, m) + turn * 0.55 * p.v, q = lerp(p.q, p.q2, m), z = Z + (base ? 0.02 : 0.05 + 0.42 * p.h * (1 - (q / 1.9) ** 2)), o = P([q * Math.cos(a), q * Math.sin(a), z])
        // What is wet coats the pieces as they are turned in it.
        const col = slut ? mix3(p.u, slut, m * (base ? 0.62 : p.u.form === 'smula' ? 0.3 : 0.24) * (0.75 + 0.5 * p.fart)) : p.u
        return { x: o[0], y: o[1], k: o[3], r: p.r, shape: shapeOf(p.u.form, p.n), rot: p.rot + turn * p.v * 0.5, col, d: q * Math.sin(a) - z * 0.6 }
      }).sort((a, b) => b.d - a.d)
      ctx.fillStyle = 'rgba(80,50,20,0.22)'; ctx.beginPath(); for (const p of live) { ctx.moveTo(p.x + p.r * 1.2 * k, p.y + 0.3 * p.r * k); ctx.ellipse(p.x + 0.1 * p.r * k, p.y + 0.35 * p.r * k, p.r * 1.1 * k, p.r * 0.85 * k, 0, 0, 7) } ctx.fill()
      blobs(ctx, live)
      for (const p of patches) { // each drawn out into a tail that thins and goes into the rest
        const r3 = random(60 + p.i), gone = smooth(m * 1.35), egg2 = p.u.form === 'agg'
        if (gone >= 1) continue
        const N = 9, rr = patches.length > 2 ? 0.5 : 0.62
        for (let j = N - 1; j >= 0; j--) {
          const back = (j / N) * 2.6 * smooth(m * 3), a = p.a + turn * 0.95 - back, q = 0.86 + (r3() - 0.5) * 0.5 * m, r = rr * (1 - 0.72 * gone) * (1 - (j / N) * 0.45)
          if (j && m <= 0.01) continue
          const o = P([q * Math.cos(a), q * Math.sin(a), Z + (pieces.length && !base ? 0.42 : 0.07)])
          ctx.globalAlpha = (1 - gone) * (j ? 0.75 : 1)
          if (egg2 && !j) blobs(ctx, [{ x: o[0], y: o[1], k, r: r * 1.25, shape: wobble(p.i + 21, 26, 0.1), rot: a, col: UTSEENDE.aggvita }])
          blobs(ctx, [{ x: o[0], y: o[1], k, r: egg2 ? r * 0.62 : r, shape: wobble(p.i * 7 + j, 24, 0.07 + 0.1 * m), rot: a, col: p.u }])
          if (p.u.form === 'pulver') { ctx.fillStyle = css(p.u.shade); for (let g = 0; g < 26; g++) { const b = r3() * 7, l = Math.sqrt(r3()) * r * 1.15; ctx.beginPath(); ctx.arc(o[0] + Math.cos(b) * l * k, o[1] + Math.sin(b) * l * 0.85 * k, 0.017 * k, 0, 7); ctx.fill() } }
        }
        ctx.globalAlpha = 1
      }
      ctx.restore()
      if (s) (visp ? whisk : spatula)(ctx, [s[0], s[1], Z + 0.12 + s[2]], { hand: [s[0] * 0.5 + 1.95, s[1] * 0.4 - 1.65, Z + 1.75], spin: t * 7 })
      ctx.restore()
    },
  }
}

/** Boiled potatoes under the masher until they are smooth. */
export function mosa(id = 'potatis') {
  const rnd = random(41), u = { ...UTSEENDE[id], ...UTSEENDE[id].stekt }, mos = mix3(u, UTSEENDE.mjolk, 0.35), LANGD = 5, Z = 0.55, SLAG = 0.62
  const pieces = Array.from({ length: 26 }, (_, i) => { const q = Math.sqrt((i + 0.5) / 26) * 1.5, a = i * 2.4; return { x: q * Math.cos(a), y: q * Math.sin(a), h: rnd(), r: 0.32 + rnd() * 0.08, n: Math.floor(rnd() * 50), rot: rnd() * 7 } })
  const spots = [[-0.6, 0.35], [0.65, 0.2], [0.05, -0.55], [-0.75, -0.35], [0.7, -0.45], [0, 0.6], [0.05, 0]]
  return {
    langd: LANGD, ruta: RUTA,
    draw(ctx, t, w, h) {
      size(w, h); camera(CAMERA)
      const g = Math.max(0, (t - 0.45) / SLAG), i = Math.min(spots.length - 1, Math.floor(g)), p = Math.min(1, g - i), out = smooth(span(t, 0.45 + SLAG * spots.length, LANGD - 0.05)), into = 1 - smooth(span(t, 0, 0.4))
      const from = spots[i], to = spots[Math.min(i + 1, spots.length - 1)], mx = lerp(from[0], to[0], smooth(span(p, 0.6, 1))), my = lerp(from[1], to[1], smooth(span(p, 0.6, 1))), lift = p < 0.35 ? 1 - smooth(p / 0.35) : smooth(span(p, 0.55, 1))
      const hit = (x, y) => { let v = 0; for (let j = 0; j <= i; j++) { const f = j < i ? 1 : smooth(span(p, 0.2, 0.4)), d = Math.hypot(x - spots[j][0], y - spots[j][1]); v += f * Math.max(0, 1 - d / 1.25) } return clamp(v * 1.5) }
      ctx.save(); ctx.lineJoin = 'round'
      table(ctx); bowlBack(ctx)
      ctx.save(); bowlInside(ctx, Z)
      const k = P([0, 0, Z])[3], done = clamp(g / spots.length)
      const pool = wobble(12, 40, 0.09); soft(ctx, pool.map(([a, q]) => P([1.78 * q * done ** 0.5 * Math.cos(a), 1.78 * q * done ** 0.5 * Math.sin(a), Z]))); ctx.fillStyle = css(mos.shade); ctx.fill()
      const flat = pieces.flatMap((b) => { const v = hit(b.x, b.y), o = P([b.x, b.y, Z + 0.12 + 0.2 * b.h * (1 - v)]); return [{ x: o[0], y: o[1], k, r: b.r * (1 + 0.55 * v), shape: v > 0.5 ? wobble(b.n, 14, 0.16) : shapeOf('bit', b.n), rot: b.rot, col: ((c) => ({ base: c.base, light: mixRgb(c.light, c.base, v * 0.8), shade: mixRgb(c.shade, c.base, v * 0.86) }))(mix3(u, mos, v)), d: b.y - (1 - v) * 0.3, v }] }).sort((a, b) => b.d - a.d)
      blobs(ctx, flat)
      const r2 = random(6); ctx.lineCap = 'round' // the marks of the masher
      for (let j = 0; j < 40; j++) { const x = (r2() - 0.5) * 3, y = (r2() - 0.5) * 2.8, v = hit(x, y); if (Math.hypot(x, y) > 1.45 || v < 0.6) continue; const a = r2() * 3; path(ctx, [-0.13, 0, 0.13].map((d) => P([x + d * Math.cos(a), y + d * Math.sin(a), Z + 0.3])), false); ctx.strokeStyle = css(j % 2 ? mos.light : mos.shade); ctx.globalAlpha = 0.6 * v; ctx.lineWidth = 0.05 * k; ctx.stroke() }
      ctx.globalAlpha = 1
      ctx.restore()
      const z = Z + 0.22 + lift * 0.85 + (into + out) * 1.6, x = mx + (into + out) * 2.6, y = my
      const ring = (dz, r) => range(0, Math.PI * 2, 30).map((a) => P([x + r * Math.cos(a), y + r * 0.92 * Math.sin(a), z + dz]))
      path(ctx, ring(-0.06, 0.62)); ctx.fillStyle = COL.steelDark; ctx.fill(); path(ctx, ring(0, 0.62)); ctx.fillStyle = COL.steel; ctx.fill()
      ctx.fillStyle = '#6f7d81'; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.hypot(a, b) < 2.4) { const q = P([x + a * 0.22, y + b * 0.2, z + 0.01]); ctx.beginPath(); ctx.ellipse(q[0], q[1], 0.055 * k, 0.042 * k, 0, 0, 7); ctx.fill() }
      const up = P([x, y - 0.05, z + 1.75]), low = P([x, y, z + 0.02])
      limb(ctx, [low, up], [0.075, 0.085], COL.steelDark, 1.3 * px()); limb(ctx, [low, up], [0.065, 0.075], COL.steelLight, 0, -0.015 * k)
      const hold = fist([up[0], up[1], 0, k], [low[0], low[1]], at(1.2, 0.75), { wrist: [-0.35, 0.95], mirror: 1 }); hold.under(ctx)
      limb(ctx, [P([x, y, z + 1.2]), P([x, y - 0.05, z + 2.35])], [0.13, 0.15], COL.handle, 1.3 * px()); limb(ctx, [P([x, y, z + 1.2]), P([x, y - 0.05, z + 2.35])], [0.05, 0.06], COL.handleLight, 0, -0.05 * k)
      hold.over(ctx, { thumb: false })
      ctx.restore()
    },
  }
}
export { colour }
