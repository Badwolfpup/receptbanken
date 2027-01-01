/** The photo of a kind of goods, made ready: a small square, a packet on white with air round it, a photograph filling it. */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { kindPhoto } from '../../src/bankFiles.ts'
import { IMAGES_DIR } from './paths.ts'

type Canvas = { width: number; height: number; getContext(kind: '2d'): any; toBuffer(type: 'image/jpeg', quality: number): Buffer }
const { createCanvas, loadImage } = createRequire(new URL('../video-test/kod/ark.mjs', import.meta.url))('@napi-rs/canvas') as {
  createCanvas(w: number, h: number): Canvas
  loadImage(from: Buffer): Promise<{ width: number; height: number }>
}

/** Big enough for a card in the program and for three times the 64 points it has in Handla. */
const SIDE = 360
const AIR = 0.05
const WHITE = 244

export async function goodsPictureOf(bytes: Buffer): Promise<Buffer> {
  const image = await loadImage(bytes)
  const scale = Math.min(1, 1000 / Math.max(image.width, image.height))
  const [w, h] = [Math.round(image.width * scale), Math.round(image.height * scale)]
  const from = createCanvas(w, h)
  const read = from.getContext('2d')
  read.fillStyle = '#fff'
  read.fillRect(0, 0, w, h)
  read.drawImage(image, 0, 0, w, h)
  const { data } = read.getImageData(0, 0, w, h) as { data: Uint8ClampedArray }
  const white = (x: number, y: number): boolean => [0, 1, 2].every((c) => data[(y * w + x) * 4 + c]! >= WHITE)

  const out = createCanvas(SIDE, SIDE)
  const draw = out.getContext('2d')
  draw.imageSmoothingQuality = 'high'
  draw.fillStyle = '#fff'
  draw.fillRect(0, 0, SIDE, SIDE)
  const packet = [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].filter(([x, y]) => white(x!, y!)).length >= 3
  if (packet) {
    const xs = [...Array(w).keys()].filter((x) => { for (let y = 0; y < h; y++) if (!white(x, y)) return true; return false })
    const ys = [...Array(h).keys()].filter((y) => { for (let x = 0; x < w; x++) if (!white(x, y)) return true; return false })
    const [x0, y0, bw, bh] = [xs[0] ?? 0, ys[0] ?? 0, (xs.at(-1) ?? w - 1) - (xs[0] ?? 0) + 1, (ys.at(-1) ?? h - 1) - (ys[0] ?? 0) + 1]
    const fit = (SIDE * (1 - 2 * AIR)) / Math.max(bw, bh)
    draw.drawImage(from, x0, y0, bw, bh, (SIDE - bw * fit) / 2, (SIDE - bh * fit) / 2, bw * fit, bh * fit)
  } else {
    const side = Math.min(w, h)
    draw.drawImage(from, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIDE, SIDE)
  }
  return out.toBuffer('image/jpeg', 84)
}

export async function saveGoodsPicture(kind: string, bytes: Buffer, root = IMAGES_DIR): Promise<string> {
  const file = kindPhoto(kind)
  if (!file) throw new Error(`"${kind}" är ingen bild: den skrivs foto-<kategori>-<bild>`)
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  const made = await goodsPictureOf(bytes)
  if (!existsSync(path) || !readFileSync(path).equals(made)) writeFileSync(path, made)
  return path
}
