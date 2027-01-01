import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { CatalogShelf, PantryIngredient, Recipe } from '../src/schema.ts'
import { withSide } from '../src/serving.ts'
import {
  actOnTimer,
  clock,
  cookPages,
  cookRows,
  cookSteps,
  needsByStep,
  timerId,
  timerLeft,
  type CookKit,
  type Cooking,
  type CookTimer,
  type TimerAction,
} from './cooking.ts'
import { formatMakes } from '../src/baking.ts'
import { askConfirm } from '../src/ask.ts'
import { stepTimers } from '../src/stepTimes.ts'
import { TimerDialog } from './TimerDialog.tsx'
import { clipsOn } from '../src/clipsOn.ts'
import { ClipPlayer } from './clips/player.ts'
import { buildClips, sideLook } from './clips/recept.mjs'
import { SERVING_SECTION } from '../src/pickerOptions.ts'
import { say, word } from '../src/language.ts'

type Props = {
  recipe: Recipe
  cooking: Cooking
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  onChange: (next: Cooking) => void
  /** Back to the recipe's overview; the cooking goes on. */
  onHome: () => void
  /** The last step is done: the cooking ends. */
  onDone: () => void
  /** For the phone's back button: closes what is open over the steps, false when nothing is. */
  back?: RefObject<(() => boolean) | null>
  kit: CookKit
}

/**
 * Laga-läget: "Ta fram" and then one step per screen, swiped between (the phone's own
 * snapping scroll, so it feels like flicking photos) or turned with Tillbaka and Nästa at
 * the bottom. Big type for reading at arm's length, the screen kept on, timers for the
 * times a step names, and for a recipe with small steps a clip that shows the step, round
 * and round until the next (2026-12-28, the user: no film to rewind). The program on the computer
 * shows the same over its page (2026-12-30, src/components/CookHost.tsx).
 */
export function CookMode({ recipe, cooking, pantry, shelves, onChange, onHome, onDone, back, kit }: Props) {
  const data = { pantry, shelves }
  const shown = withSide(recipe, cooking.side, data)
  const rows = cookRows(recipe, cooking.side, cooking.portions, data)
  // Those passed over are not turned to, but what they do is still in the pan of the next one's clip.
  const all = cookSteps(shown, cooking.method ?? 'ugn', data)
  const steps = cookPages(all)
  const needed = needsByStep(steps, rows, recipe.language)
  const pages = steps.length + 1
  const page = Math.min(cooking.page, pages - 1)
  const [now, setNow] = useState(Date.now())
  const [note, setNote] = useState<string | null>(null)
  /** "Starta timer" pressed: how long is asked first. */
  const [asking, setAsking] = useState<{ minutes: number; stepPage: number; packet?: true } | null>(null)
  const arrived = useRef(0)
  const track = useRef<HTMLDivElement>(null)
  // What there is to show is settled when the cooking starts: the dish and what it is eaten with.
  const [clips] = useState(() => {
    const specs = all.map((s) => s.clips ?? s.clip ?? null)
    if (!clipsOn || !ClipPlayer.works || specs.every((s) => !s)) return null
    const side = sideLook(shown.ingredients.find((i) => i.section === SERVING_SECTION)?.name)
    return { player: new ClipPlayer(specs, side), has: buildClips(specs, side).map((c) => c !== null), at: steps.map((s) => all.indexOf(s)) }
  })
  /** Which of the player's clips a step has; null for none. */
  const clipAt = (step: number): number | null => {
    const at = clips?.at[step]
    return at !== undefined && clips!.has[at] ? at : null
  }
  const latest = useRef(cooking)
  latest.current = cooking

  useEffect(() => {
    void kit.keepScreenOn(true)
    return () => void kit.keepScreenOn(false)
  }, [kit])

  useEffect(() => {
    if (!back) return
    back.current = () => {
      if (!asking) return false
      setAsking(null)
      return true
    }
    return () => void (back.current = null)
  }, [back, asking])

  useEffect(() => () => clips?.player.close(), [clips])
  useEffect(() => clips?.player.play(clipAt(page - 1)), [clips, page])

  // Open on the step the cooking was left at.
  useLayoutEffect(() => {
    const el = track.current
    if (el) el.scrollLeft = page * el.clientWidth
    // Only on opening: after that the scroll position is the truth.
  }, [])

  const running = cooking.timers.length > 0
  useEffect(() => {
    if (!running) return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [running])

  const onScroll = () => {
    const el = track.current
    if (!el || el.clientWidth === 0) return
    const at = Math.round(el.scrollLeft / el.clientWidth)
    if (at === latest.current.page) return
    arrived.current = Date.now()
    onChange({ ...latest.current, page: at })
  }

  /** Where the last turn is going, while the page is still sliding there: two quick presses are two steps. */
  const aim = useRef({ page, at: 0 })
  const turnBy = (by: number) => turnTo((Date.now() - aim.current.at < 600 ? aim.current.page : page) + by)
  const turnTo = (to: number) => {
    const el = track.current
    aim.current = { page: Math.max(0, Math.min(pages - 1, to)), at: Date.now() }
    if (el) el.scrollTo({ left: Math.max(0, Math.min(pages - 1, to)) * el.clientWidth, behavior: 'smooth' })
  }

  /** Klar stands where Nästa was a moment ago: a double tap must not end the cooking. */
  const finish = async () => {
    if (Date.now() - arrived.current < 700) return
    if (cooking.timers.some((t) => timerLeft(t, Date.now()) > 0) && !(await askConfirm(say('Avsluta ändå?'), say('En timer går fortfarande.'), say('Avsluta')))) return
    onDone()
  }

  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    // A question over it has its own keys (AskHost).
    if (document.querySelector('[role=alertdialog]')) return
    if (e.key === 'Escape') {
      e.stopImmediatePropagation()
      if (asking) setAsking(null)
      else onHome()
    } else if (!asking && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault()
      turnBy(e.key === 'ArrowRight' ? 1 : -1)
    }
  }
  useEffect(() => {
    if (!kit.wide) return
    // Captured: the page under it has its own Esc.
    const onKey = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [kit])

  const toggleGathered = (index: number) => {
    const has = cooking.gathered.includes(index)
    onChange({ ...cooking, gathered: has ? cooking.gathered.filter((i) => i !== index) : [...cooking.gathered, index] })
  }

  const startTimer = async (minutes: number, label: string, vibrate: boolean, stepPage: number) => {
    setAsking(null)
    const length = minutes * 60_000
    const timer: CookTimer = { id: timerId(), label, page: stepPage, length, end: Date.now() + length, vibrate }
    onChange({ ...latest.current, timers: [...latest.current.timers, timer] })
    setNow(Date.now())
    const what = say('{0}, steg {1}: {2}', shown.title, stepPage, steps[stepPage - 1]?.text ?? '')
    setNote(await kit.startTimer(timer, what, () => latest.current.timers.some((t) => t.id === timer.id)))
  }

  const act = (id: number, action: TimerAction) => {
    kit.tellTimer(id, action)
    onChange({ ...latest.current, timers: actOnTimer(latest.current.timers, id, action) })
    setNow(Date.now())
  }

  const header = page === 0 ? say('Ta fram') : say('Steg {0} av {1}', page, steps.length)

  const { wide } = kit
  const side = wide ? 'md:px-10' : ''

  const screen = (
    <div
      {...(wide ? { role: 'dialog', 'aria-modal': true, 'aria-label': say('Laga {0}', shown.title) } : {})}
      className={wide ? 'relative flex h-full max-h-[56rem] w-full max-w-[74rem] flex-col overflow-hidden bg-paper text-ink shadow-2xl sm:rounded-[28px]' : 'fixed inset-0 z-50 flex flex-col bg-paper text-ink'}
    >
      <header className="pt-safe flex items-center justify-between px-2">
        <button
          type="button"
          onClick={onHome}
          aria-label={say('Till receptet')}
          className="flex h-14 items-center gap-2 px-3 font-sans text-[1.15rem] text-ink"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 11l9-7 9 7" />
            <path d="M5 10v10h5v-6h4v6h5V10" />
          </svg>
          {wide ? say('Till receptet') : say('Receptet')}
        </button>
        {wide && <span className="min-w-0 truncate px-3 font-display text-[1.25rem] font-semibold max-sm:hidden">{shown.title}</span>}
        <span className="numerals px-3 font-sans text-[1.15rem] text-ink-soft">{header}</span>
      </header>
      <div className="grid gap-1.5 px-5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-hidden="true">
        {steps.map((_, i) => (
          <span key={i} className={`h-1.5 rounded-full ${i < page ? 'bg-accent' : 'bg-rule'}`} />
        ))}
      </div>

      {cooking.timers.length > 0 && (
        <div className="flex flex-col gap-2 px-4 pt-3">
          {cooking.timers.map((t) => {
            const left = timerLeft(t, now)
            const done = left <= 0
            const paused = t.left !== undefined
            const round = 'flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-paper'
            const wide = 'h-14 flex-1 rounded-xl border-2 border-paper font-sans text-[1.2rem] font-semibold'
            return (
              <div key={t.id} className={`rounded-xl px-4 py-2 text-paper ${done ? 'bg-accent' : 'bg-teal'}`} role="timer">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 flex-1 font-sans text-[1rem] leading-tight">
                    {say('Steg {0}, {1}', t.page, t.label)}
                    {paused && <span className="block font-semibold">{say('Pausad')}</span>}
                  </span>
                  <span className="numerals font-sans text-[1.7rem] font-bold">{done ? say('Klar') : clock(left)}</span>
                  {!done && (
                    <>
                      <button type="button" onClick={() => act(t.id, paused ? 'resume' : 'pause')} aria-label={paused ? say('Fortsätt') : say('Pausa')} className={round}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d={paused ? 'M7 4l13 8-13 8z' : 'M6 4h4v16H6zM14 4h4v16h-4z'} />
                        </svg>
                      </button>
                      <button type="button" onClick={() => act(t.id, 'stop')} aria-label={say('Avbryt timern')} className={round}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
                {done && (
                  <div className="mt-1 mb-1 flex gap-3">
                    <button type="button" onClick={() => act(t.id, 'stop')} className={wide}>
                      {say('Stäng av')}
                    </button>
                    <button type="button" onClick={() => act(t.id, 'restart')} className={wide}>
                      {say('Starta om')}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          {note && <p className="font-sans text-[0.95rem] text-ink-soft">{note}</p>}
        </div>
      )}

      <div ref={track} onScroll={onScroll} className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto">
        <section className={`h-full w-full shrink-0 snap-start overflow-y-auto px-5 pt-5 pb-10 ${side}`} aria-label={say('Ta fram')}>
          <h1 className="font-display text-[2.2rem] leading-tight font-semibold">{say('Ta fram')}</h1>
          <p className="mt-1 font-sans text-[1.1rem] text-ink-soft">
            {say('Tryck på det du har på bänken. {0}.', formatMakes(cooking.portions, recipe.makes ?? 'portioner'))}
          </p>
          <ul className={wide ? 'mt-3 md:columns-2 md:gap-12' : 'mt-3'}>
            {rows.map((row, index) => {
              const done = cooking.gathered.includes(index)
              const heading = row.section && row.section !== rows[index - 1]?.section ? row.section : null
              return (
                <li key={index} className="break-inside-avoid">
                  {heading && <p className="pt-5 pb-1 font-sans text-[1.05rem] font-semibold text-ochre">{word(heading)}</p>}
                  <button
                    type="button"
                    onClick={() => toggleGathered(index)}
                    aria-pressed={done}
                    className={`grid min-h-[4.25rem] w-full grid-cols-[2.5rem_6.2rem_minmax(0,1fr)] items-center gap-2 border-b border-rule py-2 text-left ${done ? 'text-ink-soft' : 'text-ink'}`}
                  >
                    <span
                      className={`flex size-8 items-center justify-center rounded-full border-2 ${done ? 'border-teal bg-teal text-paper' : 'border-ink'}`}
                    >
                      {done && (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      )}
                    </span>
                    <span className={`numerals font-sans text-[1.4rem] font-bold ${done ? 'line-through' : ''}`}>{row.amount}</span>
                    <span className={`min-w-0 font-sans text-[1.4rem] leading-tight break-words hyphens-auto ${done ? 'line-through' : ''}`}>{row.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        {steps.map((step, i) => {
          const stepPage = i + 1
          const needs = needed[i]!
          const timers = step.timers ?? stepTimers(step.text)
          const clip = clipAt(i)
          return (
            <section
              key={i}
              className={`h-full w-full shrink-0 snap-start overflow-y-auto px-5 pt-6 pb-10 ${side} ${wide && clip !== null ? 'md:grid md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] md:content-center md:items-center md:gap-10' : ''}`}
              aria-label={say('Steg {0}', stepPage)}
            >
              {clip !== null && (
                // Only the step on screen and its neighbours hold a picture.
                <div className={`mx-auto mb-5 aspect-square w-[min(100%,46dvh)] overflow-hidden rounded-2xl bg-rule ${wide ? 'md:mb-0 md:w-full' : ''}`}>
                  {Math.abs(stepPage - page) <= 1 && <StepClip player={clips!.player} index={clip} />}
                </div>
              )}
              <div className={wide && clip === null ? 'mx-auto max-w-[44rem]' : ''}>
              {step.partName && (
                <p className="mb-2 font-sans text-[1.05rem] font-semibold text-accent">
                  {step.part === 'Marinad' ? say('Marinaden') : say('Såsen')}: {step.partName}
                </p>
              )}
              <p className="font-sans text-[1.9rem] leading-[1.35] font-medium">{step.text}</p>

              {needs.length > 0 && (
                <div className="mt-6">
                  <p className="font-sans text-[1.05rem] text-ink-soft">{say('Det här behövs')}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {needs.map((row, j) => (
                      <span key={j} className="rounded-xl border border-rule bg-raised px-3.5 py-2.5 font-sans text-[1.3rem]">
                        <b className="numerals">{row.amount}</b> {row.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(timers.length > 0 || step.ownTimer) && (
                <div className="mt-6 flex flex-col gap-2.5">
                  {[...timers, ...(step.ownTimer ? [{ minutes: 10, label: say('se paketet'), packet: true as const }] : [])].map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => setAsking({ ...t, stepPage })}
                      className="flex h-16 items-center justify-center gap-2.5 rounded-xl border-2 border-teal font-sans text-[1.3rem] font-semibold text-teal"
                    >
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="13" r="8" />
                        <path d="M12 9v4l2.5 2.5M9 2h6" />
                      </svg>
                      {say('Starta timer, {0}', t.label)}
                    </button>
                  ))}
                </div>
              )}
              </div>
            </section>
          )
        })}
      </div>

      <nav className="pb-safe border-t border-rule" aria-label={say('Byt steg')}>
        <div className={`flex gap-3 px-5 py-3 ${wide ? 'mx-auto max-w-[44rem]' : ''}`}>
          <button
            type="button"
            onClick={() => turnBy(-1)}
            disabled={page === 0}
            className="h-16 flex-1 rounded-xl border-2 border-accent font-sans text-[1.25rem] font-semibold text-accent disabled:border-rule disabled:text-ink-soft"
          >
            {say('Tillbaka')}
          </button>
          <button
            type="button"
            onClick={page === pages - 1 ? () => void finish() : () => turnBy(1)}
            className="h-16 flex-[1.6] rounded-xl bg-accent font-sans text-[1.35rem] font-semibold text-paper"
          >
            {page === pages - 1 ? say('Klar') : say('Nästa')}
          </button>
        </div>
      </nav>

      {asking && (
        <TimerDialog
          suggested={asking.minutes}
          packet={asking.packet}
          vibrates={kit.vibrates}
          onStart={(minutes, label, vibrate) => void startTimer(minutes, label, vibrate, asking.stepPage)}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  )
  if (!wide) return screen
  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-ink/45 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onHome()
      }}
    >
      {screen}
    </div>
  )
}

function StepClip({ player, index }: { player: ClipPlayer; index: number }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => (box.current ? player.show(index, box.current) : undefined), [player, index])
  return <div ref={box} className="size-full" aria-hidden="true" />
}
