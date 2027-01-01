import { formatServings } from '../format.ts'
import { shownAmount } from '../amounts.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CatalogShelf, PantryIngredient, ShoppingExtra } from '../schema.ts'
import { formatAmounts, formatBuy, lineGroup, shoppingList, type ShoppingDay, type ShoppingLine } from '../shoppingList.ts'
import type { CardSpec } from '../recipeImage.ts'
import { CopyImageButton } from './CopyImageButton.tsx'
import { together, type Joined } from '../together.ts'
import { useExtras } from '../useExtras.ts'
import { GOODS_HREF } from '../routing.ts'
import { goodsPicture } from '../pictures.ts'
import { say } from '../language.ts'

type Props = {
  days: readonly ShoppingDay[]
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
}

/** The heading the extra varor are listed under, here and in the copy. */
const EXTRAS = say('Extra varor')

/**
 * The week's shopping list: everything the chosen evenings need, summed, and the
 * extra varor no recipe asks for (added in Varor, or on the
 * phone — the list is shared). Every line is ticked except what is usually at
 * home (spices, water); the copy and the phone image take the ticked lines. The
 * ticks are not saved; the extra varor are.
 */
export function ShoppingListPanel({ days, pantry, shelves }: Props) {
  const pictureOf = (x: ShoppingExtra) => goodsPicture(pantry.find((p) => p.id === x.pantryId), x.kind)
  const lines = useMemo(() => shoppingList(days, pantry, shelves), [days, pantry, shelves])
  const { extras, setAmount, remove, reload } = useExtras()
  /** Lines whose tick differs from the default. */
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(() => new Set())
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])
  // The phone may have added or bought something since the page was opened.
  useEffect(() => {
    void reload().catch(() => undefined)
  }, [])

  // Ticked by default unless usually at home; a click flips it from there.
  const ticked = (key: string, atHome: boolean) => !atHome !== flipped.has(key)
  const toggle = (key: string) =>
    setFlipped((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  // An extra vara that a ticked line needs too is on that line (src/together.ts), not on a row of its own.
  const { lines: chosen, alone } = together(lines.filter((l) => ticked(l.key, l.atHome)), extras, pantry, shelves)
  const joinedOn = new Map(chosen.map((l) => [l.key, l.joined]))
  const buyText = (l: ShoppingLine & { joined?: Joined }) => shownAmount(l.joined?.amount ?? formatBuy(l))
  const extraKey = (x: ShoppingExtra) => `x:${x.id}`
  const chosenExtras = alone.filter((x) => ticked(extraKey(x), false))

  const copy = async () => {
    await navigator.clipboard.writeText(
      [
        ...chosen.map((l) => `${buyText(l)} ${l.name}`),
        ...chosenExtras.map((x) => (x.amount ? `${shownAmount(x.amount)} ${x.name}` : x.name)),
      ].join('\n'),
    )
    setCopied(true)
    window.clearTimeout(copiedTimer.current)
    copiedTimer.current = window.setTimeout(() => setCopied(false), 1500)
  }

  const portions = days.reduce((sum, d) => sum + d.portions, 0)
  const card = (): CardSpec => ({
    kind: 'ingredients',
    kicker: say('Inköpslista'),
    title: say('Veckans handling'),
    subtitle: `${days.length} ${days.length === 1 ? say('kväll') : say('kvällar')}, ${formatServings(portions)}`,
    items: [
      ...chosen.flatMap((l, i) => [
        ...(lineGroup(l) !== (i > 0 ? lineGroup(chosen[i - 1]!) : null) ? [{ lead: '', text: lineGroup(l), heading: true }] : []),
        { lead: buyText(l), text: l.name },
      ]),
      ...(chosenExtras.length > 0 ? [{ lead: '', text: EXTRAS, heading: true }] : []),
      ...chosenExtras.map((x) => ({ lead: shownAmount(x.amount ?? ''), text: x.name })),
    ],
  })

  /** An extra vara: its amount to type, and × to take it off. On a recipe's line (`onLine`) the tick is the line's. */
  const extraRow = (x: ShoppingExtra, onLine = false) => (
    <li key={x.id} className={`flex items-center gap-3 py-1.5 ${onLine ? '' : 'border-b border-rule'}`}>
      {!onLine && (
        <input
          type="checkbox"
          checked={ticked(extraKey(x), false)}
          onChange={() => toggle(extraKey(x))}
          aria-label={say('Med i kopian: {0}', x.name)}
          className="shrink-0 accent-accent"
        />
      )}
      <input
        defaultValue={shownAmount(x.amount ?? '')}
        placeholder={say('mängd')}
        aria-label={say('Mängd {0}', x.name)}
        onBlur={(e) => {
          if (e.target.value.trim() !== shownAmount(x.amount ?? '')) void setAmount(x, e.target.value)
        }}
        className="numerals w-32 shrink-0 border-0 border-b border-transparent bg-transparent font-sans text-[0.85rem] text-ink-soft placeholder:text-ink-faint/60 hover:border-rule focus:border-accent focus:outline-none"
      />
      {!onLine && pictureOf(x) && <img src={pictureOf(x)!} alt="" className="size-7 shrink-0 rounded-[6px] object-cover" />}
      <span className={`min-w-0 flex-1 font-sans ${onLine ? 'text-[0.8rem] text-ink-faint' : 'text-[0.92rem] text-ink'}`}>
        {onLine ? say('har du själv lagt till') : x.name}
      </span>
      <button
        type="button"
        onClick={() => void remove(x.id)}
        aria-label={say('Ta bort {0}', x.name)}
        className="shrink-0 px-1 font-sans text-[1rem] leading-none text-ink-faint hover:text-accent"
      >
        ×
      </button>
    </li>
  )

  const anything = lines.length > 0 || extras.length > 0

  return (
    <section className="mt-12">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-rule pb-2">
        <h2 className="wonk font-display text-2xl font-semibold text-ink">{say('Inköpslista')}</h2>
        {anything && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <CopyImageButton build={card} fileStem={() => `inkopslista-${days.length}-kvallar`} />
            <button
              type="button"
              onClick={copy}
              disabled={chosen.length + chosenExtras.length === 0}
              className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent disabled:cursor-default disabled:text-ink-faint disabled:no-underline"
            >
              {copied ? say('Kopierat!') : say('Kopiera')}
            </button>
          </div>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="mt-4 font-sans text-[0.85rem] text-ink-faint">{say('Kryssa i kvällarna du vill handla till.')}</p>
      ) : (
        <ul className="mt-1">
          {lines.map((line, i) => {
            const group = lineGroup(line)
            const joined = joinedOn.get(line.key)
            const buy = joined?.amount ?? formatBuy(line)
            return (
              <li key={line.key}>
                {group !== (i > 0 ? lineGroup(lines[i - 1]!) : null) && (
                  <h3 className="border-b border-rule pt-6 pb-1.5 font-sans text-[0.8rem] font-semibold text-ochre">
                    {group}
                  </h3>
                )}
                <label className="flex cursor-pointer items-baseline gap-3 border-b border-rule py-1.5">
                  <input
                    type="checkbox"
                    checked={ticked(line.key, line.atHome)}
                    onChange={() => toggle(line.key)}
                    className="shrink-0 translate-y-0.5 accent-accent"
                  />
                  <span className="numerals w-32 shrink-0 font-sans text-[0.85rem] text-ink-soft">{shownAmount(buy)}</span>
                  <span className="min-w-0 flex-1 font-sans text-[0.92rem] text-ink">
                    {line.name}
                    <span className="block truncate text-[0.8rem] text-ink-faint">
                      {/* Ticking off what is at home needs the amount, buying it the pack. */}
                      {[...(buy !== formatAmounts(line) ? [say('behövs {0}', shownAmount(formatAmounts(line)))] : []), ...line.from].join(' · ')}
                    </span>
                  </span>
                </label>
                {joined && <ul className="border-b border-rule pl-8">{joined.extras.map((x) => extraRow(x, true))}</ul>}
              </li>
            )
          })}
        </ul>
      )}

      <h3 className="flex items-baseline justify-between border-b border-rule pt-6 pb-1.5 font-sans text-[0.8rem] font-semibold text-ochre">
        {EXTRAS}
        <a href={GOODS_HREF} className="font-normal tracking-normal text-ink-soft normal-case underline decoration-from-font underline-offset-4 hover:text-accent">
          {say('Lägg till från Varor')}
        </a>
      </h3>
      {alone.length === 0 ? (
        <p className="mt-3 font-sans text-[0.8rem] text-ink-faint">
          {say('Sådant du ska köpa som inget recept behöver. Lägg till det från Varor eller i telefonen.')}
        </p>
      ) : (
        <ul>
          {alone.map((x) => extraRow(x))}
        </ul>
      )}
    </section>
  )
}
