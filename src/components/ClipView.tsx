import { useEffect, useRef, useState } from 'react'
import { ClipPlayer } from '../../mobile/clips/player.ts'
import { buildClips, type StepClips } from '../../mobile/clips/recept.mjs'

type Props = {
  /** Every step's clips up to and with the one shown: what is in the pan follows from the ones before. */
  specs: readonly StepClips[]
  side: string | null
  className?: string
}

/** The last of `specs`, going round and round as in Laga-läget. */
export function ClipView({ specs, side, className = '' }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const key = JSON.stringify([specs, side])
  useEffect(() => {
    if (!box.current || !ClipPlayer.works) return
    const [all, base] = JSON.parse(key) as [StepClips[], string | null]
    const player = new ClipPlayer(all, base)
    const gone = player.show(all.length - 1, box.current)
    player.play(all.length - 1)
    return () => {
      gone()
      player.close()
    }
  }, [key])
  return <div ref={box} className={`aspect-square overflow-hidden rounded-[16px] bg-rule ${className}`} aria-hidden="true" />
}

/** Pictures drawn before, by what they show and how large, so they are there at once when the page is drawn anew. */
const drawn = new Map<string, string>()

function draw(key: string, size: number): string | null {
  const [all, base] = JSON.parse(key) as [StepClips[], string | null]
  const clip = buildClips(all, base).at(-1)
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
  if (!clip || !ctx) return null
  canvas.width = canvas.height = size
  const [left, top, square] = clip.ruta, w = size / square
  ctx.translate(-left * w, -top * w)
  clip.draw(ctx as unknown as OffscreenCanvasRenderingContext2D, clip.langd * 0.55, w, (w * 16) / 9)
  return canvas.toDataURL('image/webp', 0.9)
}

/** One picture of a clip, drawn once, a little after the page is there. `wait` spreads many of them out. */
export function ClipStill({ specs, side, wait = 0, className = '' }: Props & { wait?: number }) {
  const box = useRef<HTMLSpanElement>(null)
  const key = JSON.stringify([specs, side])
  const [done, setDone] = useState<{ key: string; src: string } | null>(null)
  useEffect(() => {
    const timer = setTimeout(() => {
      const size = Math.max(1, Math.round((box.current?.clientWidth ?? 0) * Math.min(2, window.devicePixelRatio || 1)))
      const src = drawn.get(`${size} ${key}`) ?? draw(key, size)
      if (!src) return
      if (drawn.size > 300) drawn.clear()
      drawn.set(`${size} ${key}`, src)
      setDone({ key, src })
    }, wait)
    return () => clearTimeout(timer)
  }, [key, wait])
  return (
    <span ref={box} className={`block aspect-square overflow-hidden rounded-[12px] bg-rule ${className}`} aria-hidden="true">
      {done?.key === key && <img src={done.src} alt="" className="block h-full w-full" />}
    </span>
  )
}
