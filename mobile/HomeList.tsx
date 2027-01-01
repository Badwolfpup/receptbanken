import { goodsPicture } from '../src/pictures.ts'
import type { PantryIngredient } from '../src/schema.ts'
import { shownAmount } from '../src/amounts.ts'
import { formatAmounts, lineGroup, type ShoppingLine } from '../src/shoppingList.ts'

/** The category heading, also for a spice the user has said is not always at home. */
const group = (line: ShoppingLine): string => lineGroup({ ...line, atHome: false })
import { atHome, toggleAlways, toggleThisTime, usuallyHome, type Home } from './home.ts'
import type { Shop } from './stores.ts'
import { ShopLogos, TickBox } from './ShopLogos.tsx'
import { say, word } from '../src/language.ts'

type Props = {
  lines: readonly ShoppingLine[]
  pantry: readonly PantryIngredient[]
  home: Home
  image: (file: string) => string
  /** The stores a line can be bought in (mobile/stores.ts). */
  shopsOf: (line: ShoppingLine) => Shop[]
  /** Among the extra varor already: bought whatever is ticked here. */
  listed: (line: ShoppingLine) => boolean
  onHome: (home: Home) => void
}

/**
 * Har hemma: every ingredient of the chosen dishes, summed, to tick off what is
 * already at home. A tap is this time; "Alltid" is for good, and those lines
 * start ticked in "Brukar finnas hemma" at the bottom.
 */
export function HomeList({ lines, pantry, home, image, shopsOf, listed, onHome }: Props) {
  const toBuy = lines.filter((l) => !usuallyHome(home, l))
  const usual = lines.filter((l) => usuallyHome(home, l))

  const pictureOf = (line: ShoppingLine) => goodsPicture(pantry.find((p) => p.id === line.key))
  const pictured = lines.some((l) => pictureOf(l))

  const row = (line: ShoppingLine, heading: string | null) => {
    const here = atHome(home, line)
    const always = usuallyHome(home, line)
    const picture = pictureOf(line)
    return (
      <li key={line.key}>
        {heading && (
          <p className="pt-4 pb-1 font-sans text-[0.68rem] font-semibold tracking-[0.14em] text-ochre uppercase">{word(heading)}</p>
        )}
        <div className="flex items-center gap-2 border-b border-rule">
          <button
            type="button"
            onClick={() => onHome(toggleThisTime(home, line))}
            aria-pressed={here}
            className={`flex min-w-0 flex-1 items-center gap-3 py-2 text-left ${here ? 'opacity-45' : ''}`}
          >
            <ShopLogos shops={shopsOf(line)} image={image} />
            {!pictured ? <TickBox ticked={here} /> : <span className="relative shrink-0">
              {picture ? (
                <img src={picture} alt="" className="size-11 object-cover" />
              ) : (
                <span className="block size-11 bg-rule/40" />
              )}
              {here && (
                <span className="absolute inset-0 flex items-center justify-center bg-ink/55 font-sans text-[1.3rem] text-paper">
                  ✓
                </span>
              )}
            </span>}
            <span className="min-w-0">
              <span className={`block font-sans text-[0.95rem] leading-snug text-ink ${here ? 'line-through' : ''}`}>
                <span className="numerals font-semibold">{shownAmount(formatAmounts(line))}</span> {line.name}
              </span>
              <span className="block truncate font-sans text-[0.72rem] text-ink-faint">
                {/* Recipe titles are long; for several dishes the count says enough (the user, 2026-10-30). */}
                {listed(line) && <span className="text-ink-soft">{say('Står redan på listan · ')}</span>}
                {line.from.length === 1 ? line.from[0] : say('{0} rätter', line.from.length)}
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
            {say('Alltid')}
          </button>
        </div>
      </li>
    )
  }

  return (
    <>
      <p className="mt-4 font-sans text-[0.95rem] text-ink-soft">
        {lines.length > 0
          ? say('Tryck på det du har hemma. Alltid sparas till nästa gång.')
          : say('Ingen rätt är vald än. Välj en i Veckan och bocka för Handla på den, så kommer ingredienserna hit.')}
      </p>
      <ul>{toBuy.map((line, i) => row(line, i === 0 || group(line) !== group(toBuy[i - 1]!) ? group(line) : null))}</ul>
      {usual.length > 0 && (
        <>
          <h2 className="mt-8 border-b border-ink pb-1.5 font-display text-lg font-medium text-ink">{say('Brukar finnas hemma')}</h2>
          <p className="mt-1 font-sans text-[0.85rem] text-ink-soft">{say('Tryck på det som har tagit slut, så följer det med.')}</p>
          <ul>{usual.map((line) => row(line, null))}</ul>
        </>
      )}
    </>
  )
}
