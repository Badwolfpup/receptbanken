import { useEffect, useRef, useState, type ReactNode } from 'react'
import { lockScroll } from '../scrollLock.ts'
import { isSwedish, parseNumber, say, typedNumber } from '../language.ts'
import { amountText, unitWord } from '../amounts.ts'

type Props = {
  name: string
  /** The amount on screen now, in `unit`. */
  quantity: number
  unit: string
  /** The units the row can be counted in, most natural first. */
  units: readonly string[]
  /** What the recipe says, when the amount is being decided here. */
  hint?: string
  /** The amount shown is only a suggestion: OK takes it even when it is left as it is. */
  suggested?: boolean
  /** Grams in one of a unit this cannot be counted in yet, or null when nobody knows; undefined when it can. */
  weightOf?: (unit: string) => number | null | undefined
  /** Said about the amount as it is chosen: what a portion comes to. */
  tells?: (quantity: number, unit: string, weighs?: { grams: number; guessed: boolean }) => ReactNode
  onSave: (quantity: number, unit: string, weighs?: { grams: number; guessed: boolean }) => void
  onCancel: () => void
}

/** Units measured by weight or a fine volume: typed as a number. The rest are counted in quarters. */
const TYPED = new Set(['g', 'kg', 'ml', 'cl', 'mg', 'oz'])

const FRACTIONS = [
  { value: 0, label: '–' },
  { value: 0.25, label: '¼' },
  { value: 0.5, label: '½' },
  { value: 0.75, label: '¾' },
  ...(isSwedish() ? [] : [{ value: 1 / 3, label: '⅓' }, { value: 2 / 3, label: '⅔' }]),
].sort((a, b) => a.value - b.value)

const WHOLE_MAX = 30

/** Where a newly chosen measure starts (the user, 2026-12-29): one of it, or a hundred grams. */
const startAt = (unit: string): number => (unit === 'g' || unit === 'ml' ? 100 : unit === 'oz' ? 4 : 1)

/** The amount split into a whole number and the nearest quarter: 1,3 → 1 and ¼. */
function split(quantity: number): { whole: number; quarter: number } {
  const whole = Math.floor(quantity + 0.125)
  const quarter = FRACTIONS.reduce((a, b) => (Math.abs(b.value - (quantity - whole)) <= Math.abs(a.value - (quantity - whole)) ? b : a)).value
  return { whole: Math.min(WHOLE_MAX, whole), quarter }
}

/**
 * "Hur mycket?" (the user, 2026-11-20): the amount column opens this instead of a small
 * field. Grams and millilitres are typed; pieces and spoons are chosen as a whole number
 * and a quarter — "1¼ st" without having to type a fraction.
 */
export function AmountDialog({ name, quantity, unit: startUnit, units, hint, suggested, weightOf, tells, onSave, onCancel }: Props) {
  const [unit, setUnit] = useState(startUnit)
  const [text, setText] = useState(typedNumber(quantity, 1))
  const start = split(quantity)
  const [whole, setWhole] = useState(start.whole)
  const [quarter, setQuarter] = useState(start.quarter)
  const [weight, setWeight] = useState('')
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

  const typedValue = parseNumber(text)
  const value = typed ? typedValue : whole + quarter
  const rough = weightOf?.(unit)
  const grams = parseNumber(weight)
  const weighed = rough === undefined || (Number.isFinite(grams) && grams > 0 && grams <= 20_000)
  const valid = Number.isFinite(value) && value > 0 && value <= 100_000 && weighed

  const choose = (u: string) => {
    if (u === unit) return
    // Spoons for spoons keep the number. 230 g is not 230 st, so between the two kinds it starts over.
    const keeps = u !== startUnit && !TYPED.has(u) && !TYPED.has(unit)
    if (!keeps) {
      const next = u === startUnit ? quantity : startAt(u)
      setText(typedNumber(next, 1))
      setWhole(split(next).whole)
      setQuarter(split(next).quarter)
    }
    const w = weightOf?.(u)
    setWeight(w ? typedNumber(w, 1) : '')
    setUnit(u)
  }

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
        aria-label={say('Mängd {0}', name)}
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          // OK without a change keeps the amount exactly (0,85 dl is not snapped to 1).
          const untouched =
            unit === startUnit &&
            (typed ? text === typedNumber(quantity, 1) : whole === start.whole && quarter === start.quarter)
          const amount = Math.round(value * 1000) / 1000
          if (untouched && !suggested) onCancel()
          else if (rough === undefined) onSave(untouched ? quantity : amount, unit)
          else onSave(amount, unit, { grams, guessed: grams === rough })
        }}
        className="w-full max-w-md rounded-t-[28px] bg-paper px-6 pt-6 pb-5 shadow-2xl sm:rounded-[28px]"
      >
        <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">{say('Hur mycket?')}</h2>
        <p className="mt-1 font-sans text-[1.05rem] text-ink-soft">{name}</p>
        {hint && <p className="mt-1 font-sans text-[0.95rem] leading-snug text-ink-soft">{hint}</p>}

        {units.length > 1 && (
          <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label={say('Enhet')}>
            {units.map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={u === unit}
                onClick={() => choose(u)}
                className={`min-w-12 rounded-full px-4 py-1.5 font-sans text-[1rem] ${
                  u === unit ? 'bg-ink text-paper' : 'text-ink shadow-[0_0_0_1px_var(--rule)] hover:bg-sunk'
                }`}
              >
                {unitWord(u)}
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
              aria-label={say('Antal {0}', unitWord(unit))}
              className="numerals w-32 rounded-[12px] bg-raised px-3 py-2 text-right text-[1.35rem] font-semibold text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
            />
          ) : (
            <>
              <select
                ref={firstSelect}
                value={whole}
                onChange={(e) => setWhole(Number(e.target.value))}
                aria-label={say('Hela')}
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
                aria-label={say('Del')}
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
          <span>{unitWord(unit, value)}</span>
        </div>

        {rough !== undefined && (
          <label className="mt-4 block font-sans text-[1.05rem] text-ink">
            <span className="flex flex-wrap items-center gap-3">
              {say('{0} väger ungefär', amountText(1, unit))}
              <input
                type="text"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                aria-label={say('Gram i {0}', amountText(1, unit))}
                className="numerals w-24 rounded-[12px] bg-raised px-3 py-1.5 text-right text-[1.15rem] font-semibold text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
              />
              g
            </span>
            <span className="mt-1.5 block text-[0.95rem] leading-snug text-ink-soft">
              {rough === null ? say('Behövs för kalorierna. En grov gissning räcker.') : say('Programmets gissning. Ändra om du vet bättre.')}
            </span>
          </label>
        )}

        {tells && (
          <div className="mt-5 min-h-12 border-t border-rule pt-4 font-sans text-[1.05rem] text-ink" aria-live="polite">
            {valid ? tells(value, unit, rough === undefined ? undefined : { grams, guessed: grams === rough }) : <span className="text-ink-soft">{say('Fyll i mängden så ser du kalorierna.')}</span>}
          </div>
        )}

        <div className="mt-7 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full px-4 py-2 font-sans text-[1rem] text-ink-soft hover:bg-sunk hover:text-ink"
          >
            {say('Avbryt')}
          </button>
          <button
            type="submit"
            disabled={!valid}
            className="rounded-full bg-accent px-5 py-2 font-sans text-[1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-40"
          >
            {say('OK')}
          </button>
        </div>
      </form>
    </div>
  )
}
