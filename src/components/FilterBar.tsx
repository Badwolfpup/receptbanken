import { useState } from 'react'
import { formatKcal } from '../format.ts'
import {
  EMPTY_FILTERS,
  TIME_PRESETS,
  isFiltered,
  type Filters,
  type SortKey,
} from '../filtering.ts'

type Props = {
  filters: Filters
  onChange: (next: Filters) => void
  tags: { tag: string; count: number }[]
  kcalCeiling: number
  resultCount: number
  totalCount: number
}

const SORT_LABELS: Record<SortKey, string> = {
  'kcal-asc': 'Kalorier, lägst först',
  'kcal-desc': 'Kalorier, högst först',
  title: 'Namn (A–Ö)',
  newest: 'Senast tillagda',
  rating: 'Betyg, högst först',
}

/** Small pill toggle used for both time presets and tags. */
function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3.5 py-1.5 font-sans text-[0.9rem] transition-colors duration-150 ${
        active ? 'bg-accent text-paper' : 'bg-accent-soft text-ink hover:bg-salvia/50'
      }`}
    >
      {children}
    </button>
  )
}

export function FilterBar({
  filters,
  onChange,
  tags,
  kcalCeiling,
  resultCount,
  totalCount,
}: Props) {
  const [more, setMore] = useState(false)
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  const active = isFiltered(filters)

  const toggleTag = (tag: string) =>
    set({
      tags: filters.tags.includes(tag)
        ? filters.tags.filter((t) => t !== tag)
        : [...filters.tags, tag],
    })

  // The most used tags are always in view; the rest, the calorie ceiling and time wait behind "Fler val".
  // middag and lunch are on nearly every dish, so they filter nothing worth a place up front.
  const shownTags = more ? tags : tags.filter((t) => t.tag !== 'middag' && t.tag !== 'lunch').slice(0, 7)
  const hiddenActive =
    filters.maxKcal !== null || filters.maxMinutes !== null || filters.tags.some((t) => !shownTags.some((s) => s.tag === t))

  return (
    <div className="sticky top-[var(--nav-h,0px)] z-20 -mx-6 bg-paper/92 px-6 pt-5 pb-4 backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[15rem] flex-1">
          <span className="sr-only">Sök recept</span>
          <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-ink-soft"
          >
            <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="1.7" />
            <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={filters.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="Sök på namn eller ingrediens, t.ex. köttfärs"
            className="w-full rounded-[14px] bg-raised py-3 pr-4 pl-11 font-sans text-[1rem] text-ink shadow-[0_0_0_1px_var(--rule)] placeholder:text-ink-faint focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
          />
        </label>

        <label className="flex items-center gap-2">
          <span className="sr-only">Sortering</span>
          <select
            value={filters.sort}
            onChange={(e) => set({ sort: e.target.value as SortKey })}
            className="rounded-[14px] bg-raised px-3 py-3 font-sans text-[0.95rem] text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <option key={key} value={key} className="bg-paper text-ink">
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {shownTags.map(({ tag, count }) => (
          <Chip key={tag} active={filters.tags.includes(tag)} onClick={() => toggleTag(tag)}>
            {tag}
            <span className="ml-1.5 opacity-60">{count}</span>
          </Chip>
        ))}
        <button
          type="button"
          onClick={() => setMore(!more)}
          aria-expanded={more}
          className={`rounded-full border-[1.5px] px-3.5 py-1.5 font-sans text-[0.9rem] transition-colors ${
            hiddenActive && !more ? 'border-accent text-accent' : 'border-rule text-ink-soft hover:border-ink-soft hover:text-ink'
          }`}
        >
          {more ? 'Färre val' : hiddenActive ? 'Fler val (valda)' : 'Fler val'}
        </button>
        <span className="numerals ml-auto font-sans text-[0.9rem] text-ink-soft">
          {active ? `${resultCount} av ${totalCount} recept` : `${totalCount} recept`}
        </span>
        {active && (
          <button
            type="button"
            onClick={() => onChange({ ...EMPTY_FILTERS, sort: filters.sort })}
            className="font-sans text-[0.9rem] text-accent underline decoration-from-font underline-offset-4 hover:no-underline"
          >
            Rensa
          </button>
        )}
      </div>

      {more && (
        <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[20px] bg-raised px-5 py-4 shadow-[0_0_0_1px_var(--rule)]">
          {/* The calorie ceiling is the filter this app exists for, so it leads. */}
          <div className="flex min-w-[16rem] flex-1 items-center gap-3">
            <span className="shrink-0 font-sans text-[0.9rem] text-ink-soft">Högst</span>
            <input
              type="range"
              min={100}
              max={kcalCeiling}
              step={25}
              value={filters.maxKcal ?? kcalCeiling}
              onChange={(e) => {
                const value = Number(e.target.value)
                set({ maxKcal: value >= kcalCeiling ? null : value })
              }}
              aria-label="Högsta antal kalorier per portion"
              className="h-4 flex-1"
            />
            <span className="numerals w-20 shrink-0 text-right font-sans text-[0.95rem] font-semibold text-ink">
              {filters.maxKcal === null ? 'alla' : `${formatKcal(filters.maxKcal)} kcal`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-sans text-[0.9rem] text-ink-soft">Tid</span>
            {TIME_PRESETS.map(({ label, minutes }) => (
              <Chip
                key={minutes}
                active={filters.maxMinutes === minutes}
                onClick={() => set({ maxMinutes: filters.maxMinutes === minutes ? null : minutes })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
