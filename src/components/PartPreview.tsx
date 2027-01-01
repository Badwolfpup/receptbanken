import { useEffect, useRef } from 'react'
import { imageSrc } from '../api.ts'
import type { PartFile } from '../parts.ts'
import { formatAmount, formatKcal } from '../format.ts'
import { PartSteps } from './PartSteps.tsx'
import { say } from '../language.ts'

type Props = {
  part: PartFile
  /** "I marinaden" / "I såsen", and "Marinaden" / "Såsen" over the steps. */
  inTitle: string
  stepsTitle: string
  /** Its rows at the recipe's amounts and the portions being cooked: "2 msk Tabasco". */
  lines: readonly string[]
  /** Per portion of the recipe it would go into. */
  kcal: number
  /** Already the recipe's: the button only goes back. */
  chosen: boolean
  onChoose: () => void
  /** "Tillbaka" and Esc: close this only, leaving the picker as it was. */
  onBack: () => void
}

/** A marinade or sauce to read before choosing it, over its picker: what goes in and how it is made. */
export function PartPreview({ part, inTitle, stepsTitle, lines, kcal, chosen, onChoose, onBack }: Props) {
  const backRef = useRef(onBack)
  useEffect(() => {
    backRef.current = onBack
  })
  useEffect(() => {
    // Captured before the picker's own Esc handler, so Esc closes only this.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      backRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onBack()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={part.name}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:max-h-[88vh] sm:rounded-[28px]"
      >
        <header className="flex items-center justify-between gap-4 border-b border-rule px-4 py-3 sm:px-6">
          <button type="button" onClick={onBack} className="font-sans text-[0.85rem] text-ink-soft hover:text-accent">
            {say('← Tillbaka')}
          </button>
          <button
            type="button"
            onClick={chosen ? onBack : onChoose}
            className="border border-accent bg-accent px-3 py-1.5 font-sans text-[0.85rem] font-semibold text-paper transition-colors hover:opacity-90"
          >
            {chosen ? say('Redan vald') : say('Välj den här')}
          </button>
        </header>

        <div className="overflow-y-auto px-4 py-5 sm:px-6">
          <div className="grid gap-5 sm:grid-cols-[1fr_11rem] sm:items-start">
            <div>
              <h2 className="wonk font-display text-[1.9rem] leading-[1.02] font-semibold text-balance text-ink">
                {part.name}
              </h2>
              {part.description && (
                <p className="mt-3 font-sans text-[0.88rem] leading-relaxed text-ink-soft">{part.description}</p>
              )}
              <p className="numerals mt-3 font-sans text-[0.8rem] text-ink-soft">
                <span className="text-[1.3rem] font-semibold text-accent">{formatKcal(kcal)}</span>{say(' kcal per portion')}
                {part.origin && (
                  <span className="text-ink-faint">
                    {say(' · efter ')}
                    <a href={part.origin.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent">
                      {part.origin.name}
                    </a>
                    {part.origin.rating && say(', {0} av 5', formatAmount(part.origin.rating.value))}
                  </span>
                )}
              </p>
            </div>
            {part.image && (
              <div className="aspect-[5/4] overflow-hidden rounded-[16px] bg-sunk">
                <img src={imageSrc(part.image.file)} alt={part.image.alt} className="h-full w-full object-cover" />
              </div>
            )}
          </div>

          <h3 className="mt-6 border-b border-rule pb-1.5 font-display text-lg font-semibold text-ink">{inTitle}</h3>
          <ul>
            {lines.map((line) => (
              <li key={line} className="border-b border-rule py-1 font-sans text-[0.88rem] text-ink">
                {line}
              </li>
            ))}
          </ul>
          <PartSteps title={stepsTitle} part={part} />
        </div>
      </div>
    </div>
  )
}
