import { useEffect, useState } from 'react'
import type { Aisles, PantryIngredient } from '../src/schema.ts'
import { formatAmounts } from '../src/shoppingList.ts'
import { aisleList, aisleOf, byAisle } from './aisles.ts'
import { keepScreenOn } from './store.ts'
import { lineRef, type ShopLine } from './extras.ts'
import { SHOPS, type Shop } from './stores.ts'
import { ShopLogo, ShopLogos } from './ShopLogos.tsx'
import { Leftovers } from './Leftovers.tsx'

type Props = {
  lines: readonly ShopLine[]
  pantry: readonly PantryIngredient[]
  /** The store the list is sorted for, and the stores each line can be bought in. */
  shop: Shop
  shopsOf: (line: ShopLine) => Shop[]
  onShop: (shop: Shop) => void
  /** The chosen store's walking order. */
  aisles: Aisles | null
  /** Aisles corrected in the shop, line key → aisle id. */
  ownAisles: Readonly<Record<string, string>>
  basket: readonly string[]
  image: (file: string) => string
  onBasket: (keys: string[]) => void
  /** A corrected aisle, keyed by lineRef. */
  onAisle: (ref: string, aisle: string) => void
  onAdd: () => void
  /** Change an extra vara's amount (or its name, if typed in), by the line's key. */
  onEdit: (key: string) => void
  /** End the trip; `keep` are the lines not in the basket to buy another time. */
  onDone: (keep: ShopLine[]) => void
  onClose: () => void
}

const SIDE_BUTTON = 'px-2 py-3 text-right font-sans text-[0.68rem] tracking-[0.1em] text-ink-faint uppercase'

/**
 * Handla (steg 4): what is left to buy, aisle by aisle in the order the user walks
 * the store chosen at the top (Willys or Citygross, 2026-11-28); each line shows the
 * stores that sell it. A tap puts a line in the basket, where it drops to the bottom; the
 * screen stays on while this is open. "Klar med handlingen" ends the trip — through "Inte i
 * korgen" (Leftovers.tsx) when anything is left, so nothing unticked is deleted unasked.
 */
export function ShopList({ lines, pantry, shop, shopsOf, onShop, aisles, ownAisles, basket, image, onBasket, onAisle, onAdd, onEdit, onDone, onClose }: Props) {
  const [moving, setMoving] = useState<ShopLine | null>(null)
  const [leftovers, setLeftovers] = useState(false)

  useEffect(() => {
    void keepScreenOn(true)
    return () => void keepScreenOn(false)
  }, [])

  const inBasket = (line: ShopLine) => basket.includes(line.key)
  const left = lines.filter((l) => !inBasket(l))
  const done = lines.filter(inBasket)
  const toggle = (line: ShopLine) =>
    onBasket(inBasket(line) ? basket.filter((k) => k !== line.key) : [...basket, line.key])

  const row = (line: ShopLine, checked: boolean) => {
    const entry = pantry.find((p) => p.id === (line.extra ? line.pantryId : line.key))
    const picture = entry?.image
      ? { file: entry.image.file, packshot: entry.image.source === 'willys' }
      : line.image
        ? { file: line.image, packshot: true }
        : null
    const amount = line.extra ? line.extraAmount : formatAmounts(line)
    return (
      <li key={line.key} className="flex items-center gap-2 border-b border-rule">
        <button
          type="button"
          onClick={() => toggle(line)}
          aria-pressed={checked}
          className={`flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left ${checked ? 'opacity-40' : ''}`}
        >
          <ShopLogos shops={shopsOf(line)} image={image} />
          {picture ? (
            <img
              src={image(picture.file)}
              alt=""
              className={`size-16 shrink-0 bg-white ${picture.packshot ? 'object-contain' : 'object-cover'}`}
            />
          ) : (
            <span className="size-16 shrink-0 bg-rule/40" />
          )}
          <span className={`min-w-0 font-sans text-[1.1rem] leading-snug text-ink ${checked ? 'line-through' : ''}`}>
            {amount && <span className="numerals font-semibold">{amount} </span>}
            {line.name}
            {line.extra && <span className="ml-1.5 text-[0.7rem] text-ink-faint">extra</span>}
          </span>
        </button>
        {!checked && (
          <div className="flex shrink-0 flex-col">
            {line.extra && (
              <button type="button" onClick={() => onEdit(line.key)} aria-label={`Ändra ${line.name}`} className={SIDE_BUTTON}>
                Ändra
              </button>
            )}
            <button type="button" onClick={() => setMoving(line)} className={SIDE_BUTTON}>
              Gång
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="fixed inset-0 z-[37] flex flex-col bg-paper">
      <header className="pt-safe flex items-center justify-between border-b border-ink px-4">
        <button type="button" onClick={onClose} className="py-3 pr-4 font-sans text-[0.8rem] tracking-[0.12em] text-ink-soft uppercase">
          ← Har hemma
        </button>
        <span className="numerals font-sans text-[0.9rem] text-ink">
          <span className="font-semibold text-accent">{left.length}</span> kvar av {lines.length}
        </span>
      </header>
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="mt-5 flex items-center justify-between gap-3">
          <h1 className="wonk font-display text-[1.75rem] font-semibold text-ink">Handla</h1>
          <div className="flex gap-2" role="radiogroup" aria-label="Affär">
            {SHOPS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={shop === s.id}
                aria-label={`Sortera för ${s.name}`}
                onClick={() => onShop(s.id)}
                className={`flex size-12 items-center justify-center border-2 bg-white ${shop === s.id ? 'border-ink' : 'border-transparent opacity-45'}`}
              >
                <ShopLogo shop={s.id} image={image} className="size-10" />
              </button>
            ))}
          </div>
        </div>
        {lines.length === 0 && <p className="mt-3 font-sans text-[0.9rem] text-ink-soft">Inget att köpa, allt finns hemma.</p>}
        {byAisle(left, aisles, ownAisles).map(({ aisle, lines: here }) => (
          <section key={aisle.id}>
            <h2 className="mt-5 border-b border-ink pb-1 font-sans text-[0.72rem] font-semibold tracking-[0.16em] text-ochre uppercase">
              {aisle.name}
            </h2>
            <ul>{here.map((line) => row(line, false))}</ul>
          </section>
        ))}
        {left.length === 0 && lines.length > 0 && (
          <p className="mt-5 font-sans text-[1rem] text-ink">Allt är i korgen.</p>
        )}
        <button
          type="button"
          onClick={onAdd}
          className="mt-5 w-full border border-dashed border-ink-faint py-3 font-sans text-[0.9rem] text-ink-soft"
        >
          + Lägg till vara
        </button>
        {done.length > 0 && (
          <section>
            <h2 className="mt-8 border-b border-rule pb-1 font-sans text-[0.72rem] font-semibold tracking-[0.16em] text-ink-faint uppercase">
              I korgen ({done.length})
            </h2>
            <ul>{done.map((line) => row(line, true))}</ul>
          </section>
        )}
      </div>
      <footer className="pb-safe border-t border-ink bg-paper px-4 pt-3">
        <button
          type="button"
          onClick={() => {
            if (left.length > 0) setLeftovers(true)
            else if (window.confirm('Klar med handlingen? Korgen töms och rätterna bockas av.')) onDone([])
          }}
          className="mb-3 w-full border border-ink py-3 font-sans text-[0.95rem] text-ink"
        >
          Klar med handlingen
        </button>
      </footer>

      {leftovers && (
        <Leftovers
          lines={left}
          pantry={pantry}
          image={image}
          onBack={() => setLeftovers(false)}
          onDone={(keep) => {
            setLeftovers(false)
            onDone(keep)
          }}
        />
      )}

      {moving && (
        <div className="fixed inset-0 z-50 flex items-end bg-ink/40" onClick={() => setMoving(null)}>
          <div className="pb-safe w-full bg-paper px-4 pt-4" onClick={(e) => e.stopPropagation()}>
            <p className="font-sans text-[0.8rem] text-ink-soft">Var ligger {moving.name.toLowerCase()} på {SHOPS.find((s) => s.id === shop)!.name}?</p>
            <ul className="mt-2 mb-3">
              {aisleList(aisles).map((aisle) => {
                const on = aisleOf(moving, aisles, ownAisles) === aisle.id
                return (
                  <li key={aisle.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onAisle(lineRef(moving), aisle.id)
                        setMoving(null)
                      }}
                      className={`w-full border-b border-rule py-3 text-left font-sans text-[1rem] ${on ? 'font-semibold text-accent' : 'text-ink'}`}
                    >
                      {aisle.name}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
