import { buildClips, type Clip, type StepClips } from './recept.mjs'

/**
 * Draws the clips off the page's own thread, so swiping and the timers never wait for a
 * picture. One clip plays at a time, round and round: to its end, a moment's rest on the
 * finished food, then a fade back to its first picture. A slow phone gets fewer and
 * smaller pictures, never a slower clip.
 *
 * Drawn in plain memory, and only finished pictures go to the page. The thousands of shapes
 * in a picture must not be drawn by the phone's graphics chip: there the box went white and
 * the screen flickered (2026-12-30, the user's phone).
 */
export type ToWorker =
  | { type: 'recipe'; specs: readonly StepClips[]; side: string | null }
  | { type: 'open'; index: number; size: number }
  | { type: 'gone'; index: number }
  | { type: 'play'; index: number | null }
  /** The last picture is on the screen: the next may come. Not sent while the app is hidden, so nothing is drawn then. */
  | { type: 'shown' }
export type FromWorker = { type: 'picture'; index: number; picture: ImageBitmap } | { type: 'wrong'; index: number; why: string }

const REST = 1100
const FADE = 350
/** About 30 pictures a second is enough, and spares the battery. */
const EVERY = 33
/** Slower than this a picture, and they are made smaller, down to SMALLEST. */
const SLOW = 45
const SMALLEST = 360

type Stage = { clip: Clip; size: number; first: ImageBitmap | null; wrong: boolean }

const page = self as unknown as {
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null
  postMessage(message: FromWorker, transfer?: Transferable[]): void
}
let clips: (Clip | null)[] = []
const stages = new Map<number, Stage>()
let playing: number | null = null
let started: number | null = null
/** When the last picture was begun, and whether the page has yet to show it. */
let begun = 0
let out = false
let timer: ReturnType<typeof setTimeout> | null = null
let largest = Infinity
let pace = 0
let canvas: OffscreenCanvas | null = null
let ctx: OffscreenCanvasRenderingContext2D | null = null

/** The clip at `t` seconds as a picture; `fade` 0–1 is how far it has gone back to its first one. */
function paint(stage: Stage, t: number, fade = 0): ImageBitmap {
  const size = Math.min(stage.size, largest)
  if (!canvas || !ctx || canvas.width !== size) {
    canvas = new OffscreenCanvas(size, size)
    // Read back all the time, says this: which keeps the canvas in memory and off the graphics chip.
    ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    if (!ctx) throw new Error('ingen rityta')
  }
  const { clip } = stage
  const [left, top, side] = clip.ruta
  const w = size / side
  ctx.save()
  try {
    ctx.translate(-left * w, -top * w)
    clip.draw(ctx, t, w, (w * 16) / 9)
  } finally {
    ctx.restore()
  }
  if (fade > 0 && stage.first) {
    ctx.globalAlpha = Math.min(1, fade)
    ctx.drawImage(stage.first, 0, 0, size, size)
    ctx.globalAlpha = 1
  }
  return canvas.transferToImageBitmap()
}

function send(index: number, stage: Stage, make: () => ImageBitmap): boolean {
  try {
    const picture = make()
    page.postMessage({ type: 'picture', index, picture }, [picture])
    return true
  } catch (e) {
    stage.wrong = true
    page.postMessage({ type: 'wrong', index, why: e instanceof Error ? e.message : String(e) })
    return false
  }
}

/** The first picture, also kept for the fade back to it. */
function open(index: number) {
  const stage = stages.get(index)
  if (!stage || stage.first || stage.wrong) return
  send(index, stage, () => {
    stage.first = paint(stage, 0)
    return paint(stage, 0)
  })
}

function next() {
  if (timer !== null || out) return
  timer = setTimeout(draw, Math.max(0, EVERY - (performance.now() - begun)))
}

function draw() {
  timer = null
  const stage = playing === null ? undefined : stages.get(playing)
  if (!stage || stage.wrong) return
  // The first may take a while to work out, so the clock starts after it.
  open(playing!)
  const now = performance.now()
  started ??= now
  begun = now
  const length = stage.clip.langd * 1000
  const at = (now - started) % (length + REST + FADE)
  // The steam and the bubbles stand still for the rest, like the food.
  out = send(playing!, stage, () => paint(stage, Math.min(at, length) / 1000, (at - length - REST) / FADE))
  pace = pace * 0.8 + (performance.now() - now) * 0.2
  const size = Math.min(stage.size, largest)
  if (pace > SLOW && size > SMALLEST) {
    largest = Math.max(SMALLEST, Math.round(size * 0.8))
    pace = 0
  }
}

page.onmessage = ({ data }) => {
  if (data.type === 'recipe') clips = buildClips(data.specs, data.side)
  else if (data.type === 'open') {
    const clip = clips[data.index]
    if (clip) stages.set(data.index, { clip, size: data.size, first: null, wrong: false })
    // A neighbour stands ready on its first picture, but after the one that plays.
    if (data.index === playing) next()
    else setTimeout(() => open(data.index), 250)
  } else if (data.type === 'gone') {
    stages.get(data.index)?.first?.close()
    stages.delete(data.index)
  } else if (data.type === 'play') {
    playing = data.index
    started = null
    next()
  } else {
    out = false
    next()
  }
}
