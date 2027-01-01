/** What Hitta recept remembers, the same on every device (src/foundList.ts). */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { z } from 'zod'
import { writeJson } from '../scripts/lib/files.ts'
import { allOpened, dropOpened, readOpened, writeOpened } from '../scripts/lib/opened.ts'
import { DATA_DIR } from '../scripts/lib/paths.ts'
import { fetchedBefore, getRecipe } from '../scripts/lib/receptapi.ts'
import { isWritten, writtenHeads } from '../scripts/lib/written.ts'
import { KEEP, OPENED_SLUG, SearchesSchema, SHAPE, type Found, type OldFoundSchema } from '../src/foundList.ts'

const SEARCHES = join(DATA_DIR, 'sokningar.json')
type Search = z.infer<typeof SearchesSchema>['items'][number]
const latest = <T extends { at: string }>(all: readonly T[]): T[] => [...all].sort((a, b) => b.at.localeCompare(a.at))

function searches(): Search[] {
  if (!existsSync(SEARCHES)) return []
  const read = SearchesSchema.safeParse(JSON.parse(readFileSync(SEARCHES, 'utf8')))
  return read.success ? latest(read.data.items) : []
}
const writeSearches = (items: readonly Search[]) => writeJson(SEARCHES, { schemaVersion: 1, items: latest(items).slice(0, KEEP) })
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export function found(): Found {
  const opened = allOpened()
  const own = writtenHeads().map((w) => {
    const seen = opened.find((o) => o.slug === w.slug)
    return { slug: w.slug, title: w.title, source: w.source?.name ?? null, at: seen && seen.at > w.savedAt ? seen.at : w.savedAt, begun: !!seen?.changes, own: true }
  })
  const others = opened.filter((o) => !isWritten(o.slug)).map(({ slug, title, source, at, changes }) => ({ slug, title, source, at, begun: !!changes, own: false }))
  return { searches: searches().slice(0, KEEP).map((s) => s.q), waiting: latest([...own, ...others]) }
}

export const noteSearch = (q: string): void => writeSearches([{ q, at: new Date().toISOString() }, ...searches().filter((s) => !same(s.q, q))])
export const dropSearch = (q: string): void => writeSearches(searches().filter((s) => !same(s.q, q)))

/** The oldest beyond so many, and what was kept of an own recipe that is gone. */
function tidy(): void {
  const all = allOpened()
  const own = new Set(writtenHeads().map((w) => w.slug))
  const gone = [...all.filter((o) => isWritten(o.slug) && !own.has(o.slug)), ...latest(all.filter((o) => !isWritten(o.slug))).slice(KEEP)]
  for (const { slug } of gone) dropOpened(slug)
}

export async function noteOpened(slug: string): Promise<void> {
  if (!OPENED_SLUG.test(slug)) return
  const recipe = await getRecipe(slug)
  writeOpened({
    schemaVersion: 1, slug, title: recipe.title, source: recipe.source?.name ?? null, at: new Date().toISOString(),
    changes: readOpened(slug)?.changes ?? null,
    recipe: isWritten(slug) ? null : recipe,
  })
  tidy()
}

export function changesOf(slug: string): unknown {
  const changes = readOpened(slug)?.changes
  return changes?.shape === SHAPE ? changes.state : null
}
/** One that is gone, added or taken off the list on another device, does not come back for a change to it. */
export function keepChanges(slug: string, state: unknown): void {
  const opened = readOpened(slug)
  if (opened) writeOpened({ ...opened, changes: state === null ? null : { shape: SHAPE, state } })
}

/** Taken over once from what the page kept itself. What is here already is later. */
export function takeOld({ searches: old, opened }: z.infer<typeof OldFoundSchema>): void {
  const ago = (n: number) => new Date(Date.now() - (n + 1) * 60_000).toISOString()
  const here = searches()
  writeSearches([...here, ...old.filter((q) => !here.some((s) => same(s.q, q))).map((q, i) => ({ q, at: ago(i) }))])
  opened.forEach(({ slug, title, source, changes }, i) => {
    if (!OPENED_SLUG.test(slug) || readOpened(slug)) return
    writeOpened({ schemaVersion: 1, slug, title, source, at: ago(i), changes: changes ? { shape: SHAPE, state: changes } : null, recipe: isWritten(slug) ? null : fetchedBefore(slug) })
  })
  tidy()
}
