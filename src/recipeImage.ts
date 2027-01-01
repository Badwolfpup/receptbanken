/**
 * Phone-sized images of a recipe's ingredients or steps, drawn on a canvas and
 * put on the clipboard — to paste into Messenger and read at the stove.
 *
 * Drawn by hand rather than screenshotting the DOM: the page layout is built for
 * a wide screen, and a phone wants big type in one column. Canvas also gives a
 * predictable, crisp PNG with no dependency.
 *
 * Width is fixed at 1080 px. Height follows the content, but a page is capped at
 * 1920 px (9:16): messaging apps downscale anything taller to fit their own size
 * limit, and a long thin image ends up with text too small to read. Content that
 * does not fit is split into pages, copied one at a time.
 *
 * The image is always light, whatever the app's theme — it is read on a phone in
 * a kitchen, often next to a bright window.
 */

import { say } from './language.ts'

export type CardItem = {
  /** Amount ("2 msk") for an ingredient, or the step number. */
  lead: string
  text: string
  /** A part of the recipe ("Gryta"): drawn as a small heading over its rows, no lead. */
  heading?: boolean
}

export type CardSpec = {
  /** Small line above the title: "Ingredienser" or "Gör så här". */
  kicker: string
  title: string
  /** Under the title: "3 portioner". */
  subtitle: string
  items: CardItem[]
  /** Steps get their number in the accent colour; ingredients their amount in bold ink. */
  kind: 'ingredients' | 'steps'
}

const WIDTH = 1080
const MAX_HEIGHT = 1920
const PAD_X = 84
const PAD_TOP = 88
const PAD_BOTTOM = 84
const CONTENT = WIDTH - 2 * PAD_X

const COLOR = {
  paper: '#fbf6e9',
  ink: '#1f2a26',
  soft: '#55625c',
  faint: '#66726b',
  rule: '#e8dfc4',
  accent: '#2e5b47',
}

const SANS = '"Bricolage Grotesque", system-ui, sans-serif'
const SERIF = '"Bricolage Grotesque", system-ui, sans-serif'

const FONT = {
  kicker: `600 30px ${SANS}`,
  title: `600 70px ${SERIF}`,
  subtitle: `400 36px ${SANS}`,
  lead: `600 44px ${SANS}`,
  body: `400 44px ${SANS}`,
  page: `400 28px ${SANS}`,
}

const LINE = { title: 80, body: 60 }
/** A section heading: kicker type, with room above it to set the part off. */
const HEADING = { above: 24, height: 40 }
const ITEM_GAP = 30

/** Greedy word wrap. A single word wider than the line is left to overflow rather than split. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

type LaidItem = { lead: string; lines: string[]; height: number; heading: boolean }

type Layout = {
  titleLines: string[]
  headerHeight: number
  leadWidth: number
  items: LaidItem[]
}

function layout(ctx: CanvasRenderingContext2D, spec: CardSpec): Layout {
  ctx.font = FONT.title
  const titleLines = wrap(ctx, spec.title, CONTENT)
  // kicker + gap + title + gap + subtitle + gap + rule + gap
  const headerHeight = 34 + 26 + titleLines.length * LINE.title + 16 + 40 + 36 + 2 + 44

  // The lead column is as wide as the widest amount, within reason, so names line up.
  ctx.font = FONT.lead
  const widest = Math.max(0, ...spec.items.map((item) => ctx.measureText(item.lead).width))
  const leadWidth = Math.min(widest, spec.kind === 'steps' ? 80 : 340) + 32

  ctx.font = FONT.body
  const items = spec.items.map((item) => {
    if (item.heading) return { lead: '', lines: [item.text.toUpperCase()], height: HEADING.above + HEADING.height, heading: true }
    const lines = wrap(ctx, item.text, CONTENT - leadWidth)
    return { lead: item.lead, lines, height: lines.length * LINE.body, heading: false }
  })
  return { titleLines, headerHeight, leadWidth, items }
}

/** Split the items into pages that each fit under MAX_HEIGHT. */
function paginate(laid: Layout): LaidItem[][] {
  const capacity = MAX_HEIGHT - PAD_TOP - laid.headerHeight - PAD_BOTTOM
  const pages: LaidItem[][] = [[]]
  let used = 0
  for (const item of laid.items) {
    const need = item.height + (pages[pages.length - 1]!.length > 0 ? ITEM_GAP : 0)
    if (used + need > capacity && pages[pages.length - 1]!.length > 0) {
      // A heading never ends a page: it moves over with the first row of its part.
      const page = pages[pages.length - 1]!
      const carried = page.at(-1)?.heading && page.length > 1 ? [page.pop()!] : []
      pages.push([...carried, item])
      used = [...carried, item].reduce((sum, it, i) => sum + it.height + (i > 0 ? ITEM_GAP : 0), 0)
    } else {
      pages[pages.length - 1]!.push(item)
      used += need
    }
  }
  return pages
}

function drawPage(
  spec: CardSpec,
  laid: Layout,
  items: LaidItem[],
  pageIndex: number,
  pageCount: number,
): HTMLCanvasElement {
  const body = items.reduce((sum, item, i) => sum + item.height + (i > 0 ? ITEM_GAP : 0), 0)
  const height = PAD_TOP + laid.headerHeight + body + PAD_BOTTOM

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.ceil(height)
  const ctx = canvas.getContext('2d')!
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = COLOR.paper
  ctx.fillRect(0, 0, WIDTH, canvas.height)

  let y = PAD_TOP

  // Kicker, with the page count on the right when there is more than one.
  ctx.font = FONT.kicker
  ctx.fillStyle = COLOR.accent
  ctx.letterSpacing = '4px'
  ctx.fillText(spec.kicker.toUpperCase(), PAD_X, y + 26)
  ctx.letterSpacing = '0px'
  if (pageCount > 1) {
    ctx.font = FONT.page
    ctx.fillStyle = COLOR.faint
    ctx.textAlign = 'right'
    ctx.fillText(`${pageIndex + 1} / ${pageCount}`, WIDTH - PAD_X, y + 26)
    ctx.textAlign = 'left'
  }
  y += 34 + 26

  ctx.font = FONT.title
  ctx.fillStyle = COLOR.ink
  for (const line of laid.titleLines) {
    ctx.fillText(line, PAD_X, y + 62)
    y += LINE.title
  }
  y += 16

  ctx.font = FONT.subtitle
  ctx.fillStyle = COLOR.soft
  ctx.fillText(spec.subtitle, PAD_X, y + 32)
  y += 40 + 36

  ctx.fillStyle = COLOR.ink
  ctx.fillRect(PAD_X, y, CONTENT, 2)
  y += 2 + 44

  items.forEach((item, i) => {
    if (i > 0) y += ITEM_GAP
    if (item.heading) {
      ctx.font = FONT.kicker
      ctx.fillStyle = COLOR.accent
      ctx.letterSpacing = '4px'
      ctx.fillText(item.lines[0]!, PAD_X, y + HEADING.above + 30)
      ctx.letterSpacing = '0px'
      y += item.height
      return
    }
    ctx.font = FONT.lead
    ctx.fillStyle = spec.kind === 'steps' ? COLOR.accent : COLOR.ink
    ctx.fillText(item.lead, PAD_X, y + 46)
    ctx.font = FONT.body
    ctx.fillStyle = COLOR.ink
    item.lines.forEach((line, j) => {
      ctx.fillText(line, PAD_X + laid.leadWidth, y + 46 + j * LINE.body)
    })
    y += item.height
  })

  return canvas
}

/** Lay out and draw every page. Synchronous, so it can run inside a click handler. */
export function renderPages(spec: CardSpec): HTMLCanvasElement[] {
  const probe = document.createElement('canvas').getContext('2d')!
  const laid = layout(probe, spec)
  const pages = paginate(laid)
  return pages.map((items, i) => drawPage(spec, laid, items, i, pages.length))
}

/**
 * Put one canvas on the clipboard as a PNG.
 *
 * The ClipboardItem is created synchronously with a promise for the blob, so the
 * write stays inside the click's user activation even though encoding is async.
 */
export const canvasToPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(say('kunde inte skapa bilden')))), 'image/png'),
  )

export function copyCanvas(canvas: HTMLCanvasElement): Promise<void> {
  try {
    return navigator.clipboard.write([new ClipboardItem({ 'image/png': canvasToPng(canvas) })])
  } catch (error) {
    // No Clipboard API at all (or no ClipboardItem) throws synchronously.
    return Promise.reject(error)
  }
}

/** Make sure the two web fonts are loaded before measuring, so the layout matches the drawing. */
export function preloadCardFonts(): void {
  for (const font of Object.values(FONT)) void document.fonts.load(font, 'åäöÅÄÖ0123')
}
