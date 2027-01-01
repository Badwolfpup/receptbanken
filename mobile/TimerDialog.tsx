import { useState } from 'react'
import { say } from '../src/language.ts'

const MOST = 600
const VIBRATE = 'receptbanken-vibrera'

/** What a timer is called: "5 min", "2:30 min", "30 sek". */
const timerLabel = (minutes: number, half: boolean): string =>
  half ? (minutes === 0 ? say('30 sek') : `${minutes}:30 min`) : `${minutes} min`

/**
 * "Starta timer" opens this (2026-12-28, the user): the step's own time chosen from the start,
 * minutes with an arrow up and one down since it is only ever nudged, and seconds as 00 or 30 —
 * nobody cooks something for 2:15. Vibrera is remembered from the last timer.
 */
export function TimerDialog({
  suggested,
  packet,
  vibrates,
  onStart,
  onClose,
}: {
  /** Minutes, as the step says. */
  suggested: number
  /** The step does not know the time: the packet does. */
  packet?: true | undefined
  /** A phone can; a computer only sounds. */
  vibrates: boolean
  onStart: (minutes: number, label: string, vibrate: boolean) => void
  onClose: () => void
}) {
  const halves = Math.max(1, Math.round(suggested * 2))
  const [minutes, setMinutes] = useState(Math.floor(halves / 2))
  const [half, setHalf] = useState(halves % 2 === 1)
  const [vibrate, setVibrate] = useState(() => localStorage.getItem(VIBRATE) !== 'nej')
  const nothing = minutes === 0 && !half
  const arrow = 'flex h-14 w-full items-center justify-center rounded-xl border-2 border-teal text-teal disabled:border-rule disabled:text-ink-soft'

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-ink/55 px-5" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={say('Ställ in timern')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-paper p-5 text-ink"
      >
        <h2 className="font-display text-[1.7rem] leading-tight font-semibold">{say('Hur lång tid?')}</h2>
        {packet && <p className="mt-1 font-sans text-[1.1rem] text-ink-soft">{say('Tiden står på paketet.')}</p>}
        <div className="mt-4 grid grid-cols-2 gap-5">
          <div className="text-center">
            <button type="button" aria-label={say('En minut mer')} disabled={minutes >= MOST} onClick={() => setMinutes((m) => m + 1)} className={arrow}>
              <Arrow up />
            </button>
            <p className="numerals py-1 font-sans text-[4rem] leading-none font-bold" aria-live="polite">
              {minutes}
            </p>
            <button type="button" aria-label={say('En minut mindre')} disabled={minutes === 0} onClick={() => setMinutes((m) => m - 1)} className={arrow}>
              <Arrow />
            </button>
            <p className="mt-2 font-sans text-[1.1rem] text-ink-soft">{say('minuter')}</p>
          </div>
          <div className="flex flex-col text-center">
            <div className="grid flex-1 grid-rows-2 gap-3">
              {[false, true].map((is) => (
                <button
                  key={String(is)}
                  type="button"
                  aria-pressed={half === is}
                  onClick={() => setHalf(is)}
                  className={`numerals rounded-xl border-2 font-sans text-[2rem] font-bold ${half === is ? 'border-teal bg-teal text-paper' : 'border-rule text-ink'}`}
                >
                  {is ? '30' : '00'}
                </button>
              ))}
            </div>
            <p className="mt-2 font-sans text-[1.1rem] text-ink-soft">{say('sekunder')}</p>
          </div>
        </div>
        {vibrates && <label className="mt-5 flex min-h-14 items-center justify-between gap-4 border-t border-rule pt-4 font-sans text-[1.25rem]">
          {say('Vibrera när den ringer')}
          <input type="checkbox" checked={vibrate} onChange={(e) => setVibrate(e.target.checked)} className="size-8 shrink-0 accent-teal" />
        </label>}
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={onClose} className="h-16 flex-1 rounded-xl border-2 border-accent font-sans text-[1.25rem] font-semibold text-accent">
            {say('Avbryt')}
          </button>
          <button
            type="button"
            disabled={nothing}
            onClick={() => {
              localStorage.setItem(VIBRATE, vibrate ? 'ja' : 'nej')
              onStart(minutes + (half ? 0.5 : 0), timerLabel(minutes, half), vibrate)
            }}
            className="h-16 flex-[1.6] rounded-xl bg-accent font-sans text-[1.35rem] font-semibold text-paper disabled:bg-rule disabled:text-ink-soft"
          >
            {say('Starta')}
          </button>
        </div>
      </div>
    </div>
  )
}

function Arrow({ up = false }: { up?: boolean }) {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={up ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} />
    </svg>
  )
}
