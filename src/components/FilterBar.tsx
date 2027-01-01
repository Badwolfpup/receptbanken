import { useState } from 'react'
import { formatKcal } from '../format.ts'
import {
  EMPTY_FILTERS,
  TIME_PRESETS,
  isFiltered,
  type Filters,
  type SortKey,
} from '../filtering.ts'
import { say, word } from '../language.ts'

type Props = {
  filters: Filters
  onChange: (next: Filters) => void
  tags: { tag: string; count: number }[]
  /** How many recipes have small steps with clips. */
  clipCount: number
  kcalCeiling: number
  /** False for baking and desserts, which nobody picks by their calories. */
  calories: boolean
  resultCount: number
  totalCount: number
}

const SORT_LABELS: Record<SortKey, string> = {
  'kcal-asc': say('Kalorier, lägst först'),
  'kcal-desc': say('Kalorier, högst först'),
  title: say('Namn (A–Ö)'),
  newest: say('Senast tillagda'),
  rating: say('Betyg, högst först'),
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
  clipCount,
  kcalCeiling,
  calories,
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
    <div className="sticky top-0 z-20 -mx-6 bg-paper/92 px-6 pt-5 pb-4 backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[15rem] flex-1">
          <span className="sr-only">{say('Sök recept')}</span>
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
            placeholder={say('Sök på namn eller ingrediens, t.ex. köttfärs')}
            className="w-full rounded-[14px] bg-raised py-3 pr-4 pl-11 font-sans text-[1rem] text-ink shadow-[0_0_0_1px_var(--rule)] placeholder:text-ink-faint focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
          />
        </label>

        <label className="flex items-center gap-2">
          <span className="sr-only">{say('Sortering')}</span>
          <select
            value={filters.sort}
            onChange={(e) => set({ sort: e.target.value as SortKey })}
            className="rounded-[14px] bg-raised px-3 py-3 font-sans text-[0.95rem] text-ink shadow-[0_0_0_1px_var(--rule)] focus:shadow-[0_0_0_2px_var(--accent)] focus:outline-none"
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).filter((key) => calories || !key.startsWith('kcal')).map((key) => (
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
            {word(tag)}
            <span className="ml-1.5 opacity-60">{count}</span>
          </Chip>
        ))}
        {clipCount > 0 && [true, false].map((clips) => (
          <Chip
            key={String(clips)}
            active={filters.clips === clips}
            onClick={() => set({ clips: filters.clips === clips ? null : clips })}
          >
            {clips ? say('med klipp') : say('utan klipp')}
            <span className="ml-1.5 opacity-60">{clips ? clipCount : totalCount - clipCount}</span>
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
          {more ? say('Färre val') : hiddenActive ? say('Fler val (valda)') : say('Fler val')}
        </button>
        <span className="numerals ml-auto font-sans text-[0.9rem] text-ink-soft">
          {active ? say('{0} av {1} recept', resultCount, totalCount) : say('{0} recept', totalCount)}
        </span>
        {active && (
          <button
            type="button"
            onClick={() => onChange({ ...EMPTY_FILTERS, sort: filters.sort })}
            className="font-sans text-[0.9rem] text-accent underline decoration-from-font underline-offset-4 hover:no-underline"
          >
            {say('Rensa')}
          </button>
        )}
      </div>

      {more && (
        <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[20px] bg-raised px-5 py-4 shadow-[0_0_0_1px_var(--rule)]">
          {/* The calorie ceiling is the filter this app exists for, so it leads. */}
          {calories && <div className="flex min-w-[16rem] flex-1 items-center gap-3">
            <span className="shrink-0 font-sans text-[0.9rem] text-ink-soft">{say('Högst')}</span>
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
              aria-label={say('Högsta antal kalorier per portion')}
              className="h-4 flex-1"
            />
            <span className="numerals w-20 shrink-0 text-right font-sans text-[0.95rem] font-semibold text-ink">
              {filters.maxKcal === null ? say('alla') : say('{0} kcal', formatKcal(filters.maxKcal))}
            </span>
          </div>}

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-sans text-[0.9rem] text-ink-soft">{say('Tid')}</span>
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
