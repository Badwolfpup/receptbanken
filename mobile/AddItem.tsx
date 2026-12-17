import { useMemo, useState } from 'react'
import type { CatalogShelf, Goods, PantryIngredient } from '../src/schema.ts'
import { foodItems, goodsItems, ingredientItems, searchItems, type CatalogItem } from '../src/sortiment.ts'
import { joinAmount, type Measure } from './amount.ts'
import { MeasureButtons, NumberField } from './AmountField.tsx'
import type { RecentExtra } from './extras.ts'

type Props = {
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  goods: Goods['goods']
  recent: readonly RecentExtra[]
  image: (file: string) => string
  onAdd: (item: RecentExtra, amount: string | undefined) => void
  onClose: () => void
}

/** Rows shown per group before "Visa alla". */
const PREVIEW = 12

/**
 * "+ Lägg till vara": the saved ingredients, the varor without a brand
 * (tandkräm) and every shelf product, found with the same search as the web
 * app's Sortiment ("glass" gives the whole glass shelf) — each with its picture,
 * so it lands in its aisle — or whatever was typed. Stays open for the next one.
 * Shelf products the user's Willys does not sell are left out; a line under the
 * hits offers them. The amount is optional: the number pad, with the measures under it.
 */
export function AddItem({ pantry, shelves, goods, recent, image, onAdd, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [number, setNumber] = useState('')
  const [measure, setMeasure] = useState<Measure>('st')
  // Shown from the first tap in the field until something is added: hiding them when the field
  // loses focus would move the hits under the finger.
  const [measures, setMeasures] = useState(false)
  const [added, setAdded] = useState<string[]>([])
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [everywhere, setEverywhere] = useState(false)
  const items = useMemo(
    () => [...ingredientItems(pantry, shelves), ...goodsItems(goods), ...foodItems(shelves, pantry)],
    [pantry, goods, shelves],
  )

  const needle = query.trim()
  const groups = searchItems(everywhere ? items : items.filter((it) => !it.elsewhere), needle)
  const hiddenHits = everywhere ? [] : searchItems(items.filter((it) => it.elsewhere), needle).flatMap((g) => g.items)
  const exact = groups.some((g) => g.items.some((it) => it.item.name.toLowerCase() === needle.toLowerCase()))

  const add = (item: RecentExtra) => {
    onAdd(item, joinAmount(number, measure))
    setAdded((prev) => [...prev, item.name])
    setQuery('')
    setNumber('')
    setMeasure('st')
    setMeasures(false)
    setOpen(new Set())
  }

  const labelOf = (item: RecentExtra) =>
    (item.pantryId ? pantry.find((p) => p.id === item.pantryId)?.name : undefined) ?? item.name

  const row = ({ key, item, picture, detail, elsewhere }: CatalogItem) => (
    <li key={key}>
      <button type="button" onClick={() => add(item)} className="flex w-full items-center gap-3 border-b border-rule py-2 text-left">
        {picture ? (
          <img
            src={image(picture.file)}
            alt=""
            className={`size-11 shrink-0 bg-white ${picture.packshot ? 'object-contain' : 'object-cover'}`}
          />
        ) : (
          <span className="size-11 shrink-0 bg-rule/40" />
        )}
        <span className="min-w-0">
          <span className="block font-sans text-[1rem] leading-snug text-ink">{item.name}</span>
          {detail && <span className="block font-sans text-[0.72rem] text-ink-faint">{detail}</span>}
          {elsewhere && <span className="block font-sans text-[0.72rem] text-ochre">Inte på {elsewhere}</span>}
        </span>
      </button>
    </li>
  )

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-paper">
      <header className="pt-safe flex items-center justify-between border-b border-ink px-4">
        <button type="button" onClick={onClose} className="py-3 pr-4 font-sans text-[0.8rem] tracking-[0.12em] text-ink-soft uppercase">
          ← Klar
        </button>
        {added.length > 0 && (
          <span className="truncate pl-3 font-sans text-[0.78rem] text-ink-faint">Tillagt: {added.join(', ')}</span>
        )}
      </header>
      <div className="pb-safe flex-1 overflow-y-auto px-4">
        <h1 className="wonk mt-5 font-display text-[1.6rem] font-semibold text-ink">Lägg till vara</h1>
        <div className="mt-4 flex gap-2">
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Vad behöver du?"
            className="min-w-0 flex-1 border border-ink bg-raised px-3 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint"
          />
          <NumberField
            value={number}
            onChange={setNumber}
            onFocus={() => setMeasures(true)}
            placeholder="Mängd"
            label="Mängd, valfritt"
            className="numerals w-24 shrink-0 border border-rule bg-raised px-3 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint"
          />
        </div>
        {measures && (
          <div className="mt-2">
            <MeasureButtons value={measure} onChange={setMeasure} />
          </div>
        )}

        {!needle && recent.length > 0 && (
          <>
            <p className="mt-5 mb-2 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">Senast</p>
            <div className="flex flex-wrap gap-2">
              {recent.map((item) => (
                <button
                  key={item.pantryId ?? item.name}
                  type="button"
                  onClick={() => add(item)}
                  className="border border-rule px-3 py-2 font-sans text-[0.85rem] text-ink"
                >
                  {labelOf(item)}
                </button>
              ))}
            </div>
          </>
        )}

        {needle && !exact && (
          <button
            type="button"
            onClick={() => add({ name: needle })}
            className="mt-3 flex w-full items-center gap-3 border-b border-rule py-2.5 text-left"
          >
            <span className="flex size-11 shrink-0 items-center justify-center bg-rule/40 font-sans text-[1.2rem] text-ink-soft">
              +
            </span>
            <span className="font-sans text-[1rem] text-ink">Lägg till ”{needle}”</span>
          </button>
        )}
        {groups.map(({ group, items: found }) => {
          const all = open.has(group) || found.length <= PREVIEW
          return (
            <section key={group}>
              <p className="mt-5 mb-1 flex justify-between font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">
                {group}
                <span className="numerals font-normal text-ink-faint">{found.length}</span>
              </p>
              <ul>{(all ? found : found.slice(0, PREVIEW)).map(row)}</ul>
              {!all && (
                <button
                  type="button"
                  onClick={() => setOpen(new Set([...open, group]))}
                  className="mt-2 font-sans text-[0.8rem] text-ink-soft underline underline-offset-4"
                >
                  Visa alla {found.length}
                </button>
              )}
            </section>
          )
        })}
        {hiddenHits.length > 0 && (
          <button
            type="button"
            onClick={() => setEverywhere(true)}
            className="mt-5 mb-4 font-sans text-[0.85rem] text-ink-soft underline underline-offset-4"
          >
            Visa även {hiddenHits.length} som {hiddenHits[0]!.elsewhere} inte har
          </button>
        )}
      </div>
    </div>
  )
}
