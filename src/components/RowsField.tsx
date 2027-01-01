import { amountText } from '../amounts.ts'
import { useState } from 'react'
import { ingredientOf } from '../api.ts'
import { kcalOf } from '../adapt.ts'
import { formatKcal, formatServings } from '../format.ts'
import { goodsPicture } from '../pictures.ts'
import type { Free, From, Reading } from '../proposal.ts'
import { canCount, roughWeight, withWeight } from '../rough.ts'
import type { PantryIngredient } from '../schema.ts'
import type { WrittenRow } from '../written.ts'
import { AmountDialog } from './AmountDialog.tsx'
import { FIELD } from './fields.ts'
import { IngredientSearch } from './IngredientSearch.tsx'
import { inMeasure, MEASURES } from './measures.ts'
import { Thumb } from './ProductPicker.tsx'
import { say } from '../language.ts'

const BUTTON = 'min-h-11 rounded-[12px] border border-ink-soft px-4 font-sans text-[1rem] text-ink hover:border-ink'

/** What is being given an amount: a new row to stand at `at`, or the one there. */
type Asking = { at: number; isNew: boolean; what: Reading | Free }
const isFree = (what: Reading | Free): what is Free => 'name' in what

/** The rows of each part, with where they stand in the whole list. The first part has no name. */
function partsOf(rows: readonly WrittenRow[]): { heading: number | null; name: string; end: number; rows: { at: number; row: Exclude<WrittenRow, { heading: string }> }[] }[] {
  const parts: ReturnType<typeof partsOf> = [{ heading: null, name: '', end: 0, rows: [] }]
  rows.forEach((row, at) => {
    if ('heading' in row) parts.push({ heading: at, name: row.heading, end: at + 1, rows: [] })
    else {
      parts.at(-1)!.rows.push({ at, row })
      parts.at(-1)!.end = at + 1
    }
  })
  return parts
}

/**
 * The ingredients of an own recipe, chosen one at a time (2026-12-29, the user): nothing has to be
 * read out of a text and guessed at. What the list lacks is made an own vara, or written as it is.
 */
export function RowsField({ rows, servings, pantry, onChange, onCreated }: { rows: readonly WrittenRow[]; servings: number; pantry: readonly PantryIngredient[]; onChange: (rows: WrittenRow[]) => void; onCreated: (entry: PantryIngredient) => void }) {
  /** The part being added to, by the place of its name in the list (null for the first). */
  const [adding, setAdding] = useState<number | null | undefined>(undefined)
  /** Raised for each one added, so the search starts empty for the next. */
  const [round, setRound] = useState(0)
  const [asking, setAsking] = useState<Asking | null>(null)
  const [error, setError] = useState<string | null>(null)
  const parts = partsOf(rows)
  const open = adding !== undefined ? adding : rows.length === 0 ? null : undefined

  const pick = async (at: number, from: From) => {
    setError(null)
    try {
      const entry = ('saved' in from && pantry.find((p) => p.id === from.saved)) || (await ingredientOf(from))
      const unit = entry.units[0] && canCount(entry, entry.units[0]) ? entry.units[0] : 'g'
      setAsking({ at, isNew: true, what: { from, entry, quantity: unit === entry.units[0] ? entry.defaultQuantity : 100, unit } })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const settle = ({ at, isNew, what }: Asking) => {
    const row: WrittenRow = isFree(what) ? { free: what } : { reading: what }
    onChange(isNew ? [...rows.slice(0, at), row, ...rows.slice(at)] : rows.map((r, i) => (i === at ? row : r)))
    setAsking(null)
    if (isNew) {
      // Open for the next one, also after the first of all.
      setAdding(open)
      setRound(round + 1)
    }
  }
  const remove = (at: number) => {
    onChange(rows.filter((_, i) => i !== at))
    // The names of the parts move with what stands before them.
    setAdding(undefined)
  }

  const entry = asking && !isFree(asking.what) ? asking.what.entry : null
  return (
    <div>
      {parts.map((part, n) => (
        <section key={n} className={n > 0 ? 'mt-6' : ''}>
          {part.heading !== null && (
            <div className="flex items-center gap-3">
              <input
                autoFocus={part.name === ''}
                value={part.name}
                maxLength={60}
                placeholder={say('Till exempel Sås')}
                aria-label={say('Delens namn')}
                onChange={(e) => onChange(rows.map((r, i) => (i === part.heading ? { heading: e.target.value } : r)))}
                className={`${FIELD} font-semibold`}
              />
              <button type="button" onClick={() => remove(part.heading!)} className="min-h-11 shrink-0 font-sans text-[0.95rem] font-semibold text-accent underline underline-offset-4">{say('Ta bort rubriken')}</button>
            </div>
          )}
          {part.rows.length > 0 && (
            <ul className={`divide-y divide-rule border-y border-rule ${part.heading !== null ? 'mt-2' : ''}`}>
              {part.rows.map(({ at, row }) => {
                const { quantity, unit } = 'free' in row ? row.free : row.reading
                const name = 'free' in row ? row.free.name : row.reading.entry.name
                return (
                  <li key={at} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 font-sans text-ink">
                    <Thumb image={'free' in row ? null : goodsPicture(row.reading.entry)} alt="" className="w-9 shrink-0" />
                    <span className="min-w-0 flex-1 basis-32 text-[1rem]">
                      {name}
                      {'free' in row && <span className="block text-[0.9rem] text-ink-soft">{say('Fri text, räknas inte')}</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAsking({ at, isNew: false, what: 'free' in row ? row.free : row.reading })}
                      aria-label={say('Ändra mängd {0}', name)}
                      className="numerals min-h-11 rounded-[12px] border border-rule px-3 text-right text-[1rem] hover:border-ink-soft"
                    >
                      {amountText(quantity, unit)}
                    </button>
                    <button type="button" onClick={() => remove(at)} aria-label={say('Ta bort {0}', name)} className="size-11 shrink-0 rounded-[12px] text-[1.2rem] leading-none text-ink-soft hover:bg-sunk hover:text-ink">×</button>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="mt-3">
            {open === part.heading ? (
              <>
                <IngredientSearch
                  key={round}
                  start=""
                  pantry={pantry}
                  onPick={(from) => void pick(part.end, from)}
                  onCreated={onCreated}
                  onFree={(name) => setAsking({ at: part.end, isNew: true, what: { name: name.charAt(0).toUpperCase() + name.slice(1), quantity: 1, unit: 'st' } })}
                />
                {error && <p role="alert" className="mt-2 rounded-[14px] bg-over-soft px-4 py-2 font-sans text-[1rem] text-ink">{error}</p>}
              </>
            ) : (
              <button type="button" onClick={() => setAdding(part.heading)} className={BUTTON}>{say('Lägg till ingrediens')}</button>
            )}
          </div>
        </section>
      ))}
      {rows.length > 0 && (
        <button type="button" onClick={() => { onChange([...rows, { heading: '' }]); setAdding(undefined) }} className="mt-5 min-h-11 font-sans text-[0.95rem] font-semibold text-accent underline underline-offset-4">
          {say('Lägg till en rubrik, till exempel Sås')}
        </button>
      )}

      {asking && (
        <AmountDialog
          name={entry?.name ?? (asking.what as Free).name}
          quantity={asking.what.quantity}
          unit={asking.what.unit}
          units={[...new Set([asking.what.unit, ...(entry?.units ?? []), ...MEASURES])]}
          hint={say('Ange mängden för {0}.', formatServings(servings))}
          suggested={asking.isNew}
          {...(entry && {
            weightOf: (unit: string) => (canCount(entry, unit) ? undefined : roughWeight(entry.name, unit)),
            tells: (...amount: Parameters<typeof inMeasure>) => {
              const { quantity, unit, weighs } = inMeasure(...amount)
              return <><strong className="numerals">{say('{0} kcal', formatKcal(kcalOf({ entry: weighs ? withWeight(entry, weighs) : entry, quantity, unit }) / servings))}</strong>{say(' per portion')}</>
            },
          })}
          onCancel={() => setAsking(null)}
          onSave={(...amount) => {
            const { quantity, unit, weighs } = inMeasure(...amount)
            const { what } = asking
            settle({ ...asking, what: isFree(what) ? { ...what, quantity, unit } : { ...what, quantity, unit, ...(weighs ? { weighs, entry: withWeight(what.entry, weighs) } : {}) } })
          }}
        />
      )}
    </div>
  )
}
