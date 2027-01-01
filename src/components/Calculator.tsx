import { unitWord } from '../amounts.ts'
import { Thumb } from './ProductPicker.tsx'
import { goodsPicture } from '../pictures.ts'
import { mealBand } from '../bands.ts'
import { useMemo, useState } from 'react'
import type { PantryIngredient } from '../schema.ts'
import { scaleToGrams } from '../schema.ts'
import { resolveGrams, overridesFor } from '../units.ts'
import { formatKcal, formatAmount } from '../format.ts'
import { fold } from '../filtering.ts'
import { OwnFoodDialog } from './OwnFoodDialog.tsx'
import { say } from '../language.ts'

/**
 * A scratchpad for the question the recipe bank cannot answer: what does *this*
 * cost me?
 *
 * Conversion runs in the browser through the same `resolveGrams` the CLI uses, so
 * "2 dl grädde" weighs the same here as it would in a saved recipe, and the answer
 * appears as you type rather than after a round-trip.
 */

type Row = {
  key: number
  ingredient: PantryIngredient
  quantity: number
  unit: string
}

/** Calories per meal, the main ones from Mina mål, so "is this in check?" has an actual answer. */
const MEALS = () => [
  { id: 'frukost', label: say('Frukost'), min: 150, max: 250 },
  ...([say('Lunch'), say('Middag')] as const).flatMap((label) => {
    const band = mealBand()
    return band ? [{ id: label.toLowerCase(), label, ...band }] : []
  }),
  { id: 'mellanmal', label: say('Mellanmål'), min: 150, max: 250 },
] as const

type Resolved = {
  row: Row
  grams: number | null
  kcal: number | null
  note: string
  error: string | null
}

function resolveRow(row: Row): Resolved {
  try {
    const { grams, note } = resolveGrams(
      row.quantity,
      row.unit,
      row.ingredient.name,
      row.ingredient.portions,
      overridesFor(row.ingredient),
    )
    return { row, grams, kcal: scaleToGrams(row.ingredient.per100g, grams).kcal, note, error: null }
  } catch (error) {
    return { row, grams: null, kcal: null, note: '', error: (error as Error).message }
  }
}

export function Calculator({ ingredients, onChanged }: { ingredients: readonly PantryIngredient[]; onChanged: () => unknown }) {
  const [ownFood, setOwnFood] = useState(false)
  const [rows, setRows] = useState<Row[]>([])
  const [query, setQuery] = useState('')
  const [servings, setServings] = useState(1)
  const [meal, setMeal] = useState<ReturnType<typeof MEALS>[number]['id'] | null>('middag')
  const [nextKey, setNextKey] = useState(1)

  const suggestions = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    if (words.length === 0) return []
    return ingredients
      .filter((i) => {
        const text = fold([i.name, ...i.aliases, i.category].join(' '))
        return words.every((w) => text.includes(w))
      })
      .slice(0, 8)
  }, [ingredients, query])

  const resolved = useMemo(() => rows.map(resolveRow), [rows])
  const total = resolved.reduce((sum, r) => sum + (r.kcal ?? 0), 0)
  const perPortion = total / Math.max(servings, 1)
  const band = MEALS().find((m) => m.id === meal) ?? null

  const add = (ingredient: PantryIngredient) => {
    // Start in the unit this food is actually written in — 1 msk olja, 2 dl mjölk,
    // 150 g köttfärs — rather than a uniform 100 g that then needs converting.
    setRows((r) => [
      ...r,
      {
        key: nextKey,
        ingredient,
        quantity: ingredient.defaultQuantity,
        unit: ingredient.units[0] ?? 'g',
      },
    ])
    setNextKey((k) => k + 1)
    setQuery('')
  }

  const update = (key: number, patch: Partial<Row>) =>
    setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)))

  /**
   * Changing the unit keeps the actual amount fixed, rather than the number.
   *
   * Switching 100 g to dl should give you the same milk in a different measure —
   * roughly 0,97 dl — not 100 dl, which is ten litres. So the gram weight is held
   * constant and the quantity is solved for the new unit.
   *
   * The result is exact rather than tidied to 1 dl. Milk is denser than water, so
   * 100 g really is 0,97 dl, and rounding it to something prettier would quietly
   * add three grams that nobody asked for.
   */
  const changeUnit = (key: number, nextUnit: string) =>
    setRows((r) =>
      r.map((row) => {
        if (row.key !== key) return row
        const { name, portions } = row.ingredient
        const over = overridesFor(row.ingredient)
        try {
          const current = resolveGrams(row.quantity, row.unit, name, portions, over).grams
          const perUnit = resolveGrams(1, nextUnit, name, portions, over).grams
          if (perUnit > 0) {
            return { ...row, unit: nextUnit, quantity: Math.round((current / perUnit) * 100) / 100 }
          }
        } catch {
          // One of the two units does not resolve for this food. Switch the unit but
          // leave the number alone rather than invent one.
        }
        return { ...row, unit: nextUnit }
      }),
    )

  const remove = (key: number) => setRows((r) => r.filter((row) => row.key !== key))

  /**
   * Units come from the ingredient itself, not from whatever USDA happens to list.
   *
   * Deriving them mechanically produced nonsense — "0,97 dl mjölk", "2 dl
   * köttfärs" — because USDA will price a cup of anything. Which units a food is
   * actually measured in is a judgement recorded once in data/ingredients/, and
   * validate checks every one of them still resolves.
   */
  const unitsFor = (ingredient: PantryIngredient): string[] =>
    ingredient.units.length > 0 ? ingredient.units : ['g']

  if (ingredients.length === 0) {
    return (
      <div className="max-w-2xl font-sans text-[1.05rem] leading-relaxed text-ink">
        <p>{say('Kalkylatorn räknar på dina varor, och du har inga än. Lägg till ett recept eller en egen vara först.')}</p>
        <button type="button" onClick={() => setOwnFood(true)} className="mt-5 min-h-12 rounded-[14px] border border-ink-soft px-5 text-[1rem] font-semibold hover:border-ink">{say('Lägg till egen vara')}</button>
        {ownFood && <OwnFoodDialog onCancel={() => setOwnFood(false)} onSaved={() => { setOwnFood(false); void onChanged() }} />}
      </div>
    )
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-start">
      <div>
        <div className="relative border-b border-rule pb-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={say('Lägg till ingrediens…')}
            className="w-full border-0 bg-transparent py-1.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint focus:outline-none"
          />
          {suggestions.length > 0 && (
            <ul className="absolute top-full right-0 left-0 z-30 max-h-72 overflow-y-auto rounded-[16px] border border-rule bg-raised shadow-lg">
              {suggestions.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => add(i)}
                    className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left font-sans text-[0.95rem] text-ink hover:bg-accent-soft"
                  >
                    <Thumb image={goodsPicture(i)} alt="" className="w-9 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{i.name}</span>
                    <span className="numerals shrink-0 text-[0.85rem] text-ink-faint">
                      {say('{0} kcal/100 g', formatKcal(i.per100g.kcal))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="py-12 font-sans text-[0.9rem] leading-relaxed text-ink-soft">
            {say('Sök upp en ingrediens ovan och justera mängden. Byt grädde mot mjölk och se vad det gör med summan.')}
          </p>
        ) : (
          <ul className="mt-2">
            {resolved.map(({ row, grams, kcal, note, error }) => (
              <li key={row.key} className="border-b border-rule py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={row.quantity}
                    onChange={(e) => update(row.key, { quantity: Number(e.target.value) || 0 })}
                    aria-label={say('Mängd {0}', row.ingredient.name)}
                    className="numerals w-20 border border-rule bg-transparent px-2 py-1 text-right font-sans text-[0.85rem] text-ink focus:border-accent focus:outline-none"
                  />
                  <select
                    value={row.unit}
                    onChange={(e) => changeUnit(row.key, e.target.value)}
                    aria-label={say('Enhet {0}', row.ingredient.name)}
                    className="border border-rule bg-transparent px-2 py-1 font-sans text-[0.85rem] text-ink-soft focus:border-accent focus:outline-none"
                  >
                    {unitsFor(row.ingredient).map((u) => (
                      <option key={u} value={u} className="bg-paper text-ink">
                        {unitWord(u)}
                      </option>
                    ))}
                  </select>

                  <span className="min-w-0 flex-1 truncate font-sans text-[0.95rem] text-ink">
                    {row.ingredient.name}
                  </span>

                  <span className="numerals w-16 text-right font-sans text-[0.85rem] text-ink-faint">
                    {grams === null ? '—' : `${formatAmount(grams)} g`}
                  </span>
                  <span className="numerals w-20 text-right font-sans text-[0.95rem] font-semibold text-ink">
                    {kcal === null ? '—' : formatKcal(kcal)}
                  </span>

                  <button
                    type="button"
                    onClick={() => remove(row.key)}
                    aria-label={say('Ta bort {0}', row.ingredient.name)}
                    className="px-1 font-sans text-[1.1rem] leading-none text-ink-faint hover:text-accent"
                  >
                    ×
                  </button>
                </div>

                {error ? (
                  <p className="mt-1 font-sans text-[0.8rem] text-over">{error}</p>
                ) : (
                  <p className="mt-1 font-sans text-[0.8rem] text-ink-faint">{note}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <aside className="lg:sticky lg:top-6">
        <div className="rounded-[24px] bg-raised p-6 shadow-[0_0_0_1px_var(--rule)]">
          <div className="flex items-end gap-2">
            <span className="numerals font-sans text-[3.5rem] leading-[0.85] font-bold text-ink">
              {formatKcal(perPortion)}
            </span>
            <span className="pb-1 font-sans text-[0.8rem] leading-tight text-ink-soft">
              {say('kcal')}
              <br />
              {say('per portion')}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-3 border-t border-rule pt-3">
            <span className="font-sans text-[0.8rem] text-ink-faint">
              {say('Portioner')}
            </span>
            <div className="flex items-center overflow-hidden rounded-full border border-rule">
              <button
                type="button"
                onClick={() => setServings((n) => Math.max(1, n - 1))}
                aria-label={say('Färre portioner')}
                className="px-2.5 py-0.5 font-sans text-ink-soft hover:bg-accent hover:text-paper"
              >
                −
              </button>
              <span className="numerals w-8 text-center font-sans text-[0.9rem] text-ink">
                {servings}
              </span>
              <button
                type="button"
                onClick={() => setServings((n) => Math.min(20, n + 1))}
                aria-label={say('Fler portioner')}
                className="px-2.5 py-0.5 font-sans text-ink-soft hover:bg-accent hover:text-paper"
              >
                +
              </button>
            </div>
          </div>

          <p className="numerals mt-3 font-sans text-[0.8rem] text-ink-soft">
            {say('Totalt {0} kcal', formatKcal(total))}
          </p>
        </div>

        <div className="mt-5">
          <h3 className="font-sans text-[0.8rem] text-ink-faint">
            {say('Ryms det i')}
          </h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MEALS().map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMeal(meal === m.id ? null : m.id)}
                className={`border px-2 py-0.5 font-sans text-[0.8rem] transition-colors ${
                  meal === m.id
                    ? 'border-accent bg-accent text-paper'
                    : 'border-rule text-ink-soft hover:border-ink-soft'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {band && <BudgetBar value={perPortion} min={band.min} max={band.max} />}
        </div>
      </aside>
    </div>
  )
}

/**
 * Where this portion sits against the meal's band. The scale runs to 1.5× the
 * ceiling so going over still has somewhere to show, rather than pinning the
 * marker to the end and hiding how far over you are.
 */
function BudgetBar({ value, min, max }: { value: number; min: number; max: number }) {
  const scale = max * 1.5
  const pct = (n: number) => `${Math.min(100, (n / scale) * 100)}%`
  const over = value > max
  const under = value < min

  return (
    <div className="mt-4">
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-sunk">
        <div
          className="absolute inset-y-0 bg-teal/35"
          style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }}
        />
        <div
          className="absolute -top-1 h-4 w-[3px] bg-ink"
          style={{ left: `calc(${pct(value)} - 1.5px)` }}
        />
      </div>
      <p className="numerals mt-2 font-sans text-[0.85rem] text-ink-soft">
        {say('{0}–{1} kcal', min, max)}
      </p>
      <p
        className={`mt-1 font-sans text-[0.8rem] ${over ? 'text-over' : under ? 'text-ink-soft' : 'text-teal'}`}
      >
        {over
          ? say('{0} kcal över', formatKcal(value - max))
          : under
            ? say('{0} kcal kvar till målet', formatKcal(min - value))
            : say('Inom budget')}
      </p>
    </div>
  )
}
