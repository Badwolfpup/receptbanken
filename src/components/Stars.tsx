import { say } from '../language.ts'

type Props = {
  /** 1–5, or null for "not rated yet". */
  rating: number | null
  /** When given, the stars become buttons. Clicking the current rating clears it. */
  onChange?: (rating: number | null) => void
  disabled?: boolean
  size?: 'sm' | 'lg'
}

const STARS = [1, 2, 3, 4, 5] as const

/**
 * Five stars, filled up to the rating. An unrated recipe shows five hollow stars
 * and says so in words, because hollow stars alone read as "zero out of five"
 * rather than "no opinion yet".
 */
export function Stars({ rating, onChange, disabled = false, size = 'sm' }: Props) {
  const glyph = size === 'lg' ? 'text-[1.4rem]' : 'text-[0.85rem]'
  const label = rating === null ? say('Inte betygsatt') : say('{0} av 5', rating)

  return (
    <span className="inline-flex items-center gap-2" role={onChange ? 'radiogroup' : undefined}>
      <span className={`inline-flex ${size === 'lg' ? 'gap-0.5' : 'gap-px'}`} aria-label={label}>
        {STARS.map((n) => {
          const filled = rating !== null && n <= rating
          const className = `${glyph} leading-none ${filled ? 'text-ochre' : 'text-ink-faint/50'}`
          if (!onChange) {
            return (
              <span key={n} className={className} aria-hidden="true">
                {filled ? '★' : '☆'}
              </span>
            )
          }
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={say('{0} av 5', n)}
              disabled={disabled}
              onClick={() => onChange(rating === n ? null : n)}
              className={`${className} px-0.5 transition-colors hover:text-ochre disabled:opacity-50`}
            >
              {filled ? '★' : '☆'}
            </button>
          )
        })}
      </span>
      <span
        className={`font-sans ${
          size === 'lg' ? 'text-[0.8rem]' : 'text-[0.8rem]'
        } ${rating === null ? 'text-ink-faint' : 'text-ink-soft'}`}
      >
        {label}
      </span>
    </span>
  )
}
