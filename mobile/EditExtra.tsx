import { useState } from 'react'
import { isFreeText } from '../src/sortiment.ts'
import { joinAmount, splitAmount } from './amount.ts'
import { MeasureButtons, NumberField } from './AmountField.tsx'
import type { Extra } from './extras.ts'
import { say } from '../src/language.ts'

type Props = {
  extra: Extra
  /** The new name (unchanged for anything but free text) and the amount, undefined when emptied. */
  onSave: (name: string, amount: string | undefined) => void
  onCancel: () => void
}

const FIELD = 'mt-1 w-full border border-ink bg-raised px-3 py-2.5 font-sans text-ink placeholder:text-ink-faint'

/**
 * "Ändra vara" (2026-12-17, the user: not having to remove an extra vara to change its
 * amount): what was typed, to correct, with Avbryt and OK. The name can be changed only on
 * free text; a product from the list keeps its own, which its picture and aisle belong to.
 * The amount is a number and a row of measures; one the buttons cannot say (a recipe's
 * "2 msk") is shown and kept until a number is typed or it is taken away.
 * The box sits high on the screen, clear of the keyboard.
 */
export function EditExtra({ extra, onSave, onCancel }: Props) {
  const [name, setName] = useState(extra.name)
  const start = splitAmount(extra.amount ?? '')
  const [number, setNumber] = useState(start?.number ?? '')
  const [measure, setMeasure] = useState(start?.measure ?? 'st')
  const [kept, setKept] = useState(start ? undefined : extra.amount)
  const typed = isFreeText(extra)
  const valid = name.trim() !== ''

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-50 overflow-y-auto bg-ink/50 px-4" onClick={onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="andra-vara"
        className="mx-auto mt-16 mb-4 w-full max-w-md border border-ink bg-paper p-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          // Untouched keeps the text as it was written ("200g").
          const untouched = start && number === start.number && measure === start.measure
          onSave(typed ? name.trim() : extra.name, untouched ? extra.amount : (joinAmount(number, measure) ?? kept))
        }}
      >
        <h2 id="andra-vara" className="wonk font-display text-[1.4rem] font-semibold leading-tight text-ink">
          {typed ? say('Ändra vara') : extra.name}
        </h2>
        {typed && (
          <label className="mt-4 block font-sans text-[0.85rem] text-ink-soft">
            {say('Vara')}
            <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={`${FIELD} text-[1rem]`} />
          </label>
        )}
        <div className="mt-4 font-sans text-[0.85rem] text-ink-soft">
          {say('Mängd')}
          {kept && (
            <p className="mt-1 flex items-baseline justify-between gap-3">
              <span className={`text-[1rem] ${joinAmount(number, measure) ? 'line-through' : 'text-ink'}`}>{kept}</span>
              <button type="button" onClick={() => setKept(undefined)} className="py-1 underline underline-offset-4">
                {say('Ta bort')}
              </button>
            </p>
          )}
          <NumberField
            autoFocus
            value={number}
            onChange={setNumber}
            placeholder={kept ? say('Ny mängd') : say('Antal')}
            label={say('Mängd')}
            className={`numerals ${FIELD} text-[1.35rem] font-semibold placeholder:font-normal`}
          />
          <div className="mt-2">
            <MeasureButtons value={measure} onChange={setMeasure} />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className="border border-ink py-3 font-sans text-[0.95rem] text-ink">
            {say('Avbryt')}
          </button>
          <button type="submit" disabled={!valid} className="bg-ink py-3 font-sans text-[0.95rem] text-paper disabled:opacity-40">
            {say('OK')}
          </button>
        </div>
      </form>
    </div>
  )
}
