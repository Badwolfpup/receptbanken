import { shownAmount } from '../src/amounts.ts'
import { useMemo, useState } from 'react'
import { goodsPicture } from '../src/pictures.ts'
import type { CatalogShelf, Goods, PantryIngredient } from '../src/schema.ts'
import { anyOf, choices, goodsItems, isShelf, sameExtra, sortimentFood, type CatalogItem, type Choice } from '../src/sortiment.ts'
import { joinAmount, type Measure } from './amount.ts'
import { MeasureButtons, NumberField } from './AmountField.tsx'
import type { Extra, RecentExtra } from './extras.ts'
import { say } from '../src/language.ts'
import { locale } from '../src/language.ts'

type Props = {
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  goods: Goods['goods']
  recent: readonly RecentExtra[]
  /** What is on the list: marked, and never added twice. */
  extras: readonly Extra[]
  /** The shelf whose sorts are shown; the app holds it, for the phone's back button. */
  sorts: string | null
  onSorts: (shelf: string | null) => void
  onAdd: (item: RecentExtra, amount: string | undefined) => void
  onClose: () => void
}

/** Rows shown before "Visa alla". */
const PREVIEW = 20

const eyebrow = 'mt-5 mb-1 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase'

/**
 * "+ Lägg till vara". "yoghurt" gives Yoghurt and Matyoghurt, and a tap opens the sorts of one, with
 * "vilken som helst" first; a sort by its own name ("mellanmjölk") comes at once (2026-12-29, the user).
 * The same things as the program's Varor, or whatever was typed. Stays open for the next one. What the
 * user's Willys does not sell is left out; a line under the hits offers it. The amount is optional.
 * Something on the list already is marked, and adding it only changes its amount.
 */
export function AddItem({ pantry, shelves, goods, recent, extras, sorts, onSorts, onAdd, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [number, setNumber] = useState('')
  const [measure, setMeasure] = useState<Measure>('st')
  // Shown from the first tap in the field until something is added: hiding them when the field
  // loses focus would move the hits under the finger.
  const [measures, setMeasures] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const [everywhere, setEverywhere] = useState(false)
  const items = useMemo(() => [...sortimentFood(shelves, pantry), ...goodsItems(goods, shelves)], [pantry, goods, shelves])
  const inStore = useMemo(() => (everywhere ? items : items.filter((it) => !it.elsewhere)), [items, everywhere])

  const needle = query.trim()
  const found = useMemo(() => choices(inStore, needle), [inStore, needle])
  const hidden = everywhere ? [] : choices(items.filter((it) => it.elsewhere), needle).flatMap((c) => (isShelf(c) ? c.items : [c]))
  const shelf = sorts ? shelves.find((s) => s.id === sorts) : undefined
  const ofShelf = shelf ? inStore.filter((it) => it.shelf === shelf.id).sort((a, b) => a.item.name.localeCompare(b.item.name, locale())) : []
  // What is there by that name needs no row of its own typing.
  const exact = [...items.map((it) => it.item.name), ...found.filter(isShelf).map((c) => c.name)].some((name) => name.toLowerCase() === needle.toLowerCase())

  const onList = (item: RecentExtra) => extras.find((x) => sameExtra(x, item))

  const add = (item: RecentExtra) => {
    const amount = joinAmount(number, measure)
    const there = onList(item)
    setSaid(!there ? say('Tillagt: {0}', item.name) : amount ? say('Ändrat: {0}, {1}', item.name, shownAmount(amount)) : say('{0} står redan på listan', item.name))
    onAdd(item, amount)
    onSorts(null)
    setQuery('')
    setNumber('')
    setMeasure('st')
    setMeasures(false)
    setAll(false)
  }

  /** One added long ago, as it is in the bank today. */
  const asNow = (item: RecentExtra) => (item.pantryId ? item : (items.find((it) => it.item.name === item.name)?.item ?? item))

  const labelOf = (item: RecentExtra) =>
    (item.pantryId ? pantry.find((p) => p.id === item.pantryId)?.name : undefined) ?? item.name

  const pictureOf = (item: RecentExtra) => goodsPicture(pantry.find((p) => p.id === item.pantryId), item.kind)
  const picture = (src: string | null) =>
    src ? <img src={src} alt="" className="size-11 shrink-0 object-cover" /> : <span data-thumb className="size-11 shrink-0 bg-rule/40" />
  const line = 'flex w-full items-center gap-3 border-b border-rule py-2 text-left'

  const itemRow = (key: string, item: RecentExtra, { label = item.name, elsewhere }: { label?: string; elsewhere?: string | undefined } = {}) => {
    const there = onList(item)
    return (
      <li key={key}>
        <button type="button" onClick={() => add(item)} className={line}>
          {picture(pictureOf(item))}
          <span className="min-w-0 flex-1">
            <span className="block font-sans text-[1rem] leading-snug text-ink">{label}</span>
            {elsewhere && <span className="block font-sans text-[0.72rem] text-ochre">{say('Inte på {0}', elsewhere)}</span>}
            {there && (
              <span className="block font-sans text-[0.78rem] text-ink-soft">{say('Står på listan{0}', there.amount ? `, ${shownAmount(there.amount)}` : '')}</span>
            )}
          </span>
          {there && <span aria-hidden className="shrink-0 pr-1 font-sans text-[1.1rem] text-ink-soft">✓</span>}
        </button>
      </li>
    )
  }

  const choiceRow = (choice: Choice) => {
    if (!isShelf(choice)) return itemRow(choice.key, choice.item, { elsewhere: choice.elsewhere })
    const of = shelves.find((s) => s.id === choice.shelf)
    const first = choice.items[0]!.item
    return (
      <li key={`hylla:${choice.shelf}`}>
        <button type="button" onClick={() => onSorts(choice.shelf)} className={line}>
          {picture(goodsPicture(undefined, of?.kind) ?? pictureOf(first))}
          <span className="min-w-0 flex-1">
            <span className="block font-sans text-[1rem] leading-snug font-semibold text-ink">{choice.name}</span>
            <span className="block font-sans text-[0.78rem] text-ink-soft">{say('{0} sorter', choice.items.length)}</span>
          </span>
          <span aria-hidden className="shrink-0 pr-1 font-sans text-[1.3rem] text-ink-faint">›</span>
        </button>
      </li>
    )
  }

  const sortRow = (it: CatalogItem) => itemRow(it.key, it.item, { elsewhere: it.elsewhere })

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-paper">
      <header className="pt-safe flex items-center justify-between border-b border-ink px-4">
        <button
          type="button"
          onClick={() => (shelf ? onSorts(null) : onClose())}
          className="shrink-0 py-3 pr-4 font-sans text-[0.8rem] tracking-[0.12em] text-ink-soft uppercase"
        >
          {shelf ? say('← Tillbaka') : say('← Klar')}
        </button>
        {said && (
          <span role="status" className="truncate pl-3 font-sans text-[0.85rem] text-ink-soft">
            {said}
          </span>
        )}
      </header>
      {/* A list of its own, so each opens at its top. */}
      <div key={shelf?.id ?? 'sok'} className="pb-safe flex-1 overflow-y-auto px-4">
        <h1 className="wonk mt-5 font-display text-[1.6rem] font-semibold text-ink">{shelf ? shelf.name : say('Lägg till vara')}</h1>
        <div className="mt-4 flex gap-2">
          {!shelf && (
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setAll(false)
              }}
              placeholder={say('Vad behöver du?')}
              className="min-w-0 flex-1 border border-ink bg-raised px-3 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint"
            />
          )}
          <NumberField
            value={number}
            onChange={setNumber}
            onFocus={() => setMeasures(true)}
            placeholder={say('Mängd')}
            label={say('Mängd, valfritt')}
            className="numerals w-24 shrink-0 border border-rule bg-raised px-3 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint"
          />
        </div>
        {measures && (
          <div className="mt-2">
            <MeasureButtons value={measure} onChange={setMeasure} />
          </div>
        )}

        {shelf && (
          <ul data-rows className="mt-4">
            {!shelf.mixed && itemRow('vilken', anyOf(shelf), { label: say('{0}, vilken som helst', shelf.name) })}
            {ofShelf.filter((it) => it.item.name.toLowerCase() !== shelf.name.toLowerCase()).map(sortRow)}
          </ul>
        )}

        {!shelf && !needle && recent.length > 0 && (
          <>
            <p className={`${eyebrow} mb-2`}>{say('Senast')}</p>
            <div className="flex flex-wrap gap-2">
              {recent.map((item) => (
                <button
                  key={item.pantryId ?? item.name}
                  type="button"
                  onClick={() => add(asNow(item))}
                  className={`border px-3 py-2 font-sans text-[0.85rem] ${onList(item) ? 'border-rule text-ink-faint' : 'border-rule text-ink'}`}
                >
                  {onList(item) ? '✓ ' : ''}
                  {labelOf(item)}
                </button>
              ))}
            </div>
          </>
        )}

        {!shelf && needle && (
          <>
            {!exact && (
              <button type="button" onClick={() => add({ name: needle })} className={`mt-3 ${line}`}>
                <span className="flex size-11 shrink-0 items-center justify-center bg-rule/40 font-sans text-[1.2rem] text-ink-soft">+</span>
                <span className="font-sans text-[1rem] text-ink">{say('Lägg till ”{0}”', needle)}</span>
              </button>
            )}
            <ul data-rows className="mt-3">{(all ? found : found.slice(0, PREVIEW)).map(choiceRow)}</ul>
            {!all && found.length > PREVIEW && (
              <button type="button" onClick={() => setAll(true)} className="mt-3 font-sans text-[0.85rem] text-ink-soft underline underline-offset-4">
                {say('Visa alla {0}', found.length)}
              </button>
            )}
            {hidden.length > 0 && (
              <button
                type="button"
                onClick={() => setEverywhere(true)}
                className="mt-5 mb-4 block font-sans text-[0.85rem] text-ink-soft underline underline-offset-4"
              >
                {say('Visa även {0} som {1} inte har', hidden.length, hidden[0]!.elsewhere)}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
