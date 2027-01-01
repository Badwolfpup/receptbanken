/** Something boiled in a pot: the water comes to the boil and it goes in. */
import { P, W, camera, clamp, css, lerp, limb, mixRgb, path, px, random, range, size, smooth, span } from './bas.mjs'
import { blobs, inut, mix3, shapeOf } from './panna.mjs'
import { at, bowl, hob, spatula, steam, strand, tube } from './redskap.mjs'
import { UTSEENDE } from './utseende.mjs'

export const CAMERA = { az: 0, el: 50, zoom: 0.18, target: [0, 0, 0.55], middle: 0.625 }
/** Seconds until the water boils; everything after is counted from there. */
const KOKAR = 0.8
export const TOP = 1.5, WATER = 1.14
/** One piece in the water or in the air: pasta, a grain of rice, a bit of potato. */
export function piece(ctx, u, c, d, col, n) {
  if (u.form === 'lang') return strand(ctx, c, d, 0.62, 0.05, col, n)
  if (u.form === 'ror') return tube(ctx, c, d, 0.46, 0.165, col)
  const p = P(c), k = p[3]
  if (u.form === 'korn') {
    const e = P(c.map((v, i) => v + d[i] * 0.17))
    limb(ctx, [p, e], [0.047, 0.047], css(col.shade)); limb(ctx, [p, e], [0.036, 0.034], css(col.base), 0, -0.006 * k, -0.012 * k)
  } else if (u.form === 'strimla') blobs(ctx, [{ x: p[0], y: p[1], k, r: u.storlek[1], shape: shapeOf('strimla', n), rot: d[0] * 3, col }])
  else blobs(ctx, [{ x: p[0], y: p[1], k, r: 0.3, shape: shapeOf('bit', n), rot: d[0] * 3, col }])
}
export const circle = (r, z, n = 64) => range(0, Math.PI * 2, n).slice(0, -1).map((a) => P([r * Math.cos(a), r * Math.sin(a), z]))

/** The saucepan on the hob, from outside, and its inside down to the liquid (what is drawn after stays in it). */
export function potBack(ctx) {
  const k = P([0, 0, 0])[3]
  path(ctx, circle(2.05, 0).map(([x, y]) => [x + 0.18 * k, y + 0.12 * k])); ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fill()
  for (const m of [-1, 1]) { // the two handles
    const hs = [[1.9, 0.32], [2.36, 0.3], [2.42, 0], [2.36, -0.3], [1.9, -0.32]].map(([x, y]) => P([x * m, y, 1.12]))
    limb(ctx, hs, [0.09, 0.1, 0.1, 0.1, 0.09], '#6d7b7f', 1.4 * px()); limb(ctx, hs, [0.07, 0.08, 0.08, 0.08, 0.07], '#b9c5c8', 0, -0.01 * k, -0.02 * k)
  }
  const l = P([-2, 0, 0.7])[0], r = P([2, 0, 0.7])[0], g = ctx.createLinearGradient(l, 0, r, 0)
  for (const [s, c] of [[0, '#7f8c90'], [0.12, '#b7c3c6'], [0.24, '#eef3f3'], [0.36, '#c3ced1'], [0.7, '#9aa8ac'], [0.88, '#6f7d81'], [1, '#8d9a9d']]) g.addColorStop(s, c)
  for (let i = 0; i <= 26; i++) { path(ctx, circle(2, (TOP * i) / 26)); ctx.fillStyle = g; ctx.fill() }
  path(ctx, circle(2.05, TOP)); ctx.fillStyle = '#e6eded'; ctx.fill()
  path(ctx, circle(1.93, TOP)); ctx.fillStyle = '#7b898d'; ctx.fill()
}
export function potInside(ctx) {
  path(ctx, circle(1.93, TOP)); ctx.clip()
  for (let i = 0; i <= 6; i++) { path(ctx, circle(lerp(1.93, 1.9, i / 6), lerp(TOP, WATER, i / 6))); ctx.fillStyle = css(mixRgb([112, 126, 130], [158, 172, 174], i / 6)); ctx.fill() }
}

export function koka(id) {
  const rnd = random(17), u = UTSEENDE[id]
  const bitar = Array.from({ length: u.antal }, (_, i) => ({ q: Math.sqrt(rnd()) * 1.55, a: rnd() * 7, dir: rnd() * 7, tip: (rnd() - 0.5) * 1.1, born: 0.6 + 1.15 * (i / u.antal), p: rnd() * 7, djup: rnd(), n: Math.floor(rnd() * 50), v: 0.7 + rnd() * 0.6 }))
  const slide = (t) => inut(t, 0, 0.5, 1.9, 2.35), lip = (t) => at(0.42 + slide(t) * 0.8, 0.5 - slide(t) * 0.12, 0.185)
  return {
    langd: 5.2 + KOKAR, ruta: [-0.14, 0.24, 1.28],
    draw(ctx, now, w, h) {
      size(w, h); camera(CAMERA)
      const t = now - KOKAR
      const boil = smooth(span(now, 0, 1.2)) * (0.75 + 0.25 * smooth(span(t, 1.8, 3)) - 0.35 * smooth(span(t, 0.7, 1.4)) * (1 - smooth(span(t, 1.8, 2.8))))
      ctx.save(); ctx.lineJoin = 'round'
      hob(ctx, 1, 2.35)
      potBack(ctx)
      ctx.save(); potInside(ctx)
      path(ctx, circle(1.9, WATER)); ctx.fillStyle = '#7f9c9b'; ctx.fill()
      path(ctx, circle(1.55, WATER - 0.12)); ctx.fillStyle = '#93b0ae'; ctx.fill()
      // The pasta: what is deep first, then the water over it, then what floats.
      const kokt = mix3(u, u.stekt ?? u, smooth(span(t, 2, 5))), varv = 1.5 * smooth(span(t, 2.7, 4.7)) + t * 0.05, falling = []
      const place = (b) => {
        const a = b.a + varv * b.v, q = b.q + 0.07 * Math.sin(t * 3 * b.v + b.p), z = WATER - 0.1 + 0.16 * b.djup + 0.05 * boil * Math.sin(t * 6 * b.v + b.p)
        const d = b.dir + varv * b.v + 0.18 * Math.sin(t * 2.3 + b.p), tip = b.tip * 0.5 + 0.15 * Math.sin(t * 4 * b.v + b.p)
        return [[q * Math.cos(a), q * Math.sin(a), z], [Math.cos(d) * Math.cos(tip), Math.sin(d) * Math.cos(tip), Math.sin(tip)]]
      }
      const list = bitar.filter((b) => t >= b.born).map((b) => ({ b, at: place(b), f: clamp((t - b.born) / 0.45) }))
      const landed = list.filter((x) => x.f >= 1).sort((x, y) => y.at[0][1] - x.at[0][1])
      for (const x of landed) if (x.b.djup < 0.55) piece(ctx, u, ...x.at, kokt, x.b.n)
      path(ctx, circle(1.9, WATER)); ctx.fillStyle = u.form === 'korn' ? `rgba(226,230,218,${0.35 + 0.35 * smooth(span(t, 1, 4))})` : 'rgba(176,204,200,0.5)'; ctx.fill()
      for (const x of landed) if (x.b.djup >= 0.55) piece(ctx, u, ...x.at, kokt, x.b.n)
      // Bubbles and rings.
      const rb = random(6)
      for (let i = 0; i < 150; i++) {
        const near = rb(), a = rb() * 7, q = Math.sqrt(rb()) * 1.8, period = 0.35 + rb() * 0.5, size0 = 0.03 + rb() * 0.085, life = ((now + rb() * 3) / period) % 1
        if (near > boil) continue
        const p = P([q * Math.cos(a), q * Math.sin(a), WATER + 0.03]), g2 = size0 * (0.4 + 0.8 * life) * p[3]
        ctx.beginPath(); ctx.ellipse(p[0], p[1], g2, g2 * 0.82, 0, 0, 7); ctx.fillStyle = `rgba(236,248,246,${0.5 * (1 - life)})`; ctx.fill(); ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - life ** 3)})`; ctx.lineWidth = 1.5 * px(); ctx.stroke()
      }
      for (const x of list) if (x.f < 1) {
        const from = lip(x.b.born), to = P(x.at[0]), f = x.f, p = [lerp(from[0], to[0], f), lerp(from[1], to[1], f * f)]
        // Back from the screen to a place in the air, at the depth where it lands.
        const c = x.at[0], dy = (to[1] - p[1]) / to[3], dx = (p[0] - to[0]) / to[3], air = [c[0] + dx, c[1] + dy * 0.766, c[2] + dy * 0.643]
        falling.push([air, [Math.cos(x.b.p + f * 6), Math.sin(x.b.p + f * 6) * 0.6, 0.5], kokt, x.b.n])
      }
      ctx.restore()
      const spade = (() => { const inn = smooth(span(t, 2.35, 2.8)), ut = smooth(span(t, 4.4, 4.85)), lift = Math.max(1 - inn, ut), a = (t - 2.7) * 2.5; return lift >= 1 ? null : [lerp(0.95 * Math.cos(a), 3.6, lift), 0.75 * Math.sin(a) - lift, WATER + 0.1 + lift * 1.4] })()
      steam(ctx, now, P([0, 0.2, TOP]), 2.9, 0.35 + 0.75 * boil)
      if (spade) spatula(ctx, spade, { hand: [spade[0] * 0.5 + 1.95, spade[1] * 0.4 - 1.6, 2.6] })
      falling.forEach((f) => piece(ctx, u, ...f))
      if (slide(t) < 1) {
        const left = 1 - span(t, 0.6, 1.75), rn = random(4)
        bowl(ctx, lip(t), 0.18 + 0.95 * smooth(span(t, 0.4, 1.2)) - 0.7 * smooth(span(t, 1.8, 2.05)), (L, kk) => {
          const korn = u.form === 'korn', s = korn ? 0.45 : 1
          for (let i = 0; i < (korn ? 110 : 30) * left; i++) {
            const p = L(0.25 + rn() * 1.1 * lerp(0.5, 1, left), -0.1 + rn() * 0.24), a = rn() * 7
            limb(ctx, [[p[0], p[1], 0, kk], [p[0] + Math.cos(a) * 0.26 * s * kk, p[1] + Math.sin(a) * 0.15 * s * kk, 0, kk]], [0.085 * s, 0.085 * s], css(u.shade)); limb(ctx, [[p[0], p[1], 0, kk], [p[0] + Math.cos(a) * 0.26 * s * kk, p[1] + Math.sin(a) * 0.15 * s * kk, 0, kk]], [0.065 * s, 0.065 * s], css(u.base), 0, -0.01 * kk, -0.02 * kk)
          }
        })
      }
      ctx.restore()
    },
  }
}
