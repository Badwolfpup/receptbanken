import { MEASURES, typedNumber, type Measure } from './amount.ts'
import { unitWord } from '../src/amounts.ts'
import { say } from '../src/language.ts'

type NumberProps = {
  value: string
  onChange: (value: string) => void
  onFocus?: () => void
  autoFocus?: boolean
  placeholder?: string
  label: string
  className: string
}

/** The number of an amount: the phone shows its number pad, not the keyboard. */
export function NumberField({ value, onChange, onFocus, autoFocus, placeholder, label, className }: NumberProps) {
  return (
    <input
      type="text"
      inputMode="decimal"
      enterKeyHint="done"
      autoComplete="off"
      autoFocus={autoFocus}
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onFocus={(e) => {
        e.target.select()
        onFocus?.()
      }}
      onChange={(e) => {
        const number = typedNumber(e.target.value)
        if (number !== null) onChange(number)
      }}
      className={className}
    />
  )
}

/** st, g, kg, dl, liter (in English others) as buttons side by side. A tap leaves the number pad open. */
export function MeasureButtons({ value, onChange }: { value: Measure; onChange: (measure: Measure) => void }) {
  return (
    <div className="grid grid-cols-5 border border-ink" role="radiogroup" aria-label={say('Mått')}>
      {MEASURES.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={value === m}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(m)}
          className={`py-3 font-sans text-[1rem] ${value === m ? 'bg-ink text-paper' : 'text-ink'} [&:not(:first-child)]:border-l [&:not(:first-child)]:border-ink`}
        >
          {unitWord(m)}
        </button>
      ))}
    </div>
  )
}
