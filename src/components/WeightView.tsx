import { useMemo, useState } from 'react'
import { saveWeight, deleteWeight } from '../api.ts'
import { dailyTargetKcal, maintenanceKcal, type Profile, type WeightLog, type WeightEntry } from '../schema.ts'
import { formatKcal } from '../format.ts'
import { bodyMeasure, canChooseBody, chooseBody, typedWeight, weightLines, weightText, type BodyMeasure } from '../body.ts'
import { isSwedish, locale, say, shownNumber } from '../language.ts'
import { dateLabel } from '../planDays.ts'

type Props = {
  /** Null until filled in: weights can be kept without a budget. */
  profile: Profile | null
  log: WeightLog
  onChanged: (log: WeightLog) => void
  onEditProfile: () => void
}

/** A date by the curve: "2026-12-30" is how it is written in Swedish. */
const dayText = (iso: string): string => (isSwedish() ? iso : `${dateLabel(iso)} ${iso.slice(0, 4)}`)
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString(locale(), { month: 'long' }))

const todayIso = (): string => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/**
 * The chart plots every weigh-in across the whole journey — trends live in the
 * graph, while the month groups below carry the individual numbers. A y-axis
 * from zero would flatten a 5 kg change into invisibility, so the axis spans
 * the data with a little headroom instead.
 */
function Chart({ entries, measure }: { entries: readonly WeightEntry[]; measure: BodyMeasure }) {
  if (entries.length < 2) {
    return (
      <p className="font-sans text-[0.85rem] text-ink-faint">
        {say('Den ritas när du har vägt dig minst två gånger.')}
      </p>
    )
  }

  const W = 640
  const H = 220
  const PAD = { left: measure === 'st' ? 62 : 44, right: 12, top: 12, bottom: 24 }

  const kgs = entries.map((e) => e.kg)
  const min = Math.floor(Math.min(...kgs) - 1)
  const max = Math.ceil(Math.max(...kgs) + 1)

  const t0 = Date.parse(entries[0]!.date)
  const t1 = Date.parse(entries[entries.length - 1]!.date)
  const span = Math.max(t1 - t0, 1)

  const x = (date: string) => PAD.left + ((Date.parse(date) - t0) / span) * (W - PAD.left - PAD.right)
  const y = (kg: number) => PAD.top + ((max - kg) / (max - min)) * (H - PAD.top - PAD.bottom)

  const path = entries.map((e, i) => `${i === 0 ? 'M' : 'L'}${x(e.date).toFixed(1)},${y(e.kg).toFixed(1)}`).join(' ')

  const lines = weightLines(min, max, measure)

  const first = entries[0]!
  const last = entries[entries.length - 1]!

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={say('Viktkurva')}>
      {lines.map(({ kg, label }) => (
        <g key={kg}>
          <line
            x1={PAD.left} x2={W - PAD.right} y1={y(kg)} y2={y(kg)}
            className="stroke-rule" strokeWidth="1"
          />
          <text
            x={PAD.left - 8} y={y(kg) + 3} textAnchor="end"
            className="fill-ink-faint font-sans text-[0.8rem]"
          >
            {label}
          </text>
        </g>
      ))}
      <path d={path} fill="none" className="stroke-accent" strokeWidth="2" strokeLinejoin="round" />
      {entries.map((e) => (
        <circle key={e.date} cx={x(e.date)} cy={y(e.kg)} r="3" className="fill-accent">
          <title>{`${dayText(e.date)}: ${weightText(e.kg, measure)}`}</title>
        </circle>
      ))}
      <text x={x(first.date)} y={H - 6} textAnchor="start" className="fill-ink-faint font-sans text-[0.8rem]">
        {dayText(first.date)}
      </text>
      <text x={x(last.date)} y={H - 6} textAnchor="end" className="fill-ink-faint font-sans text-[0.8rem]">
        {dayText(last.date)}
      </text>
    </svg>
  )
}

export function WeightView({ profile, log, onChanged, onEditProfile }: Props) {
  const [date, setDate] = useState(todayIso)
  const [measure, setMeasure] = useState(bodyMeasure)
  const [typed, setTyped] = useState('')
  /** The pounds beside the stone. */
  const [rest, setRest] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const entries = log.entries
  const latest = entries[entries.length - 1] ?? null
  const need = profile && latest ? Math.round(maintenanceKcal(profile, latest.kg, latest.date)) : 0
  const budget = profile && latest ? dailyTargetKcal(profile, latest.kg, latest.date) : null

  const years = useMemo(
    () => [...new Set(entries.map((e) => e.date.slice(0, 4)))].sort().reverse(),
    [entries],
  )
  const [year, setYear] = useState<string | null>(null)
  const shownYear = year ?? years[0] ?? todayIso().slice(0, 4)

  /** Newest month first, entries newest first within it — a log, not a ledger. */
  const months = useMemo(() => {
    const inYear = entries.filter((e) => e.date.startsWith(shownYear))
    const byMonth = new Map<string, WeightEntry[]>()
    for (const entry of inYear) {
      const key = entry.date.slice(5, 7)
      byMonth.set(key, [...(byMonth.get(key) ?? []), entry])
    }
    return [...byMonth.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, list]) => ({ month, list: [...list].reverse() }))
  }, [entries, shownYear])

  /** Previous weigh-in for each date, across month and year boundaries. */
  const previousOf = useMemo(() => {
    const map = new Map<string, WeightEntry>()
    for (let i = 1; i < entries.length; i++) map.set(entries[i]!.date, entries[i - 1]!)
    return map
  }, [entries])

  const run = async (action: () => Promise<WeightLog>) => {
    setBusy(true)
    setError(null)
    try {
      onChanged(await action())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = () => {
    const kg = typedWeight(typed, rest, measure)
    if (!Number.isFinite(kg) || kg <= 0) {
      setError(measure === 'kg' ? say('Ange vikten i kg, t.ex. 70,5') : say('Ange vikten i stone och pund, t.ex. 11 och 6'))
      return
    }
    void run(async () => {
      const next = await saveWeight({ date, kg })
      setTyped('')
      setRest('')
      return next
    })
  }

  return (
    <div className="grid gap-14 md:grid-cols-[1.1fr_1fr]">
      <section>
        <div className="border-b border-rule pb-2">
          <h2 className="wonk font-display text-2xl font-semibold text-ink">{say('Ny vägning')}</h2>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="font-sans text-[0.8rem] text-ink-soft">
            {say('Datum')}
            <input
              type="date"
              value={date}
              max={todayIso()}
              onChange={(e) => setDate(e.target.value)}
              className="numerals mt-1 block border border-rule bg-transparent px-3 py-2 font-sans text-[0.9rem] text-ink"
            />
          </label>
          <label className="font-sans text-[0.8rem] text-ink-soft">
            {measure === 'kg' ? say('Vikt (kg)') : say('Stone')}
            <input
              type="text"
              inputMode={measure === 'st' ? 'numeric' : 'decimal'}
              value={typed}
              placeholder={!latest ? undefined : measure === 'st' ? weightText(latest.kg, measure).split(' ')[0] : shownNumber(latest.kg, 1, true)}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              className={`numerals mt-1 block border border-rule bg-transparent px-3 py-2 font-sans text-[0.9rem] text-ink ${measure === 'st' ? 'w-20' : 'w-28'}`}
            />
          </label>
          {measure === 'st' && (
            <label className="font-sans text-[0.8rem] text-ink-soft">
              {say('Pund')}
              <input
                type="text"
                inputMode="decimal"
                value={rest}
                placeholder="0"
                onChange={(e) => setRest(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
                className="numerals mt-1 block w-20 border border-rule bg-transparent px-3 py-2 font-sans text-[0.9rem] text-ink"
              />
            </label>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={busy || typed.trim() === ''}
            className="border-[1.5px] border-rule px-4 py-2 font-sans text-[0.8rem] text-ink transition-colors hover:border-accent disabled:opacity-50"
          >
            {say('Spara')}
          </button>
        </div>
        <p className="mt-2 font-sans text-[0.8rem] text-ink-faint">
          {say('En vikt per dag — sparar du samma datum igen skrivs den gamla över.')}
        </p>

        {canChooseBody() && (
          <button
            type="button"
            onClick={() => {
              const next = measure === 'kg' ? 'st' : 'kg'
              chooseBody(next)
              setMeasure(next)
              setTyped('')
              setRest('')
              setError(null)
            }}
            className="mt-1 min-h-11 font-sans text-[0.9rem] text-accent underline underline-offset-4"
          >
            {measure === 'kg' ? say('Visa i stone och pund') : say('Visa i kilo')}
          </button>
        )}

        {error && (
          <p className="mt-3 rounded-[16px] bg-accent-soft px-3 py-2 font-sans text-[0.85rem] text-ink">
            {error}
          </p>
        )}

        <div className="mt-10 flex flex-wrap items-baseline justify-between gap-3 border-b border-rule pb-2">
          <h2 className="wonk font-display text-2xl font-semibold text-ink">{say('Vägningar')}</h2>
          {years.length > 1 && (
            <select
              value={shownYear}
              onChange={(e) => setYear(e.target.value)}
              aria-label={say('År')}
              className="numerals cursor-pointer border-b border-dotted border-ink-soft bg-transparent font-sans text-[0.85rem] text-ink hover:text-accent"
            >
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          )}
        </div>

        {months.length === 0 && (
          <p className="mt-4 font-sans text-[0.85rem] text-ink-faint">{entries.length === 0 ? say('Inga vägningar än.') : say('Inga vägningar {0}.', shownYear)}</p>
        )}

        {months.map(({ month, list }) => (
          <section key={month} className="mt-6">
            <h3 className="font-sans text-[0.8rem] font-semibold text-ochre">
              {MONTHS[Number(month) - 1]} {shownYear}
            </h3>
            <ul className="mt-2">
              {list.map((entry) => {
                const previous = previousOf.get(entry.date)
                const diff = previous ? entry.kg - previous.kg : null
                return (
                  <li key={entry.date} className="group flex items-baseline gap-4 border-b border-rule py-2">
                    <span className="numerals w-24 shrink-0 font-sans text-[0.85rem] text-ink-soft">
                      {isSwedish() ? `${entry.date.slice(8, 10)} ${MONTHS[Number(month) - 1]?.slice(0, 3)}` : dateLabel(entry.date)}
                    </span>
                    <span className={`numerals ${measure === 'st' ? 'w-28' : 'w-20'} shrink-0 font-sans text-[0.95rem] font-semibold text-ink`}>
                      {weightText(entry.kg, measure)}
                    </span>
                    <span
                      className={`numerals flex-1 font-sans text-[0.8rem] ${
                        diff === null ? 'text-ink-faint' : diff <= 0 ? 'text-teal' : 'text-over'
                      }`}
                    >
                      {diff === null ? say('första vägningen') : `${diff > 0 ? '+' : ''}${weightText(diff, measure)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void run(() => deleteWeight(entry.date))}
                      disabled={busy}
                      aria-label={say('Ta bort vägningen {0}', dayText(entry.date))}
                      className="font-sans text-[0.8rem] text-ink-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-accent disabled:opacity-50"
                    >
                      {say('Ta bort')}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </section>

      <section>
        <div className="border-b border-rule pb-2">
          <h2 className="wonk font-display text-2xl font-semibold text-ink">{say('Kurvan')}</h2>
        </div>
        <div className="mt-5">
          <Chart entries={entries} measure={measure} />
        </div>

        {latest && profile && budget !== null && (
          <div className="mt-8 rounded-[16px] bg-ochre-soft px-4 py-3">
            <h3 className="font-sans text-[0.8rem] font-semibold text-ochre">
              {say('Vid {0}', weightText(latest.kg, measure))}
            </h3>
            <p className="numerals mt-2 font-sans text-[0.9rem] leading-relaxed text-ink">
              {say('Underhåll ≈ {0} kcal/dag.{1}', formatKcal(need), need > budget ? say(' Med −{0} blir dagsbudgeten ', formatKcal(need - budget)) : say(' Dagsbudgeten är '))}
              <strong>{say('{0} kcal', formatKcal(budget))}</strong>.
              {need - budget < profile.deficitKcal && say(' Den sätts inte lägre, för att du ska få i dig tillräckligt.')}
            </p>
            <p className="mt-2 font-sans text-[0.85rem] leading-relaxed text-ink-soft">
              {say('En uppskattning från vikt, längd, ålder, kön och hur mycket du rör dig. Hur vikten ändras på några veckor säger mer.')}
            </p>
            <button type="button" onClick={onEditProfile} className="mt-1 min-h-11 font-sans text-[0.95rem] font-semibold text-accent underline underline-offset-4">
              {say('Ändra längd, mål och rörelse')}
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
