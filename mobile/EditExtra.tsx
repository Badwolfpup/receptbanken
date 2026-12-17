import { useState } from 'react'
import { isFreeText } from '../src/sortiment.ts'
import type { Extra } from './extras.ts'

type Props = {
  extra: Extra
  /** The new name (unchanged for anything but free text) and the amount, undefined when emptied. */
  onSave: (name: string, amount: string | undefined) => void
  onCancel: () => void
}

const FIELD = 'mt-1 w-full border border-ink bg-raised px-3 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint'

/**
 * "Ändra vara" (2026-12-17, the user: not having to remove an extra vara to change its
 * amount): what was typed, to correct, with Avbryt and OK. The name can be changed only on
 * free text; a product from the list keeps its own, which its picture and aisle belong to.
 * The box sits high on the screen, clear of the keyboard.
 */
export function EditExtra({ extra, onSave, onCancel }: Props) {
  const [name, setName] = useState(extra.name)
  const [amount, setAmount] = useState(extra.amount ?? '')
  const typed = isFreeText(extra)
  const valid = name.trim() !== ''

  return (
    <div className="pt-safe fixed inset-0 z-50 overflow-y-auto bg-ink/50 px-4" onClick={onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="andra-vara"
        className="mx-auto mt-16 mb-4 w-full max-w-md border border-ink bg-paper p-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onSave(typed ? name.trim() : extra.name, amount.trim() || undefined)
        }}
      >
        <h2 id="andra-vara" className="wonk font-display text-[1.4rem] font-semibold leading-tight text-ink">
          {typed ? 'Ändra vara' : extra.name}
        </h2>
        {typed && (
          <label className="mt-4 block font-sans text-[0.85rem] text-ink-soft">
            Vara
            <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={FIELD} />
          </label>
        )}
        <label className="mt-4 block font-sans text-[0.85rem] text-ink-soft">
          Mängd
          <input
            autoFocus
            value={amount}
            maxLength={40}
            placeholder="t.ex. 2 st"
            onFocus={(e) => e.target.select()}
            onChange={(e) => setAmount(e.target.value)}
            className={FIELD}
          />
        </label>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className="border border-ink py-3 font-sans text-[0.95rem] text-ink">
            Avbryt
          </button>
          <button type="submit" disabled={!valid} className="bg-ink py-3 font-sans text-[0.95rem] text-paper disabled:opacity-40">
            OK
          </button>
        </div>
      </form>
    </div>
  )
}
