import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CatalogShelf, PantryIngredient, Recipe } from '../src/schema.ts'
import { withSide } from '../src/serving.ts'
import { clock, cookRows, cookSteps, stepNeeds, stepTimers, type Cooking, type CookTimer } from './cooking.ts'
import { keepScreenOn } from './store.ts'
import { cancelRing, ringAt, timerId } from './timers.ts'
import { beep, unlockBeep } from './beep.ts'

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
}

/**
 * Laga-läget: "Ta fram" and then one step per screen, swiped between (the phone's own
 * snapping scroll, so it feels like flicking photos). Big type for reading at arm's
 * length, the screen kept on, and timers for the times a step names.
 */
export function CookMode({ recipe, cooking, pantry, shelves, onChange, onHome, onDone }: Props) {
  const data = { pantry, shelves }
  const shown = withSide(recipe, cooking.side, data)
  const rows = cookRows(recipe, cooking.side, cooking.portions, data)
  const steps = cookSteps(recipe, cooking.method ?? 'ugn')
  const pages = steps.length + 1
  const page = Math.min(cooking.page, pages - 1)
  const [now, setNow] = useState(Date.now())
  const [note, setNote] = useState<string | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const latest = useRef(cooking)
  latest.current = cooking

  useEffect(() => {
    void keepScreenOn(true)
    return () => void keepScreenOn(false)
  }, [])

  // Open on the step the cooking was left at.
  useLayoutEffect(() => {
    const el = track.current
    if (el) el.scrollLeft = page * el.clientWidth
    // Only on opening: after that the scroll position is the truth.
  }, [])

  const running = cooking.timers.length > 0
  useEffect(() => {
    if (!running) return
    const tick = setInterval(() => {
      const t = Date.now()
      setNow(t)
      // A finished timer beeps every other second for a minute, or until its × is pressed.
      const ringing = latest.current.timers.some(
        (x) => t >= x.end && t - x.end < 60_000 && Math.floor((t - x.end) / 1000) % 2 === 0,
      )
      if (ringing) beep()
    }, 1000)
    return () => clearInterval(tick)
  }, [running])

  const onScroll = () => {
    const el = track.current
    if (!el || el.clientWidth === 0) return
    const at = Math.round(el.scrollLeft / el.clientWidth)
    if (at !== latest.current.page) onChange({ ...latest.current, page: at })
  }

  const toggleGathered = (index: number) => {
    const has = cooking.gathered.includes(index)
    onChange({ ...cooking, gathered: has ? cooking.gathered.filter((i) => i !== index) : [...cooking.gathered, index] })
  }

  const startTimer = async (minutes: number, label: string, stepPage: number) => {
    unlockBeep()
    const timer: CookTimer = { id: timerId(), label, page: stepPage, end: Date.now() + minutes * 60_000 }
    onChange({ ...latest.current, timers: [...latest.current.timers, timer] })
    setNow(Date.now())
    const rings = await ringAt(timer.id, timer.end, 'Timern är klar', `${shown.title}: steg ${stepPage}, ${label}`)
    setNote(rings ? null : 'Notiser är avstängda, så timern ringer inte. Den räknar bara här på skärmen.')
  }

  const stopTimer = (id: number) => {
    void cancelRing([id])
    onChange({ ...latest.current, timers: latest.current.timers.filter((t) => t.id !== id) })
  }

  const header = page === 0 ? 'Ta fram' : `Steg ${page} av ${steps.length}`

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-paper text-ink">
      <header className="pt-safe flex items-center justify-between px-2">
        <button
          type="button"
          onClick={onHome}
          aria-label="Till receptet"
          className="flex h-14 items-center gap-2 px-3 font-sans text-[1.15rem] text-ink"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 11l9-7 9 7" />
            <path d="M5 10v10h5v-6h4v6h5V10" />
          </svg>
          Receptet
        </button>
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
            const left = t.end - now
            const done = left <= 0
            return (
              <div
                key={t.id}
                className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2 ${done ? 'bg-accent text-paper' : 'bg-teal text-paper'}`}
                role="timer"
              >
                <span className="min-w-0 font-sans text-[1rem] leading-tight">
                  Steg {t.page}, {t.label}
                </span>
                <span className="numerals font-sans text-[1.7rem] font-bold">{done ? 'Klar' : clock(left)}</span>
                <button
                  type="button"
                  onClick={() => stopTimer(t.id)}
                  aria-label={done ? 'Ta bort timern' : 'Stoppa timern'}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-paper"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
            )
          })}
          {note && <p className="font-sans text-[0.95rem] text-ink-soft">{note}</p>}
        </div>
      )}

      <div ref={track} onScroll={onScroll} className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto">
        <section className="h-full w-full shrink-0 snap-start overflow-y-auto px-5 pt-5 pb-10" aria-label="Ta fram">
          <h1 className="font-display text-[2.2rem] leading-tight font-semibold">Ta fram</h1>
          <p className="mt-1 font-sans text-[1.1rem] text-ink-soft">
            Tryck på det du har på bänken. {cooking.portions} {cooking.portions === 1 ? 'portion' : 'portioner'}.
          </p>
          <ul className="mt-3">
            {rows.map((row, index) => {
              const done = cooking.gathered.includes(index)
              const heading = row.section && row.section !== rows[index - 1]?.section ? row.section : null
              return (
                <li key={index}>
                  {heading && <p className="pt-5 pb-1 font-sans text-[1.05rem] font-semibold text-ochre">{heading}</p>}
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
                    <span className={`font-sans text-[1.4rem] leading-tight ${done ? 'line-through' : ''}`}>{row.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <SwipeHint />
        </section>

        {steps.map((step, i) => {
          const stepPage = i + 1
          const needs = stepNeeds(step, rows)
          const timers = stepTimers(step.text)
          const last = stepPage === steps.length
          return (
            <section key={i} className="h-full w-full shrink-0 snap-start overflow-y-auto px-5 pt-6 pb-10" aria-label={`Steg ${stepPage}`}>
              {step.partName && (
                <p className="mb-2 font-sans text-[1.05rem] font-semibold text-accent">
                  {step.part === 'Marinad' ? 'Marinaden' : 'Såsen'}: {step.partName}
                </p>
              )}
              <p className="font-sans text-[1.9rem] leading-[1.35] font-medium">{step.text}</p>

              {needs.length > 0 && (
                <div className="mt-6">
                  <p className="font-sans text-[1.05rem] text-ink-soft">Det här behövs</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {needs.map((row, j) => (
                      <span key={j} className="rounded-xl border border-rule bg-raised px-3.5 py-2.5 font-sans text-[1.3rem]">
                        <b className="numerals">{row.amount}</b> {row.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {timers.length > 0 && (
                <div className="mt-6 flex flex-col gap-2.5">
                  {timers.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => void startTimer(t.minutes, t.label, stepPage)}
                      className="flex h-16 items-center justify-center gap-2.5 rounded-xl border-2 border-teal font-sans text-[1.3rem] font-semibold text-teal"
                    >
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="13" r="8" />
                        <path d="M12 9v4l2.5 2.5M9 2h6" />
                      </svg>
                      Starta timer, {t.label}
                    </button>
                  ))}
                </div>
              )}

              {last ? (
                <button
                  type="button"
                  onClick={onDone}
                  className="mt-10 h-16 w-full rounded-xl bg-accent font-sans text-[1.35rem] font-semibold text-paper"
                >
                  Klar, avsluta lagningen
                </button>
              ) : (
                stepPage === 1 && <SwipeHint />
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

function SwipeHint() {
  return (
    <p className="mt-8 flex items-center justify-center gap-2 font-sans text-[1.05rem] text-ink-soft">
      Svep åt vänster för nästa steg
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 5l7 7-7 7" />
      </svg>
    </p>
  )
}
