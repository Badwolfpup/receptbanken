/** The plate: what the dish is eaten with, the dish over it, something on top. */
import { COL, H, P, W, camera, clamp, css, ground, lerp, limb, mixRgb, path, px, random, range, rgb, size, smooth, span } from './bas.mjs'
import { blobs, colour, inut, mix3, shapeOf } from './panna.mjs'
import { at, soft, spoon, steam, strand, stream, tube, wobble } from './redskap.mjs'
import { UTSEENDE } from './utseende.mjs'

const CAMERA = { az: 0, el: 48, zoom: 0.19, target: [0, 0, 0.1], middle: 0.6 }
const circle = (r, z, n = 72) => range(0, Math.PI * 2, n).slice(0, -1).map((a) => P([r * Math.cos(a), r * Math.sin(a), z]))
const domeOf = (h) => (q, r = 1.42) => h * Math.max(0, 1 - (q / r) ** 2)

export function table(ctx) {
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#d8a45f'); g.addColorStop(0.5, COL.boardLight); g.addColorStop(1, '#cd9650')
  ctx.fillStyle = g; ground(ctx)
  const rnd = random(23)
  for (let i = -5; i < 7; i++) { path(ctx, [P([-6, i * 1.15, 0]), P([6, i * 1.15, 0])], false); ctx.strokeStyle = 'rgba(128,82,34,0.5)'; ctx.lineWidth = 2 * px(); ctx.stroke() }
  for (let i = 0; i < 90; i++) {
    const y = lerp(-5, 7, rnd()), x0 = lerp(-5, 3, rnd()), n = 1 + rnd() * 4, a = rnd() * 0.05, p = rnd() * 7
    path(ctx, range(x0, x0 + n, 14).map((x) => P([x, y + a * Math.sin(x * 1.3 + p), 0])), false)
    ctx.strokeStyle = rnd() > 0.4 ? 'rgba(160,106,48,0.32)' : 'rgba(250,220,168,0.5)'; ctx.lineWidth = (1 + rnd() * 2.6) * px(); ctx.lineCap = 'round'; ctx.stroke()
  }
  ctx.fillStyle = 'rgba(70,38,10,0.1)'; ctx.fillRect(-W, -W, 3 * W, W + H * 0.24)
}
export function fork(ctx, x, y) {
  const k = P([x, y, 0])[3], p = (dx, dy, z = 0.06) => P([x + dx, y + dy, z])
  const parts = [[[p(0, -1.75), p(0, -0.6), p(0, 0.25)], [0.085, 0.055, 0.05]], [[p(-0.14, 0.62), p(0, 0.42), p(0.14, 0.62)], [0.05, 0.12, 0.05]], ...[-0.15, -0.05, 0.05, 0.15].map((d) => [[p(d, 0.6), p(d, 1.12)], [0.034, 0.026]])]
  for (const [q, r] of parts) limb(ctx, q, r, 'rgba(90,52,16,0.4)', 0, 0.07 * k, 0.05 * k)
  for (const [q, r] of parts) limb(ctx, q, r, COL.steelDark, 1 * px())
  for (const [q, r] of parts) limb(ctx, q, r.map((v) => v * 0.75), COL.steelLight, 0, -0.012 * k, -0.012 * k)
}
export function plate(ctx) {
  const k = P([0, 0, 0])[3]
  path(ctx, circle(2.12, 0).map(([x, y]) => [x + 0.14 * k, y + 0.13 * k])); ctx.fillStyle = 'rgba(90,52,16,0.42)'; ctx.fill()
  for (let i = 0; i <= 6; i++) { path(ctx, circle(lerp(1.5, 2.16, i / 6), lerp(0, 0.24, i / 6))); ctx.fillStyle = css(mixRgb(rgb('#a99f86'), rgb('#e2d8bf'), i / 6)); ctx.fill() }
  path(ctx, circle(2.16, 0.26)); ctx.fillStyle = '#fffaf0'; ctx.fill()
  path(ctx, circle(2.07, 0.25)); ctx.strokeStyle = COL.counter; ctx.lineWidth = 0.055 * k; ctx.stroke()
  for (let i = 0; i <= 5; i++) { path(ctx, circle(lerp(1.62, 1.5, i / 5), lerp(0.2, 0.1, i / 5))); ctx.fillStyle = css(mixRgb(rgb('#ddd2b8'), rgb('#f6efde'), i / 5)); ctx.fill() }
}

/** What it is eaten with, on the plate. */
export const laggUpp = (bas) => plateScene({ bas, langd: 2.5 })
/** The dish over it. bitar: { id: how fried }; sas: its colour; topp: strewn last. */
export const hallOver = (bas, bitar, sas, topp) => plateScene({ bas, bitar, sas, topp, langd: topp ? 4.4 : 3 })
/** Both together, when the pasta was turned down into the sauce. */
export const laggUppBlandat = (bas, bitar, sas) => plateScene({ bas, bitar, blandad: sas, langd: 3.2 })

function plateScene({ bas, bitar = {}, sas, blandad, topp, langd }) {
  // bas null: the dish alone, so it lies lower.
  const rnd = random(29), u = bas ? UTSEENDE[bas] : sas, kokt = blandad ? mix3({ ...u, ...u.stekt }, blandad, 0.5) : { ...u, ...u.stekt }, lang = u.form === 'lang', ris = u.form === 'korn', bit = u.form === 'bit', antal = !bas ? 0 : ris ? 620 : bit ? 26 : lang ? 120 : 105
  const dome = domeOf(bas ? 0.72 : 0.3)
  const pasta = Array.from({ length: antal }, (_, i) => {
    const f = i / antal, q = Math.sqrt(rnd()) * lerp(1.45, 0.75, f), a = rnd() * 7
    return { x: q * Math.cos(a), y: q * Math.sin(a), z: 0.2 + dome(q) * f ** 0.8 * 0.92, d: rnd() * 7, tip: (rnd() - 0.5) * 0.9, born: sas ? -9 : 0.1 + 1.5 * f }
  })
  const edge = wobble(11, 72, 0.11), edgeAt = (a) => edge[Math.floor(((a / (Math.PI * 2)) % 1) * edge.length)][1]
  const korn = Object.entries(bitar).flatMap(([id, stekt]) => {
    const v = UTSEENDE[id], n = Math.round(v.antal * 0.42)
    return Array.from({ length: n }, () => { const a = rnd() * 7, q = Math.sqrt(rnd()) * 1.08 * edgeAt(a), p = { fart: rnd() }; return { q, x: q * Math.cos(a), y: q * Math.sin(a) + 0.02, r: lerp(...v.storlek, rnd()) * 0.95, shape: shapeOf(v.form, Math.floor(rnd() * 50)), rot: rnd() * 7, col: colour(p, v, stekt, { on: blandad ? 0.6 : 0.9, colour: sas ?? blandad }), born: blandad ? 0.5 + 1.5 * rnd() : 0.82 + q * 0.75 + rnd() * 0.12 } })
  })
  const flis = topp ? Array.from({ length: 70 }, () => { const q = Math.sqrt(rnd()) * 0.92, a = rnd() * 7; return { q, x: q * Math.cos(a), y: q * Math.sin(a), rot: rnd() * 7, n: 0.06 + rnd() * 0.09, born: 2.4 + rnd() * 1.1 } }) : []
  const slide = (t) => (sas ? inut(t, 0, 0.5, 1.9, 2.4) : 1), head = (t) => at(0.47 + slide(t) * 0.85, 0.7 - slide(t) * 0.18, 0.19)
  const top = (q) => dome(q) + 0.33, tubeR = [0.46, 0.165]
  return {
    langd, ruta: [-0.03, 0.42, 1.06],
    draw(ctx, t, w, h) {
      size(w, h); camera(CAMERA)
      ctx.save(); ctx.lineJoin = 'round'
      table(ctx); fork(ctx, -2.42, -0.2); plate(ctx)
      const fall = (b, y, z) => { const f = clamp((t - b) / 0.4); return [f, z + (1 - f * f) * 4.2] }
      ctx.fillStyle = 'rgba(120,84,40,0.28)'; ctx.beginPath()
      if (!ris) for (const p of pasta) if (t > p.born + 0.3) { const s = P([p.x + 0.08, p.y - 0.04, 0.11]); ctx.moveTo(s[0] + 0.26 * s[3], s[1]); ctx.ellipse(s[0], s[1], 0.26 * s[3], 0.2 * s[3], 0, 0, 7) }
      ctx.fill()
      if (ris) { // the mound itself, under its grains
        const g = sas ? 1 : smooth(span(t, 0.2, 1.7)), lay = (m, dz) => edge.map(([a]) => { const r = 1.38 * m * (0.5 + 0.5 * g); return P([r * Math.cos(a), r * Math.sin(a), 0.12 + dz]) })
        if (g > 0) { soft(ctx, lay(1.03, 0)); ctx.fillStyle = css(kokt.shade); ctx.fill(); for (const [m, z] of [[0.97, 0.06], [0.8, 0.25], [0.58, 0.48], [0.34, 0.62]]) { soft(ctx, lay(m, z * g)); ctx.fillStyle = css(mixRgb(kokt.shade, kokt.base, 0.45 + z * 0.8)); ctx.fill() } }
      }
      for (const p of pasta.filter((x) => t >= x.born).sort((a, b) => b.y - b.z * 0.75 - (a.y - a.z * 0.75) || 0)) {
        const [f, z] = fall(p.born, p.y, p.z), spin = (1 - f) * 4
        if (ris) { const a = P([p.x, p.y, z]), b = P([p.x + 0.17 * Math.cos(p.d + spin), p.y + 0.17 * Math.sin(p.d + spin), z]); limb(ctx, [a, b], [0.045, 0.04], css(kokt.shade)); limb(ctx, [a, b], [0.036, 0.032], css(kokt.light), 0, -0.006 * a[3], -0.012 * a[3]); continue }
        if (bit) { const a = P([p.x, p.y, z + 0.12]); blobs(ctx, [{ x: a[0], y: a[1], k: a[3], r: 0.4, shape: shapeOf('bit', Math.floor(p.d * 9)), rot: p.d + spin, col: kokt }]); continue }
        if (lang) { strand(ctx, [p.x * 0.82, p.y * 0.82, z], [Math.cos(p.d + spin), Math.sin(p.d + spin)], 0.55, 0.05, kokt, p.d * 7); continue }
        tube(ctx, [p.x, p.y, z], [Math.cos(p.d + spin) * Math.cos(p.tip), Math.sin(p.d + spin) * Math.cos(p.tip), Math.sin(p.tip)], ...tubeR, kokt)
      }
      // The dish spreads over it and runs down where it likes.
      const g = sas ? smooth(span(t, 0.8, 2)) : 0
      if (g > 0) {
        const lay = (m, dz) => edge.map(([a, q]) => { const r = 1.12 * g * m * q; return P([r * Math.cos(a), r * Math.sin(a), top(r) + dz]) })
        soft(ctx, lay(1.01, -0.06)); ctx.fillStyle = css(sas.shade); ctx.fill()
        soft(ctx, lay(1, 0.02)); ctx.fillStyle = css(sas.base); ctx.fill()
        const r2 = random(44); ctx.lineCap = 'round'
        for (let i = 0; i < 9; i++) { const a = r2() * 7, q = (0.3 + r2() * 0.75) * g, n = 0.12 + r2() * 0.2; path(ctx, range(-n, n, 6).map((v) => P([q * Math.cos(a + v), q * Math.sin(a + v), top(q) + 0.05])), false); ctx.strokeStyle = css(sas.light); ctx.globalAlpha = 0.7; ctx.lineWidth = 0.045 * P([0, 0, 0])[3]; ctx.stroke(); ctx.globalAlpha = 1 }
      }
      const live = korn.filter((x) => t >= x.born).sort((a, b) => b.y - a.y).map((x) => { const f = clamp((t - x.born) / 0.18), p = P([x.x, x.y, top(x.q) + 0.1]); return { x: p[0], y: p[1] - (1 - f) * 0.25 * p[3], k: p[3], r: x.r * (0.5 + 0.5 * f), shape: x.shape, rot: x.rot, col: x.col } })
      blobs(ctx, live)
      if (slide(t) < 1) {
        const hd = head(t), tip = smooth(span(t, 0.6, 0.9)), left = 1 - smooth(span(t, 0.95, 1.8)), hand = [hd[0] + 0.4 * W, hd[1] - (0.1 + 0.05 * tip) * W]
        const load = (k) => { if (left < 0.05) return; blobs(ctx, [{ x: hd[0], y: hd[1] - 0.05 * k * (1 - tip), k, r: 0.5 * Math.sqrt(left), shape: wobble(8, 24, 0.06), rot: 0, col: sas }]); const r3 = random(9); if (Object.keys(bitar).length) blobs(ctx, Array.from({ length: Math.round(16 * left) }, () => { const a = r3() * 7, q = Math.sqrt(r3()) * 0.36 * Math.sqrt(left); return { x: hd[0] + q * 1.2 * Math.cos(a) * k, y: hd[1] + (q * 0.8 * Math.sin(a) - 0.08 * (1 - tip)) * k, k, r: 0.1, shape: shapeOf(UTSEENDE[Object.keys(bitar)[0]].form, Math.floor(r3() * 9)), rot: r3() * 7, col: colour({ fart: r3() }, UTSEENDE[Object.keys(bitar)[0]], 1, { on: 0.9, colour: sas }) } })) }
        if (t > 0.8 && t < 1.85) { // what runs off the ladle
          const end = P([0, 0, top(0)])
          stream(ctx, hd, end, sas, t, { head: span(t, 0.8, 0.98), tail: span(t, 1.7, 1.85), wide: 0.13 + 0.12 * left })
        }
        spoon(ctx, hd, hand, load, { r: 0.46, arm: at(1.3, 0.62) })
      }
      for (const x of flis) {
        if (t < x.born) continue
        const v = UTSEENDE[topp], [f, z] = fall(x.born, x.y, top(x.q) + 0.17), a = x.rot + (1 - f) * 5, p = P([x.x, x.y, z]), k = p[3]
        const q = [[p[0] - Math.cos(a) * x.n * k, p[1] - Math.sin(a) * x.n * 0.7 * k], [p[0] + Math.cos(a) * x.n * k, p[1] + Math.sin(a) * x.n * 0.7 * k]]
        ctx.lineCap = 'round'; path(ctx, q.map(([m, n]) => [m, n + 0.02 * k]), false); ctx.strokeStyle = css(v.shade); ctx.lineWidth = 0.055 * k; ctx.stroke(); path(ctx, q, false); ctx.strokeStyle = css(v.light); ctx.lineWidth = 0.036 * k; ctx.stroke()
      }
      steam(ctx, t, P([0, 0.3, 1]), 2, 0.75 * (sas ? smooth(span(t, 1.2, 2.6)) : 0.6 * smooth(span(t, 1, 2.4))))
      ctx.restore()
    },
  }
}
