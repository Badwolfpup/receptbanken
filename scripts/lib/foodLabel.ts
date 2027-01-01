/**
 * What the shops outside Sweden have in common: the label on a packet as a table in a web page, and how they are asked.
 * None of their addresses is official: one question at a time, spaced, kept once answered, and a no is a no.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { goodWithin } from '../../src/goods.ts'
import { say, shownNumber } from '../../src/language.ts'
import { NutrientsSchema, scaleToGrams, type Nutrients } from '../../src/schema.ts'
import { DATA_DIR } from './paths.ts'

const SODIUM_MG_PER_G_SALT = 393

/** The shop says no: it is asked no more until the program is started again. */
export class ShopBlockedError extends Error {}

export type ShopProduct = {
  id: number
  name: string
  /** Brand, name and size, as the shop writes it. */
  description: string
  per100g: Nutrients
  /** Set when the label was per 100 ml and was converted with a density. */
  basisNote: string | null
  imageUrl: string | null
}

/** What a search finds: its number in the shop, and enough to know it by. */
export type ShopHit = { code: string; name: string; detail: string }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** One question at a time to one shop, `pause` ms and a little between them. `page`: it answers with web pages, read as text. */
export function asker(name: string, pause: number, { headers = {}, page = false }: { headers?: Readonly<Record<string, string>>; page?: boolean } = {}) {
  let last: Promise<unknown> = Promise.resolve()
  let at = 0
  const one = async (url: string, body?: string): Promise<unknown> => {
    const wait = at + pause + Math.random() * 800 - Date.now()
    if (wait > 0) await sleep(wait)
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (recipe bank, local)', Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(20_000), ...(body === undefined ? {} : { method: 'POST', body }) })
      if (response.status === 403 || response.status === 429) throw new ShopBlockedError(`${name}: HTTP ${response.status}`)
      const text = await response.text()
      if (!page && text.trimStart().startsWith('<')) throw new ShopBlockedError(`${name}: a page instead of an answer`)
      if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
      return page ? text : JSON.parse(text)
    } finally {
      at = Date.now()
    }
  }
  return (url: string, body?: string): Promise<unknown> => {
    const mine = last.then(() => one(url, body))
    last = mine.catch(() => undefined)
    return mine
  }
}

/** Asked once and then read from data/.cache/<shop>/. */
export async function kept(shop: string, id: string, ask: () => Promise<unknown>): Promise<unknown> {
  const dir = join(DATA_DIR, '.cache', shop)
  const file = join(dir, `${id}.json`)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const answer = await ask()
  mkdirSync(dir, { recursive: true })
  writeFileSync(file, JSON.stringify(answer))
  return answer
}

export type Declared = { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null; sugar: number | null; satFat: number | null; salt: number | null }

/** As it is saved; per 100 ml is made per 100 g by its density: the one given, else what such a thing weighs. */
export function nutrientsOf(label: Declared, name: string, perVolume: boolean, density?: number | null): { per100g: Nutrients; basisNote: string | null } {
  if (label.kcal === null) throw new Error(`${name}: no kcal on the label`)
  const r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100)
  const per100g = NutrientsSchema.parse({
    kcal: Math.round(label.kcal), protein: r2(label.protein) ?? 0, carbs: r2(label.carbs) ?? 0, fat: r2(label.fat) ?? 0,
    fiber: r2(label.fiber), sugar: r2(label.sugar), satFat: r2(label.satFat), sodium: label.salt === null ? null : r2(label.salt * SODIUM_MG_PER_G_SALT),
  })
  if (!perVolume) return { per100g, basisNote: null }
  const weighs = density ?? goodWithin(name)?.density
  // The words are looked for by labelIn (server/shops.ts).
  if (!weighs) throw new Error(`${name}: the label is per 100 ml and nobody knows what that weighs`)
  return { per100g: scaleToGrams(per100g, 100 / weighs), basisNote: say('Etiketten är per 100 ml; omräknad till per 100 g med {0} g/ml.', shownNumber(weighs, 2)) }
}

/** The words of a label's rows, in one language. */
export type LabelWords = { fat: RegExp; satFat: RegExp; carbs: RegExp; sugar: RegExp; fiber: RegExp; protein: RegExp; salt: RegExp }

const NAMED: Readonly<Record<string, string>> = { nbsp: ' ', lt: '<', gt: '>', amp: '&', quot: '"', apos: '’', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ugrave: 'ù', icirc: 'î', iuml: 'ï', ograve: 'ò', igrave: 'ì' }
/** A piece of a web page as it is read. */
export const plainText = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (whole, name: string) => NAMED[name] ?? whole)
    .replace(/\s+/g, ' ')
    .trim()
const cells = (row: string): string[] => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((m) => plainText(m[1]!))
const numberIn = (text: string | undefined): number | null => {
  const m = /(\d+(?:[.,]\d+)?)/.exec(text ?? '')
  return m ? Number(m[1]!.replace(',', '.')) : null
}

/** A label written as a table: the column for 100 g or 100 ml, never the one for a serving. */
export function readTable(html: string, words: LabelWords): { label: Declared; perVolume: boolean } | null {
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => cells(m[1]!)).filter((r) => r.length > 1)
  const isPer100 = (c: string) => /100(?:[.,]0+)?\s*(?:g|ml)/i.test(c) && !/%/.test(c)
  const head = rows.findIndex((r) => r.slice(1).some(isPer100))
  if (head < 0) return null
  const column = rows[head]!.findIndex((c, i) => i > 0 && isPer100(c))
  const body = rows.slice(head + 1)
  const said = (re: RegExp) => numberIn(body.find((r) => re.test(r[0]!))?.[column])
  const energy = body.filter((r) => /kcal/i.test(`${r[0]} ${r[column] ?? ''}`)).map((r) => (/kcal/i.test(r[column] ?? '') ? numberIn(/(\d+(?:[.,]\d+)?)\s*kcal/i.exec(r[column]!)?.[1]) : /kj/i.test(r[0]!) ? null : numberIn(r[column])))
  return {
    label: { kcal: energy.find((k) => k !== null) ?? null, fat: said(words.fat), satFat: said(words.satFat), carbs: said(words.carbs), sugar: said(words.sugar), fiber: said(words.fiber), protein: said(words.protein), salt: said(words.salt) },
    perVolume: !/100(?:[.,]0+)?\s*g/i.test(rows[head]![column]!),
  }
}
