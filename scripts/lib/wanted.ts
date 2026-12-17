import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { WantedSchema, type Wanted } from '../../src/schema.ts'
import { WANTED_PATH } from './paths.ts'

export const readWanted = (): Wanted =>
  existsSync(WANTED_PATH)
    ? WantedSchema.parse(JSON.parse(readFileSync(WANTED_PATH, 'utf8')))
    : { schemaVersion: 1, added: [], done: [] }

export function writeWanted(wanted: Wanted): void {
  const tmp = `${WANTED_PATH}.tmp`
  writeFileSync(tmp, `${JSON.stringify(WantedSchema.parse(wanted), null, 2)}\n`)
  renameSync(tmp, WANTED_PATH)
}
