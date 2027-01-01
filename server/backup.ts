/**
 * Everything of the user's in one file, to keep somewhere else or take to another computer: the
 * bank's JSON and its pictures.
 * Gzipped JSON, so it needs no library and can be opened by anyone who has to.
 */
import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { readText, writeAtomic } from '../scripts/lib/files.ts'
import { ROOT } from '../scripts/lib/paths.ts'
import { DIRS, FILES, isPicture, isText, PICTURES } from '../src/bankFiles.ts'
import {
  BreakfastConfigSchema, CatalogShelfSchema, PantryIngredientSchema, PlanSchema, ProfileSchema, RecipeQueueSchema,
  RecipeSchema, ShoppingExtrasSchema, WantedSchema, WeightLogSchema,
} from '../src/schema.ts'
import { OpenedSchema, SearchesSchema } from '../src/foundList.ts'
import { SettingsSchema } from '../src/settingsSchema.ts'
import { saveCopy } from './copies.ts'
import { say } from '../src/language.ts'

const BackupSchema = z.object({
  format: z.literal('receptbanken-kopia'),
  version: z.literal(1),
  /** ISO time it was saved. */
  saved: z.string(),
  texts: z.record(z.string(), z.string()),
  /** Base64. */
  pictures: z.record(z.string(), z.string()),
})
type Backup = z.infer<typeof BackupSchema>

export const filesIn = (dir: string): string[] =>
  existsSync(join(ROOT, dir))
    ? readdirSync(join(ROOT, dir), { withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${dir}/${f.name}`)
    : []
/** Every file of text the bank has. */
export const bankTexts = (): string[] => [...FILES.filter((f) => existsSync(join(ROOT, f))), ...DIRS.flatMap(filesIn).filter(isText)]

/** The browser's own gzip, which node has too: the phone runs this as well. `most` is where it stops unpacking. */
async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, most = Infinity): Promise<Buffer> {
  const parts: Uint8Array[] = []
  let size = 0
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream as DecompressionStream).getReader()
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    parts.push(part.value)
    size += part.value.length
    if (size > most) throw new Error(say('För stor'))
  }
  return Buffer.concat(parts)
}

export async function makeBackup(): Promise<Buffer> {
  const backup: Backup = { format: 'receptbanken-kopia', version: 1, saved: new Date().toISOString(), texts: {}, pictures: {} }
  for (const path of bankTexts()) backup.texts[path] = readText(join(ROOT, path))
  for (const path of PICTURES.flatMap(filesIn).filter(isPicture))
    backup.pictures[path] = readFileSync(join(ROOT, path)).toString('base64')
  return through(Buffer.from(JSON.stringify(backup)), new CompressionStream('gzip'))
}

/** Throws when a file from somewhere else is not what its name says. */
export function checkText(path: string, text: string): void {
  const content: unknown = JSON.parse(text)
  if (path.startsWith('data/recipes/')) RecipeSchema.parse(content)
  if (path.startsWith('data/ingredients/')) PantryIngredientSchema.parse(content)
  if (path.startsWith('data/katalog/')) CatalogShelfSchema.parse(content)
  if (path.startsWith('data/oppnade/')) OpenedSchema.parse(content)
  CHECKS[path]?.parse(content)
}
const CHECKS: Readonly<Record<string, z.ZodType>> = {
  'data/plan.json': PlanSchema,
  'data/weight.json': WeightLogSchema,
  'data/inkopslista.json': ShoppingExtrasSchema,
  'data/onskade-varor.json': WantedSchema,
  'data/receptko.json': RecipeQueueSchema,
  'data/sokningar.json': SearchesSchema,
  'data/frukost.json': BreakfastConfigSchema,
  'data/profile.json': ProfileSchema,
  'data/installningar.json': SettingsSchema,
}

/** 1 GB unpacked: far above any bank, and an end to a file made to fill the memory. */
const MAX_UNPACKED = 1024 ** 3

/** Checked in full before anything is touched: throws what the user can read. */
async function openBackup(file: Buffer): Promise<Backup> {
  let backup: Backup
  try {
    backup = BackupSchema.parse(JSON.parse((await through(file, new DecompressionStream('gzip'), MAX_UNPACKED)).toString('utf8')))
  } catch {
    throw new Error(say('Det här är ingen säkerhetskopia från Receptbanken, eller så är filen skadad.'))
  }
  // What "Nytt att hämta" remembered, in a file from before 2026-12-29: there is no such thing any more.
  backup.texts = Object.fromEntries(Object.entries(backup.texts).filter(([p]) => !p.startsWith('data/hamtat/')))
  const stray = [...Object.keys(backup.texts).filter((p) => !isText(p)), ...Object.keys(backup.pictures).filter((p) => !isPicture(p))]
  if (stray.length > 0) throw new Error(say('Kopian innehåller något som inte hör dit: {0}', stray[0]))
  for (const [path, text] of Object.entries(backup.texts)) {
    try {
      checkText(path, text)
    } catch {
      throw new Error(say('Kopian går inte att läsa in: {0} är skadad eller kommer från en nyare version av programmet.', path))
    }
  }
  return backup
}

export type BackupInfo = { saved: string; recipes: number }

export async function lookAtBackup(file: Buffer): Promise<BackupInfo> {
  const { saved, texts } = await openBackup(file)
  return { saved, recipes: Object.keys(texts).filter((p) => p.startsWith('data/recipes/')).length }
}

/** The bank becomes what is in the file. What it was is copied to kopior/ first. */
export async function readBackup(file: Buffer): Promise<BackupInfo> {
  const { texts, pictures } = await openBackup(file)
  saveCopy(ROOT, 'inlast-kopia')
  for (const [path, base64] of Object.entries(pictures)) writeAtomic(join(ROOT, path), Buffer.from(base64, 'base64'))
  for (const [path, text] of Object.entries(texts)) writeAtomic(join(ROOT, path), text)
  // Last, so a stop halfway leaves too much and never too little. Pictures nothing names stay: they harm nobody.
  for (const path of [...DIRS.flatMap(filesIn).filter(isText), ...FILES]) {
    if (!(path in texts) && existsSync(join(ROOT, path))) unlinkSync(join(ROOT, path))
  }
  return lookAtBackup(file)
}
