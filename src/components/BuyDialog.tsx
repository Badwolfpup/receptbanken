import { shownAmount } from '../amounts.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { goodsPicture } from '../pictures.ts'
import { formatYield } from '../baking.ts'
import type { CatalogShelf, PantryIngredient, Recipe } from '../schema.ts'
import { lockScroll } from '../scrollLock.ts'
import { formatAmounts, formatBuy, shoppingList, type ShoppingLine } from '../shoppingList.ts'
import { useExtras } from '../useExtras.ts'
import { Thumb } from './ProductPicker.tsx'
import { say } from '../language.ts'
import { Working } from './Working.tsx'

type Props = {
  recipe: Recipe
  /** How many are to be made; the recipe says how many it makes. */
  count: number
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  onClose: () => void
}

/**
 * What a baking recipe needs, onto the shopping list (2026-12-29): it is in no Veckan that would do it.
 * Each line is ticked off by hand, since the sugar and the flour are often at home.
 */
export function BuyDialog({ recipe, count, pantry, shelves, onClose }: Props) {
  const { extras, add } = useExtras()
  const lines = useMemo(() => shoppingList([{ recipe, portions: count }], pantry, shelves), [recipe, count, pantry, shelves])
  const saved = (line: ShoppingLine) => pantry.some((p) => p.id === line.key)
  const listed = (line: ShoppingLine) => extras.some((x) => (saved(line) && x.pantryId === line.key) || x.name.toLowerCase() === line.name.toLowerCase())
  /** Ticked by hand either way; until then what is not a spice and not on the list already. */
  const [said, setSaid] = useState<Record<string, boolean>>({})
  const wanted = (line: ShoppingLine) => said[line.key] ?? (!line.atHome && !listed(line))
  const chosen = lines.filter(wanted)
  const [state, setState] = useState<'choosing' | 'saving' | number>('choosing')
  const [error, setError] = useState<string | null>(null)

  const close = useRef(onClose)
  useEffect(() => void (close.current = onClose))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    const unlock = lockScroll()
    return () => {
      window.removeEventListener('keydown', onKey)
      unlock()
    }
  }, [])

  const save = async () => {
    setState('saving')
    setError(null)
    let done = 0
    try {
      for (const line of chosen) {
        await add(
          { name: line.name.slice(0, 120), category: line.category.slice(0, 40), ...(saved(line) ? { pantryId: line.key } : {}) },
          formatBuy(line).slice(0, 40),
        )
        // One failing halfway is not to put the first ones there twice.
        setSaid((all) => ({ ...all, [line.key]: false }))
        done++
      }
      setState(done)
    } catch (e) {
      setError(`${done > 0 ? say('{0} av {1} kom med. ', done, chosen.length) : ''}${(e as Error).message}`)
      setState('choosing')
    }
  }

  const button = 'min-h-12 rounded-[14px] px-5 font-sans text-[1rem] font-semibold'
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={say('Till inköpslistan')} className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:max-h-[88vh] sm:rounded-[28px]">
        <div className="overflow-y-auto px-6 pt-6 pb-4">
          <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">{typeof state === 'number' ? say('Klart') : say('Vad behöver du köpa?')}</h2>
          {typeof state === 'number' ? (
            <p role="status" className="mt-2 font-sans text-[1rem] text-ink">{say('{0} {1} på inköpslistan.', state, state === 1 ? say('vara ligger') : say('varor ligger'))}</p>
          ) : (
            <>
              <p className="mt-1 font-sans text-[1rem] text-ink-soft">{say('{0}. Bocka av det du har hemma.', formatYield(recipe, count))}</p>
              <ul className="mt-4 divide-y divide-rule border-y border-rule">
                {lines.map((line) => {
                  const entry = pantry.find((p) => p.id === line.key)
                  return (
                    <li key={line.key}>
                      <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2 font-sans text-ink">
                        <input
                          type="checkbox"
                          checked={wanted(line)}
                          onChange={(e) => setSaid({ ...said, [line.key]: e.target.checked })}
                          className="size-[22px] shrink-0 accent-[var(--accent)]"
                        />
                        <Thumb image={goodsPicture(entry)} alt="" className="w-10 shrink-0" />
                        <span className="min-w-0 flex-1 text-[1rem]">
                          {line.name}
                          {listed(line) && <span className="block text-[0.9rem] text-ink-soft">{say('Står redan på inköpslistan')}</span>}
                        </span>
                        <span className="numerals text-right text-[1rem]">
                          {shownAmount(formatBuy(line))}
                          {line.buy && <span className="block text-[0.9rem] text-ink-soft">{say('behövs {0}', shownAmount(formatAmounts(line)))}</span>}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
              {error && <p role="alert" className="mt-4 rounded-[14px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}
            </>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-3 border-t border-rule px-6 py-4">
          {typeof state === 'number' ? (
            <button type="button" autoFocus onClick={onClose} className={`${button} bg-accent text-paper hover:opacity-90`}>{say('Stäng')}</button>
          ) : (
            <>
              <button type="button" onClick={onClose} className={`${button} border border-ink-soft text-ink hover:border-ink`}>{say('Avbryt')}</button>
              <button type="button" disabled={chosen.length === 0 || state === 'saving'} onClick={() => void save()} className={`${button} bg-accent text-paper hover:opacity-90 disabled:opacity-50`}>
                {state === 'saving' ? <Working>{say('Lägger till…')}</Working> : chosen.length === 0 ? say('Välj något att köpa') : say('Lägg till {0} {1}', chosen.length, chosen.length === 1 ? say('vara') : say('varor'))}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
