import { useEffect, useRef, useState } from 'react'
import { lockScroll } from '../scrollLock.ts'
import { formatAmount } from '../format.ts'

type Props = {
  name: string
  /** The amount on screen now, in `unit`. */
  quantity: number
  unit: string
  /** The units the row can be counted in, most natural first. */
  units: readonly string[]
  onSave: (quantity: number, unit: string) => void
  onCancel: () => void
}

/** Units measured by weight or a fine volume: typed as a number. The rest are counted in quarters. */
const TYPED = new Set(['g', 'kg', 'ml', 'cl', 'mg'])

const FRACTIONS = [
  { value: 0, label: '–' },
  { value: 0.25, label: '¼' },
  { value: 0.5, label: '½' },
  { value: 0.75, label: '¾' },
] as const

const WHOLE_MAX = 30

/** The amount split into a whole number and the nearest quarter: 1,3 → 1 and ¼. */
function split(quantity: number): { whole: number; quarter: number } {
  const quarters = Math.round(quantity * 4)
  return { whole: Math.min(WHOLE_MAX, Math.floor(quarters / 4)), quarter: (quarters % 4) / 4 }
}

/**
 * "Hur mycket?" (the user, 2026-11-20): the amount column opens this instead of a small
 * field. Grams and millilitres are typed; pieces and spoons are chosen as a whole number
 * and a quarter — "1¼ st" without having to type a fraction.
 */
export function AmountDialog({ name, quantity, unit: startUnit, units, onSave, onCancel }: Props) {
  const [unit, setUnit] = useState(startUnit)
  const [text, setText] = useState(formatAmount(quantity))
  const start = split(quantity)
  const [whole, setWhole] = useState(start.whole)
  const [quarter, setQuarter] = useState(start.quarter)
  const inputRef = useRef<HTMLInputElement>(null)
  const firstSelect = useRef<HTMLSelectElement>(null)
  const cancelRef = useRef(onCancel)
  useEffect(() => {
    cancelRef.current = onCancel
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelRef.current()
    }
    window.addEventListener('keydown', onKey)
    const unlock = lockScroll()
    return () => {
      window.removeEventListener('keydown', onKey)
      unlock()
    }
  }, [])

  const typed = TYPED.has(unit)
  useEffect(() => {
    if (typed) inputRef.current?.select()
    else firstSelect.current?.focus()
  }, [typed])

  const typedValue = Number(text.trim().replace(',', '.'))
  const value = typed ? typedValue : whole + quarter
  const valid = Number.isFinite(value) && value > 0 && value <= 100_000

  const select =
    'numerals cursor-pointer rounded-[12px] bg-raised px-3 py-2 text-[1.35rem] font-semibold text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={`Mängd ${name}`}
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          // OK without a change keeps the amount exactly (0,85 dl is not snapped to 1).
          const untouched =
            unit === startUnit &&
            (typed ? text === formatAmount(quantity) : whole === start.whole && quarter === start.quarter)
          if (untouched) onCancel()
          else onSave(Math.round(value * 1000) / 1000, unit)
        }}
        className="w-full max-w-md rounded-t-[28px] bg-paper px-6 pt-6 pb-5 shadow-2xl sm:rounded-[28px]"
      >
        <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">Hur mycket?</h2>
        <p className="mt-1 font-sans text-[1.05rem] text-ink-soft">{name}</p>

        {units.length > 1 && (
          <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Enhet">
            {units.map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={u === unit}
                onClick={() => {
                  setUnit(u)
                  // The number stays; only the measure changes. Switching between the two
                  // kinds carries it over so nothing is lost.
                  if (TYPED.has(u) && !TYPED.has(unit)) setText(formatAmount(whole + quarter))
                  if (!TYPED.has(u) && TYPED.has(unit) && Number.isFinite(typedValue)) {
                    const s = split(typedValue)
                    setWhole(s.whole)
                    setQuarter(s.quarter)
                  }
                }}
                className={`min-w-12 rounded-full px-4 py-1.5 font-sans text-[1rem] ${
                  u === unit ? 'bg-ink text-paper' : 'text-ink shadow-[0_0_0_1px_var(--rule)] hover:bg-sunk'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        )}

        <div className="mt-5 flex items-center gap-3 font-sans text-[1.25rem] text-ink">
          {typed ? (
            <input
              ref={inputRef}
              type="text"
              inputMode="decimal"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={`Antal ${unit}`}
              className="numerals w-32 rounded-[12px] bg-raised px-3 py-2 text-right text-[1.35rem] font-semibold text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
            />
          ) : (
            <>
              <select
                ref={firstSelect}
                value={whole}
                onChange={(e) => setWhole(Number(e.target.value))}
                aria-label="Hela"
                className={select}
              >
                {Array.from({ length: WHOLE_MAX + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <select
                value={quarter}
                onChange={(e) => setQuarter(Number(e.target.value))}
                aria-label="Del"
                className={select}
              >
                {FRACTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </>
          )}
          <span>{unit}</span>
        </div>

        <div className="mt-7 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full px-4 py-2 font-sans text-[1rem] text-ink-soft hover:bg-sunk hover:text-ink"
          >
            Avbryt
          </button>
          <button
            type="submit"
            disabled={!valid}
            className="rounded-full bg-accent px-5 py-2 font-sans text-[1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-40"
          >
            OK
          </button>
        </div>
      </form>
    </div>
  )
}
