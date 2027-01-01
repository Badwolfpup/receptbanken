import { amountText, unitWord } from '../amounts.ts'
import { useEffect, useRef, useState } from 'react'
import { lockScroll } from '../scrollLock.ts'
import { formatAmount } from '../format.ts'
import { parseNumber, say } from '../language.ts'

type Props = {
  name: string
  unit: string
  /** What one of the unit weighs now. */
  grams: number
  onSave: (grams: number, everywhere: boolean) => void
  onCancel: () => void
}

/**
 * "1 dl Gräddfil väger [97] g" (the user, 2026-11-14: weigh it yourself instead of asking):
 * a weight for one of the row's unit, in large type. Saved on the ingredient for new rows;
 * the checkbox also moves every other recipe's rows in that unit.
 */
export function GramsDialog({ name, unit, grams, onSave, onCancel }: Props) {
  const [text, setText] = useState(formatAmount(grams))
  const [everywhere, setEverywhere] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef(onCancel)
  useEffect(() => {
    cancelRef.current = onCancel
  })
  useEffect(() => {
    inputRef.current?.select()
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

  const value = parseNumber(text)
  const valid = Number.isFinite(value) && value > 0 && value <= 5000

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
        aria-label={say('Vikt för {0}', name)}
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onSave(Math.round(value * 100) / 100, everywhere)
        }}
        className="w-full max-w-md rounded-t-[28px] bg-paper px-6 pt-6 pb-5 shadow-2xl sm:rounded-[28px]"
      >
        <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">{say('Vad väger det?')}</h2>
        <label className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-2 font-sans text-[1.25rem] text-ink">
          <span>
            {amountText(1, unit)} {name}
          </span>
          <span className="flex items-baseline gap-2">
            {say('väger')}
            <input
              ref={inputRef}
              type="text"
              inputMode="decimal"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={say('Gram per {0}', unitWord(unit, 1))}
              className="numerals w-24 rounded-[12px] bg-raised px-3 py-1.5 text-right text-[1.35rem] font-semibold text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
            />
            g
          </span>
        </label>
        <p className="mt-3 font-sans text-[0.9rem] leading-relaxed text-ink-soft">
          {say('Sparas på ingrediensen, så nya rader får den här vikten. Raden här ändras när du trycker Spara ändringar.')}
        </p>
        <label className="mt-4 flex cursor-pointer items-start gap-3 font-sans text-[0.95rem] text-ink">
          <input
            type="checkbox"
            checked={everywhere}
            onChange={(e) => setEverywhere(e.target.checked)}
            className="mt-1 size-4 shrink-0 accent-accent"
          />
          <span>{say('Ändra också i alla andra recept som har {0} i {1} — deras kalorier räknas om direkt.', name, unitWord(unit))}</span>
        </label>
        <div className="mt-6 flex justify-end gap-3">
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
