/**
 * What was looked for and looked at in Hitta recept (2026-12-31, the user: the same in the phone and on the
 * computer). The searches are one file, data/sokningar.json; each recipe opened but not added is a file of its
 * own in data/oppnade/, with the recipe as it was fetched, so the other device need not ask for it again, and
 * with whatever the user had changed. The hits of a search stay on the device that made it: they are large.
 */
import { z } from 'zod'

/** So many of each; then the oldest goes. The user's own recipes (data/egna-recept/) are never taken away. */
export const KEEP = 50
/** Raised when what is kept of a recipe begun on (`Begun` or `Answer` in ImportView) changes shape: an older one is then not read. */
export const SHAPE = 1

export const SearchesSchema = z.object({
  schemaVersion: z.literal(1),
  items: z.array(z.object({ q: z.string().min(1).max(200), at: z.string() })),
})

export const OPENED_SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/
export const OpenedSchema = z.object({
  schemaVersion: z.literal(1),
  slug: z.string().regex(OPENED_SLUG),
  title: z.string(),
  source: z.string().nullable(),
  /** When it was opened last. */
  at: z.string(),
  changes: z.object({ shape: z.number(), state: z.unknown() }).nullable(),
  /** As ReceptAPI gave it. Null for the user's own, which lies in data/egna-recept/. */
  recipe: z.record(z.string(), z.unknown()).nullable(),
})
export type Opened = z.infer<typeof OpenedSchema>

/** A recipe not added yet, for the list. `own`: from an address or typed in. */
export type Waiting = { slug: string; title: string; source: string | null; at: string; begun: boolean; own: boolean }
/** The latest first, both. */
export type Found = { searches: string[]; waiting: Waiting[] }

/** What a page from before 2026-12-31 kept in the browser. */
export const OldFoundSchema = z.object({
  searches: z.array(z.string().min(1).max(200)).max(KEEP),
  opened: z.array(z.object({ slug: z.string(), title: z.string(), source: z.string().nullable(), changes: z.unknown() })).max(KEEP),
})
