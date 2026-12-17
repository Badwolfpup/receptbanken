/** The swappable parts on disk: data/marinader/<id>.json and data/saser/<id>.json (see src/parts.ts). */

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR } from './paths.ts'
import { MarinadeSchema, SauceSchema, type Marinade, type Sauce } from '../../src/schema.ts'
import { PARTS, type PartKind } from '../../src/parts.ts'

export const partDir = (kind: PartKind): string => join(DATA_DIR, PARTS[kind].dir)
/** Photos go to data/images/<dir>/, the same folder name. */
export const partImageSubdir = (kind: PartKind): string => PARTS[kind].dir
export const partPath = (kind: PartKind, id: string): string => join(partDir(kind), `${id}.json`)

type FileOf<K extends PartKind> = K extends 'marinade' ? Marinade : Sauce
const schemaOf = (kind: PartKind) => (kind === 'marinade' ? MarinadeSchema : SauceSchema)

/** Every part of a kind, by name. Throws on a file that does not parse — validate reports which. */
export function loadParts<K extends PartKind>(kind: K): FileOf<K>[] {
  const dir = partDir(kind)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => schemaOf(kind).parse(JSON.parse(readFileSync(join(dir, f), 'utf8'))) as FileOf<K>)
    .sort((a, b) => a.name.localeCompare(b.name, 'sv'))
}

export function loadPart<K extends PartKind>(kind: K, id: string): FileOf<K> | null {
  const path = partPath(kind, id)
  return existsSync(path) ? (schemaOf(kind).parse(JSON.parse(readFileSync(path, 'utf8'))) as FileOf<K>) : null
}

export function savePart<K extends PartKind>(kind: K, part: FileOf<K>): FileOf<K> {
  mkdirSync(partDir(kind), { recursive: true })
  const valid = schemaOf(kind).parse(part) as FileOf<K>
  const path = partPath(kind, valid.id)
  writeFileSync(`${path}.tmp`, `${JSON.stringify(valid, null, 2)}\n`)
  renameSync(`${path}.tmp`, path)
  return valid
}
