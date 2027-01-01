import { say } from '../../src/language.ts'
import type { StepClips } from './recept.mjs'
import type { FromWorker, ToWorker } from './worker.ts'

type Screen = { show(picture: ImageBitmap): void; tell(why: string): void }

/** The page's end of the clips: shows the finished pictures the worker sends. */
export class ClipPlayer {
  private worker: Worker | null = null
  private readonly screens = new Map<number, Screen>()
  constructor(
    private readonly specs: readonly StepClips[],
    private readonly side: string | null,
  ) {}

  static readonly works = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof ImageBitmapRenderingContext !== 'undefined'

  private send(message: ToWorker) {
    if (!this.worker) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => this.take(data)
      worker.onerror = (e) => this.screens.forEach((s) => s.tell(e.message || '?'))
      this.worker = worker
      worker.postMessage({ type: 'recipe', specs: this.specs, side: this.side } satisfies ToWorker)
    }
    this.worker.postMessage(message)
  }

  private take(data: FromWorker) {
    const screen = this.screens.get(data.index)
    if (data.type === 'wrong') return screen?.tell(data.why)
    if (screen) screen.show(data.picture)
    else data.picture.close()
    requestAnimationFrame(() => this.worker?.postMessage({ type: 'shown' } satisfies ToWorker))
  }

  /** Show step `index` in `box`; returns how to take it away. */
  show(index: number, box: HTMLElement): () => void {
    const canvas = document.createElement('canvas')
    canvas.className = 'block size-full'
    // Instead of an empty box: that it takes time, or what went wrong.
    const words = document.createElement('p')
    words.className = 'flex size-full items-center justify-center p-4 text-center font-sans text-ink-soft'
    const slow = setTimeout(() => (words.textContent = say('Klippet ritas …')), 1200)
    box.append(words)
    const context = canvas.getContext('bitmaprenderer')
    this.screens.set(index, {
      show: (picture) => {
        if (!canvas.isConnected) {
          clearTimeout(slow)
          words.replaceWith(canvas)
        }
        context?.transferFromImageBitmap(picture)
      },
      tell: (why) => {
        clearTimeout(slow)
        words.textContent = say('Klippet kunde inte visas: {0}', why)
        if (canvas.isConnected) canvas.replaceWith(words)
      },
    })
    // Sharp enough at arm's length; more pixels only cost battery.
    const size = Math.max(1, Math.min(600, Math.round(box.clientWidth * Math.min(2, window.devicePixelRatio || 1))))
    this.send({ type: 'open', index, size })
    return () => {
      clearTimeout(slow)
      this.screens.delete(index)
      this.worker?.postMessage({ type: 'gone', index } satisfies ToWorker)
      canvas.remove()
      words.remove()
    }
  }

  play(index: number | null) {
    this.send({ type: 'play', index })
  }

  close() {
    this.worker?.terminate()
    this.worker = null
  }
}
