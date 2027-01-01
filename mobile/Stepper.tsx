import { say } from '../src/language.ts'

type Props = { value: number; onChange: (value: number) => void; min?: number; max?: number }

/** − n + with buttons big enough for a thumb. */
export function Stepper({ value, onChange, min = 1, max = 20 }: Props) {
  const button = 'size-10 border border-ink font-sans text-[1.2rem] leading-none text-ink disabled:opacity-30'
  return (
    <span className="flex items-center gap-3">
      <button type="button" aria-label={say('Färre')} disabled={value <= min} onClick={() => onChange(value - 1)} className={button}>
        −
      </button>
      <span className="numerals w-6 text-center font-sans text-[1.05rem] font-semibold text-ink">{value}</span>
      <button type="button" aria-label={say('Fler')} disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>
        +
      </button>
    </span>
  )
}
