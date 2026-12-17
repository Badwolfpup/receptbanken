import { useState } from 'react'
import type { PantryIngredient } from '../src/schema.ts'
import { formatAmounts } from '../src/shoppingList.ts'
import type { ShopLine } from './extras.ts'

type Props = {
  /** The lines still out of the basket when the trip ends. */
  lines: readonly ShopLine[]
  pantry: readonly PantryIngredient[]
  image: (file: string) => string
  /** Back to Handla, to tick what was only forgotten. */
  onBack: () => void
  /** End the trip; `keep` are the lines to buy another time. */
  onDone: (keep: ShopLine[]) => void
}

/**
 * "Inte i korgen" (2026-12-05, the user; an overlay over Handla since 2026-12-13): what was
 * not ticked when the trip ends is not deleted unasked. "Är du säker?" with a row per line
 * (thumbnail, name cut to one line), each on from the start — on is "spara till nästa gång",
 * a tap turns it off, "ta bort". A recipe's line kept becomes an extra vara; an extra kept
 * stays. Each group has a switch for all of it.
 */
export function Leftovers({ lines, pantry, image, onBack, onDone }: Props) {
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const fromRecipes = lines.filter((l) => !l.extra)
  const extras = lines.filter((l) => l.extra)
  const kept = lines.filter((l) => !off.has(l.key))

  const toggle = (key: string) => {
    const next = new Set(off)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setOff(next)
  }
  const toggleAll = (group: readonly ShopLine[]) => {
    const allOn = group.every((l) => !off.has(l.key))
    const next = new Set(off)
    for (const l of group) {
      if (allOn) next.add(l.key)
      else next.delete(l.key)
    }
    setOff(next)
  }

  const group = (title: string, here: readonly ShopLine[]) =>
    here.length > 0 && (
      <section>
        <div className="mt-3 flex items-center justify-between gap-3 border-b border-ink pb-1">
          <h3 className="font-sans text-[0.9rem] font-semibold text-ink">
            {title} <span className="numerals font-normal text-ink-soft">({here.length})</span>
          </h3>
          <Switch
            on={here.every((l) => !off.has(l.key))}
            label={`Spara alla ${title.toLowerCase()}`}
            onClick={() => toggleAll(here)}
          />
        </div>
        <ul>
          {here.map((line) => {
            const entry = pantry.find((p) => p.id === (line.extra ? line.pantryId : line.key))
            const file = entry?.image?.file ?? line.image
            const amount = line.extra ? line.extraAmount : formatAmounts(line)
            const on = !off.has(line.key)
            return (
              <li key={line.key} className="border-b border-rule">
                <button
                  type="button"
                  onClick={() => toggle(line.key)}
                  className="flex w-full items-center gap-3 py-2 text-left"
                >
                  {file ? (
                    <img src={image(file)} alt="" className={`size-10 shrink-0 bg-white object-contain ${on ? '' : 'opacity-40'}`} />
                  ) : (
                    <span className="size-10 shrink-0 bg-rule/40" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-sans text-[1rem] leading-snug ${on ? 'text-ink' : 'text-ink-faint line-through'}`}>
                      {amount && <span className="numerals font-semibold">{amount} </span>}
                      {line.name}
                    </span>
                    <span className={`block font-sans text-[0.75rem] ${on ? 'text-ink-soft' : 'text-over'}`}>
                      {on ? 'Sparas till nästa gång' : 'Tas bort'}
                    </span>
                  </span>
                  <Switch on={on} label={`Spara ${line.name}`} />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    )

  const dropped = lines.length - kept.length
  return (
    <div className="fixed inset-0 z-[45] flex items-center justify-center bg-ink/50 px-4" onClick={onBack}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="inte-i-korgen"
        className="flex max-h-[85vh] w-full max-w-md flex-col border border-ink bg-paper shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-ink px-4 pt-4 pb-3">
          <h2 id="inte-i-korgen" className="wonk font-display text-[1.4rem] font-semibold leading-tight text-ink">
            {lines.length === 1 ? 'En vara är inte avbockad' : `${lines.length} varor är inte avbockade`}
          </h2>
          <p className="mt-1 font-sans text-[0.9rem] leading-snug text-ink-soft">
            Är du säker på att du är klar? Det som inte är avbockat sparas till nästa gång. Tryck på en vara för att
            ta bort den i stället.
          </p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
          {group('Från recepten', fromRecipes)}
          {group('Extra varor', extras)}
        </div>
        <div className="border-t border-ink px-4 pt-2 pb-3">
          <p className="numerals mb-2 text-center font-sans text-[0.85rem] text-ink-soft">
            {[kept.length > 0 && `${kept.length} sparas`, dropped > 0 && `${dropped} tas bort`].filter(Boolean).join(', ')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onBack} className="border border-ink py-3 font-sans text-[0.95rem] text-ink">
              Tillbaka
            </button>
            <button type="button" onClick={() => onDone(kept)} className="bg-ink py-3 font-sans text-[0.95rem] text-paper">
              Klar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** An Android-style switch: on is the knob to the right on teal, off grey to the left. */
function Switch({ on, label, onClick }: { on: boolean; label: string; onClick?: () => void }) {
  const look = (
    <span
      className={`relative inline-block h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-teal' : 'bg-ink-faint/50'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-raised shadow transition-transform ${on ? 'translate-x-5' : ''}`}
      />
    </span>
  )
  // Inside a row the whole row is the button; a group's switch is its own.
  return onClick ? (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} className="p-1">
      {look}
    </button>
  ) : (
    <span role="switch" aria-checked={on} aria-label={label}>
      {look}
    </span>
  )
}
