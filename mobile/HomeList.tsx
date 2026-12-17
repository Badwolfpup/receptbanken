import type { PantryIngredient } from '../src/schema.ts'
import { formatAmounts, lineGroup, type ShoppingLine } from '../src/shoppingList.ts'

/** The category heading, also for a spice the user has said is not always at home. */
const group = (line: ShoppingLine): string => lineGroup({ ...line, atHome: false })
import { atHome, toggleAlways, toggleThisTime, usuallyHome, type Home } from './home.ts'
import type { Shop } from './stores.ts'
import { ShopLogos } from './ShopLogos.tsx'

type Props = {
  lines: readonly ShoppingLine[]
  pantry: readonly PantryIngredient[]
  home: Home
  image: (file: string) => string
  /** The stores a line can be bought in (mobile/stores.ts). */
  shopsOf: (line: ShoppingLine) => Shop[]
  onHome: (home: Home) => void
  /** Extra varor, which skip Har hemma but count towards Handla. */
  extraCount: number
  onShop: () => void
  onClose: () => void
}

/**
 * Har hemma: every ingredient of the chosen dishes, summed, to tick off what is
 * already at home. A tap is this time; "Alltid" is for good, and those lines
 * start ticked in "Brukar finnas hemma" at the bottom.
 */
export function HomeList({ lines, pantry, home, image, shopsOf, extraCount, onHome, onShop, onClose }: Props) {
  const toBuy = lines.filter((l) => !usuallyHome(home, l))
  const usual = lines.filter((l) => usuallyHome(home, l))
  const count = lines.filter((l) => !atHome(home, l)).length + extraCount

  const row = (line: ShoppingLine, heading: string | null) => {
    const here = atHome(home, line)
    const always = usuallyHome(home, line)
    const entry = pantry.find((p) => p.id === line.key)
    return (
      <li key={line.key}>
        {heading && (
          <p className="pt-4 pb-1 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">{heading}</p>
        )}
        <div className="flex items-center gap-2 border-b border-rule">
          <button
            type="button"
            onClick={() => onHome(toggleThisTime(home, line))}
            aria-pressed={here}
            className={`flex min-w-0 flex-1 items-center gap-3 py-2 text-left ${here ? 'opacity-45' : ''}`}
          >
            <ShopLogos shops={shopsOf(line)} image={image} />
            <span className="relative shrink-0">
              {entry?.image ? (
                <img
                  src={image(entry.image.file)}
                  alt=""
                  className={`size-11 bg-white ${entry.image.source === 'willys' ? 'object-contain' : 'object-cover'}`}
                />
              ) : (
                <span className="block size-11 bg-rule/40" />
              )}
              {here && (
                <span className="absolute inset-0 flex items-center justify-center bg-ink/55 font-sans text-[1.3rem] text-paper">
                  ✓
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className={`block font-sans text-[0.95rem] leading-snug text-ink ${here ? 'line-through' : ''}`}>
                <span className="numerals font-semibold">{formatAmounts(line)}</span> {line.name}
              </span>
              <span className="block truncate font-sans text-[0.72rem] text-ink-faint">
                {/* Recipe titles are long; for several dishes the count says enough (the user, 2026-10-30). */}
                {line.from.length === 1 ? line.from[0] : `${line.from.length} rätter`}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onHome(toggleAlways(home, line))}
            aria-pressed={always}
            className={`shrink-0 border px-2.5 py-1.5 font-sans text-[0.72rem] ${
              always ? 'border-ink bg-ink text-paper' : 'border-rule text-ink-faint'
            }`}
          >
            Alltid
          </button>
        </div>
      </li>
    )
  }

  return (
    <div className="fixed inset-0 z-[35] flex flex-col bg-paper">
      <header className="pt-safe flex items-center justify-between border-b border-ink px-4">
        <button type="button" onClick={onClose} className="py-3 pr-4 font-sans text-[0.8rem] tracking-[0.12em] text-ink-soft uppercase">
          ← Veckan
        </button>
      </header>
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <h1 className="wonk mt-5 font-display text-[1.75rem] font-semibold text-ink">Har hemma</h1>
        <p className="mt-1 font-sans text-[0.8rem] text-ink-soft">
          Tryck på det du har hemma. Alltid sparas till nästa gång.
        </p>
        <ul>{toBuy.map((line, i) => row(line, i === 0 || group(line) !== group(toBuy[i - 1]!) ? group(line) : null))}</ul>
        {usual.length > 0 && (
          <>
            <h2 className="mt-8 border-b border-ink pb-1.5 font-display text-lg font-medium text-ink">Brukar finnas hemma</h2>
            <p className="mt-1 font-sans text-[0.75rem] text-ink-faint">Tryck på det som har tagit slut, så följer det med.</p>
            <ul>{usual.map((line) => row(line, null))}</ul>
          </>
        )}
      </div>
      <footer className="pb-safe border-t border-ink bg-paper px-4 pt-3">
        <button type="button" onClick={onShop} className="mb-3 w-full bg-ink py-3.5 font-sans text-[0.95rem] text-paper">
          Handla ({count} {count === 1 ? 'vara' : 'varor'}) ›
        </button>
      </footer>
    </div>
  )
}
