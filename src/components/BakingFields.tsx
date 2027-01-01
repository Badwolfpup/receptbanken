import { useState } from 'react'
import { MAKES_UNITS, type MakesUnit } from '../baking.ts'
import { FIELD } from './fields.ts'
import { say } from '../language.ts'

const CHOICE = 'min-h-11 rounded-[12px] border px-4 font-sans text-[1rem]'
const choice = (on: boolean) => `${CHOICE} ${on ? 'border-accent bg-accent text-paper' : 'border-ink-soft text-ink hover:border-ink'}`

export const MAT = say('Mat')
export const BAKNING = say('Bakning och dessert')

/** Mat or Bakning och dessert: where the recipe stands, and whether its calories are fitted and judged. */
export function KindSwitch({ baked, onChange }: { baked: boolean; onChange: (baked: boolean) => void }) {
  return (
    <div role="group" aria-label={say('Sorts recept')} className="flex flex-wrap gap-2">
      {[false, true].map((b) => (
        <button key={String(b)} type="button" aria-pressed={baked === b} onClick={() => onChange(b)} className={choice(baked === b)}>
          {b ? BAKNING : MAT}
        </button>
      ))}
    </div>
  )
}

const UNIT_NAMES: Record<MakesUnit, string> = { st: say('st¦bakat'), bitar: say('bitar'), portioner: say('portioner') }

/** "Ger [20] st": how many it makes, 1–100. Half typed or out of range is not passed on. */
export function MadeField({ count, unit, units = MAKES_UNITS, onChange }: { count: number; unit: MakesUnit; units?: readonly MakesUnit[]; onChange: (count: number, unit: MakesUnit) => void }) {
  const [text, setText] = useState(String(count))
  const typed = (value: string): number | null => (/^\d{1,3}$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= 100 ? Number(value) : null)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        inputMode="numeric"
        aria-label={say('Hur många receptet ger')}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value)
          const n = typed(e.target.value)
          if (n) onChange(n, unit)
        }}
        onBlur={() => setText(String(typed(text) ?? count))}
        className={`${FIELD} numerals w-20! text-center`}
      />
      {units.length === 1 ? (
        <span className="font-sans text-[1rem] text-ink">{UNIT_NAMES[units[0]!]}</span>
      ) : (
        units.map((u) => (
          <button key={u} type="button" aria-pressed={unit === u} onClick={() => onChange(count, u)} className={choice(unit === u)}>
            {UNIT_NAMES[u]}
          </button>
        ))
      )}
    </div>
  )
}
