/** The files of src/foundList.ts, one per recipe opened in Hitta recept and not added yet. */
import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { OPENED_SLUG, OpenedSchema, type Opened } from '../../src/foundList.ts'
import { writeJson } from './files.ts'
import { DATA_DIR } from './paths.ts'

const DIR = join(DATA_DIR, 'oppnade')
const pathOf = (slug: string): string => join(DIR, `${slug}.json`)

/** Null when it is not there, or is not what it should be: then it is fetched again. */
export function readOpened(slug: string): Opened | null {
  if (!OPENED_SLUG.test(slug) || !existsSync(pathOf(slug))) return null
  try {
    return OpenedSchema.parse(JSON.parse(readFileSync(pathOf(slug), 'utf8')))
  } catch {
    return null
  }
}
export const allOpened = (): Opened[] =>
  existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')).flatMap((f) => readOpened(f.slice(0, -5)) ?? []) : []
export const writeOpened = (opened: Opened): void => writeJson(pathOf(opened.slug), OpenedSchema.parse(opened))
export function dropOpened(slug: string): void {
  if (OPENED_SLUG.test(slug) && existsSync(pathOf(slug))) unlinkSync(pathOf(slug))
}
