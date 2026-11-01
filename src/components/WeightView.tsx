import { useMemo, useState } from 'react'
import { saveWeight, deleteWeight } from '../api.ts'
import { dailyTargetKcal, maintenanceKcal, type Profile, type WeightLog, type WeightEntry } from '../schema.ts'
import { formatKcal } from '../format.ts'

type Props = {
  profile: Profile
  log: WeightLog
  onChanged: (log: WeightLog) => void
}

const kgFmt = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const MONTHS = [
  'januari', 'februari', 'mars', 'april', 'maj', 'juni',
  'juli', 'augusti', 'september', 'oktober', 'november', 'december',
]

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
function Chart({ entries }: { entries: readonly WeightEntry[] }) {
  if (entries.length < 2) {
    return (
      <p className="font-sans text-[0.85rem] text-ink-faint">
        Grafen ritas när det finns minst två vägningar.
      </p>
    )
  }

  const W = 640
  const H = 220
  const PAD = { left: 44, right: 12, top: 12, bottom: 24 }

  const kgs = entries.map((e) => e.kg)
  const min = Math.floor(Math.min(...kgs) - 1)
  const max = Math.ceil(Math.max(...kgs) + 1)

  const t0 = Date.parse(entries[0]!.date)
  const t1 = Date.parse(entries[entries.length - 1]!.date)
  const span = Math.max(t1 - t0, 1)

  const x = (date: string) => PAD.left + ((Date.parse(date) - t0) / span) * (W - PAD.left - PAD.right)
  const y = (kg: number) => PAD.top + ((max - kg) / (max - min)) * (H - PAD.top - PAD.bottom)

  const path = entries.map((e, i) => `${i === 0 ? 'M' : 'L'}${x(e.date).toFixed(1)},${y(e.kg).toFixed(1)}`).join(' ')

  // Whole-kg gridlines, thinned so labels never collide.
  const step = Math.max(1, Math.ceil((max - min) / 6))
  const lines: number[] = []
  for (let kg = min; kg <= max; kg += step) lines.push(kg)

  const first = entries[0]!
  const last = entries[entries.length - 1]!

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Viktkurva">
      {lines.map((kg) => (
        <g key={kg}>
          <line
            x1={PAD.left} x2={W - PAD.right} y1={y(kg)} y2={y(kg)}
            className="stroke-rule" strokeWidth="1"
          />
          <text
            x={PAD.left - 8} y={y(kg) + 3} textAnchor="end"
            className="fill-ink-faint font-sans text-[0.8rem]"
          >
            {kg}
          </text>
        </g>
      ))}
      <path d={path} fill="none" className="stroke-accent" strokeWidth="2" strokeLinejoin="round" />
      {entries.map((e) => (
        <circle key={e.date} cx={x(e.date)} cy={y(e.kg)} r="3" className="fill-accent">
          <title>{`${e.date}: ${kgFmt.format(e.kg)} kg`}</title>
        </circle>
      ))}
      <text x={x(first.date)} y={H - 6} textAnchor="start" className="fill-ink-faint font-sans text-[0.8rem]">
        {first.date}
      </text>
      <text x={x(last.date)} y={H - 6} textAnchor="end" className="fill-ink-faint font-sans text-[0.8rem]">
        {last.date}
      </text>
    </svg>
  )
}

export function WeightView({ profile, log, onChanged }: Props) {
  const [date, setDate] = useState(todayIso)
  const [kgText, setKgText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const entries = log.entries
  const latest = entries[entries.length - 1] ?? null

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
    const kg = Number(kgText.replace(',', '.'))
    if (!Number.isFinite(kg) || kg <= 0) {
      setError('Ange vikten i kg, t.ex. 96,4')
      return
    }
    void run(async () => {
      const next = await saveWeight({ date, kg: Math.round(kg * 10) / 10 })
      setKgText('')
      return next
    })
  }

  return (
    <div className="grid gap-14 md:grid-cols-[1.1fr_1fr]">
      <section>
        <div className="border-b border-rule pb-2">
          <h2 className="wonk font-display text-2xl font-semibold text-ink">Ny vägning</h2>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="font-sans text-[0.8rem] text-ink-soft">
            Datum
            <input
              type="date"
              value={date}
              max={todayIso()}
              onChange={(e) => setDate(e.target.value)}
              className="numerals mt-1 block border border-rule bg-transparent px-3 py-2 font-sans text-[0.9rem] text-ink"
            />
          </label>
          <label className="font-sans text-[0.8rem] text-ink-soft">
            Vikt (kg)
            <input
              type="text"
              inputMode="decimal"
              value={kgText}
              placeholder={latest ? kgFmt.format(latest.kg) : '96,4'}
              onChange={(e) => setKgText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              className="numerals mt-1 block w-28 border border-rule bg-transparent px-3 py-2 font-sans text-[0.9rem] text-ink"
            />
          </label>
          <button
            type="button"
            onClick={submit}
            disabled={busy || kgText.trim() === ''}
            className="border-[1.5px] border-rule px-4 py-2 font-sans text-[0.8rem] text-ink transition-colors hover:border-accent disabled:opacity-50"
          >
            Spara
          </button>
        </div>
        <p className="mt-2 font-sans text-[0.8rem] text-ink-faint">
          En vikt per dag — sparar du samma datum igen skrivs den gamla över.
        </p>

        {error && (
          <p className="mt-3 rounded-[16px] bg-accent-soft px-3 py-2 font-sans text-[0.85rem] text-ink">
            {error}
          </p>
        )}

        <div className="mt-10 flex flex-wrap items-baseline justify-between gap-3 border-b border-rule pb-2">
          <h2 className="wonk font-display text-2xl font-semibold text-ink">Vägningar</h2>
          {years.length > 1 && (
            <select
              value={shownYear}
              onChange={(e) => setYear(e.target.value)}
              aria-label="År"
              className="numerals cursor-pointer border-b border-dotted border-ink-soft bg-transparent font-sans text-[0.85rem] text-ink hover:text-accent"
            >
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          )}
        </div>

        {months.length === 0 && (
          <p className="mt-4 font-sans text-[0.85rem] text-ink-faint">Inga vägningar {shownYear}.</p>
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
                      {entry.date.slice(8, 10)} {MONTHS[Number(month) - 1]?.slice(0, 3)}
                    </span>
                    <span className="numerals w-20 shrink-0 font-sans text-[0.95rem] font-semibold text-ink">
                      {kgFmt.format(entry.kg)} kg
                    </span>
                    <span
                      className={`numerals flex-1 font-sans text-[0.8rem] ${
                        diff === null ? 'text-ink-faint' : diff <= 0 ? 'text-teal' : 'text-over'
                      }`}
                    >
                      {diff === null ? 'första vägningen' : `${diff > 0 ? '+' : ''}${kgFmt.format(diff)} kg`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void run(() => deleteWeight(entry.date))}
                      disabled={busy}
                      aria-label={`Ta bort vägningen ${entry.date}`}
                      className="font-sans text-[0.8rem] text-ink-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-accent disabled:opacity-50"
                    >
                      Ta bort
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
          <h2 className="wonk font-display text-2xl font-semibold text-ink">Resan</h2>
        </div>
        <div className="mt-5">
          <Chart entries={entries} />
        </div>

        {latest && (
          <div className="mt-8 rounded-[16px] bg-ochre-soft px-4 py-3">
            <h3 className="font-sans text-[0.8rem] font-semibold text-ochre">
              Vid {kgFmt.format(latest.kg)} kg
            </h3>
            <p className="numerals mt-2 font-sans text-[0.9rem] leading-relaxed text-ink">
              Underhåll ≈ {formatKcal(maintenanceKcal(profile, latest.kg, latest.date))} kcal/dag.
              Med −{formatKcal(profile.deficitKcal)} blir dagsbudgeten{' '}
              <strong>{formatKcal(dailyTargetKcal(profile, latest.kg, latest.date))} kcal</strong>.
            </p>
            <p className="mt-2 font-sans text-[0.85rem] leading-relaxed text-ink-soft">
              Mifflin–St Jeor med aktivitetsfaktor {String(profile.activityFactor).replace('.', ',')}.
              En uppskattning — vågen över några veckor är den riktiga signalen.
            </p>
          </div>
        )}
      </section>
    </div>
  )
}
