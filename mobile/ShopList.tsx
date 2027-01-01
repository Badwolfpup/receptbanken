import { shownAmount } from '../src/amounts.ts'
import { useEffect, useState } from 'react'
import { goodsPicture } from '../src/pictures.ts'
import type { Aisles, PantryIngredient } from '../src/schema.ts'
import { aisleList, aisleOf, byAisle } from './aisles.ts'
import { keepScreenOn } from './store.ts'
import { amountOf, extraKey, inBasket as isInBasket, lineRef, toggleBasket, type ShopLine } from './extras.ts'
import { hasShops, SHOPS, type Shop } from './stores.ts'
import { ShopLogo, ShopLogos, TickBox } from './ShopLogos.tsx'
import { Leftovers } from './Leftovers.tsx'
import { inSentence, say } from '../src/language.ts'

type Props = {
  lines: readonly ShopLine[]
  pantry: readonly PantryIngredient[]
  /** The store the list is sorted for (ShopPicker), and the stores each line can be bought in. */
  shop: Shop
  shopsOf: (line: ShopLine) => Shop[]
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
}

const SIDE_BUTTON = 'px-2 py-3 text-right font-sans text-[0.68rem] tracking-[0.1em] text-ink-faint uppercase'

/**
 * Handla (steg 4): what is left to buy, aisle by aisle in the order the user walks
 * the store chosen at the top (Willys or Citygross, 2026-11-28); each line shows the
 * stores that sell it. A tap puts a line in the basket, where it drops to the bottom; the
 * screen stays on while this is shown. "Klar med handlingen" ends the trip — through "Inte i
 * korgen" (Leftovers.tsx) when anything is left, so nothing unticked is deleted unasked.
 */
export function ShopList({ lines, pantry, shop, shopsOf, aisles, ownAisles, basket, image, onBasket, onAisle, onAdd, onEdit, onDone }: Props) {
  const [moving, setMoving] = useState<ShopLine | null>(null)
  const [leftovers, setLeftovers] = useState(false)

  useEffect(() => {
    void keepScreenOn(true)
    return () => void keepScreenOn(false)
  }, [])

  const inBasket = (line: ShopLine) => isInBasket(line, basket)
  const left = lines.filter((l) => !inBasket(l))
  const done = lines.filter(inBasket)
  const toggle = (line: ShopLine) => onBasket(toggleBasket(line, basket))

  const pictureOf = (line: ShopLine) => goodsPicture(pantry.find((p) => p.id === (line.extra ? line.pantryId : line.key)), line.kind)
  const pictured = lines.some((l) => pictureOf(l))

  const row = (line: ShopLine, checked: boolean) => {
    const picture = pictureOf(line)
    const amount = amountOf(line)
    const extra = line.extra ? line.key : line.joined && extraKey(line.joined.extras[0]!)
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
            <img src={picture} alt="" className="size-16 shrink-0 object-cover" />
          ) : pictured ? (
            <span className="size-16 shrink-0 bg-rule/40" />
          ) : (
            <TickBox ticked={checked} />
          )}
          <span className={`min-w-0 font-sans text-[1.1rem] leading-snug text-ink ${checked ? 'line-through' : ''}`}>
            {amount && <span className="numerals font-semibold">{amount} </span>}
            {line.name}
            {line.extra && <span className="ml-1.5 text-[0.7rem] text-ink-faint">{say('extra')}</span>}
            {line.joined && (
              <span className="block font-sans text-[0.75rem] text-ink-soft">{say('recepten behöver {0}', shownAmount(line.joined.needed))}</span>
            )}
          </span>
        </button>
        {!checked && (
          <div className="flex shrink-0 flex-col">
            {extra && (
              <button type="button" onClick={() => onEdit(extra)} aria-label={say('Ändra {0}', line.name)} className={SIDE_BUTTON}>
                {say('Ändra')}
              </button>
            )}
            <button type="button" onClick={() => setMoving(line)} className={SIDE_BUTTON}>
              {say('Gång')}
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div>
        {lines.length === 0 && <p className="mt-4 font-sans text-[0.95rem] text-ink-soft">{say('Inget att köpa.')}</p>}
        {byAisle(left, aisles, ownAisles).map(({ aisle, lines: here }) => (
          <section key={aisle.id}>
            <h2 className="mt-5 border-b border-ink pb-1 font-sans text-[0.72rem] font-semibold tracking-[0.16em] text-ochre uppercase">
              {aisle.name}
            </h2>
            <ul>{here.map((line) => row(line, false))}</ul>
          </section>
        ))}
        {left.length === 0 && lines.length > 0 && (
          <p className="mt-5 font-sans text-[1rem] text-ink">{say('Allt är i korgen.')}</p>
        )}
        <button
          type="button"
          onClick={onAdd}
          className="mt-5 w-full border border-dashed border-ink-faint py-3 font-sans text-[0.9rem] text-ink-soft"
        >
          {say('+ Lägg till vara')}
        </button>
        {lines.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (left.length > 0) setLeftovers(true)
              else if (window.confirm(say('Klar med handlingen? Korgen töms och rätterna bockas av.'))) onDone([])
            }}
            className={`mt-3 w-full border border-ink py-3.5 font-sans text-[1rem] ${left.length === 0 ? 'bg-ink text-paper' : 'text-ink'}`}
          >
            {say('Klar med handlingen')}
          </button>
        )}
        {done.length > 0 && (
          <section>
            <h2 className="mt-8 border-b border-rule pb-1 font-sans text-[0.72rem] font-semibold tracking-[0.16em] text-ink-faint uppercase">
              {say('I korgen ({0})', done.length)}
            </h2>
            <ul>{done.map((line) => row(line, true))}</ul>
          </section>
        )}

      {leftovers && (
        <Leftovers
          lines={left}
          pantry={pantry}
          onBack={() => setLeftovers(false)}
          onDone={(keep) => {
            setLeftovers(false)
            onDone(keep)
          }}
        />
      )}

      {moving && (
        <div className="fixed inset-0 z-50 flex items-end bg-ink/40" onClick={() => setMoving(null)}>
          <div className="w-full overflow-y-auto bg-paper px-4 pt-4" onClick={(e) => e.stopPropagation()}>
            <p className="font-sans text-[0.8rem] text-ink-soft">{say('Var ligger {0} på {1}?', inSentence(moving.name), SHOPS.find((s) => s.id === shop)!.name)}</p>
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

/** Which store the list is sorted for: its logos, beside the heading. */
export function ShopPicker({ shop, image, onShop }: { shop: Shop; image: (file: string) => string; onShop: (shop: Shop) => void }) {
  if (!hasShops()) return null
  return (
    <div className="flex gap-2" role="radiogroup" aria-label={say('Affär')}>
      {SHOPS.map((s) => (
        <button
          key={s.id}
          type="button"
          role="radio"
          aria-checked={shop === s.id}
          aria-label={say('Sortera för {0}', s.name)}
          onClick={() => onShop(s.id)}
          className={`flex size-12 items-center justify-center border-2 bg-white ${shop === s.id ? 'border-ink' : 'border-transparent opacity-45'}`}
        >
          <ShopLogo shop={s.id} image={image} className="size-10" />
        </button>
      ))}
    </div>
  )
}
