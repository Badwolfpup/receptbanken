import { useEffect, useRef, useState } from 'react'
import { hostQuestions, type Asked } from '../ask.ts'
import { lockScroll } from '../scrollLock.ts'
import { parseNumber, say } from '../language.ts'

/** Shows the questions asked with src/ask.ts, over everything else on the page. */
export function AskHost() {
  const [asked, setAsked] = useState<Asked | null>(null)
  useEffect(() => hostQuestions(setAsked), [])
  return asked && <AskDialog {...asked} />
}

function AskDialog({ question, answer }: Asked) {
  const [text, setText] = useState(question.kind === 'number' && question.start ? String(question.start) : '')
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const before = document.activeElement
    const first = form.current?.querySelector<HTMLElement>('[data-first]')
    first?.focus()
    if (first instanceof HTMLInputElement) first.select()
    const unlock = lockScroll()
    return () => {
      unlock()
      if (before instanceof HTMLElement) before.focus()
    }
  }, [])

  useEffect(() => {
    // Captured, so Esc closes the question and not the picker under it as well.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      answer(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [answer])

  const value = question.kind === 'number' ? parseNumber(text) : 1
  const valid = value > 0 && (question.kind !== 'number' || (value < question.max && (!question.whole || Number.isInteger(value))))

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) answer(null)
      }}
    >
      <form
        ref={form}
        role="alertdialog"
        aria-modal="true"
        aria-label={question.title}
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) answer(value)
        }}
        className="w-full max-w-md rounded-t-[28px] bg-paper px-6 pt-6 pb-5 shadow-2xl sm:rounded-[28px]"
      >
        <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">{question.title}</h2>
        <p className="mt-3 font-sans text-[1rem] leading-relaxed text-ink-soft">{question.text}</p>
        {question.kind === 'number' && (
          <label className="mt-4 flex items-baseline gap-2 font-sans text-[1.25rem] text-ink">
            <input
              data-first
              type="text"
              inputMode={question.whole ? 'numeric' : 'decimal'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={question.label}
              className="numerals w-28 rounded-[12px] bg-raised px-3 py-1.5 text-right text-[1.35rem] font-semibold text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
            />
            {question.unit}
          </label>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => answer(null)}
            className="rounded-full px-4 py-2 font-sans text-[1rem] text-ink-soft hover:bg-sunk hover:text-ink"
          >
            {say('Avbryt')}
          </button>
          <button
            type="submit"
            data-first={question.kind === 'confirm' ? true : undefined}
            disabled={!valid}
            className="rounded-full bg-accent px-5 py-2 font-sans text-[1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-40"
          >
            {question.kind === 'confirm' ? question.yes : say('OK')}
          </button>
        </div>
      </form>
    </div>
  )
}
