/**
 * Reads the recipe out of a web page the user has pasted the address of. Nearly every recipe site
 * describes its recipe for the search engines (schema.org Recipe, as JSON in the page), and that is
 * what is read. Without it the page's text is gone through for lines that look like a recipe's, and what is
 * found goes to the form to be checked, never straight in. One request per address, made when it is pasted.
 */

import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { lineWords } from '../../server/lineWords.ts'
import { language, say } from '../../src/language.ts'
import type { WrittenForm } from '../../src/written.ts'

const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; recipe reader)', Accept: 'text/html,application/xhtml+xml' }
const MAX_BYTES = 6 * 1024 * 1024
/** The trial's own page (scripts/desktop-prov.ts); nothing else on this computer or its network is ever asked. */
const TRIAL = process.env.RECEPTBANKEN_PROVSIDA

const isPrivate = (ip: string): boolean =>
  isIP(ip) === 4
    ? /^(0|10|127)\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^(22[4-9]|2[3-5]\d)\./.test(ip)
    : /^::ffff:/i.test(ip) || /^(::1?$|f[cd]|fe[89ab])/i.test(ip)

async function refuseLocal(url: URL): Promise<void> {
  if (!/^https?:$/.test(url.protocol)) throw new Error(say('Det är ingen webbadress.'))
  if (TRIAL && url.origin === TRIAL) return
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const found = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => [])
  if (found.length === 0) throw new Error(say('Den sidan finns inte. Kontrollera adressen.'))
  if (found.some((f) => isPrivate(f.address))) throw new Error(say('Den adressen är inte på nätet.'))
}

/** The page's text, following what it is moved to, with the same check each time. */
export async function fetchPage(address: string): Promise<{ html: string; url: string }> {
  let url = new URL(address)
  for (let hop = 0; hop < 6; hop++) {
    await refuseLocal(url)
    const response = await fetch(url, { headers: { ...HEADERS, 'Accept-Language': language() === 'en' ? 'en-GB,en' : `${language()},en;q=0.5` }, redirect: 'manual', signal: AbortSignal.timeout(20_000) }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? say('Sidan svarade inte.') : say('Sidan gick inte att nå. Är du ansluten till nätet?'))
    })
    const to = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
    if (to) {
      await response.body?.cancel()
      url = new URL(to, url)
      continue
    }
    if (response.status === 404 || response.status === 410) throw new Error(say('Receptet finns inte kvar på den adressen.'))
    if (!response.ok) throw new Error(say('Sidan släpper inte in program som det här.'))
    const type = response.headers.get('content-type') ?? ''
    if (type && !/html|xml/.test(type)) throw new Error(say('Adressen går inte till en webbsida.'))
    const parts: Uint8Array[] = []
    let size = 0
    for await (const part of response.body ?? []) {
      parts.push(part)
      size += part.length
      if (size > MAX_BYTES) throw new Error(say('Sidan är för stor för att läsas.'))
    }
    const bytes = Buffer.concat(parts)
    const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 4096).toString('latin1'))?.[1] ?? 'utf-8'
    let html: string
    try {
      html = new TextDecoder(charset).decode(bytes)
    } catch {
      html = bytes.toString('utf8')
    }
    return { html, url: url.href }
  }
  throw new Error(say('Sidan skickar runt till nya adresser och går inte att läsa.'))
}

const NAMED: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aring: 'å', auml: 'ä', ouml: 'ö', Aring: 'Å', Auml: 'Ä', Ouml: 'Ö', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', aacute: 'á', acirc: 'â', atilde: 'ã', ccedil: 'ç', igrave: 'ì', iacute: 'í',
  icirc: 'î', iuml: 'ï', ntilde: 'ñ', ograve: 'ò', oacute: 'ó', ocirc: 'ô', ugrave: 'ù', uacute: 'ú', ucirc: 'û', uuml: 'ü', Uuml: 'Ü', szlig: 'ß', oelig: 'œ', OElig: 'Œ',
  Eacute: 'É', Egrave: 'È', Agrave: 'À', Ccedil: 'Ç', laquo: '«', raquo: '»', bdquo: '„', iquest: '¿', iexcl: '¡', euro: '€',
  frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', times: '×',
}
const decode = (s: string): string =>
  s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w{2,8}));/gi, (all, hex?: string, dec?: string, name?: string) => {
    if (name) return NAMED[name] ?? all
    const code = hex ? parseInt(hex, 16) : Number(dec)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })
/** Twice: "&amp;nbsp;" is common. Paragraphs and list items stay lines of their own. */
const textOf = (value: unknown): string =>
  typeof value !== 'string' && typeof value !== 'number'
    ? ''
    : decode(decode(String(value).replace(/<(?:br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, '\n')).replace(/<[^>]*>/g, ' '))
        .replace(/[^\S\n]+/g, ' ')
        .replace(/ ?\n\s*/g, '\n')
        .trim()
const lineOf = (value: unknown): string => textOf(value).replace(/\s+/g, ' ')

type Node = Record<string, unknown>
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
const isType = (n: Node, type: string) => list(n['@type']).some((t) => typeof t === 'string' && t.replace(/^.*\//, '') === type)

/** The Recipe in the page's own data, wherever it lies in it. */
export function recipeNode(html: string): Node | null {
  const found: Node[] = []
  const look = (v: unknown, depth: number): void => {
    if (depth > 6) return
    if (Array.isArray(v)) return v.forEach((x) => look(x, depth + 1))
    if (!isNode(v)) return
    if (isType(v, 'Recipe')) found.push(v)
    else for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) look(v[key], depth + 1)
  }
  for (const [, text] of html.matchAll(/<script[^>]*application\/ld(?:\+|&#x2B;)json[^>]*>([\s\S]*?)<\/script>/gi)) {
    const inner = text!.replace(/^\s*(?:<!--|\/\*<!\[CDATA\[\*\/|<!\[CDATA\[)/, '').replace(/(?:-->|\/\*\]\]>\*\/|\]\]>)\s*$/, '')
    // Line breaks inside a text are not allowed in JSON, and written all the same.
    for (const attempt of [inner, inner.replace(/[\u0000-\u001f]+/g, ' ')]) {
      try {
        look(JSON.parse(attempt), 0)
        break
      } catch {
        // Another block on the page may do.
      }
    }
  }
  return found.find((n) => list(n['recipeIngredient'] ?? n['ingredients']).length > 0) ?? found[0] ?? null
}

/** What is inside the element that starts at `from`, to its own end tag. */
function inside(html: string, from: number): string {
  const [open, tag] = /^<([a-z][a-z0-9]*)[^>]*>/i.exec(html.slice(from, from + 4000)) ?? []
  if (!open || !tag) return ''
  const start = from + open.length
  let depth = 1
  const tags = new RegExp(`<(/?)${tag}(?=[\\s>/])[^>]*>`, 'gi')
  tags.lastIndex = start
  for (let m = tags.exec(html); m; m = tags.exec(html)) if ((depth += m[1] ? -1 : 1) === 0) return html.slice(start, m.index)
  return ''
}

/** The older way, still common on Swedish sites: the page's own text marked itemprop="recipeIngredient". */
export function markedNode(html: string): Node | null {
  const at = html.search(/<[a-z][^>]*itemtype=["']https?:\/\/schema\.org\/Recipe["']/i)
  if (at < 0) return null
  const whole = inside(html, at)
  const node: Node = {}
  for (const m of whole.matchAll(/<[a-z][^>]*\bitemprop=["'](\w+)["'][^>]*>/gi)) {
    const said = /\b(?:content|datetime)=["']([^"']*)["']/i.exec(m[0])?.[1]
    node[m[1]!] = [...list(node[m[1]!]), said ?? inside(whole, m.index)]
  }
  for (const key of ['name', 'description', 'prepTime', 'cookTime', 'totalTime']) if (node[key]) node[key] = list(node[key])[0]
  // Each step may be marked inside the block that holds them all.
  if (list(node['recipeInstructions']).length === 1 && list(node['text']).length > 1) node['recipeInstructions'] = node['text']
  node['aggregateRating'] = { ratingValue: list(node['ratingValue'])[0], ratingCount: list(node['ratingCount'] ?? node['reviewCount'])[0] }
  return list(node['recipeIngredient'] ?? node['ingredients']).length > 0 ? node : null
}

/** "PT1H30M" in minutes. */
function minutesOf(value: unknown): number | null {
  const [, days, hours, minutes] = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:[\d.]+S)?)?$/i.exec(String(value ?? '')) ?? []
  const sum = Number(days ?? 0) * 1440 + Number(hours ?? 0) * 60 + Number(minutes ?? 0)
  return sum > 0 && sum < 10_000 ? sum : null
}

function stepsOf(value: unknown): string[] {
  return list(value).flatMap((v): string[] => {
    if (!isNode(v)) return textOf(v).split('\n')
    if (v['itemListElement']) return stepsOf(v['itemListElement'])
    return [lineOf(v['text'] ?? v['name'])]
  }).map((s) => s.replace(/^(?:steg |step )?\d+[.):]\s+/i, '').trim()).filter(Boolean)
}

/** All a person can read on the page, a line for each paragraph. */
export const pageText = (html: string): string => textOf(html.replace(/<(script|style|noscript|svg|select|template)\b[\s\S]*?<\/\1>/gi, ''))

/** What such a page calls its parts, in Swedish; the other languages' are in server/lineWords/. */
const HOW = /^(?:så )?(?:gör så ?här|så ?här gör du|gör så|tillagning(?:ssätt)?|instruktioner|beskrivning)\b.{0,12}$/i
const AMOUNTED = /^(?:ca\.? |cirka |ev\.? )?(?:\d|[½¼¾]).*\p{L}/iu

/**
 * A page made for people only: the lines that look like ingredients above "Gör så här", and the
 * paragraphs under it. Only ever put in the form, for the user to check against the page.
 */
export function plainRecipe(html: string): Partial<WrittenForm> {
  const page = lineWords()?.page ?? { how: HOW, ingredients: /^(?:ingredienser|det här behöver)/i, serves: /(\d+)(?:[-–]\d+)? ?(?:port|pers)/i, servesLine: /^\d+(?:[-–]\d+)? ?(?:port|pers)/i }
  const lines = pageText(html).split('\n').map((l) => l.trim()).filter(Boolean)
  const title = lineOf(/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']+)["']/i.exec(html)?.[1] ?? /<title[^>]*>([^<]+)/i.exec(html)?.[1]).split(/ [|–-] /)[0]!
  for (let how = 0; how < lines.length; how++) {
    if (!page.how.test(lines[how]!)) continue
    let first = -1
    for (let i = how - 1, gap = 0; i >= 0 && gap <= 4; i--) {
      const line = lines[i]!
      if (page.servesLine.test(line) || page.ingredients.test(line)) break
      if (AMOUNTED.test(line) && line.length < 90) [first, gap] = [i, 0]
      else gap++
    }
    if (first < 0) continue
    const end = lines.findIndex((l, i) => i > how && l.length < 25 && !/[.!]$/.test(l))
    const servings = Number(page.serves.exec(lines.slice(Math.max(0, first - 8), first).join(' '))?.[1])
    return {
      title,
      ...(servings >= 1 && servings <= 100 ? { servings } : {}),
      ingredients: lines.slice(first, how).filter((l) => l.length < 90).join('\n'),
      steps: lines.slice(how + 1, end < 0 ? how + 26 : Math.min(end, how + 26)).join('\n'),
    }
  }
  return { title }
}

const FOREIGN = /\b(cups?|tbsp|tsp|tablespoons?|teaspoons?|ounces?|oz|pounds?|lbs?|cloves?)\b/i

/** The page's recipe as the form has it, as far as it goes. `why` when it cannot be used as it is. */
export function readPage(html: string, url: string): { found: Partial<WrittenForm>; why: string | null } {
  const site = /<meta[^>]+property=["']og:site_name["'][^>]*content=["']([^"']{2,40})["']/i.exec(html)?.[1]
  const source = { name: site ? lineOf(site) : new URL(url).hostname.replace(/^www\./, ''), url }
  const node = recipeNode(html) ?? markedNode(html)
  if (!node) {
    const seen = plainRecipe(html)
    return {
      found: { ...seen, source },
      why: seen.ingredients
        ? say('Den sidan är inte gjord för att läsas av program. Det här gick att plocka ut: jämför med sidan innan du går vidare.') + (seen.servings ? '' : ` ${say('Antalet portioner hittades inte, så fyll i det.')}`)
        : say('Sidan har inget recept som programmet kan läsa. Kopiera ingredienserna och stegen därifrån och klistra in dem här.'),
    }
  }

  const lines = list(node['recipeIngredient'] ?? node['ingredients']).flatMap((v) => (isNode(v) ? [lineOf(v['name'])] : textOf(v).split('\n'))).map((s) => s.trim()).filter(Boolean)
  const said = stepsOf(node['recipeInstructions'])
  // Köket lists the names of the parts among the ingredients and again among the steps.
  const parts = new Set(lines.filter((l) => !/\d/.test(l) && said.includes(l)))
  const ingredients = lines.map((l) => (parts.has(l) ? `${l}:` : l))
  const steps = said.filter((s) => !parts.has(s))
  const servings = list(node['recipeYield']).map((y) => Number(/\d+/.exec(lineOf(y))?.[0])).find((n) => n >= 1 && n <= 100)
  const [active, total] = [minutesOf(node['prepTime']), minutesOf(node['totalTime'])]
  const cooking = minutesOf(node['cookTime'])
  const rated = list(node['aggregateRating']).find(isNode)
  const [value, count] = [Number(rated?.['ratingValue']), Number(rated?.['ratingCount'] ?? rated?.['reviewCount'])]
  const word = (key: string) => lineOf(list(node[key])[0]).split(',')[0]!.trim().slice(0, 100) || null
  const guessed = steps.length === 0 ? (plainRecipe(html).steps ?? '') : ''
  const found: Partial<WrittenForm> = {
    title: lineOf(node['name']).slice(0, 200),
    description: lineOf(node['description']).slice(0, 1000),
    ...(servings ? { servings } : {}),
    minutes: total ?? (active || cooking ? (active ?? 0) + (cooking ?? 0) : null),
    activeMinutes: active,
    ingredients: ingredients.join('\n'),
    steps: steps.join('\n') || guessed,
    source,
    rating: value > 0 && value <= 5 && Number.isInteger(count) && count > 0 ? { value: Math.round(value * 10) / 10, count } : null,
    cuisine: word('recipeCuisine'),
    category: word('recipeCategory'),
  }
  // Goods and measures are only known in the bank's own language.
  const speaks = /<html[^>]*\blang=["']?([a-z]{2})/i.exec(html)?.[1]?.toLowerCase()
  const why =
    language() === 'sv' && ingredients.filter((i) => FOREIGN.test(i)).length > 1
      ? say('Receptet är på engelska, och programmet kan bara svenska varor och mått. Översätt raderna här om du vill ha det.')
      : language() !== 'sv' && speaks !== undefined && speaks !== language()
        ? say('Receptet är på ett annat språk än det du valt. Översätt raderna här om du vill ha det.')
      : ingredients.length === 0
        ? say('Programmet hittade inga ingredienser på sidan.')
        : steps.length === 0
          ? guessed
            ? say('Programmet hittade ingredienserna men är inte säkert på stegen: jämför dem med sidan.')
            : say('Programmet hittade ingredienserna men inte hur man gör. Kopiera stegen därifrån och klistra in dem här.')
          : !servings
            ? say('Sidan säger inte hur många portioner receptet är för. Fyll i det innan du går vidare.')
          : !found.title
            ? say('Receptet har inget namn på sidan.')
            : null
  return { found, why }
}
