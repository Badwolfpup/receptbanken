/**
 * Anything cut into slices on the board, one scene for all of it: the food lies along x, the knife takes slice
 * after slice from its right end and they fall over each other. SKARS says what each food looks like.
 */
import { FWD, P, area, camera, clamp, css, dot, lerp, mixRgb, path, px, random, range, rgb, size, smooth, span } from './bas.mjs'
import { BOARD, DOWN, LEN, LIGHT, blade, edge, handle, holdingHand, knifePoint, rightHand, spine, stroke, table } from './lok.mjs'
import { soft } from './redskap.mjs'

const c = (base, light, shade) => ({ base: rgb(base), light: rgb(light), shade: rgb(shade) })
const round = (n = 32) => range(0, Math.PI * 2, n).slice(0, -1).map((a) => [Math.cos(a), Math.sin(a)])
const lump = (seed, wide, n = 32) => { const r = random(seed), p = [r() * 7, r() * 7]; return range(0, Math.PI * 2, n).slice(0, -1).map((a) => { const q = 1 + 0.07 * Math.sin(2 * a + p[0]) + 0.05 * Math.sin(3 * a + p[1]); return [Math.cos(a) * q * wide, Math.sin(a) * q] }) }
const mushroom = [[-0.26, -1], [0.26, -1], [0.29, -0.2], [0.6, -0.28], [0.98, -0.2], [1.06, 0.12], [0.92, 0.5], [0.58, 0.82], [0, 0.95], [-0.58, 0.82], [-0.92, 0.5], [-1.06, 0.12], [-0.98, -0.2], [-0.6, -0.28], [-0.29, -0.2]]
const ends = (soften) => (u, L) => Math.max(0.05, 1 - clamp((Math.abs(u) - (L - soften)) / soften) ** 2) ** 0.5
const dots = (n, seed, spread, r) => { const q = random(seed); return Array.from({ length: n }, () => { const a = q() * 7, d = Math.sqrt(q()) * spread; return [Math.cos(a) * d, Math.sin(a) * d, r * (0.6 + q())] }) }
const FLECKS = dots(26, 4, 0.82, 0.035), SEEDS = dots(16, 9, 0.5, 0.05)

const karna = (col, r) => (ctx, to) => { soft(ctx, round(20).map(([y, z]) => to(y * r, z * r))); ctx.fillStyle = col; ctx.fill() }
const karnor = (col, r, seed) => (ctx, to) => { karna(col, r)(ctx, to); for (let i = 0; i < 9; i++) { const a = i * 0.698, p = to(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.05 * p[3], 0.03 * p[3], a, 0, 7); ctx.fillStyle = seed; ctx.fill() } }
const ringar = (col) => (ctx, to) => { for (const r of [0.82, 0.62, 0.42, 0.22]) { soft(ctx, round(24).map(([y, z]) => to(y * r, z * r))); ctx.strokeStyle = col; ctx.lineWidth = 0.035 * to(0, 0)[3]; ctx.stroke() } }
const klyftor = (col, line) => (ctx, to) => { karna(col, 0.84)(ctx, to); for (let i = 0; i < 9; i++) { const a = i * 0.698; path(ctx, [to(0, 0), to(Math.cos(a) * 0.84, Math.sin(a) * 0.84)], false); ctx.strokeStyle = line; ctx.lineWidth = 0.04 * to(0, 0)[3]; ctx.stroke() } }
const strimmor = (col, w = 0.05) => (ctx, to) => { for (const z of [-0.5, 0, 0.5]) { path(ctx, range(-1.9, 1.9, 14).map((y) => to(y, z + 0.13 * Math.sin(y * 2.6 + z * 5))), false); ctx.strokeStyle = col; ctx.lineWidth = w * to(0, 0)[3]; ctx.stroke() } }

/** L half its length, R its radius, tjock the slice; `yta` paints the cut face with to(y, z) → screen. */
const SKARS = {
  korv: { L: 1.55, R: 0.66, tjock: 0.25, form: round(), skala: ends(0.55), skal: c('#b9513a', '#e08a68', '#7c2c20'), snitt: c('#efaa9a', '#f9c9bc', '#cf7f70'),
    yta(ctx, to) { for (const [y, z, r] of FLECKS) { const p = to(y, z); ctx.beginPath(); ctx.arc(p[0], p[1], r * 0.66 * p[3], 0, 7); ctx.fillStyle = r > 0.035 ? 'rgba(255,236,226,0.85)' : 'rgba(190,96,84,0.6)'; ctx.fill() } } },
  svamp: { L: 0.98, R: 0.85, tjock: 0.2, form: mushroom, skala: (u, L) => Math.max(0.12, 1 - (u / (L * 1.12)) ** 2) ** 0.45, skal: c('#eadbc0', '#fffaf0', '#b49c78'), snitt: c('#fbf4e4', '#ffffff', '#d8c7a6'),
    yta(ctx, to) { for (const m of [-1, 1]) { path(ctx, [[0.3, -0.12], [0.55, -0.06], [0.86, -0.02], [0.92, 0.08]].map(([y, z]) => to(y * m, z)), false); ctx.strokeStyle = '#a8855c'; ctx.lineWidth = 0.05 * to(0, 0)[3]; ctx.lineCap = 'round'; ctx.stroke() } } },
  kyckling: { L: 1.45, R: 0.62, tjock: 0.33, form: lump(3, 1.45), skala: ends(0.8), skal: c('#f0b3a2', '#fbd9cc', '#c98070'), snitt: c('#f6c5b8', '#fde2d8', '#dc9c8c'),
    yta(ctx, to) { for (const z of [-0.45, -0.1, 0.3]) { path(ctx, range(-1.05, 1.05, 10).map((y) => to(y, z + 0.09 * Math.sin(y * 3 + z * 9))), false); ctx.strokeStyle = 'rgba(255,240,232,0.8)'; ctx.lineWidth = 0.03 * to(0, 0)[3]; ctx.stroke() } } },
  paprika: { L: 1.05, R: 0.88, tjock: 0.22, form: range(0, Math.PI * 2, 40).slice(0, -1).map((a) => { const q = 0.94 + 0.07 * Math.cos(4 * a); return [Math.cos(a) * q, Math.sin(a) * q] }), skala: ends(0.45), skal: c('#d3322a', '#f8836a', '#8d1717'), snitt: c('#e2513f', '#f58c74', '#a72420'),
    yta(ctx, to, form) { soft(ctx, form.map(([y, z]) => to(y * 0.8, z * 0.8))); ctx.fillStyle = '#a5251e'; ctx.fill(); soft(ctx, form.map(([y, z]) => to(y * 0.76 + 0.02, z * 0.74 - 0.04))); ctx.fillStyle = '#c94433'; ctx.fill(); for (const [y, z, r] of SEEDS) { const p = to(y, z); ctx.beginPath(); ctx.arc(p[0], p[1], r * p[3], 0, 7); ctx.fillStyle = '#f7e6b8'; ctx.fill() } } },
  gurka: { L: 1.8, R: 0.5, tjock: 0.2, form: round(), skala: ends(0.4), skal: c('#3f8a3a', '#8cc870', '#245224'), snitt: c('#cfe6a4', '#eef8d2', '#9cc06c'), yta: karnor('#b7d684', 0.55, '#f3f8d8') },
  zucchini: { L: 1.7, R: 0.55, tjock: 0.22, form: round(), skala: ends(0.35), skal: c('#4c8a34', '#93c65f', '#2a5620'), snitt: c('#f1efc4', '#fdfce6', '#c8c98c'), yta: karnor('#e6e6a8', 0.5, '#fffce0') },
  aubergine: { L: 1.45, R: 0.74, tjock: 0.24, form: round(), skala: (u, L) => ends(0.6)(u, L) * lerp(0.75, 1, clamp((u + L) / (2 * L))), skal: c('#4a2352', '#8f5f9a', '#260d2d'), snitt: c('#f0e8c8', '#fdf9e6', '#c4b98c'), yta: karnor('#dccf9c', 0.62, '#b39a5c') },
  morot: { L: 1.8, R: 0.46, tjock: 0.2, form: round(), skala: (u, L) => ends(0.3)(u, L) * lerp(0.45, 1, clamp((u + L) / (2 * L))), skal: c('#e77a26', '#fbb36e', '#a94d10'), snitt: c('#f39a45', '#fdc78a', '#c86a1e'), yta: karna('#fbb860', 0.42) },
  palsternacka: { L: 1.7, R: 0.52, tjock: 0.22, form: round(), skala: (u, L) => ends(0.3)(u, L) * lerp(0.35, 1, clamp((u + L) / (2 * L))), skal: c('#e6d3a0', '#fbf0cd', '#ae9558'), snitt: c('#f6eccb', '#fffbea', '#cdbb85'), yta: karna('#eadaa4', 0.4) },
  potatis: { L: 1.15, R: 0.74, tjock: 0.24, form: lump(5, 1.12), skala: ends(0.75), skal: c('#d9b064', '#f5dc9c', '#9b7430'), snitt: c('#f5e09a', '#fdf3c8', '#ccac58'), yta() {} },
  sotpotatis: { L: 1.5, R: 0.66, tjock: 0.25, form: lump(8, 1.08), skala: ends(0.9), skal: c('#b0603e', '#dd9570', '#703319'), snitt: c('#f0924a', '#fbbd88', '#bb6222'), yta: karna('#f7a864', 0.55) },
  tomat: { L: 0.86, R: 0.86, tjock: 0.24, form: round(), skala: ends(0.8), skal: c('#d5301f', '#fa8a6c', '#8f1610'), snitt: c('#e4513a', '#f98f76', '#ab2316'),
    yta(ctx, to) { for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, r = range(0, 6.283, 14).map((v) => [0.52 * Math.cos(a) + 0.25 * Math.cos(v), 0.52 * Math.sin(a) + 0.25 * Math.sin(v)]); soft(ctx, r.map(([y, z]) => to(y, z))); ctx.fillStyle = '#c7321f'; ctx.fill(); for (const m of [-0.09, 0.09]) { const p = to(0.52 * Math.cos(a) + m, 0.52 * Math.sin(a) + m * 0.6); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.055 * p[3], 0.038 * p[3], a, 0, 7); ctx.fillStyle = '#f7df9a'; ctx.fill() } } } },
  purjolok: { L: 1.9, R: 0.42, tjock: 0.2, form: round(), skala: () => 1, skal: c('#cfe2a4', '#f4fadd', '#8db35c'), snitt: c('#e7f0c4', '#fbfdea', '#b4cc82'), yta: ringar('#9fc26a') },
  rodlok: { L: 0.85, R: 0.82, tjock: 0.2, form: round(), skala: ends(0.75), skal: c('#8e2a55', '#cf6f96', '#561432'), snitt: c('#f1d9e4', '#fdf3f8', '#c795b0'), yta: ringar('#a8436f') },
  lok: { L: 0.85, R: 0.82, tjock: 0.2, form: round(), skala: ends(0.75), skal: c('#f1e6bd', '#fffbe6', '#c2b27c'), snitt: c('#fbf6dd', '#ffffff', '#d6ca9a'), yta: ringar('#cfc48e') },
  selleri: { L: 1.9, R: 0.42, tjock: 0.2, form: [[-1, 0.4], [-0.8, -0.2], [-0.4, -0.6], [0, -0.72], [0.4, -0.6], [0.8, -0.2], [1, 0.4], [0.7, 0.45], [0.4, 0.05], [0, -0.1], [-0.4, 0.05], [-0.7, 0.45]], skala: () => 1, skal: c('#a9cf6c', '#e0f0b4', '#6f9a3c'), snitt: c('#d3e8a4', '#f2f9d8', '#a0c268'), yta() {} },
  vitkal: { L: 0.95, R: 0.95, tjock: 0.2, form: round(), skala: ends(0.85), skal: c('#c9dd94', '#eef6cd', '#8fae58'), snitt: c('#eff4cf', '#fdfeee', '#c0d08a'), yta: ringar('#c3d590') },
  apple: { L: 0.88, R: 0.86, tjock: 0.24, form: round(), skala: ends(0.75), skal: c('#c8382c', '#f38b74', '#821a14'), snitt: c('#fbf1cc', '#fffcec', '#d6c68c'), yta(ctx, to) { for (const m of [-1, 1]) { const p = to(m * 0.1, 0); ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.05 * p[3], 0.1 * p[3], m * 0.4, 0, 7); ctx.fillStyle = '#6d3f1c'; ctx.fill() } } },
  citron: { L: 0.98, R: 0.72, tjock: 0.22, form: round(), skala: ends(0.8), skal: c('#f0cf3a', '#fdee94', '#b8961c'), snitt: c('#fbf3b4', '#fffce0', '#d8c456'), yta: klyftor('#f6e26a', '#fffbd8') },
  lax: { L: 1.55, R: 0.5, tjock: 0.32, form: lump(12, 1.7), skala: ends(0.5), skal: c('#f08a5c', '#fdbf9d', '#b85630'), snitt: c('#f4976a', '#fdc8a8', '#c86a40'), yta: strimmor('rgba(255,226,206,0.9)') },
  fisk: { L: 1.55, R: 0.46, tjock: 0.32, form: lump(12, 1.7), skala: ends(0.5), skal: c('#f1e8da', '#ffffff', '#c5b69c'), snitt: c('#f8f2e8', '#ffffff', '#d6c9b2'), yta: strimmor('rgba(214,200,176,0.8)') },
  notkott: { L: 1.5, R: 0.62, tjock: 0.32, form: lump(6, 1.4), skala: ends(0.6), skal: c('#b03a3a', '#de8175', '#722024'), snitt: c('#c44c49', '#e68a7f', '#8c2c2f'), yta: strimmor('rgba(250,214,200,0.85)') },
  flask: { L: 1.6, R: 0.58, tjock: 0.3, form: lump(4, 1.15), skala: ends(0.7), skal: c('#e59a8c', '#fbcfc4', '#b56558'), snitt: c('#efaea0', '#fcd9cf', '#c97c6e'), yta: strimmor('rgba(255,240,232,0.8)') },
  bacon: { L: 1.6, R: 0.36, tjock: 0.26, form: [[-1.9, -0.8], [1.9, -0.8], [1.95, 0], [1.9, 0.8], [-1.9, 0.8], [-1.95, 0]], skala: () => 1, skal: c('#c85a58', '#f2b0a4', '#8a2e33'), snitt: c('#d9706a', '#f6bfb4', '#9e3d40'), yta: strimmor('#fbe3d6', 0.24) },
  ost: { L: 1.4, R: 0.68, tjock: 0.22, form: [[-1.1, -0.9], [1.1, -0.9], [1.12, 0], [1.1, 0.9], [-1.1, 0.9], [-1.12, 0]], skala: () => 1, skal: c('#f0c654', '#fde9a0', '#bb8f2a'), snitt: c('#f6d674', '#fff1ba', '#cda640'), yta(ctx, to) { for (const [y, z, r] of dots(9, 14, 0.75, 0.09)) { const p = to(y * 1.1, z); ctx.beginPath(); ctx.ellipse(p[0], p[1], r * p[3], r * 0.7 * p[3], 0, 0, 7); ctx.fillStyle = '#d3a93c'; ctx.fill() } } },
  brod: { L: 1.6, R: 0.76, tjock: 0.3, form: [[-1.15, -0.8], [1.15, -0.8], [1.22, 0.1], [1.05, 0.65], [0.5, 0.92], [-0.5, 0.92], [-1.05, 0.65], [-1.22, 0.1]], skala: ends(0.35), skal: c('#b8763a', '#e6b476', '#7a481c'), snitt: c('#f5e4bd', '#fff7e0', '#d2b27a'), yta(ctx, to) { for (const [y, z, r] of dots(40, 6, 0.85, 0.05)) { const p = to(y * 1.05, z * 0.9); ctx.beginPath(); ctx.ellipse(p[0], p[1], r * p[3], r * 0.6 * p[3], 0, 0, 7); ctx.fillStyle = 'rgba(205,170,105,0.7)'; ctx.fill() } } },
  blodpudding: { L: 1.5, R: 0.72, tjock: 0.3, form: [[-1.05, -0.85], [1.05, -0.85], [1.12, 0], [1.05, 0.85], [-1.05, 0.85], [-1.12, 0]], skala: ends(0.3), skal: c('#4f211b', '#85493d', '#2a0d0a'), snitt: c('#6a312a', '#97594e', '#40170f'), yta(ctx, to) { for (const [y, z, r] of FLECKS) { const p = to(y, z); ctx.beginPath(); ctx.arc(p[0], p[1], r * 0.8 * p[3], 0, 7); ctx.fillStyle = 'rgba(236,206,190,0.55)'; ctx.fill() } } },
  rodbeta: { L: 0.85, R: 0.8, tjock: 0.22, form: round(), skala: ends(0.75), skal: c('#7a1a3a', '#b5496c', '#450a1e'), snitt: c('#9c2450', '#cf5f86', '#651232'), yta: ringar('#7c163b') },
  avokado: { L: 1.2, R: 0.66, tjock: 0.24, form: round(), skala: (u, L) => ends(0.7)(u, L) * lerp(0.7, 1, clamp((u + L) / (2 * L))), skal: c('#4c6a2c', '#8aa858', '#2b3f17'), snitt: c('#cfdc7e', '#f1f6bd', '#9db14e'), yta: karna('#e9ec9c', 0.55) },
  banan: { L: 1.75, R: 0.4, tjock: 0.24, form: round(), skala: ends(0.6), skal: c('#f3e3a2', '#fffbdc', '#c6ab5a'), snitt: c('#fbf1c4', '#fffdea', '#dcc684'), yta: karna('#f0dfa0', 0.4) },
  salladslok: { L: 1.9, R: 0.3, tjock: 0.2, form: round(), skala: () => 1, skal: c('#7fb84e', '#c6e79a', '#477d28'), snitt: c('#dcefb8', '#f9fde6', '#a4ca72'), yta: ringar('#8cc05a') },
  baguette: { L: 2.0, R: 0.46, tjock: 0.55, bara: true, form: round(), skala: ends(0.7), skal: c('#eed9a8', '#fff4d8', '#b89a62'), snitt: c('#fbf2d8', '#fffdf2', '#dcc794'), yta() {} },
}
export const SKARBART = Object.keys(SKARS).filter((id) => !SKARS[id].bara)

const A0 = 0.35, PER = 0.44, TILT = 1.2
/** helt: only slits, the thing stays whole. */
export function skara(id, helt = false) {
  const f = SKARS[id], cz = -Math.min(...f.form.map((p) => p[1])) * f.R, x1 = 0.75, x0 = x1 - 2 * f.L, mid = (x0 + x1) / 2
  const s = (x) => f.skala(x - mid, f.L) * f.R
  const n = Math.min(9, Math.floor((2 * f.L - 0.5) / f.tjock)), cuts = Array.from({ length: n }, (_, i) => x1 - f.tjock * (i + 1)), END = A0 + PER * n
  const rnd = random(17), skew = cuts.map(() => [(rnd() - 0.5) * 0.16, TILT + (rnd() - 0.5) * 0.16])
  const shaded = (nrm, col) => { const l = dot(nrm, LIGHT); return css(l > 0.4 ? mixRgb(col.base, col.light, (l - 0.4) / 0.55) : mixRgb(col.shade, col.base, (l + 0.4) / 0.8)) }
  const face = (ctx, to) => {
    soft(ctx, f.form.map(([y, z]) => to(y, z))); ctx.fillStyle = css(f.snitt.base); ctx.fill()
    ctx.save(); ctx.clip(); f.yta(ctx, to, f.form); ctx.restore()
    soft(ctx, f.form.map(([y, z]) => to(y, z))); ctx.strokeStyle = css(f.skal.shade); ctx.lineWidth = 0.028 * to(0, 0)[3]; ctx.stroke()
  }
  function whole(ctx, from, to) {
    const N = 22, us = range(from, to, N), m = f.form.length, all = []
    for (let i = 0; i < N; i++) for (let j = 0; j < m; j++) {
      const [a, b] = [f.form[j], f.form[(j + 1) % m]], [u, v] = [us[i], us[i + 1]], [q, r] = [s(u), s(v)]
      const w = [[u, a[0] * q, cz + a[1] * q], [v, a[0] * r, cz + a[1] * r], [v, b[0] * r, cz + b[1] * r], [u, b[0] * q, cz + b[1] * q]]
      const e = w[1].map((x, k) => x - w[0][k]), g = w[3].map((x, k) => x - w[0][k]), nrm = [g[1] * e[2] - g[2] * e[1], g[2] * e[0] - g[0] * e[2], g[0] * e[1] - g[1] * e[0]].map((x) => -x), len = Math.hypot(...nrm) || 1, un = nrm.map((x) => x / len)
      if (dot(un, FWD) > 0.03) continue
      all.push([w.map(P), un])
    }
    all.sort((a, b) => b[0][0][2] - a[0][0][2])
    for (const [pts, un] of all) { path(ctx, pts); ctx.fillStyle = ctx.strokeStyle = shaded(un, f.skal); ctx.lineWidth = 1.8 * px(); ctx.fill(); ctx.stroke() }
    face(ctx, (y, z) => P([to, y * s(to), cz + z * s(to)]))
  }
  /** A slice that stands at x = k and has fallen `a` radians to the right; its shadow is drawn before all of them. */
  function slice(ctx, i, a, settle, shadow) {
    const k = cuts[i], r = s(k + f.tjock * 0.5), low = Math.min(...f.form.map((p) => p[1])) * r, [y0] = skew[i], sa = Math.sin(a), ca = Math.cos(a)
    const at = (y, z, w) => { const h = z * r - low; return P([k + 0.05 + settle * 0.12 + h * sa - w * ca + f.tjock * 0.82 * ca * 1, y * r + y0 * settle, 0.02 + h * ca + w * sa + settle * 0.05]) }
    const drop = f.form.map(([y, z]) => { const h = z * r - low; return P([k + 0.16 + h * sa + 0.06 + h * ca * 0.3, y * r + y0 * settle + 0.06 + h * ca * 0.2, 0]) })
    if (shadow) { path(ctx, drop); ctx.fillStyle = `rgba(96,56,18,${0.26 * settle})`; ctx.fill(); return }
    const T = f.tjock * 0.82
    for (let j = 0; j <= 5; j++) { soft(ctx, f.form.map(([y, z]) => at(y, z, (T * j) / 5))); ctx.fillStyle = css(mixRgb(f.skal.shade, f.skal.base, j / 5)); ctx.fill() }
    face(ctx, (y, z) => at(y * 0.97, z * 0.97, T))
  }
  const state = (t) => {
    const g = Math.max(0, (t - A0) / PER), i = Math.min(n - 1, Math.floor(g)), p = Math.min(1, g - i), st = { t, cut: i, knifeY: 0, knifeX: lerp(cuts[i], cuts[Math.min(i + 1, n - 1)], smooth((p - 0.7) / 0.3)) }
    st.lift = lerp(1.25, t < A0 ? 1 : stroke(p) * 1.45, smooth(span(t, 0, A0)))
    st.done = t < A0 ? 0 : i + (p >= DOWN ? 1 : 0)
    st.away = smooth(span(t, END, END + 0.7))
    if (st.away) { st.knifeX -= 1.2 * st.away; st.lift = 1.45 + 0.5 * st.away; st.knifeY = -3.8 * st.away }
    return st
  }
  return {
    langd: END + 0.8, ruta: [-0.02, 0.36, 1.1],
    draw(ctx, t, w, h) {
      size(w, h); camera({ az: 34, el: 40, zoom: 0.262, target: [0.12, 0.05, 0.3] })
      const st = state(t), end = helt ? x1 - 0.001 : st.done ? cuts[st.done - 1] : x1 - 0.001
      ctx.save(); ctx.lineJoin = 'round'
      table(ctx)
      // Shadows on the board: the food's, the knife's.
      ctx.save(); path(ctx, [[0, 2], [1, 2], [1, 3], [0, 3]].map(([a, b]) => P([BOARD[a], BOARD[b], 0]))); ctx.clip()
      const drop = ([x, y, z]) => P([x + z * 0.5, y + z * 0.5, 0])
      ctx.beginPath(); for (const x of range(x0, end, 24)) f.form.forEach(([y, z], j) => { const p = drop([x, y * s(x), cz + z * s(x)]); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]) })
      ctx.fillStyle = 'rgba(96,56,18,0.3)'; ctx.fill('nonzero')
      path(ctx, [...range(-1.5, LEN, 26).map((q) => drop(knifePoint(st, q, q < 0 ? 0.36 : edge(q)))), ...range(LEN, -1.5, 26).map((q) => drop(knifePoint(st, q, q < 0 ? 0.76 : spine(q))))])
      ctx.fillStyle = `rgba(96,56,18,${0.26 - 0.2 * clamp(st.lift)})`; ctx.fill(); ctx.restore()
      if (helt) {
        const k = st.away ? x1 - 0.001 : st.knifeX, slits = (a, b) => cuts.forEach((x, i) => { if (i >= st.done || x <= a || x >= b) return; const r = s(x), q = range(-0.35, 1.02, 9).map((v) => { const g = v * Math.PI * 0.5 + 0.2; return P([x + (id === 'baguette' ? -0.22 * Math.cos(g) : 0), -Math.cos(g) * r, cz + Math.sin(g) * r + 0.01]) }); ctx.lineCap = 'round'; path(ctx, q, false); ctx.strokeStyle = css(f.skal.shade); ctx.lineWidth = 0.1 * q[0][3]; ctx.stroke(); ctx.strokeStyle = css(f.snitt.base); ctx.lineWidth = 0.055 * q[0][3]; ctx.stroke() })
        whole(ctx, x0, k); slits(x0, k - 0.05); if (!st.away) { blade(ctx, st); if (k < x1 - 0.02) { whole(ctx, k, x1 - 0.001); slits(k + 0.02, x1) } }
      } else whole(ctx, x0, end)
      const top = (x, y) => { const r = s(x), v = y / (r || 1); return x > x0 && x < end ? cz + r * Math.sqrt(Math.max(0, 1 - Math.min(1, v * v))) * 0.95 : 0.14 }
      holdingHand(ctx, (t < A0 ? cuts[0] : lerp(cuts[0], cuts[n - 1], span(t, A0, END))) - 0.4 - st.away * 3, st.away, top)
      if (!st.away && !helt) blade(ctx, st)
      if (!helt) for (const shadow of [true, false]) for (let i = 0; i < st.done; i++) { const k = clamp((t - (A0 + PER * (i + DOWN))) / 0.3); slice(ctx, i, skew[i][1] * k * k, k, shadow) }
      if (st.away) blade(ctx, st)
      handle(ctx, st); rightHand(ctx, st)
      ctx.restore()
    },
  }
}
/** Chopped fine: the knife goes back and forth over the heap until the pieces are small. */
export function finhacka(id, look, shapeOf, blobs, mork) {
  const rnd = random(35), N = Math.min(210, Math.max(150, look.antal)), r1 = Math.min(0.105, (look.storlek[0] + look.storlek[1]) / 2), LANGD = 4.4, SLAG = 0.3, form0 = mork ?? 'bit'
  const bitar = Array.from({ length: N }, (_, i) => { const a = rnd() * 7, q = Math.sqrt(rnd()); return { x: q * Math.cos(a), y: q * Math.sin(a), h: rnd(), n: Math.floor(rnd() * 40), rot: rnd() * 7, stor: i < 26, f: rnd() } })
  return { langd: LANGD, ruta: [-0.02, 0.36, 1.1], draw(ctx, t, w, h) {
    size(w, h); camera({ az: 34, el: 40, zoom: 0.262, target: [0.12, 0.05, 0.3] }); ctx.save(); ctx.lineJoin = 'round'; table(ctx)
    const m = smooth(span(t, 0.4, 3.6)), i = Math.max(0, (t - 0.35) / SLAG), p = i % 1, away = smooth(span(t, 3.65, 4.3)), st = { knifeX: 0.95 * Math.sin(Math.min(t, 3.65) * 1.9 + 1.2) - 1.2 * away, knifeY: -0.55 - 3.6 * away, lift: lerp(1.2, 0.05 + stroke(p) * 0.75, smooth(span(t, 0, 0.35))) + away * 0.9 }
    const lista = bitar.map((b) => { const inn = b.stor ? 1 : smooth(clamp((m - b.f * 0.55) / 0.3)), r = b.stor ? lerp(0.27, r1 * 1.1, smooth(clamp((m - b.f * 0.35) / 0.55))) : r1 * inn, x = b.x * lerp(0.95, 1.15, m), y = b.y * lerp(0.7, 0.85, m), hopp = t > 0.35 && t < 3.65 && Math.abs(x - st.knifeX) < 0.3 ? 0.1 * stroke(p) * b.f : 0, q = P([x, y, 0.06 + b.h * lerp(0.42, 0.2, m) + hopp]); return { x: q[0], y: q[1], k: q[3], r, shape: shapeOf(r > r1 * 1.5 ? form0 : look.form, b.n), rot: b.rot + m * b.f * 2, col: look, d: q[2], wx: x } }).filter((b) => b.r > 0.01)
    ctx.fillStyle = 'rgba(96,56,18,0.22)'; ctx.beginPath(); for (const b of lista) { ctx.moveTo(b.x + b.r * 1.3 * b.k, b.y + 0.4 * b.r * b.k); ctx.ellipse(b.x + 0.2 * b.r * b.k, b.y + 0.4 * b.r * b.k, b.r * 1.1 * b.k, b.r * 0.8 * b.k, 0, 0, 7) } ctx.fill()
    lista.sort((a, b) => b.d - a.d); blobs(ctx, lista.filter((b) => b.wx <= st.knifeX)); blade(ctx, st); blobs(ctx, lista.filter((b) => b.wx > st.knifeX)); handle(ctx, st); rightHand(ctx, st); ctx.restore()
  } }
}
