/**
 * The photo of a kind of goods (2026-12-30, the user: real pictures; one for many varor, the text says which it is).
 *
 *   npx tsx scripts/varubild.ts                                     varor with no picture, and pictures nobody uses
 *   npx tsx scripts/varubild.ts foto-<kategori>-<bild> <källa> [id …]   makes it, and gives it to these varor or categories
 *
 * The source is a Willys code, a file or an address. Look at the picture afterwards: data/images/varor/<kategori>-<bild>.jpg.
 * A fresh thing as itself, meat and fish as the animal, the rest as a packet. The pictures are the shops': they stay in data/.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { kindPhoto } from '../src/bankFiles.ts'
import { writeAtomic } from './lib/files.ts'
import { saveGoodsPicture } from './lib/goods-picture.ts'
import { DATA_DIR, IMAGES_DIR } from './lib/paths.ts'
import { getListing } from './lib/willys.ts'

type Has = { id: string; name: string; kind?: string }
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const inFolder = (folder: string) => readdirSync(join(DATA_DIR, folder)).filter((f) => f.endsWith('.json')).map((f) => join(DATA_DIR, folder, f))
const single = [...inFolder('ingredients'), ...inFolder('katalog')]
const varor = join(DATA_DIR, 'varor.json')

const [kind, source, ...ids] = process.argv.slice(2)
if (!kind) {
  const all: Has[] = [...single.map(read), ...read(varor).goods]
  const used = new Set(all.map((x) => kindPhoto(x.kind)))
  for (const x of all) if (x.id !== 'vatten' && !existsSync(join(IMAGES_DIR, kindPhoto(x.kind) ?? 'ingen'))) console.log(`utan bild: ${x.id} (${x.name})`)
  for (const f of readdirSync(join(IMAGES_DIR, 'varor'))) if (!used.has(`varor/${f}`)) console.log(`används inte: ${f}`)
  process.exit()
}
if (!source || !/^foto(-[a-z0-9]+){2,}$/.test(kind)) throw new Error('npx tsx scripts/varubild.ts foto-<kategori>-<bild> <willyskod, fil eller adress> [id …]')

async function bytesOf(from: string): Promise<Buffer> {
  if (existsSync(from)) return readFileSync(from)
  const address = /^https:/.test(from) ? from : (await getListing(from)).imageUrl
  if (!address) throw new Error(`${from} har ingen bild hos Willys`)
  const answer = await fetch(address, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'image/jpeg,image/png' } })
  if (!answer.ok) throw new Error(`${address}: ${answer.status}`)
  return Buffer.from(await answer.arrayBuffer())
}
console.log(await saveGoodsPicture(kind, await bytesOf(source)))
const left = new Set(ids)
const give = (x: Has): boolean => left.delete(x.id) && ((x.kind = kind), true)
for (const path of single) {
  const x = read(path)
  if (ids.includes(x.id)) { left.delete(x.id); writeAtomic(path, `${JSON.stringify({ ...x, kind }, null, 2)}\n`) }
}
const goods = read(varor)
if (goods.goods.filter(give).length > 0) writeAtomic(varor, `${JSON.stringify(goods, null, 2)}\n`)
if (left.size > 0) throw new Error(`Finns inte: ${[...left].join(', ')}`)
