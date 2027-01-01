import { useEffect, useState } from 'react'
import { loadShelves } from '../api.ts'
import { fold } from '../filtering.ts'
import { formatKcal } from '../format.ts'
import { kindPicture, goodsPicture } from '../pictures.ts'
import type { From } from '../proposal.ts'
import type { CatalogShelf, PantryIngredient } from '../schema.ts'
import { isSorted, shelfHas, sourceKey, sourceOf } from '../servingBase.ts'
import { OwnFoodDialog } from './OwnFoodDialog.tsx'
import { Thumb } from './ProductPicker.tsx'
import { say } from '../language.ts'
import { shopsNamed } from '../shops.ts'

type Hit = { key: string; from: From; name: string; detail: string; kcal: number | null; image: string | null }

/**
 * Any ingredient there is: the saved ones first, then the shelves, then the country's everyday goods and
 * its food table (Livsmedelsverket's in Swedish) for what neither has. Nothing is saved by choosing; that is for whoever asked. What none of them has can
 * be added from its packet, and is then saved at once.
 */
export function IngredientSearch({ start, pantry, onPick, onCreated, onFree }: { start: string; pantry: readonly PantryIngredient[]; onPick: (from: From) => void; onCreated: (entry: PantryIngredient) => void; onFree?: (name: string) => void }) {
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState(start)
  const [shelves, setShelves] = useState<readonly CatalogShelf[]>([])
  const [foods, setFoods] = useState<{ from: From; name: string; detail: string; kcal: number | null }[]>([])
  const words = fold(query).split(/\s+/).filter(Boolean)

  useEffect(() => void loadShelves().then(setShelves, () => undefined), [])
  useEffect(() => {
    if (query.trim().length < 2) return setFoods([])
    let gone = false
    const wait = window.setTimeout(() => {
      fetch(`/api/livsmedel?${new URLSearchParams({ q: query })}`)
        .then((r) => (r.ok ? r.json() : { foods: [] }))
        .then((body: { foods: typeof foods }) => !gone && setFoods(body.foods), () => undefined)
    }, 250)
    return () => {
      gone = true
      window.clearTimeout(wait)
    }
  }, [query])

  const has = (text: string) => words.length > 0 && words.every((w) => fold(text).includes(w))
  const saved: Hit[] = pantry
    .filter((p) => !p.unlisted && has([p.name, ...p.aliases, ...shelves.filter((s) => shelfHas(s, p)).map((s) => s.name)].join(' ')))
    .sort((a, b) => Number(has(b.name)) - Number(has(a.name)) || a.name.length - b.name.length)
    .slice(0, 12)
    .map((p) => ({ key: p.id, from: { saved: p.id }, name: p.name, detail: shelves.find((s) => shelfHas(s, p))?.name ?? '', kcal: p.per100g.kcal, image: goodsPicture(p) }))
  const mine = new Set(pantry.filter(isSorted).map(sourceKey))
  const seen = new Set<string>()
  const products: Hit[] = shelves
    .filter((s) => s.ingredient)
    .flatMap((shelf) =>
      shelf.products.flatMap((p) => {
        const id = sourceKey(sourceOf(p.code))
        if (!p.name || !p.per100g || p.elsewhere || mine.has(id) || seen.has(id) || !has(`${p.name} ${(p.aliases ?? []).join(' ')} ${shelf.name}`)) return []
        seen.add(id)
        return [{ key: p.code, from: { shelf: shelf.id, code: p.code }, name: p.name, detail: shelf.name, kcal: p.per100g.kcal, image: kindPicture(p.kind ?? shelf.kind) }]
      }),
    )
    .slice(0, 6)
  const table: Hit[] = foods.map((f) => ({ ...f, key: JSON.stringify(f.from), image: null }))
  const hits = [...saved, ...products, ...table]

  return (
    <div className="w-full max-w-xl">
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && hits[0]) onPick(hits[0].from)
        }}
        placeholder={say('Sök vara')}
        aria-label={say('Sök vara')}
        className="w-full rounded-[14px] border border-ink-soft bg-raised px-4 py-2.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
      />
      {hits.length > 0 ? (
        <ul className="mt-2 max-h-[22rem] divide-y divide-rule overflow-y-auto rounded-[14px] border border-rule bg-raised">
          {hits.map((h) => (
            <li key={h.key}>
              <button type="button" onClick={() => onPick(h.from)} className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left font-sans text-ink hover:bg-accent-soft">
                <Thumb image={h.image} alt="" className="w-9 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[1rem]">{h.name}</span>
                  <span className="block truncate text-[0.85rem] text-ink-soft">{h.detail}</span>
                </span>
                {h.kcal !== null && <span className="numerals shrink-0 text-[0.85rem] text-ink-soft">{say('{0} kcal/100 g', formatKcal(h.kcal))}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        query.trim().length > 1 && <p className="mt-2 font-sans text-[0.95rem] text-ink-soft">{say('Inget heter så. Pröva ett kortare ord, eller lägg till en egen vara. Den kan du hämta från {0}.', shopsNamed())}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={() => setCreating(true)} className="min-h-11 rounded-[12px] border border-ink-soft px-4 font-sans text-[1rem] text-ink hover:border-ink">
          {say('Lägg till egen vara')}
        </button>
        {onFree && query.trim().length > 1 && (
          <button type="button" onClick={() => onFree(query.trim())} className="min-h-11 rounded-[12px] border border-ink-soft px-4 text-left font-sans text-[1rem] text-ink hover:border-ink">
            {say('Skriv ”{0}” som fri text', query.trim())}
          </button>
        )}
      </div>
      {onFree && <p className="mt-2 font-sans text-[0.95rem] leading-snug text-ink-soft">{say('En egen vara räknas med och finns kvar till nästa recept. Fri text räknas inte i kalorierna.')}</p>}
      {creating && (
        <OwnFoodDialog
          name={query}
          onCancel={() => setCreating(false)}
          onSaved={(entry) => {
            setCreating(false)
            onCreated(entry)
            onPick({ saved: entry.id })
          }}
        />
      )}
    </div>
  )
}
