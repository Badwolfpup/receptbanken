import { isProduct, isSorted, shelfHas, sourceKey, sourceOf } from '../servingBase.ts'
import { amountParts, amountText, unitWord } from '../amounts.ts'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import type { CatalogShelf, Ingredient, PantryIngredient } from '../schema.ts'
import { sourceUrl, sourceLabel } from '../schema.ts'
import { formatKcal, formatAmount } from '../format.ts'
import { fold } from '../filtering.ts'
import { Thumb } from './ProductPicker.tsx'
import { AmountDialog } from './AmountDialog.tsx'
import { roundForUnit } from '../breakfast.ts'
import { blendLabel } from '../blend.ts'
import { goodsPicture, kindPicture } from '../pictures.ts'
import { parseNumber, say, typedNumber, word } from '../language.ts'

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
  image: string | null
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
  /** What that is called: "per portion", or "per styck" of what is baked. */
  per: string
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
  /** Nothing is called what was written: make it one of the user's own. */
  onCreate?: (name: string) => void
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

/** 1 when what was typed is in its own name, and not only in another word for it or its category's. */
const ownName = (entry: PantryIngredient, words: readonly string[]): number => Number(words.every((w) => fold(entry.name).includes(w)))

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
  per,
  onEdit,
  onUnit,
  onDelete,
  onAdd,
  shelves = [],
  onAddProduct,
  onCreate,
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
    const lines = [...totals.values()].map((l) => `${amountText(l.quantity, l.unit)} ${l.name}`)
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
    shelves.flatMap((s) => (shelfHas(s, entry) ? [s.name, ...s.products.filter((p) => isProduct(p.code, entry)).flatMap((p) => p.aliases ?? [])] : [])).join(' ')
  const queryWords = fold(query).split(/\s+/).filter(Boolean)
  const suggestions =
    queryWords.length === 0
      ? []
      : pantry
          .filter((entry) => {
            const text = fold([entry.name, ...entry.aliases, shelfNames(entry)].join(' '))
            return !entry.unlisted && queryWords.every((w) => text.includes(w))
          })
          .sort((a, b) => ownName(b, queryWords) - ownName(a, queryWords) || a.name.length - b.name.length)
          .slice(0, 12)

  /**
   * Shelf products for the same search, not saved yet: every word in the name, its other words
   * or the shelf's name ("frysta" finds the whole frozen shelf). Only shelves a product can be
   * saved from, and only what the user's store sells.
   */
  const productSuggestions = (() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    if (words.length === 0 || !onAddProduct) return []
    const saved = new Set(pantry.filter(isSorted).map(sourceKey))
    const seen = new Set<string>()
    const out: { shelf: CatalogShelf; product: CatalogShelf['products'][number] }[] = []
    for (const shelf of shelves) {
      if (!shelf.ingredient) continue
      for (const product of shelf.products) {
        const id = sourceKey(sourceOf(product.code))
        if (!product.name || !product.per100g || product.elsewhere || saved.has(id) || seen.has(id)) continue
        const text = fold(
          [product.name, shelf.name, ...(product.aliases ?? [])].join(' '),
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
        <h2 className="wonk font-display text-2xl font-semibold text-ink">{say('Ingredienser')}</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {headerAction}
          <button
            type="button"
            onClick={copyShoppingList}
            disabled={ticked.size === 0}
            className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent disabled:cursor-default disabled:text-ink-faint disabled:no-underline disabled:hover:text-ink-faint"
          >
            {copied ? say('Kopierat!') : say('Inköpslista')}
          </button>
          <button
            type="button"
            onClick={() => setByContribution((v) => !v)}
            className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
          >
            {byContribution ? say('Receptordning') : say('Störst först')}
          </button>
          <button
            type="button"
            onClick={() => setShowWorking((v) => !v)}
            aria-expanded={showWorking}
            className="font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
          >
            {showWorking ? say('Dölj uträkning') : say('Visa uträkning')}
          </button>
        </div>
      </div>

      <ul data-rows className="mt-1">
        {sorted.map((row, index) => {
          const { ingredient } = row
          const kcal = ingredient.computed.kcal * scale * rounding(row, scale)
          const share = (ingredient.computed.kcal / maxKcal) * 100
          /** Free text in an own recipe. */
          const uncounted = ingredient.fdcId === null && ingredient.grams === 0
          const section = ingredient.section
          const heading =
            !byContribution && section && section !== sorted[index - 1]?.ingredient.section ? section : null

          return (
            <Fragment key={row.key}>
              {heading && (
                <li className="flex items-baseline justify-between gap-3 border-b border-rule pt-6 pb-1.5 first:pt-3">
                  <h3 className="font-sans text-[0.8rem] font-semibold text-ochre">{word(heading)}</h3>
                  <span className="numerals font-sans text-[0.85rem] text-ink-faint">
                    {say('{0} kcal {1}', formatKcal(sectionKcal.get(heading) ?? 0), per)}
                  </span>
                </li>
              )}
              {heading && sectionCard?.(heading) && (
                <li className="border-b border-rule py-2">{sectionCard(heading)}</li>
              )}
              <li className="group/row border-b border-rule py-1.5">
                <div className="flex items-center gap-2 sm:gap-3">
                  <input
                    type="checkbox"
                    checked={ticked.has(row.key)}
                    onChange={() => toggle(row.key)}
                    aria-label={say('Handla {0}', ingredient.name)}
                    className="shrink-0 accent-accent"
                  />
                  {row.locked ? (
                    <span className="numerals flex w-[5.5rem] shrink-0 sm:w-28 items-baseline gap-1 font-sans text-[0.85rem] text-ink-soft">
                      <span className="w-10 shrink-0 text-right text-ink sm:w-12">{amountParts(shownQuantity(row, scale), row.unit)[0]}</span>
                      <span>{amountParts(shownQuantity(row, scale), row.unit)[1]}</span>
                    </span>
                  ) : (
                  <button
                    type="button"
                    onClick={() => setAmountKey(row.key)}
                    aria-label={say('Mängd {0}: {1}. Ändra', ingredient.name, row.text ? `${row.text} ${unitWord(row.unit)}` : amountText(shownQuantity(row, scale), row.unit))}
                    title={say('Ändra mängd eller enhet')}
                    className="numerals flex w-[5.5rem] shrink-0 sm:w-28 items-baseline gap-1 rounded-[8px] px-1 py-0.5 font-sans text-[0.85rem] text-ink-soft hover:bg-sunk hover:text-accent"
                  >
                    <span className="w-10 shrink-0 border-b border-dotted border-ink-faint text-right text-ink sm:w-12">
                      {row.text ?? amountParts(shownQuantity(row, scale), row.unit)[0]}
                    </span>
                    <span>{amountParts(row.text ? 1 : shownQuantity(row, scale), row.unit)[1]}</span>
                  </button>
                  )}

                  <span className="min-w-0 flex-1 font-sans text-[0.95rem] text-ink">
                    {choosable(row) ? (
                      <button
                        type="button"
                        onClick={() => onReplace(row.key)}
                        title={
                          row.side
                            ? say('Välj ris, pasta, nudlar, potatis eller bröd — och vilken sort (sparas med Spara ändringar)')
                            : say('Välj en annan produkt, samma mängd (sparas med Spara ändringar)')
                        }
                        className="group/card flex w-full items-center gap-2 rounded-[14px] border border-rule p-1 sm:gap-2.5 text-left hover:border-ink-faint"
                      >
                        <Thumb image={row.image} alt={ingredient.name} className="w-8 shrink-0" />
                        <span className="min-w-0 flex-1 leading-tight wrap-break-word hyphens-auto group-hover/card:text-accent sm:truncate sm:leading-normal">{ingredient.name}</span>
                        <span className="shrink-0 pr-1 font-sans text-[0.8rem] text-ink-faint group-hover/card:text-accent">
                          {say('Byt')}
                        </span>
                      </button>
                    ) : (
                      <span className="flex w-full items-center gap-2 rounded-[14px] border border-rule p-1 sm:gap-2.5">
                        <Thumb image={row.image} alt={ingredient.name} className="w-8 shrink-0" />
                        <span className="min-w-0 flex-1 leading-tight wrap-break-word hyphens-auto sm:truncate sm:leading-normal">{ingredient.name}</span>
                      </span>
                    )}
                    {ingredient.optional && (
                      <span className="ml-2 font-sans text-[0.8rem] text-ink-faint">
                        {say('valfritt')}
                      </span>
                    )}
                    {uncounted && (
                      <span className="ml-2 font-sans text-[0.8rem] text-ink-faint">{say('räknas inte')}</span>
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
                        {say('Var {0}: {1} → {2} kcal', row.replacedFrom.name, formatKcal(row.replacedFrom.kcal * scale), formatKcal(ingredient.computed.kcal * scale))}
                      </span>
                    )}
                  </span>

                  {row.weighable && onGrams ? (
                    <button
                      type="button"
                      onClick={() => onGrams(row.key)}
                      title={say('Vad väger {0}? Klicka för att ange vikten själv', amountText(1, row.unit))}
                      className="numerals hidden w-[4.5rem] shrink-0 rounded-[8px] border border-dotted border-ink-faint px-1 py-0.5 text-right font-sans text-[0.85rem] text-ink-soft hover:border-accent hover:text-accent sm:inline-block"
                    >
                      {formatAmount(Math.round(ingredient.grams * scale * rounding(row, scale) * 10) / 10)} g
                    </button>
                  ) : (
                    <span className="numerals hidden w-[4.5rem] shrink-0 px-1 text-right font-sans text-[0.85rem] text-ink-faint sm:inline">
                      {uncounted ? '–' : `${formatAmount(Math.round(ingredient.grams * scale * rounding(row, scale) * 10) / 10)} g`}
                    </span>
                  )}

                  <span className="numerals w-9 shrink-0 text-right font-sans text-[0.9rem] sm:w-12 font-semibold text-ink">
                    {uncounted ? '–' : formatKcal(kcal)}
                  </span>

                  <button
                    type="button"
                    disabled={row.locked}
                    onClick={() => onDelete(row.key)}
                    aria-label={say('Ta bort {0}', ingredient.name)}
                    title={say('Ta bort raden (sparas med Spara ändringar)')}
                    className="shrink-0 rounded px-1 font-sans text-[1rem] sm:px-1.5 leading-none text-ink-faint transition-colors hover:bg-accent/10 hover:text-accent disabled:invisible"
                  >
                    ×
                  </button>
                </div>

                {/* Share of the recipe's single biggest calorie source. */}
                <div className="mt-1.5 ml-[7.3rem] sm:ml-[8.75rem] h-[3px] bg-rule/60" aria-hidden="true">
                  <div className="h-full bg-accent/70" style={{ width: `${share}%` }} />
                </div>

                {showWorking && (
                  <dl className="mt-2 ml-[7.3rem] sm:ml-[8.75rem] font-sans text-[0.85rem] leading-relaxed text-ink-faint">
                    <div>
                      <dt className="inline">{say('Omräkning: ')}</dt>
                      <dd className="inline">{ingredient.conversionNote}</dd>
                    </div>
                    <div>
                      <dt className="inline">{say('Källa: ')}</dt>
                      <dd className="inline">
                        {ingredient.fdcDescription ?? say('ingen källpost')}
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
                      <dt className="inline">{say('Per 100 g: ')}</dt>
                      <dd className="inline numerals">
                        {say('{0} kcal', formatAmount(ingredient.per100g.kcal))}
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
          placeholder={say('Lägg till en ingrediens…')}
          aria-label={say('Lägg till en sparad ingrediens')}
          className="w-full border border-rule bg-transparent px-3 py-2 font-sans text-[0.85rem] text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none"
        />
        {onCreate && queryWords.length > 0 && suggestions.length + productSuggestions.length === 0 && (
          <div className="absolute z-10 mt-1 w-full rounded-[14px] border border-rule bg-raised p-3 font-sans text-[0.95rem] text-ink shadow-lg">
            {say('Inget heter så.')}
            <button
              type="button"
              onClick={() => {
                onCreate(query)
                setQuery('')
              }}
              className="ml-3 min-h-11 rounded-[12px] border border-ink-soft px-4 text-[1rem] hover:border-ink"
            >
              {say('Lägg till egen vara')}
            </button>
          </div>
        )}
        {suggestions.length + productSuggestions.length > 0 && (
          <ul data-rows className="absolute z-10 mt-1 max-h-[22rem] w-full overflow-y-auto rounded-[14px] border border-rule bg-raised shadow-lg">
            {suggestions.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => {
                    onAdd(entry.id)
                    setQuery('')
                  }}
                  className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left font-sans text-[0.95rem] text-ink hover:bg-accent-soft"
                >
                  <Thumb image={goodsPicture(entry)} alt="" className="w-9 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                  <span className="numerals shrink-0 text-[0.85rem] text-ink-faint">
                    {say('{0} kcal/100 g', formatAmount(entry.per100g.kcal))}
                  </span>
                </button>
              </li>
            ))}
            {productSuggestions.length > 0 && (
              <li className="border-t border-rule px-3 pt-2 pb-1 font-sans text-[0.8rem] text-ink-faint">
                {say('Fler varor. Den du väljer sparas bland dina.')}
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
                  className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left font-sans text-[0.95rem] text-ink hover:bg-accent-soft"
                >
                  <Thumb
                    image={kindPicture(product.kind ?? shelf.kind)}
                    alt={product.name ?? ''}
                    className="w-9 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{product.name}</span>
                    <span className="block truncate text-[0.8rem] text-ink-faint">
                      {shelf.name}
                    </span>
                  </span>
                  <span className="numerals shrink-0 text-[0.85rem] text-ink-faint">
                    {say('{0} kcal/100 g', formatAmount(product.per100g!.kcal))}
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
          quantity={amountRow.text !== undefined ? parseNumber(amountRow.text) || 0 : shownQuantity(amountRow, scale)}
          unit={amountRow.unit}
          units={amountRow.units.length > 0 ? amountRow.units : [amountRow.unit]}
          onSave={(quantity, unit) => {
            if (unit !== amountRow.unit) onUnit(amountRow.key, unit)
            onEdit(amountRow.key, typedNumber(quantity))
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
      <span>{say('Nöt')}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={10}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={say('Andel nötfärs i {0}', name)}
        aria-valuetext={blendLabel(value)}
        className="h-4 min-w-0 flex-1"
      />
      <span>{say('Fläsk')}</span>
      <span className="numerals w-full shrink-0 text-ink sm:w-[8.5rem]">{blendLabel(value)}</span>
    </span>
  )
}
