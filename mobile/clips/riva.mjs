/** Grating: up and down against a box grater, the shreds in a growing heap at its foot. */
import { P, W, camera, clamp, css, lerp, limb, path, px, random, rgb, size, smooth, span } from './bas.mjs'
import { table } from './lok.mjs'
import { blobs, shapeOf } from './panna.mjs'
import { at, fist } from './redskap.mjs'
import { UTSEENDE } from './utseende.mjs'

const LANGD = 4.8, VARV = 0.62
/** What is held against it: how thick, and its outside where that is another colour. */
const HELT = { morot: { r: 0.27 }, zucchini: { r: 0.34, skal: { base: rgb('#4f8a3c'), light: rgb('#8fbd68'), shade: rgb('#2f5a26') } },
  gurka: { r: 0.3, skal: { base: rgb('#3f8a3a'), light: rgb('#8cc870'), shade: rgb('#245224') } }, lok: { r: 0.42 }, ost: { r: 0.44 }, parmesan: { r: 0.42 }, ingefara: { r: 0.24 },
  potatis: { r: 0.4 }, sotpotatis: { r: 0.4 }, palsternacka: { r: 0.27 }, rotfrukter: { r: 0.44 }, rodbetor: { r: 0.4 } }
export const RIVBART = Object.keys(HELT)

export function riva(id) {
  const u = UTSEENDE[id], held = HELT[id], out = held.skal ?? u, rnd = random(33)
  const heap = Array.from({ length: 170 }, (_, i) => {
    const f = i / 170, a = rnd() * 7, q = Math.sqrt(rnd()) * lerp(1.25, 0.5, f)
    return { x: 0.1 + q * 1.15 * Math.cos(a), y: -0.95 + q * 0.62 * Math.sin(a), z: 0.06 + 0.5 * f * (1 - q / 1.4), r: 0.13 + rnd() * 0.05, n: Math.floor(rnd() * 50), rot: rnd() * 7, born: 0.45 + 3.7 * f, fran: rnd() }
  })
  const lift = (t) => 0.5 + 0.5 * Math.cos((Math.max(0, t - 0.35) / VARV) * Math.PI * 2)
  return {
    langd: LANGD, ruta: [-0.02, 0.3, 1.06],
    draw(ctx, t, w, h) {
      size(w, h); camera({ az: 0, el: 34, zoom: 0.225, target: [0, 0, 0.75], middle: 0.5 })
      ctx.save(); ctx.lineJoin = 'round'
      table(ctx)
      const face = (x, z) => P([x * lerp(1.05, 0.78, z / 2.9), 0.55 + z * 0.1, z]), k = P([0, 0.4, 1])[3]
      path(ctx, [P([-1.2, 0.2, 0]), P([1.2, 0.2, 0]), P([2.3, 1.5, 0]), P([0.1, 1.5, 0])]); ctx.fillStyle = 'rgba(96,56,18,0.32)'; ctx.fill()
      // The side that is seen, then the front with its holes.
      path(ctx, [face(1, 0), face(1, 2.9), P([1.0, 1.4, 2.9]), P([1.42, 1.4, 0])]); ctx.fillStyle = '#7f8c90'; ctx.fill()
      const a = face(-1, 2), b = face(1, 1), g = ctx.createLinearGradient(a[0], a[1], b[0], b[1])
      for (const [s, c] of [[0, '#b7c3c6'], [0.3, '#eef3f3'], [0.6, '#c3ced1'], [1, '#98a6aa']]) g.addColorStop(s, c)
      path(ctx, [face(-1, 0), face(1, 0), face(1, 2.9), face(-1, 2.9)]); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#77858a'; ctx.lineWidth = 2 * px(); ctx.stroke()
      for (let r = 0; r < 9; r++) for (let c = 0; c < 5 + (r % 2); c++) {
        const p = face(-0.72 + (c + (r % 2 ? 0 : 0.5)) * 0.29, 0.45 + r * 0.25)
        ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.085 * p[3], 0.05 * p[3], 0, 0, 7); ctx.fillStyle = '#5d6b70'; ctx.fill()
        ctx.beginPath(); ctx.ellipse(p[0], p[1] + 0.025 * p[3], 0.085 * p[3], 0.045 * p[3], 0, 0.1, Math.PI - 0.1); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.028 * p[3]; ctx.stroke()
      }
      const top = [face(-0.72, 2.9), face(-0.6, 3.35), face(0.6, 3.35), face(0.72, 2.9)]
      limb(ctx, top, [0.1, 0.11, 0.11, 0.1], '#2b1d17', 1.5 * px()); limb(ctx, top, [0.1, 0.11, 0.11, 0.1], '#4a342a'); limb(ctx, top.slice(1, 3), [0.03, 0.03], '#7a5c4c', 0, 0, -0.04 * k)
      // The heap, and what is on its way down to it.
      ctx.fillStyle = 'rgba(96,56,18,0.24)'; ctx.beginPath()
      for (const s of heap) if (t > s.born + 0.3) { const p = P([s.x + 0.06, s.y, 0]); ctx.moveTo(p[0] + 0.2 * p[3], p[1]); ctx.ellipse(p[0], p[1], 0.2 * p[3], 0.1 * p[3], 0, 0, 7) }
      ctx.fill()
      const z = 0.75 + 1.65 * lift(t), end = 1 - smooth(span(t, LANGD - 0.6, LANGD - 0.1))
      const lying = [], air = []
      for (const s of heap) {
        const f = clamp((t - s.born) / 0.34); if (f <= 0) continue
        const col = held.skal && s.n % 6 === 0 ? held.skal : u, p = P([s.x, s.y, s.z]), q = face((s.fran - 0.5) * 0.9, 0.7 + s.fran)
        ;(f < 1 ? air : lying).push({ x: lerp(q[0], p[0], f), y: lerp(q[1], p[1], f * f), k: p[3], r: s.r, shape: shapeOf('riven', s.n), rot: s.rot + (1 - f) * 4, col, d: s.y - s.z })
      }
      blobs(ctx, lying.sort((p, q) => q.d - p.d)); blobs(ctx, air)
      // Held at a slant against it, shorter and shorter.
      if (end > 0) {
        const m = face(-0.05, z), aw = (1 - end) * 0.9 * W, left = 1.25 - 0.5 * (t / LANGD), tip = [m[0] + aw, m[1], 0, m[3]], ang = 0.62, back = [tip[0] + Math.cos(ang) * left * k, tip[1] + Math.sin(ang) * left * k, 0, k]
        const grip = fist([lerp(tip[0], back[0], 0.72), lerp(tip[1], back[1], 0.72), 0, k * 0.95], tip, at(1.35, 1.3), { mirror: -1 })
        ctx.beginPath(); ctx.ellipse(tip[0] - 0.05 * k, tip[1] + 0.12 * k, held.r * 1.2 * k, held.r * k, 0, 0, 7); ctx.fillStyle = 'rgba(30,40,44,0.3)'; ctx.fill()
        grip.under(ctx)
        limb(ctx, [tip, back], [held.r, held.r * 1.08], css(out.shade), 1.3 * px()); limb(ctx, [tip, back], [held.r * 0.84, held.r * 0.92], css(out.base), 0, -0.03 * k, -0.04 * k); limb(ctx, [tip, back], [held.r * 0.2, held.r * 0.22], css(out.light), 0, -0.08 * k, -0.13 * k)
        ctx.beginPath(); ctx.ellipse(tip[0], tip[1], held.r * 0.72 * k, held.r * 0.98 * k, ang, 0, 7); ctx.fillStyle = css(u.light); ctx.fill()
        grip.over(ctx)
      }
      ctx.restore()
    },
  }
}
