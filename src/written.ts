/**
 * A recipe that did not come from ReceptAPI (2026-12-29, the user): read off the page of an address
 * they paste, or typed in. Both are kept as the text in this form, in data/egna-recept/, until the
 * recipe is added, and read from it every time, so the text can be changed and read again.
 */

import { z } from 'zod'
import { amountText } from './amounts.ts'
import { FreeSchema, ReadingSchema, StepClipsSchema } from './proposal.ts'
import { say } from './language.ts'

export const WRITTEN_SLUG = /^eget-[a-z0-9-]{1,90}$/

/** A row of an own recipe (2026-12-29, the user): chosen from the list, something the list lacks, or the name of a part. */
export const WrittenRowSchema = z.union([z.object({ heading: z.string().trim().min(1).max(60) }), z.object({ free: FreeSchema }), z.object({ reading: ReadingSchema })])
export type WrittenRow = z.infer<typeof WrittenRowSchema>

const FormSchema = z.object({
  title: z.string().trim().min(1, say('Receptet behöver ett namn.')).max(200),
  description: z.string().max(2000).default(''),
  servings: z.number().int().min(1).max(100),
  /** In all, and of it the time spent working; null when nobody has said. */
  minutes: z.number().int().min(0).max(10_000).nullable().default(null),
  activeMinutes: z.number().int().min(0).max(10_000).nullable().default(null),
  /** One to a line; a line ending in a colon is the name of a part. */
  ingredients: z.string().trim().max(20_000).default(''),
  /** Chosen one by one instead of written as text; null when `ingredients` is what counts. */
  rows: z.array(WrittenRowSchema).max(120).nullable().default(null),
  steps: z.string().trim().min(1, say('Skriv minst ett steg.')).max(60_000),
  /** What Laga-läget shows to each line of `steps`, chosen while it was written (2026-12-30, the user); null: nothing chosen. */
  clips: StepClipsSchema,
  /** The page it is from; null for the user's own. */
  source: z.object({ name: z.string().min(1).max(100), url: z.string().url().max(2000) }).nullable().default(null),
  rating: z.object({ value: z.number(), count: z.number().int() }).nullable().default(null),
  cuisine: z.string().max(100).nullable().default(null),
  category: z.string().max(100).nullable().default(null),
})
export const WrittenFormSchema = FormSchema.refine((f) => (f.rows ? f.rows.some((r) => !('heading' in r)) : f.ingredients.length > 0), say('Lägg till minst en ingrediens.'))
export type WrittenForm = z.infer<typeof FormSchema>

export const WrittenSchema = FormSchema.extend({ slug: z.string().regex(WRITTEN_SLUG), savedAt: z.string() })
export type Written = z.infer<typeof WrittenSchema>

/** For the list of those begun: enough to show and open one. */
export type WrittenHead = Pick<Written, 'slug' | 'title' | 'source' | 'savedAt'>

/** What an address gave: a recipe kept under `slug`, or why not, with whatever was found to go on from. */
export type LinkResult = { slug: string } | { why: string; found: Partial<WrittenForm> }

export const EMPTY_FORM: WrittenForm = {
  title: '', description: '', servings: 4, minutes: null, activeMinutes: null, ingredients: '', rows: null, steps: '', clips: null, source: null, rating: null, cuisine: null, category: null,
}

/** "2 dl Grädde", as the line would have been written. */
export const lineOf = (row: Exclude<WrittenRow, { heading: string }>): string => {
  const { quantity, unit } = 'free' in row ? row.free : row.reading
  return `${amountText(quantity, unit)} ${'free' in row ? row.free.name : row.reading.entry.name}`
}

/** An address as it is compared and kept: without the part after # and what a shared link drags along. Null when it is none. */
export function addressOf(text: string): string | null {
  const t = text.trim()
  if (/\s/.test(t) || !/^(https?:\/\/)?[^/\s.]+(\.[^/\s.]+)+(\/|$|\?)/i.test(t)) return null
  try {
    const url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/.test(key)) url.searchParams.delete(key)
    return url.href
  } catch {
    return null
  }
}
