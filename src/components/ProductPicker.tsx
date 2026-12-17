import { useEffect, useMemo, useRef, useState } from 'react'
import { lockScroll } from '../scrollLock.ts'
import { formatKcal } from '../format.ts'

/**
 * The product picker: an overlay of cards to choose a bread, a topping, a
 * yoghurt — or which chicken goes into a dinner — by looking at the packet.
 *
 * It knows nothing about where options come from. The caller prices each one
 * in whatever measure makes sense for the slot (per st for bread, per dl for
 * yoghurt, per macka for a topping, per 100 g for meat) and hands over a flat
 * list; options with a `section` are grouped under it, in first-seen order.
 * With `tabs`, each option names its tab and only one tab shows at a time
 * (Ris / Pasta / Potatis for a side dish); search and chips work within it.
 */

export type PickerOption = {
  id: string
  name: string
  /** Brand and pack size, or anything else worth a second line. */
  detail?: string
  image: { src: string; packshot: boolean } | null
  kcal: number | null
  /** What the kcal figure is for: "per st", "per dl", "per macka". */
  per: string
  /** Filter chips. An option shows when it carries every active chip. */
  tags?: string[]
  /** Group heading, e.g. "Sparade" or "Från hyllan". */
  section?: string
  /** Shown instead of the kcal and blocks choosing, e.g. "enheten går inte att räkna". */
  disabled?: string
  /** A second, quieter line under the kcal, e.g. "styckvikt anges när du väljer". */
  hint?: string
  /** "19,90 kr · 19,90 kr/kg", and the date Willys showed it (prices move weekly). */
  price?: { text: string; date?: string }
  /** Which of the picker's `tabs` the option is under. */
  tab?: string
  /** The user's store, when it does not sell this (data/butik.json): hidden until asked for. */
  elsewhere?: string
  /** What it is made of, one line each ("2 msk Tabasco"): a marinade shows its ingredients on the card. */
  lines?: string[]
}

export type PickerTab = { id: string; label: string }

type Props = {
  title: string
  options: readonly PickerOption[]
  /** The current choice: one id, or a set of them for a multi-choice slot. */
  selected: string | null | ReadonlySet<string>
  /** Single choice: choose and close. Multi: toggle; "Klar" closes. */
  multi?: boolean
  /**
   * A promise means the choice takes a moment (a shelf product being saved):
   * the card says "Sparar…" until it settles, and a failure is shown here.
   */
  onSelect: (id: string) => void | Promise<void>
  onClose: () => void
  /** An extra card first in the grid, e.g. "Bara smör". */
  none?: { label: string; selected: boolean; onSelect: () => void }
  tabs?: readonly PickerTab[]
  /** The tab open first; defaults to the first. */
  initialTab?: string
  /** A line under the tabs, per tab, e.g. what choosing from it does to the amount. */
  tabNote?: (tab: string) => string | undefined
  /**
   * A "Visa" button in each card's corner, for looking before choosing (a
   * recipe in Veckan). The caller draws what it opens, over this overlay.
   */
  onPreview?: (id: string) => void
}

const isSelected = (selected: Props['selected'], id: string): boolean =>
  selected instanceof Set ? selected.has(id) : selected === id

export function ProductPicker({
  title,
  options: all,
  selected,
  multi = false,
  onSelect,
  onClose,
  none,
  tabs,
  initialTab,
  tabNote,
  onPreview,
}: Props) {
  const [tab, setTab] = useState(initialTab ?? tabs?.[0]?.id ?? '')
  /** Show what the user's store does not sell too; the current choice always shows. */
  const [everywhere, setEverywhere] = useState(false)
  const inTab = useMemo(() => (tabs ? all.filter((o) => o.tab === tab) : all), [all, tabs, tab])
  const elsewhere = inTab.filter((o) => o.elsewhere && !isSelected(selected, o.id))
  const options = useMemo(
    () => (everywhere ? inTab : inTab.filter((o) => !o.elsewhere || isSelected(selected, o.id))),
    [inTab, everywhere, selected],
  )
  const [query, setQuery] = useState('')
  const [chips, setChips] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const choose = (id: string) => {
    const result = onSelect(id)
    if (!(result instanceof Promise)) return
    setBusy(id)
    setError(null)
    result
      .catch((e: Error) => setError(`Det gick inte: ${e.message}`))
      .finally(() => setBusy(null))
  }
  const searchRef = useRef<HTMLInputElement>(null)

  // Held in a ref so a caller passing a fresh arrow each render does not
  // re-run the effect (re-focusing the search and toggling the page scroll).
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    const unlock = lockScroll()
    searchRef.current?.focus({ preventScroll: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      unlock()
    }
  }, [])

  const allTags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const o of options) for (const t of o.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1)
    // A chip that every option carries, or only one, filters nothing useful;
    // past the commonest sixteen the row stops helping and the search box is quicker.
    return [...counts.entries()]
      .filter(([, n]) => n > 1 && n < options.length)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv'))
      .slice(0, 16)
      .map(([t]) => t)
  }, [options])

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const visible = options.filter((o) => {
    const text = `${o.name} ${o.detail ?? ''} ${(o.tags ?? []).join(' ')} ${(o.lines ?? []).join(' ')}`.toLowerCase()
    return words.every((w) => text.includes(w)) && [...chips].every((c) => o.tags?.includes(c))
  })

  const sections: { title: string; items: PickerOption[] }[] = []
  for (const o of visible) {
    const key = o.section ?? ''
    const group = sections.find((s) => s.title === key)
    if (group) group.items.push(o)
    else sections.push({ title: key, items: [o] })
  }

  const toggleChip = (tag: string) =>
    setChips((prev) => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:max-h-[85vh] sm:rounded-[28px]"
      >
        <header className="border-b border-rule px-4 pt-5 pb-4 sm:px-7">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="wonk font-display text-[1.7rem] font-semibold text-ink">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-accent-soft px-4 py-1.5 font-sans text-[0.95rem] font-semibold text-ink hover:bg-salvia/50"
            >
              {multi ? 'Klar' : 'Stäng'}
            </button>
          </div>
          {tabs && (
            <div className="mt-3 flex flex-wrap gap-1" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => {
                    setTab(t.id)
                    setChips(new Set())
                  }}
                  className={`rounded-full px-3.5 py-1.5 font-sans text-[0.95rem] transition-colors ${
                    tab === t.id ? 'bg-accent text-paper font-semibold' : 'text-ink-soft hover:bg-sunk hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          {tabNote?.(tab) && <p className="mt-2 font-sans text-[0.85rem] text-ink-faint">{tabNote(tab)}</p>}
          {options.length > 6 && (
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Sök…"
              className="mt-3 w-full rounded-[14px] bg-raised px-4 py-2.5 font-sans text-[1rem] text-ink shadow-[0_0_0_1px_var(--rule)] placeholder:text-ink-faint focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
            />
          )}
          {allTags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleChip(tag)}
                  aria-pressed={chips.has(tag)}
                  className={`rounded-full px-3 py-1 font-sans text-[0.875rem] transition-colors ${
                    chips.has(tag) ? 'bg-accent text-paper' : 'bg-accent-soft text-ink hover:bg-salvia/50'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
          {error && <p className="mt-2 font-sans text-[0.8rem] text-over">{error}</p>}
        </header>

        <div className="overflow-y-auto px-4 py-5 sm:px-7">
          {none && (
            <button
              type="button"
              onClick={none.onSelect}
              className={`mb-4 w-full rounded-[14px] border-[1.5px] px-4 py-2.5 text-left font-sans text-[0.95rem] ${
                none.selected ? 'border-accent text-accent' : 'border-dashed border-rule text-ink-soft hover:border-accent hover:text-ink'
              }`}
            >
              {none.label}
            </button>
          )}
          {visible.length === 0 && <p className="font-sans text-[0.9rem] text-ink-faint">Inget matchar.</p>}
          {sections.map((section) => (
            <section key={section.title} className="mb-6 last:mb-0">
              {section.title && (
                <h3 className="mb-2 font-sans text-[0.8rem] text-ink-faint">
                  {section.title} <span className="numerals">· {section.items.length}</span>
                </h3>
              )}
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {section.items.map((o) => (
                  <li key={o.id} className="relative">
                    <OptionCard
                      option={o}
                      selected={isSelected(selected, o.id)}
                      busy={busy === o.id}
                      onSelect={() => choose(o.id)}
                      roomForPreview={Boolean(onPreview)}
                    />
                    {onPreview && (
                      // A sibling over the card's corner, not inside it: a button cannot hold a button.
                      <button
                        type="button"
                        onClick={() => onPreview(o.id)}
                        aria-label={`Visa ${o.name}`}
                        className="absolute right-2.5 bottom-2.5 rounded-full border border-rule bg-paper px-2.5 py-0.5 font-sans text-[0.85rem] text-ink-soft hover:border-accent hover:text-accent"
                      >
                        Visa
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!everywhere && elsewhere.length > 0 && (
            <button
              type="button"
              onClick={() => setEverywhere(true)}
              className="mt-4 font-sans text-[0.85rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
            >
              Visa även {elsewhere.length} som {elsewhere[0]!.elsewhere} inte har
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function OptionCard({
  option,
  selected,
  busy,
  onSelect,
  roomForPreview,
}: {
  option: PickerOption
  selected: boolean
  busy: boolean
  onSelect: () => void
  /** The "Visa" button sits over the bottom corner; keep the last line clear of it. */
  roomForPreview: boolean
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={Boolean(option.disabled) || busy}
      aria-pressed={selected}
      className={`group block h-full w-full rounded-[18px] bg-raised p-2 text-left transition-shadow ${roomForPreview ? 'pb-10' : ''} disabled:cursor-not-allowed disabled:opacity-50 ${
        selected ? 'shadow-[0_0_0_2px_var(--accent)]' : 'shadow-[0_0_0_1px_var(--rule)] hover:shadow-[0_0_0_1.5px_var(--accent)]'
      }`}
    >
      <Thumb image={option.image} alt={option.name} />
      <p
        title={option.name}
        className="mt-2 line-clamp-2 min-h-[2lh] font-sans text-[0.85rem] leading-snug font-medium text-ink group-hover:text-accent"
      >
        {option.name}
      </p>
      {option.detail && <p className="mt-0.5 truncate font-sans text-[0.8rem] text-ink-faint">{option.detail}</p>}
      <p className="mt-1 font-sans text-[0.85rem] text-ink-soft">
        {busy ? (
          'Sparar…'
        ) : option.disabled ? (
          option.disabled
        ) : option.kcal === null ? (
          'kcal okänt'
        ) : (
          <>
            <span className="numerals font-semibold text-ink">{formatKcal(option.kcal)}</span> kcal {option.per}
          </>
        )}
      </p>
      {option.price && (
        <p
          className="numerals mt-0.5 font-sans text-[0.8rem] text-ink-faint"
          title={option.price.date ? `Willys pris ${option.price.date}` : undefined}
        >
          {option.price.text}
        </p>
      )}
      {option.hint && !busy && <p className="mt-0.5 font-sans text-[0.8rem] text-ink-faint">{option.hint}</p>}
      {option.elsewhere && <p className="mt-0.5 font-sans text-[0.8rem] text-ochre">Inte på {option.elsewhere}</p>}
      {option.lines && option.lines.length > 0 && (
        <ul className="mt-2 space-y-0.5 border-t border-rule pt-2 font-sans text-[0.8rem] leading-snug text-ink-soft">
          {option.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </button>
  )
}

/** Packshots sit on white, contained; photos fill the square; no picture is an empty square. */
export function Thumb({
  image,
  alt,
  className = '',
  title,
}: {
  image: PickerOption['image']
  alt: string
  className?: string
  /** Hover text, e.g. "Exempelbild" on a table ingredient wearing a Willys packshot. */
  title?: string
}) {
  return (
    <div
      title={title}
      className={`relative aspect-square overflow-hidden rounded-[12px] ${image?.packshot ? 'bg-white' : 'bg-sunk'} ${className}`}
    >
      {image && (
        <img
          src={image.src}
          alt={alt}
          loading="lazy"
          className={`h-full w-full ${image.packshot ? 'object-contain p-1' : 'object-cover'}`}
        />
      )}
    </div>
  )
}
