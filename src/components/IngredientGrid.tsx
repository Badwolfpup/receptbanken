import { useEffect, useMemo, useState } from 'react'
import type { CatalogShelf, PantryIngredient } from '../schema.ts'
import { loadShelves, replaceEverywhere, type ReplaceResult, imageSrc } from '../api.ts'
import { ProductPicker } from './ProductPicker.tsx'
import { parseShelfId, promptPieceGrams, replacementOptions, shelvesFor } from '../pickerOptions.ts'
import { sourceUrl, sourceLabel } from '../schema.ts'
import { formatKcal, formatAmount } from '../format.ts'
import { fold } from '../filtering.ts'
import { sameItem, useExtras } from '../useExtras.ts'

type Props = {
  ingredients: PantryIngredient[]
  /** Recipes and ingredients changed on disk (a product replaced everywhere); reload both. */
  onChanged: () => Promise<void>
}

/**
 * The pantry, as a wall of cards: picture, name, kcal per 100 g. Clicking one
 * expands it in place rather than opening a dialog — you are usually comparing
 * two or three, and a modal would make you close one to see the next.
 */
export function IngredientGrid({ ingredients, onChanged }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [shelves, setShelves] = useState<readonly CatalogShelf[]>([])
  const [replacing, setReplacing] = useState<PantryIngredient | null>(null)
  const [result, setResult] = useState<{ from: string; to: string; changes: ReplaceResult } | null>(null)
  const { extras, add } = useExtras()

  useEffect(() => {
    loadShelves().then(setShelves, () => setShelves([]))
  }, [])

  const replaceable = (entry: PantryIngredient) => shelvesFor(entry, ingredients, shelves).length > 0

  /**
   * Change the product behind a saved ingredient in every recipe that uses it,
   * after a confirm — this rewrites recipe files, not just the view.
   */
  const choose = async (entry: PantryIngredient, id: string, options: ReturnType<typeof replacementOptions>['options']) => {
    if (id === entry.id) return setReplacing(null)
    const option = options.find((o) => o.id === id)
    const ref = parseShelfId(id)
    const pieceGrams = ref && option?.askPieceGrams ? promptPieceGrams(option.name) : undefined
    if (pieceGrams === null) return
    const target = option?.name ?? id
    if (!window.confirm(`Byt ${entry.name} mot ${target} i alla recept och i frukosten? Mängderna behålls, kalorierna följer den nya produkten.`)) return
    const changes = await replaceEverywhere(entry.id, ref ? { ...ref, pieceGrams } : { pantryId: id })
    await onChanged()
    setResult({ from: entry.name, to: changes.ingredient.name, changes })
    setReplacing(null)
  }

  const picker = (() => {
    if (!replacing) return null
    const unit = replacing.units[0] ?? 'g'
    const { options, selected } = replacementOptions(replacing, replacing.defaultQuantity, unit, ingredients, shelves)
    return (
      <ProductPicker
        title={`Byt ${replacing.name.toLowerCase()} i alla recept`}
        options={options}
        selected={selected}
        onSelect={(id) => choose(replacing, id, options)}
        onClose={() => setReplacing(null)}
      />
    )
  })()

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const i of ingredients) counts.set(i.category, (counts.get(i.category) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv'))
  }, [ingredients])

  const visible = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    return ingredients.filter((i) => {
      if (category && i.category !== category) return false
      if (words.length === 0) return true
      // Aliases matter here: "lök" should find "Gul lök", and "ost" find "Hårdost".
      const text = fold([i.name, ...i.aliases, i.category, i.fdcDescription].join(' '))
      return words.every((w) => text.includes(w))
    })
  }, [ingredients, query, category])

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-rule pb-4">
        <label className="relative min-w-[14rem] flex-1">
          <span className="sr-only">Sök ingrediens</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Sök ingrediens…"
            className="w-full border-0 border-b border-rule bg-transparent py-1.5 font-sans text-[0.95rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
        </label>
        <span className="numerals font-sans text-[0.85rem] text-ink-soft">
          {visible.length} av {ingredients.length}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setCategory(null)}
          className={`border px-2.5 py-1 font-sans text-[0.85rem] transition-colors ${
            category === null
              ? 'border-accent bg-accent text-paper'
              : 'border-rule text-ink-soft hover:border-ink-soft hover:text-ink'
          }`}
        >
          alla
        </button>
        {categories.map(([name, count]) => (
          <button
            key={name}
            type="button"
            onClick={() => setCategory(category === name ? null : name)}
            className={`border px-2.5 py-1 font-sans text-[0.85rem] transition-colors ${
              category === name
                ? 'border-accent bg-accent text-paper'
                : 'border-rule text-ink-soft hover:border-ink-soft hover:text-ink'
            }`}
          >
            {name}
            <span className="ml-1.5 opacity-55">{count}</span>
          </button>
        ))}
      </div>

      {result && (
        <div className="mt-6 border border-accent p-3 font-sans text-[0.85rem] text-ink">
          <div className="flex items-baseline justify-between gap-3">
            <p>
              <strong>{result.from}</strong> → <strong>{result.to}</strong>
              {result.changes.recipes.length === 0 && result.changes.frukost === 0 && ' — används inte i något recept än.'}
            </p>
            <button
              type="button"
              onClick={() => setResult(null)}
              aria-label="Stäng"
              className="font-sans text-[1rem] leading-none text-ink-faint hover:text-accent"
            >
              ×
            </button>
          </div>
          {result.changes.recipes.length > 0 && (
            <ul className="mt-2 space-y-0.5">
              {result.changes.recipes.map((r) => (
                <li key={r.id} className="numerals flex justify-between gap-4 text-[0.8rem] text-ink-soft">
                  <span>{r.title}</span>
                  <span>
                    {formatKcal(r.before)} → {formatKcal(r.after)} kcal/portion
                  </span>
                </li>
              ))}
            </ul>
          )}
          {result.changes.frukost > 0 && (
            <p className="mt-1 text-[0.8rem] text-ink-soft">Frukostlistan uppdaterad.</p>
          )}
        </div>
      )}

      <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
        {visible.map((ingredient, index) => (
          <IngredientCard
            key={ingredient.id}
            ingredient={ingredient}
            index={index}
            open={openId === ingredient.id}
            onToggle={() => setOpenId(openId === ingredient.id ? null : ingredient.id)}
            onReplace={replaceable(ingredient) ? () => setReplacing(ingredient) : undefined}
            onList={extras.filter((x) => sameItem(x, { name: ingredient.name, pantryId: ingredient.id })).length}
            onAdd={() => void add({ name: ingredient.name, pantryId: ingredient.id })}
          />
        ))}
      </ul>
      {picker}

      {visible.length === 0 && (
        <p className="py-12 font-sans text-[0.9rem] text-ink-soft">
          Ingen ingrediens matchar. Be din AI-assistent lägga till den, så slås den upp en gång
          (Livsmedelsverket eller förpackningens etikett) och finns kvar sedan.
        </p>
      )}
    </div>
  )
}

function IngredientCard({
  ingredient,
  index,
  open,
  onToggle,
  onReplace,
  onList,
  onAdd,
}: {
  ingredient: PantryIngredient
  index: number
  open: boolean
  onToggle: () => void
  onReplace?: () => void
  /** How many times it is on the shopping list as an extra vara. */
  onList: number
  onAdd: () => void
}) {
  const src = ingredient.image ? imageSrc(ingredient.image.file) : null
  // A Willys packshot is a carton on white: show it whole rather than cropped.
  const packshot = ingredient.image?.source === 'willys'

  return (
    <li className="rise" style={{ animationDelay: `${Math.min(index, 16) * 35}ms` }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="group block w-full text-left"
      >
        <div className={`relative aspect-square overflow-hidden rounded-[14px] ${packshot ? 'bg-white' : 'bg-sunk'}`}>
          {src ? (
            <img
              src={src}
              alt={ingredient.name}
              loading="lazy"
              className={`h-full w-full transition-transform duration-700 group-hover:scale-[1.06] ${
                packshot ? 'object-contain p-3' : 'object-cover'
              }`}
            />
          ) : (
            <div className="flex h-full items-center justify-center font-display text-3xl text-ink-faint/40">
              ?
            </div>
          )}
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-2">
          <h3 className="truncate font-sans text-[0.9rem] font-medium text-ink group-hover:text-accent">
            {ingredient.name}
          </h3>
          <span className="numerals shrink-0 font-sans text-[0.95rem] font-semibold text-ink">
            {formatKcal(ingredient.per100g.kcal)}
          </span>
        </div>
        <p className="font-sans text-[0.8rem] text-ink-faint">
          kcal per 100 g
        </p>
      </button>
      <button
        type="button"
        onClick={onAdd}
        className={`mt-1.5 w-full border px-2 py-1 font-sans text-[0.8rem] transition-colors ${
          onList > 0
            ? 'border-accent text-accent hover:bg-accent hover:text-paper'
            : 'border-rule text-ink-soft hover:border-accent hover:bg-accent hover:text-paper'
        }`}
      >
        {onList > 0 ? `På listan${onList > 1 ? ` ×${onList}` : ''} · en till` : '+ Inköpslistan'}
      </button>

      {open && <IngredientDetail ingredient={ingredient} onReplace={onReplace} />}
    </li>
  )
}

function IngredientDetail({ ingredient, onReplace }: { ingredient: PantryIngredient; onReplace?: () => void }) {
  const rows: [string, string][] = [
    ['Protein', `${formatAmount(ingredient.per100g.protein)} g`],
    ['Kolhydrater', `${formatAmount(ingredient.per100g.carbs)} g`],
    ['Fett', `${formatAmount(ingredient.per100g.fat)} g`],
    ['Mättat fett', `${formatAmount(ingredient.per100g.satFat)} g`],
    ['Fiber', `${formatAmount(ingredient.per100g.fiber)} g`],
    ['Socker', `${formatAmount(ingredient.per100g.sugar)} g`],
    ['Natrium', `${formatAmount(ingredient.per100g.sodium)} mg`],
  ]

  return (
    <div className="mt-3 border-t border-rule pt-3">
      {onReplace && (
        <button
          type="button"
          onClick={onReplace}
          className="mb-3 w-full border-[1.5px] border-rule px-2 py-1 font-sans text-[0.8rem] text-ink hover:border-accent hover:bg-accent hover:text-paper"
        >
          Byt produkt i alla recept
        </button>
      )}
      <dl className="font-sans text-[0.85rem]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between border-b border-rule py-1">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="numerals text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      {ingredient.portions.length > 0 && (
        <div className="mt-3">
          <h4 className="font-sans text-[0.8rem] text-ink-faint">
            Mått
          </h4>
          <ul className="mt-1 font-sans text-[0.85rem] text-ink-soft">
            {ingredient.portions.slice(0, 6).map((p, i) => (
              <li key={i} className="flex justify-between py-0.5">
                <span className="truncate pr-2">
                  {p.amount} {p.modifier ?? p.portionDescription ?? p.measureUnitName ?? 'portion'}
                </span>
                <span className="numerals shrink-0 text-ink">{formatAmount(p.gramWeight)} g</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ingredient.notes && (
        <p className="mt-3 font-sans text-[0.85rem] leading-relaxed text-ochre">
          {ingredient.notes}
        </p>
      )}

      <p className="mt-3 font-sans text-[0.8rem] leading-relaxed text-ink-faint">
        {ingredient.fdcDescription}
        {' · '}
        <a
          href={sourceUrl(ingredient.fdcDataType, ingredient.fdcId)}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-from-font underline-offset-2 hover:text-accent"
        >
          {sourceLabel(ingredient.fdcDataType, ingredient.fdcId)}
        </a>
        {' · hämtad '}
        {ingredient.resolvedAt}
      </p>
    </div>
  )
}
