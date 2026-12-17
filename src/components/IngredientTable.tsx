import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import type { CatalogShelf, Ingredient, PantryIngredient } from '../schema.ts'
import { sourceUrl, sourceLabel } from '../schema.ts'
import { formatKcal, formatAmount, formatQuantity } from '../format.ts'
import { fold } from '../filtering.ts'
import { Thumb } from './ProductPicker.tsx'
import { AmountDialog } from './AmountDialog.tsx'
import { roundForUnit } from '../breakfast.ts'
import { blendLabel } from '../blend.ts'
import { imageSrc } from '../api.ts'

/** One row as the view works with it: the priced ingredient plus its edit state. */
export type TableRow = {
  /** Stable across edits, adds and deletes — never a list index. */
  key: number
  /** Effective ingredient: the recipe's own, or a re-priced copy. */
  ingredient: Ingredient
  /** Raw text in the amount field, when the user has typed something. */
  text?: string
  /** Current unit, which may differ from the ingredient's stored one. */
  unit: string
  /** Units this row can switch between (from its pantry entry); 0–1 hides the dropdown. */
  units: readonly string[]
  /** A side dish with alternatives (ris, pasta, potatis): "Byt" opens the picker with a tab each. */
  side: boolean
  /** A katalog shelf can stand in for this row's product ("Byt produkt"). */
  replaceable: boolean
  /** Set after "Byt produkt": the product it was and that row's kcal (unscaled), until saved. */
  replacedFrom: { name: string; kcal: number } | null
  /** The saved ingredient's picture; null draws an empty square. */
  image: { src: string; packshot: boolean } | null
  /** Hover text on the picture: "Exempelbild" when it is a Willys packshot standing in for a table record. */
  imageTitle?: string
  /** Köttfärs: the share of nötfärs, shown as a slider under the name; null for every other row. */
  beefPercent: number | null
  /**
   * A row of the recipe's swappable marinade: its amount is shown, not typed, and it has
   * no Byt or ×, because the marinade changes as a whole (its name and steps go with it).
   */
  locked: boolean
  /** Counted in a unit that is not a weight (dl, st) and priced from a saved ingredient: its grams can be typed. */
  weighable: boolean
}

/**
 * Every row is drawn as the same card (picture, name), as in the Frukost tab.
 * A row a shelf or a side-dish choice can change is a button with "Byt"; the
 * rest are still — no hover, no pointer — so the list reads alike.
 */
const choosable = (row: TableRow): boolean => !row.locked && (row.replaceable || row.side)

/**
 * The amount to show when cooking for another number of portions: something you
 * can measure (half or whole rödbetor, ¼ tsk timjan), the same steps as Frukost.
 * As written at the recipe's own size, and as typed when typed. The row's grams
 * and kcal follow the rounded amount; the per-portion headline does not.
 */
export const shownQuantity = (row: TableRow, scale: number): number =>
  scale === 1 || row.text !== undefined
    ? row.ingredient.quantity * scale
    : roundForUnit(row.ingredient.quantity * scale, row.unit)

/** Shown amount ÷ exact scaled amount: what the row's grams and kcal are multiplied by on top of the scale. */
const rounding = (row: TableRow, scale: number): number => {
  const exact = row.ingredient.quantity * scale
  return exact > 0 ? shownQuantity(row, scale) / exact : 1
}

type Props = {
  rows: readonly TableRow[]
  /** The pantry, for pricing side-dish swaps and for the add-ingredient search. */
  pantry: readonly PantryIngredient[]
  /** Multiplier from the servings stepper. 1 means the recipe as written. */
  scale: number
  /** Portions the recipe is written for, for each section's kcal per portion. */
  servings: number
  onEdit: (key: number, text: string) => void
  onUnit: (key: number, unit: string) => void
  onDelete: (key: number) => void
  onAdd: (pantryId: string) => void
  /**
   * The shelves, so the add search finds products not saved yet (frysta ärter); choosing one
   * saves it as an ingredient and adds it. The store's missing products are left out.
   */
  shelves?: readonly CatalogShelf[]
  onAddProduct?: (shelf: string, code: string) => void
  /** Open the picker for a row a shelf or a side-dish choice can change. */
  onReplace: (key: number) => void
  /** Open "Vad väger det?" for a row counted in dl, st…: the grams column is its button. */
  onGrams?: (key: number) => void
  /** Köttfärs: a new share of nötfärs, 0–100 in tens. */
  onBlend: (key: number, beefPercent: number) => void
  /** Extra control in the header, beside Inköpslista (the phone-image button). */
  headerAction?: ReactNode
  /** Drawn under a part's heading: the marinade's card with "Byt" under "Marinad". */
  sectionCard?: (section: string) => ReactNode
}

/**
 * Every ingredient's own calorie contribution, with a bar for its share.
 *
 * This is the view that answers the question the headline number cannot: it is the
 * ghee and the cream driving a curry's calories, not the chicken. Sorting by
 * contribution makes that immediate; recipe order is what you cook from.
 */
export function IngredientTable({
  rows,
  pantry,
  scale,
  servings,
  onEdit,
  onUnit,
  onDelete,
  onAdd,
  shelves = [],
  onAddProduct,
  onReplace,
  onBlend,
  onGrams,
  headerAction,
  sectionCard,
}: Props) {
  const [byContribution, setByContribution] = useState(false)
  const [showWorking, setShowWorking] = useState(false)

  /**
   * Which rows to shop for. Nothing is persisted: a shopping list is for one trip.
   */
  const [ticked, setTicked] = useState<ReadonlySet<number>>(() => new Set())

  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(false)
  /** The row whose amount dialog is open. */
  const [amountKey, setAmountKey] = useState<number | null>(null)
  const amountRow = amountKey === null ? undefined : rows.find((r) => r.key === amountKey)
  const copiedTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])

  const toggle = (key: number) =>
    setTicked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  /**
   * The list is the recipe's own measures, scaled, one per line — "2 msk Tomatpuré",
   * not "33 g". That is how things are bought. No heading, so lists from several
   * recipes can be pasted one after another. The same thing in the same unit in
   * two parts of a recipe (morötter for the stew and for the roots) is one line.
   */
  const copyShoppingList = async () => {
    const totals = new Map<string, { name: string; unit: string; quantity: number }>()
    for (const row of rows.filter((r) => ticked.has(r.key))) {
      const key = `${row.ingredient.name}|${row.unit}`
      const line = totals.get(key) ?? { name: row.ingredient.name, unit: row.unit, quantity: 0 }
      line.quantity += shownQuantity(row, scale)
      totals.set(key, line)
    }
    const lines = [...totals.values()].map((l) => `${formatQuantity(l.quantity)} ${l.unit} ${l.name}`)
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopied(true)
    window.clearTimeout(copiedTimer.current)
    copiedTimer.current = window.setTimeout(() => setCopied(false), 1500)
  }

  /**
   * Pantry matches for the add-row search: every word in the name, an alias, or the name of
   * the shelf the product sits on — so "frysta haricots" finds Haricots Verts Frysta once it
   * is saved, as it did on the shelf (it then leaves the shelf hits below).
   */
  const shelfNames = (entry: PantryIngredient): string =>
    entry.fdcDataType === 'Willys'
      ? shelves
          .flatMap((s) =>
            s.products
              .filter((p) => Number(p.code.replace(/_[A-Z]+$/, '')) === entry.fdcId)
              .map((p) => [s.name, ...Object.values(p.labels).filter((v) => typeof v === 'string')].join(' ')),
          )
          .join(' ')
      : ''
  const queryWords = fold(query).split(/\s+/).filter(Boolean)
  const suggestions =
    queryWords.length === 0
      ? []
      : pantry
          .filter((entry) => {
            const text = fold([entry.name, ...entry.aliases, shelfNames(entry)].join(' '))
            return queryWords.every((w) => text.includes(w))
          })
          .slice(0, 8)

  /**
   * Shelf products for the same search, not saved yet: every word in the name, brand, labels
   * or the shelf's name ("frysta" finds the whole frozen shelf). Only shelves a product can be
   * saved from, and only what the user's store sells.
   */
  const productSuggestions = (() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    if (words.length === 0 || !onAddProduct) return []
    const saved = new Set(pantry.filter((p) => p.fdcDataType === 'Willys').map((p) => p.fdcId))
    const seen = new Set<string>()
    const out: { shelf: CatalogShelf; product: CatalogShelf['products'][number] }[] = []
    for (const shelf of shelves) {
      if (!shelf.ingredient) continue
      for (const product of shelf.products) {
        const id = product.code.replace(/_[A-Z]+$/, '')
        if (!product.name || !product.per100g || product.elsewhere || saved.has(Number(id)) || seen.has(id)) continue
        const text = fold(
          [product.name, product.brand ?? '', shelf.name, ...Object.values(product.labels).filter((v) => typeof v === 'string')].join(' '),
        )
        if (!words.every((w) => text.includes(w))) continue
        seen.add(id)
        out.push({ shelf, product })
      }
    }
    return out.slice(0, 8)
  })()

  const maxKcal = Math.max(...rows.map((row) => row.ingredient.computed.kcal), 1)
  const sorted = byContribution
    ? [...rows].sort((a, b) => b.ingredient.computed.kcal - a.ingredient.computed.kcal)
    : rows

  /** Each part's kcal per portion, for its heading. Not in "Störst först", which ranks the whole dish. */
  const sectionKcal = new Map<string, number>()
  if (!byContribution) {
    for (const row of rows) {
      const section = row.ingredient.section
      if (section) sectionKcal.set(section, (sectionKcal.get(section) ?? 0) + row.ingredient.computed.kcal / servings)
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-rule pb-2">
        <h2 className="wonk font-display text-2xl font-semibold text-ink">Ingredienser</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {headerAction}
          <button
            type="button"
            onClick={copyShoppingList}
            disabled={ticked.size === 0}
            className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent disabled:cursor-default disabled:text-ink-faint disabled:no-underline disabled:hover:text-ink-faint"
          >
            {copied ? 'Kopierat!' : 'Inköpslista'}
          </button>
          <button
            type="button"
            onClick={() => setByContribution((v) => !v)}
            className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
          >
            {byContribution ? 'Receptordning' : 'Störst först'}
          </button>
          <button
            type="button"
            onClick={() => setShowWorking((v) => !v)}
            aria-expanded={showWorking}
            className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
          >
            {showWorking ? 'Dölj uträkning' : 'Visa uträkning'}
          </button>
        </div>
      </div>

      <ul className="mt-1">
        {sorted.map((row, index) => {
          const { ingredient } = row
          const kcal = ingredient.computed.kcal * scale * rounding(row, scale)
          const share = (ingredient.computed.kcal / maxKcal) * 100
          const section = ingredient.section
          const heading =
            !byContribution && section && section !== sorted[index - 1]?.ingredient.section ? section : null

          return (
            <Fragment key={row.key}>
              {heading && (
                <li className="flex items-baseline justify-between gap-3 border-b border-rule pt-6 pb-1.5 first:pt-3">
                  <h3 className="font-sans text-[0.8rem] font-semibold text-ochre">{heading}</h3>
                  <span className="numerals font-sans text-[0.85rem] text-ink-faint">
                    {formatKcal(sectionKcal.get(heading) ?? 0)} kcal per portion
                  </span>
                </li>
              )}
              {heading && sectionCard?.(heading) && (
                <li className="border-b border-rule py-2">{sectionCard(heading)}</li>
              )}
              <li className="group/row border-b border-rule py-1.5">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={ticked.has(row.key)}
                    onChange={() => toggle(row.key)}
                    aria-label={`Handla ${ingredient.name}`}
                    className="shrink-0 accent-accent"
                  />
                  {row.locked ? (
                    <span className="numerals flex w-28 shrink-0 items-baseline gap-1 font-sans text-[0.85rem] text-ink-soft">
                      <span className="w-12 text-right text-ink">{formatQuantity(shownQuantity(row, scale))}</span>
                      <span>{row.unit}</span>
                    </span>
                  ) : (
                  <button
                    type="button"
                    onClick={() => setAmountKey(row.key)}
                    aria-label={`Mängd ${ingredient.name}: ${row.text ?? formatQuantity(shownQuantity(row, scale))} ${row.unit}. Ändra`}
                    title="Ändra mängd eller enhet"
                    className="numerals flex w-28 shrink-0 items-baseline gap-1 rounded-[8px] px-1 py-0.5 font-sans text-[0.85rem] text-ink-soft hover:bg-sunk hover:text-accent"
                  >
                    <span className="w-12 border-b border-dotted border-ink-faint text-right text-ink">
                      {row.text ?? formatQuantity(shownQuantity(row, scale))}
                    </span>
                    <span>{row.unit}</span>
                  </button>
                  )}

                  <span className="min-w-0 flex-1 font-sans text-[0.95rem] text-ink">
                    {choosable(row) ? (
                      <button
                        type="button"
                        onClick={() => onReplace(row.key)}
                        title={
                          row.side
                            ? 'Välj ris, pasta, potatis eller bröd — och vilken sort (sparas med Spara ändringar)'
                            : 'Välj en annan produkt, samma mängd (sparas med Spara ändringar)'
                        }
                        className="group/card flex w-full items-center gap-2.5 rounded-[14px] border border-rule p-1 text-left hover:border-ink-faint"
                      >
                        <Thumb image={row.image} alt={ingredient.name} title={row.imageTitle} className="w-8 shrink-0" />
                        <span className="min-w-0 flex-1 truncate group-hover/card:text-accent">{ingredient.name}</span>
                        <span className="shrink-0 pr-1 font-sans text-[0.8rem] text-ink-faint group-hover/card:text-accent">
                          Byt
                        </span>
                      </button>
                    ) : (
                      <span className="flex w-full items-center gap-2.5 rounded-[14px] border border-rule p-1">
                        <Thumb image={row.image} alt={ingredient.name} title={row.imageTitle} className="w-8 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{ingredient.name}</span>
                      </span>
                    )}
                    {ingredient.optional && (
                      <span className="ml-2 font-sans text-[0.8rem] text-ink-faint">
                        valfritt
                      </span>
                    )}
                    {row.beefPercent !== null && (
                      <BlendSlider
                        name={ingredient.name}
                        value={row.beefPercent}
                        onChange={(percent) => onBlend(row.key, percent)}
                      />
                    )}
                    {row.replacedFrom && (
                      <span className="numerals block font-sans text-[0.8rem] text-ink-faint">
                        Var {row.replacedFrom.name}: {formatKcal(row.replacedFrom.kcal * scale)} →{' '}
                        {formatKcal(ingredient.computed.kcal * scale)} kcal
                      </span>
                    )}
                  </span>

                  {row.weighable && onGrams ? (
                    <button
                      type="button"
                      onClick={() => onGrams(row.key)}
                      title={`Vad väger 1 ${row.unit}? Klicka för att ange vikten själv`}
                      className="numerals hidden w-[4.5rem] shrink-0 rounded-[8px] border border-dotted border-ink-faint px-1 py-0.5 text-right font-sans text-[0.85rem] text-ink-soft hover:border-accent hover:text-accent sm:inline-block"
                    >
                      {formatAmount(Math.round(ingredient.grams * scale * rounding(row, scale) * 10) / 10)} g
                    </button>
                  ) : (
                    <span className="numerals hidden w-[4.5rem] shrink-0 px-1 text-right font-sans text-[0.85rem] text-ink-faint sm:inline">
                      {formatAmount(Math.round(ingredient.grams * scale * rounding(row, scale) * 10) / 10)} g
                    </span>
                  )}

                  <span className="numerals w-12 shrink-0 text-right font-sans text-[0.9rem] font-semibold text-ink">
                    {formatKcal(kcal)}
                  </span>

                  <button
                    type="button"
                    disabled={row.locked}
                    onClick={() => onDelete(row.key)}
                    aria-label={`Ta bort ${ingredient.name}`}
                    title="Ta bort raden (sparas med Spara ändringar)"
                    className="shrink-0 rounded px-1.5 font-sans text-[1rem] leading-none text-ink-faint transition-colors hover:bg-accent/10 hover:text-accent disabled:invisible"
                  >
                    ×
                  </button>
                </div>

                {/* Share of the recipe's single biggest calorie source. */}
                <div className="mt-1.5 ml-[8.75rem] h-[3px] bg-rule/60" aria-hidden="true">
                  <div className="h-full bg-accent/70" style={{ width: `${share}%` }} />
                </div>

                {showWorking && (
                  <dl className="mt-2 ml-[8.75rem] font-sans text-[0.85rem] leading-relaxed text-ink-faint">
                    <div>
                      <dt className="inline">Omräkning: </dt>
                      <dd className="inline">{ingredient.conversionNote}</dd>
                    </div>
                    <div>
                      <dt className="inline">Källa: </dt>
                      <dd className="inline">
                        {ingredient.fdcDescription ?? 'ingen källpost'}
                        {ingredient.fdcId !== null && sourceUrl(ingredient.fdcDataType, ingredient.fdcId) && (
                          <>
                            {' · '}
                            <a
                              href={sourceUrl(ingredient.fdcDataType, ingredient.fdcId)}
                              target="_blank"
                              rel="noreferrer"
                              className="underline decoration-from-font underline-offset-2 hover:text-accent"
                            >
                              {sourceLabel(ingredient.fdcDataType, ingredient.fdcId)}
                            </a>
                          </>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline">Per 100 g: </dt>
                      <dd className="inline numerals">
                        {formatAmount(ingredient.per100g.kcal)} kcal
                      </dd>
                    </div>
                  </dl>
                )}
              </li>
            </Fragment>
          )
        })}
      </ul>

      {/* Add a pantry ingredient. New-to-the-bank foods still go through the CLI. */}
      <div className="relative mt-4">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Lägg till en ingrediens…"
          aria-label="Lägg till en sparad ingrediens"
          className="w-full border border-rule bg-transparent px-3 py-2 font-sans text-[0.85rem] text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none"
        />
        {suggestions.length + productSuggestions.length > 0 && (
          <ul className="absolute z-10 mt-1 max-h-[22rem] w-full overflow-y-auto rounded-[14px] border border-rule bg-raised shadow-lg">
            {suggestions.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => {
                    onAdd(entry.id)
                    setQuery('')
                  }}
                  className="flex w-full items-baseline justify-between px-3 py-2 text-left font-sans text-[0.85rem] text-ink hover:bg-accent-soft"
                >
                  <span>{entry.name}</span>
                  <span className="numerals text-[0.85rem] text-ink-faint">
                    {formatAmount(entry.per100g.kcal)} kcal/100 g
                  </span>
                </button>
              </li>
            ))}
            {productSuggestions.length > 0 && (
              <li className="border-t border-rule px-3 pt-2 pb-1 font-sans text-[0.8rem] text-ink-faint">
                Från hyllorna — sparas när du väljer
              </li>
            )}
            {productSuggestions.map(({ shelf, product }) => (
              <li key={product.code}>
                <button
                  type="button"
                  onClick={() => {
                    onAddProduct?.(shelf.id, product.code)
                    setQuery('')
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left font-sans text-[0.85rem] text-ink hover:bg-accent-soft"
                >
                  <Thumb
                    image={product.image ? { src: imageSrc(product.image), packshot: true } : null}
                    alt={product.name ?? ''}
                    className="w-7 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{product.name}</span>
                    <span className="block truncate text-[0.8rem] text-ink-faint">
                      {[product.brand, product.size, shelf.name].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="numerals shrink-0 text-[0.85rem] text-ink-faint">
                    {formatAmount(product.per100g!.kcal)} kcal/100 g
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {amountRow && (
        <AmountDialog
          name={amountRow.ingredient.name}
          quantity={amountRow.text !== undefined ? Number(amountRow.text.replace(',', '.')) || 0 : shownQuantity(amountRow, scale)}
          unit={amountRow.unit}
          units={amountRow.units.length > 0 ? amountRow.units : [amountRow.unit]}
          onSave={(quantity, unit) => {
            if (unit !== amountRow.unit) onUnit(amountRow.key, unit)
            onEdit(amountRow.key, String(quantity).replace('.', ','))
            setAmountKey(null)
          }}
          onCancel={() => setAmountKey(null)}
        />
      )}
    </section>
  )
}

/**
 * Köttfärs: how much of it is nötfärs, from all nöt to all fläsk, in tens — what the shop
 * has (Citygross 70/30, a pack of each). The row's grams stay and its calories follow.
 */
function BlendSlider({ name, value, onChange }: { name: string; value: number; onChange: (percent: number) => void }) {
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-sans text-[0.85rem] text-ink-soft">
      <span>Nöt</span>
      <input
        type="range"
        min={0}
        max={100}
        step={10}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`Andel nötfärs i ${name}`}
        aria-valuetext={blendLabel(value)}
        className="h-4 min-w-0 flex-1"
      />
      <span>Fläsk</span>
      <span className="numerals w-full shrink-0 text-ink sm:w-[8.5rem]">{blendLabel(value)}</span>
    </span>
  )
}
