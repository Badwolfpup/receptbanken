/**
 * The desktop program's icon (desktop/ikon.ico) and the phone app's from src/logga.svg: PNGs for Android 7 (one shape each) — Android 8 and later
 * draw res/drawable/ic_launcher_foreground.xml, the same shapes written as a vector — and the
 * picture shown while the app starts. Run after changing the logo, then change the vector too:
 *   node scripts/logga.mjs [prov.png]     # needs `npm install` in scripts/video-test/kod
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { createCanvas, loadImage } = createRequire(new URL('./video-test/kod/ark.mjs', import.meta.url))('@napi-rs/canvas')
const RES = new URL('../mobile/android/app/src/main/res/', import.meta.url), CREAM = '#fbefc6'
const svg = readFileSync(new URL('../src/logga.svg', import.meta.url), 'utf8')
const logo = await loadImage(Buffer.from(svg.slice(svg.indexOf('<svg')).replace('<svg', '<svg width="1024" height="1024"').replace('rx="17"', 'rx="0"')))
const draw = (w, h, side, round) => {
  const c = createCanvas(w, h), x = c.getContext('2d')
  if (round === undefined) { x.fillStyle = CREAM; x.fillRect(0, 0, w, h) }
  else { x.beginPath(); if (round) x.arc(w / 2, h / 2, w * 0.46, 0, 7); else x.roundRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88, w * 0.2); x.clip() }
  x.drawImage(logo, (w - side) / 2, (h - side) / 2, side, side)
  return c
}
const save = (c, path) => writeFileSync(new URL(path, RES), c.toBuffer('image/png'))
for (const [d, s] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  save(draw(s, s, s * 0.95, false), `mipmap-${d}/ic_launcher.png`)
  save(draw(s, s, s * 0.95, true), `mipmap-${d}/ic_launcher_round.png`)
}
for (const dir of readdirSync(RES).filter((d) => d.startsWith('drawable'))) {
  if (!readdirSync(new URL(`${dir}/`, RES)).includes('splash.png')) continue
  const old = await loadImage(readFileSync(new URL(`${dir}/splash.png`, RES)))
  save(draw(old.width, old.height, Math.min(old.width, old.height) * 0.4), `${dir}/splash.png`)
}
if (process.argv[2]) {
  // What the phone will show, read from the vector itself: round, rounded, and in the phone's own colour.
  const xml = (f) => readFileSync(new URL(`drawable/${f}.xml`, RES), 'utf8')
  const toSvg = (s) => s.slice(s.indexOf('<vector')).replace(/<vector[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" width="864" height="864" viewBox="0 0 108 108">').replace('</vector>', '</svg>')
    .replace(/<group([^>]*)>/g, (_, a) => { const v = (n, d) => Number(new RegExp(`android:${n}="([^"]*)"`).exec(a)?.[1] ?? d); return `<g transform="translate(${v('translateX', 0)} ${v('translateY', 0)}) rotate(${v('rotation', 0)} ${v('pivotX', 0)} ${v('pivotY', 0)}) scale(${v('scaleX', 1)})">` })
    .replaceAll('</group>', '</g>').replace(/#FF([0-9A-F]{6})/g, '#$1').replace('android:fillType="evenOdd"', 'fill-rule="evenodd"')
    .replaceAll('android:pathData', 'd').replace(/android:(fill|stroke)Color/g, '$1').replaceAll('android:strokeWidth', 'stroke-width').replaceAll('android:strokeLineCap', 'stroke-linecap').replaceAll('android:strokeLineJoin', 'stroke-linejoin')
    .replace(/<path (?![^>]*fill=)/g, '<path fill="none" ')
  const c = createCanvas(1240, 420), x = c.getContext('2d'); x.fillStyle = '#7fa3a0'; x.fillRect(0, 0, 1240, 420)
  let at = 20
  for (const [f, bg, round, s] of [['ic_launcher_foreground', CREAM, true, 380], ['ic_launcher_foreground', CREAM, false, 380], ['ic_launcher_monochrome', '#d8e6da', true, 240], ['ic_launcher_foreground', CREAM, true, 72]]) {
    const im = await loadImage(Buffer.from(toSvg(xml(f)))), m = s * 0.25
    x.save(); x.beginPath(); if (round) x.arc(at + s / 2, 20 + s / 2, s / 2, 0, 7); else x.roundRect(at, 20, s, s, s * 0.24); x.clip()
    x.fillStyle = bg; x.fillRect(at, 20, s, s); x.drawImage(im, at - m, 20 - m, s * 1.5, s * 1.5); x.restore(); at += s + 20
  }
  x.drawImage(draw(48, 48, 45.6, true), at, 100)
  writeFileSync(process.argv[2], c.toBuffer('image/png'))
}
// The desktop program's icon: an .ico is a list of PNGs, one for each size Windows draws.
{
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const pngs = sizes.map((s) => draw(s, s, s * 0.95, false).toBuffer('image/png'))
  const head = Buffer.alloc(6 + 16 * sizes.length)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(sizes.length, 4)
  let offset = head.length
  sizes.forEach((s, i) => {
    const at = 6 + 16 * i
    head.writeUInt8(s % 256, at)
    head.writeUInt8(s % 256, at + 1)
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(pngs[i].length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += pngs[i].length
  })
  writeFileSync(new URL('../desktop/ikon.ico', import.meta.url), Buffer.concat([head, ...pngs]))
}
