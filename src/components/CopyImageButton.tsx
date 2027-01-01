import { useEffect, useRef, useState } from 'react'
import { renderPages, copyCanvas, canvasToPng, preloadCardFonts, type CardSpec } from '../recipeImage.ts'
import { onPhone } from '../onPhone.ts'
import { saveSnapshot } from '../api.ts'
import { say } from '../language.ts'

type Props = {
  /** Called at click time, so the image reflects what is on screen right now. */
  build: () => CardSpec
  /**
   * File name without extension for the save fallback, e.g.
   * "kalmaja-ingredienser-3-portioner". Called at click time for the same reason.
   */
  fileStem: () => string
}

type Status =
  | { kind: 'idle' }
  | { kind: 'copied'; page: number; of: number }
  | { kind: 'saved'; page: number; of: number; file: string }
  | { kind: 'error' }

/**
 * "Bild" — copies a phone-sized PNG of the ingredients or steps to the clipboard.
 *
 * Long content is split into pages and only one image fits on the clipboard at a
 * time, so each click copies the next page: paste, click again, paste again. The
 * label says which page is on the clipboard and that there is another to come.
 *
 * If the clipboard refuses, the page is saved to data/images/mobilbilder/
 * instead, and the label says so.
 */
export function CopyImageButton({ build, fileStem }: Props) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const nextPage = useRef(0)
  const resetTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    preloadCardFonts()
    return () => window.clearTimeout(resetTimer.current)
  }, [])

  const scheduleReset = (ms: number) => {
    window.clearTimeout(resetTimer.current)
    resetTimer.current = window.setTimeout(() => {
      nextPage.current = 0
      setStatus({ kind: 'idle' })
    }, ms)
  }

  const copy = () => {
    const pages = renderPages(build())
    const index = nextPage.current < pages.length ? nextPage.current : 0
    const canvas = pages[index]!
    const more = index + 1 < pages.length
    const advance = () => {
      nextPage.current = more ? index + 1 : 0
      // Give time to switch to Messenger and back when there are more pages.
      scheduleReset(more ? 60_000 : 4_000)
    }

    copyCanvas(canvas).then(
      () => {
        setStatus({ kind: 'copied', page: index + 1, of: pages.length })
        advance()
      },
      async () => {
        try {
          const stem = pages.length > 1 ? `${fileStem()}-del-${index + 1}` : fileStem()
          const file = await saveSnapshot(stem, await canvasToPng(canvas))
          setStatus({ kind: 'saved', page: index + 1, of: pages.length, file })
          advance()
        } catch {
          nextPage.current = 0
          setStatus({ kind: 'error' })
          scheduleReset(4_000)
        }
      },
    )
  }

  const pageText = (page: number, of: number) => (of > 1 ? ` ${page}/${of}` : '')
  const nextText = (page: number, of: number) => (page < of ? say(' · klicka för nästa') : '')

  const label =
    status.kind === 'error'
      ? say('Kunde inte kopiera eller spara')
      : status.kind === 'copied'
        ? say('Bild{0} kopierad{1}', pageText(status.page, status.of), nextText(status.page, status.of))
        : status.kind === 'saved'
          ? say('Sparad som bilden {0}{1}', status.file, nextText(status.page, status.of))
          : say('Bild')

  // Made for sending from the computer to the phone.
  if (onPhone) return null
  return (
    <button
      type="button"
      onClick={copy}
      title={say('Kopiera som bild, att klistra in i till exempel Messenger')}
      className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
    >
      {label}
    </button>
  )
}
