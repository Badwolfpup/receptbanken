import { CopyText } from './ConnectAi.tsx'
import { EmptyBox } from './EmptyBox.tsx'
import { isSorted, sourceKey } from '../servingBase.ts'
import { amountParts, amountText } from '../amounts.ts'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { goodsPicture } from '../pictures.ts'
import { loadFrukost, loadShelves, promoteProduct, saveFrukost, saveRecipe, type FrukostSlot } from '../api.ts'
import { ProductPicker, Thumb, type PickerOption } from './ProductPicker.tsx'
import type {
  BreakfastConfig,
  BreakfastItem,
  CatalogShelf,
  EggBreakfast,
  PantryIngredient,
  Porridge,
  Recipe,
  ShelfLink,
} from '../schema.ts'
import { scaleToGrams } from '../schema.ts'
import {
  entryFor,
  goesLast,
  lastToBottom,
  parseShelfId,
  replacementOptions,
  savedOption,
  onShelf,
  shelfOptions,
  shelvesFor,
  withProduct,
  type ShelfOption,
} from '../pickerOptions.ts'
import { askPieceGrams } from '../ask.ts'
import { formatAmount, formatKcal, formatQuantity } from '../format.ts'
import { recipeHref } from '../routing.ts'
import {
  SLIDER,
  priceItem,
  roundForUnit,
  rowKcal,
  scaleRows,
  totalKcal,
  type PricedRow,
} from '../breakfast.ts'
import { inSentence, parseNumber, say } from '../language.ts'
import { Working } from './Working.tsx'

type Props = {
  /** Recipes tagged "frukost" — the scalable ones, like havregrynsgröt. */
  recipes: readonly Recipe[]
  pantry: readonly PantryIngredient[]
  /** A shelf product was saved as an ingredient; the app's list should include it. */
  onIngredientSaved: (entry: PantryIngredient) => void
  /** A frukost recipe was saved with a replaced product. */
  onRecipeSaved: (recipe: Recipe) => void
}

type Tab = 'recept' | 'smorgas' | 'oats' | 'chia' | 'fil' | 'agg' | 'smoothie'

const TABS: { id: Tab; label: string }[] = [
  { id: 'recept', label: say('Gröt') },
  { id: 'smorgas', label: say('Smörgås') },
  { id: 'oats', label: say('Overnight oats') },
  { id: 'chia', label: say('Chiapudding') },
  { id: 'fil', label: say('Fil & yoghurt') },
  { id: 'agg', label: say('Ägg') },
  { id: 'smoothie', label: say('Smoothie') },
]

type Shelves = readonly CatalogShelf[]

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

function KcalFigure({ kcal, caption }: { kcal: number; caption: string }) {
  return (
    <div className="flex items-end gap-3">
      <span className="numerals font-sans text-[clamp(3rem,10vw,4.5rem)] leading-[0.8] font-semibold text-accent">
        {formatKcal(kcal)}
      </span>
      <span className="pb-1 font-sans text-[0.8rem] leading-tight text-ink-soft">
        {say('kcal')}
        <br />
        {caption}
      </span>
    </div>
  )
}

function KcalSlider({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <label className="block">
      <span className="font-sans text-[0.8rem] text-ink-faint">
        {say('Dra för storlek')}
      </span>
      <input
        type="range"
        min={SLIDER.min}
        max={SLIDER.max}
        step={SLIDER.step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="mt-2 block w-full cursor-pointer accent-[var(--accent)]"
      />
      <span className="numerals mt-1 flex justify-between font-sans text-[0.8rem] text-ink-faint">
        <span>{SLIDER.min}</span>
        <span>{SLIDER.max}</span>
      </span>
    </label>
  )
}

/**
 * What a list row can do beyond showing itself. A row with `onOpen` is drawn
 * as a card — picture, amount, name, kcal, "Byt" — and opens the picker; a
 * row with only `onRemove` stays a plain line with a ×. Rows with nothing
 * here (vatten, salt) look as they always did.
 */
type RowAction = {
  image?: PickerOption['image']
  onOpen?: () => void
  onRemove?: () => void
  /** Quieter second line on a card, e.g. "två tunna skivor per macka". */
  note?: string
  /** The amount is set elsewhere (the number of eggs is the − / +) and cannot be typed. */
  fixed?: boolean
}

/**
 * An amount typed into a list row. Kept as text while typing and committed on
 * Enter or on leaving the field, so "1," on the way to "1,5" is not recalculated.
 */
function AmountInput({
  quantity,
  unit,
  name,
  edited,
  onCommit,
}: {
  quantity: number
  unit: string
  name: string
  edited: boolean
  onCommit: (quantity: number) => void
}) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    if (text === null) return
    const value = parseNumber(text)
    if (Number.isFinite(value) && value > 0 && value !== quantity) onCommit(value)
    setText(null)
  }
  return (
    <span className="numerals flex w-24 shrink-0 items-baseline gap-1 font-sans text-[0.85rem] text-ink-soft">
      <input
        type="text"
        inputMode="decimal"
        value={text ?? formatQuantity(quantity)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setText(null)
        }}
        aria-label={say('Mängd {0}', name)}
        title={edited ? say('Ändrad — sparas med Spara') : undefined}
        className={`w-12 border-b border-dotted bg-transparent text-right focus:border-accent focus:outline-none ${
          edited ? 'border-accent text-accent' : 'border-ink-faint text-ink'
        }`}
      />
      <span>{amountParts(quantity, unit)[1]}</span>
    </span>
  )
}

const isRow = (r: PricedRow | null): r is PricedRow => r !== null

/** A row priced at another amount; every unit converts linearly, so grams follow. */
const withQuantity = (row: PricedRow, quantity: number): PricedRow => ({
  ...row,
  quantity,
  grams: row.quantity > 0 ? (row.grams * quantity) / row.quantity : 0,
})

/**
 * Amounts changed in the list, on screen until "Spara" — as on the recipe page.
 * Each is stored for the unscaled row (what was typed ÷ the scale on screen),
 * so the row shows what was typed and still moves with the slider afterwards.
 */
function useAmounts() {
  const [edits, setEdits] = useState<ReadonlyMap<string, number>>(() => new Map())
  return {
    edits,
    dirty: edits.size > 0,
    apply: (rows: readonly PricedRow[]): PricedRow[] =>
      rows.map((r) => {
        const q = edits.get(r.key)
        return q === undefined ? r : withQuantity(r, q)
      }),
    set: (key: string, quantity: number) => setEdits((prev) => new Map(prev).set(key, quantity)),
    reset: () => setEdits(new Map()),
  }
}

/**
 * The slider's scale over a list. Starts at 1 so the saved amounts show as
 * written; the slider sets the total and every row follows. Adding a topping
 * or typing an amount keeps the scale, so the other rows stay put and the
 * total — and the slider — moves instead.
 */
function useScale(base: readonly PricedRow[]) {
  const [factor, setFactor] = useState(1)
  const rows = scaleRows(base, factor)
  const kcal = totalKcal(rows)
  const baseKcal = totalKcal(base)
  return {
    factor,
    rows,
    kcal,
    setKcal: (target: number) => {
      if (baseKcal > 0) setFactor(target / baseKcal)
    },
  }
}

/** Write the slot's new amount to a cloned config item, snapped to a measurable step. */
const setItemAmount = (item: BreakfastItem | undefined, quantity: number): void => {
  if (item) item.quantity = roundForUnit(quantity, item.unit)
}

/** Saves frukost.json with the builder's changes applied to a clone of it. */
type SaveConfig = (update: (config: BreakfastConfig) => void) => Promise<void>

/** "Spara" / "Återställ" under a list whose amounts have been changed. */
function SaveBar({ dirty, onSave, onReset }: { dirty: boolean; onSave: () => Promise<void>; onReset: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!dirty) return null
  const save = () => {
    setBusy(true)
    setError(null)
    onSave()
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false))
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={save}
        disabled={busy}
        className="border border-accent bg-accent font-semibold px-3 py-1.5 font-sans text-[0.85rem] text-paper transition-colors hover:opacity-90 disabled:opacity-50"
      >
        {say('Spara')}
      </button>
      <button
        type="button"
        onClick={onReset}
        disabled={busy}
        className="border border-rule px-3 py-1.5 font-sans text-[0.85rem] text-ink-soft transition-colors hover:border-ink hover:text-ink disabled:opacity-50"
      >
        {say('Återställ')}
      </button>
      <span className="font-sans text-[0.85rem] text-ink-faint">{say('Ändrade mängder syns bara här tills du sparar.')}</span>
      {error && <span className="font-sans text-[0.85rem] text-over">{error}</span>}
    </div>
  )
}

function RemoveButton({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={say('Ta bort {0}', name)}
      className="shrink-0 rounded px-1.5 font-sans text-[1rem] leading-none text-ink-faint transition-colors hover:bg-accent/10 hover:text-accent"
    >
      ×
    </button>
  )
}

function RowList({
  rows,
  actions = {},
  onAmount,
  edited,
}: {
  rows: readonly PricedRow[]
  actions?: Readonly<Record<string, RowAction>>
  /** A typed amount, in the row's unit as shown. Without it the amounts are plain text. */
  onAmount?: (key: string, quantity: number) => void
  /** Keys whose amount has been changed and not saved. */
  edited?: ReadonlyMap<string, unknown>
}) {
  return (
    <ul className="mt-5 border-t border-rule">
      {rows.map((row) => {
        const action = actions[row.key]
        // The amount sits beside the card, as on the recipe page: a field cannot live inside a button.
        const amount =
          onAmount && !action?.fixed ? (
            <AmountInput
              quantity={row.quantity}
              unit={row.unit}
              name={row.name}
              edited={edited?.has(row.key) ?? false}
              onCommit={(q) => onAmount(row.key, q)}
            />
          ) : (
            <span className="numerals w-24 shrink-0 pl-1 font-sans text-[0.85rem] text-ink-soft">
              {row.quantity > 0 ? amountText(row.quantity, row.unit) : ''}
            </span>
          )
        // Every row is the same card; only a row that can be changed is a button with "Byt".
        const inner = (
          <>
            <Thumb
              image={action?.image ?? row.image ?? null}
              alt={row.name}
              className="w-8 shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate font-sans text-[0.95rem] text-ink ${action?.onOpen ? 'group-hover:text-accent' : ''}`}
              >
                {row.name}
              </span>
              {action?.note && <span className="block truncate font-sans text-[0.8rem] text-ink-faint">{action.note}</span>}
            </span>
            <span className="numerals shrink-0 font-sans text-[0.8rem] text-ink-faint">{say('{0} kcal', formatKcal(rowKcal(row)))}</span>
          </>
        )
        return (
          <li key={row.key} className="border-b border-rule py-1.5">
            <div className="flex items-center gap-2">
              {amount}
              {action?.onOpen ? (
                <button
                  type="button"
                  onClick={action.onOpen}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-[14px] border border-rule p-1 text-left hover:border-ink-faint"
                >
                  {inner}
                  <span className="shrink-0 pr-1 font-sans text-[0.8rem] text-ink-faint group-hover:text-accent">
                    {say('Byt')}
                  </span>
                </button>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] border border-rule p-1 pr-2">{inner}</div>
              )}
              {action?.onRemove && <RemoveButton name={row.name} onRemove={action.onRemove} />}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The picker's choose step for anything that can come from a shelf: a saved
 * choice passes straight through; a shelf product is saved first (asking for
 * a piece weight when the pack does not give one), and the saved ingredient is
 * what gets chosen. The picker shows the wait and any failure.
 */
function chooser(
  options: readonly ShelfOption[],
  save: (ref: { shelf: string; code: string; pieceGrams?: number }) => Promise<PantryIngredient>,
  onChoose: (entry: PantryIngredient | string) => void | Promise<void>,
) {
  return async (id: string): Promise<void> => {
    const ref = parseShelfId(id)
    if (!ref) return onChoose(id)
    const option = options.find((o) => o.id === id)
    const pieceGrams = option?.askPieceGrams ? await askPieceGrams(option.name) : undefined
    if (pieceGrams === null) return
    return onChoose(await save({ ...ref, pieceGrams }))
  }
}

// ---------------------------------------------------------------------------
// Scalable recipes (havregrynsgröt)
// ---------------------------------------------------------------------------

function ScalableRecipe({
  recipe,
  pantry,
  shelves,
  onIngredientSaved,
  onRecipeSaved,
}: {
  recipe: Recipe
  pantry: readonly PantryIngredient[]
  shelves: Shelves
  onIngredientSaved: Props['onIngredientSaved']
  onRecipeSaved: Props['onRecipeSaved']
}) {
  /**
   * The recipe's own rows, per portion. Grams come from the file, so this is
   * exactly the recipe's arithmetic, only multiplied — the same linear scaling
   * "Laga för" uses on the recipe page.
   */
  const base: PricedRow[] = useMemo(
    () =>
      recipe.ingredients.map((ing, i) => {
        const entry = entryFor(ing, pantry)
        return {
          key: String(i),
          name: ing.name,
          quantity: ing.quantity / recipe.servings,
          unit: ing.unit,
          grams: ing.grams / recipe.servings,
          kcalPer100g: ing.per100g.kcal,
          image: goodsPicture(entry),
        }
      }),
    [recipe, pantry],
  )
  const amounts = useAmounts()
  const edited = amounts.apply(base)
  const scale = useScale(edited)
  const rows = scale.rows
  const [open, setOpen] = useState<number | null>(null)
  const close = useCallback(() => setOpen(null), [])

  /** Changed amounts go into the recipe file itself, per portion × servings, as "Spara ändringar" does on the recipe page. */
  const saveAmounts = async () => {
    const saved = await saveRecipe({
      ...recipe,
      ingredients: recipe.ingredients.map((ing, i) => {
        const perPortion = amounts.edits.get(String(i))
        if (perPortion === undefined) return ing
        const quantity = Math.round(perPortion * recipe.servings * 1000) / 1000
        const grams = Math.round(((ing.grams * quantity) / ing.quantity) * 100) / 100
        return {
          ...ing,
          quantity,
          grams,
          computed: scaleToGrams(ing.per100g, grams),
          conversionNote: say('{0} = {1} g (ändrat i Frukost från {2}); {3}', amountText(quantity, ing.unit), formatAmount(grams), amountText(ing.quantity, ing.unit), ing.conversionNote),
        }
      }),
      meta: { ...recipe.meta, verified: false, source: 'user-edited' },
    })
    onRecipeSaved(saved)
    amounts.reset()
  }

  // Rows a shelf can stand in for become cards; the rest stay plain lines.
  const actions: Record<string, RowAction> = {}
  recipe.ingredients.forEach((ing, i) => {
    if (shelvesFor(ing, pantry, shelves).length === 0) return
    const entry = entryFor(ing, pantry)
    actions[String(i)] = { image: goodsPicture(entry), onOpen: () => setOpen(i) }
  })

  /**
   * Replace the product on one row and save the recipe at once — the Frukost
   * tab has no "Spara ändringar", and a choice made over breakfast should still
   * be there tomorrow. Same amount, same unit; the slider rescales the rest.
   */
  const replace = async (index: number, entry: PantryIngredient) => {
    const row = recipe.ingredients[index]!
    if (entryFor(row, pantry)?.id === entry.id) return close()
    const replaced = withProduct(row, entry)
    if (!replaced) throw new Error(say('{0} går inte att räkna i {1}', entry.name, row.unit))
    const saved = await saveRecipe({
      ...recipe,
      ingredients: recipe.ingredients.map((ing, i) => (i === index ? replaced : ing)),
      meta: { ...recipe.meta, verified: false, source: 'user-edited' },
    })
    onRecipeSaved(saved)
    close()
  }

  const picker = (() => {
    if (open === null) return null
    const row = rows[open]!
    const { options, selected } = replacementOptions(recipe.ingredients[open]!, row.quantity, row.unit, pantry, shelves)
    const save = async (ref: { shelf: string; code: string; pieceGrams?: number }) => {
      const { ingredient } = await promoteProduct(ref)
      onIngredientSaved(ingredient)
      return ingredient
    }
    const onChoose = (picked: PantryIngredient | string) => {
      const entry = typeof picked === 'string' ? pantry.find((p) => p.id === picked) : picked
      return entry ? replace(open, entry) : undefined
    }
    return (
      <ProductPicker
        title={say('Byt {0}', inSentence(row.name))}
        options={options}
        selected={selected}
        onSelect={chooser(options, save, onChoose)}
        onClose={close}
      />
    )
  })()

  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div>
        <h2 className="wonk font-display text-3xl font-medium text-ink">{recipe.title}</h2>
        <p className="mt-3 font-sans text-[0.9rem] leading-relaxed text-ink-soft">{recipe.description}</p>
        <div className="mt-6">
          <KcalFigure kcal={totalKcal(rows)} caption={say('i skålen')} />
        </div>
        <div className="mt-6">
          <KcalSlider value={scale.kcal} onChange={scale.setKcal} label={say('Kalorier för {0}', recipe.title)} />
        </div>
        <a
          href={recipeHref(recipe.id)}
          className="mt-4 inline-block font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
        >
          {say('Hela receptet')}
        </a>
      </div>
      <div>
        <RowList
          rows={lastToBottom(rows, (r) => {
            const ing = recipe.ingredients[Number(r.key)]!
            return goesLast(entryFor(ing, pantry), ing.name)
          })}
          actions={actions}
          onAmount={(key, q) => amounts.set(key, q / scale.factor)}
          edited={amounts.edits}
        />
        <SaveBar dirty={amounts.dirty} onSave={saveAmounts} onReset={amounts.reset} />
        <ol className="mt-6 space-y-3">
          {recipe.steps.map((step, i) => (
            <li key={i} className="flex gap-3 font-sans text-[0.88rem] leading-relaxed text-ink">
              <span className="numerals shrink-0 font-semibold text-accent">{i + 1}</span>
              {typeof step === 'string' ? step : step.text}
            </li>
          ))}
        </ol>
      </div>
      {picker}
    </article>
  )
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

/** Saves a shelf product into a slot; resolves to the saved ingredient. */
type Promote = (
  slot: FrukostSlot,
  ref: { shelf: string; code: string; pieceGrams?: number },
) => Promise<PantryIngredient>

/** Price a config item, or null if its saved ingredient is missing or its unit will not resolve. */
function usePricer(pantry: readonly PantryIngredient[]) {
  const byId = useMemo(() => new Map(pantry.map((p) => [p.id, p])), [pantry])
  const price = (key: string, item: BreakfastItem | undefined): PricedRow | null => {
    const entry = item && byId.get(item.pantryId)
    if (!item || !entry) return null
    try {
      return { ...priceItem(key, entry, item.quantity, item.unit), image: goodsPicture(entry) }
    } catch {
      return null
    }
  }

  const image = (pantryId: string) => {
    const entry = byId.get(pantryId)
    return goodsPicture(entry)
  }

  /**
   * The cards for one slot: the choices already in frukost.json first, then
   * every product on the slot's shelves that is not one of them.
   */
  const options = (
    items: readonly BreakfastItem[],
    links: readonly ShelfLink[],
    shelves: Shelves,
    per?: string,
  ): ShelfOption[] => {
    const linked = links.flatMap((l) => shelves.filter((s) => s.id === l.shelf))
    const section = linked.length ? say('Dina val') : undefined
    const saved: ShelfOption[] = items.map((item) => {
      const entry = byId.get(item.pantryId)
      if (!entry) {
        return { id: item.pantryId, name: item.pantryId, image: null, kcal: null, per: '', section, disabled: say('saknas bland ingredienserna') }
      }
      return savedOption(entry, item.quantity, item.unit, { per, section })
    })
    const skip = new Set(
      items.flatMap((i) => {
        const e = byId.get(i.pantryId)
        return e && isSorted(e) ? [sourceKey(e)] : []
      }),
    )
    const chosen = new Set(items.map((i) => i.pantryId))
    const fromShelves = links.flatMap((l) => {
      const shelf = shelves.find((s) => s.id === l.shelf)
      return shelf ? [...onShelf(shelf, l.quantity, l.unit, pantry.filter((p) => !chosen.has(p.id)), { per }), ...shelfOptions(shelf, l.quantity, l.unit, skip, { per })] : []
    })
    return [...saved, ...fromShelves]
  }

  return { price, image, options }
}

/** A builder slot's picker: shelf products are saved into the slot before being chosen. */
function SlotPicker({
  slot,
  promote,
  onChoose,
  ...picker
}: Omit<Parameters<typeof ProductPicker>[0], 'onSelect' | 'options'> & {
  options: ShelfOption[]
  slot: FrukostSlot
  promote: Promote
  onChoose: (id: string) => void
}) {
  const select = chooser(
    picker.options,
    (ref) => promote(slot, ref),
    (picked) => onChoose(typeof picked === 'string' ? picked : picked.id),
  )
  return <ProductPicker {...picker} onSelect={select} />
}

type BuilderProps<K extends keyof BreakfastConfig> = {
  config: BreakfastConfig[K]
  pantry: readonly PantryIngredient[]
  shelves: Shelves
  promote: Promote
  save: SaveConfig
}

const toggleIn = (set: ReadonlySet<string>, id: string): ReadonlySet<string> => {
  const next = new Set(set)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 font-sans text-[0.8rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
    >
      {label}
    </button>
  )
}

type SandwichSlot = 'bread' | 'toppings'

/**
 * A sandwich: one bread, the spread, and any number of toppings — cheese and
 * cucumber, kaviar and egg. No topping means just butter.
 */
function SandwichBuilder({ config, pantry, shelves, promote, save }: BuilderProps<'smorgas'>) {
  const { price, image, options } = usePricer(pantry)
  const [bread, setBread] = useState(config.breads[0]!.pantryId)
  const [toppings, setToppings] = useState<ReadonlySet<string>>(
    () => new Set(config.toppings[0] ? [config.toppings[0].pantryId] : []),
  )
  const [count, setCount] = useState(2)
  const [open, setOpen] = useState<SandwichSlot | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const toggle = (id: string) => setToppings((prev) => toggleIn(prev, id))

  const breadItem = config.breads.find((b) => b.pantryId === bread)
  const amounts = useAmounts()
  const one = amounts.apply(
    [
      price('bread', breadItem),
      price('spread', config.spread),
      ...config.toppings.map((t) => (toppings.has(t.pantryId) ? price(`top-${t.pantryId}`, t) : null)),
    ].filter((r): r is PricedRow => r !== null),
  )
  const rows = scaleRows(one, count)
  // Amounts are kept per macka: what is typed for the whole plate ÷ the number of mackor.
  const saveAmounts = () =>
    save((c) => {
      for (const [key, q] of amounts.edits) {
        if (key === 'bread') setItemAmount(c.smorgas.breads.find((b) => b.pantryId === bread), q)
        else if (key === 'spread') setItemAmount(c.smorgas.spread, q)
        else setItemAmount(c.smorgas.toppings.find((t) => `top-${t.pantryId}` === key), q)
      }
    }).then(amounts.reset)
  const breadOptions = options(config.breads, config.shelves.breads, shelves)
  const toppingOptions = options(config.toppings, config.shelves.toppings, shelves, say('per macka'))

  const actions: Record<string, RowAction> = { bread: { image: image(bread), onOpen: () => setOpen('bread') } }
  for (const id of toppings) actions[`top-${id}`] = { onRemove: () => toggle(id) }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <span className={fieldLabel}>{say('Antal')}</span>
          <div className="flex items-center overflow-hidden rounded-full border border-rule">
            <button
              type="button"
              onClick={() => setCount((n) => Math.max(1, n - 1))}
              aria-label={say('Färre mackor')}
              className="px-3 py-1 font-sans text-lg text-ink-soft hover:bg-accent hover:text-paper"
            >
              −
            </button>
            <span className="numerals w-10 text-center font-sans text-[0.95rem] font-semibold text-ink">{count}</span>
            <button
              type="button"
              onClick={() => setCount((n) => Math.min(6, n + 1))}
              aria-label={say('Fler mackor')}
              className="px-3 py-1 font-sans text-lg text-ink-soft hover:bg-accent hover:text-paper"
            >
              +
            </button>
          </div>
          <span className={fieldLabel}>{count === 1 ? say('macka') : say('mackor')}</span>
        </div>
        <KcalFigure kcal={totalKcal(rows)} caption={say('för {0} {1}', count, count === 1 ? say('macka') : say('mackor'))} />
        <p className="numerals font-sans text-[0.8rem] text-ink-faint">{say('{0} kcal per macka', formatKcal(totalKcal(one)))}</p>
      </div>
      <div>
        <RowList rows={rows} actions={actions} onAmount={(key, q) => amounts.set(key, q / count)} edited={amounts.edits} />
        <SaveBar dirty={amounts.dirty} onSave={saveAmounts} onReset={amounts.reset} />
        <AddButton label={toppings.size ? say('Ändra pålägg') : say('Lägg till pålägg')} onClick={() => setOpen('toppings')} />
        <p className="mt-3 font-sans text-[0.85rem] text-ink-faint">
          {config.spread.note ? say('Smör: {0} per macka.', config.spread.note) : ''}
        </p>
      </div>

      {open === 'bread' && (
        <SlotPicker
          slot="smorgas.breads"
          promote={promote}
          title={say('Välj bröd')}
          options={breadOptions}
          selected={bread}
          onChoose={(id) => {
            setBread(id)
            close()
          }}
          onClose={close}
        />
      )}
      {open === 'toppings' && (
        <SlotPicker
          slot="smorgas.toppings"
          promote={promote}
          title={say('Välj pålägg')}
          options={toppingOptions}
          selected={toppings}
          multi
          onChoose={toggle}
          onClose={close}
        />
      )}
    </div>
  )
}

type JarSlot = 'liquid' | 'mixins' | 'toppings'

type Jar = 'overnightOats' | 'chiapudding' | 'filYoghurt' | 'smoothie'

/** The words a jar uses for its two parts — a smoothie has a blender, not an evening. */
type JarLabels = {
  inside: string
  top: string
  addMix: string
  changeMix: string
  mixTitle: string
  topTitle: string
  caption: string
}

const JAR_LABELS: JarLabels = {
  inside: say('Kvällen innan'),
  top: say('På morgonen'),
  addMix: say('Lägg till smak att röra i'),
  changeMix: say('Ändra smak'),
  mixTitle: say('Smak att röra i kvällen innan'),
  topTitle: say('Topping på morgonen'),
  caption: say('i burken'),
}

/**
 * A jar made the evening before: overnight oats or chiapudding. The base
 * (havregryn, chiafrön) and the liquid swell overnight with what is stirred in;
 * the toppings go on in the morning. A preset sets all three at once, and
 * everything can be changed afterwards. The slider scales the whole jar.
 */
function JarBuilder({
  jar,
  config,
  pantry,
  shelves,
  promote,
  save,
  intro,
  labels = JAR_LABELS,
}: BuilderProps<'overnightOats'> & { jar: Jar; intro: string; labels?: JarLabels }) {
  const { price, image, options } = usePricer(pantry)
  const [liquid, setLiquid] = useState(config.liquids[0]!.pantryId)
  const [mixins, setMixins] = useState<ReadonlySet<string>>(() => new Set())
  const [toppings, setToppings] = useState<ReadonlySet<string>>(() => new Set())
  const [preset, setPreset] = useState<string | null>(null)
  const [open, setOpen] = useState<JarSlot | null>(null)
  const close = useCallback(() => setOpen(null), [])

  const amounts = useAmounts()
  const base = amounts.apply(
    [
      ...config.base.map((b, i) => price(`base-${i}`, b)),
      price('liquid', config.liquids.find((l) => l.pantryId === liquid)),
      ...config.mixins.map((m) => (mixins.has(m.pantryId) ? price(`mix-${m.pantryId}`, m) : null)),
      ...config.toppings.map((t) => (toppings.has(t.pantryId) ? price(`top-${t.pantryId}`, t) : null)),
    ].filter((r): r is PricedRow => r !== null),
  )

  const scale = useScale(base)
  const rows = scale.rows
  const onAmount = (key: string, q: number) => amounts.set(key, q / scale.factor)
  const saveAmounts = () =>
    save((c) => {
      const j = c[jar]
      for (const [key, q] of amounts.edits) {
        if (key.startsWith('base-')) setItemAmount(j.base[Number(key.slice(5))], q)
        else if (key === 'liquid') setItemAmount(j.liquids.find((l) => l.pantryId === liquid), q)
        else if (key.startsWith('mix-')) setItemAmount(j.mixins.find((m) => m.pantryId === key.slice(4)), q)
        else if (key.startsWith('top-')) setItemAmount(j.toppings.find((t) => t.pantryId === key.slice(4)), q)
      }
    }).then(amounts.reset)
  // Spices last within each part, as everywhere else.
  const idOf = (key: string): string | undefined =>
    key === 'liquid'
      ? liquid
      : key.startsWith('mix-') || key.startsWith('top-')
        ? key.slice(4)
        : config.base[Number(key.slice(5))]?.pantryId
  const last = (r: PricedRow) => goesLast(pantry.find((p) => p.id === idOf(r.key)), r.name)
  const evening = lastToBottom(rows.filter((r) => !r.key.startsWith('top-')), last)
  const morning = rows.filter((r) => r.key.startsWith('top-'))

  const actions: Record<string, RowAction> = { liquid: { image: image(liquid), onOpen: () => setOpen('liquid') } }
  for (const id of mixins) actions[`mix-${id}`] = { onRemove: () => setMixins((p) => toggleIn(p, id)) }
  for (const id of toppings) actions[`top-${id}`] = { onRemove: () => setToppings((p) => toggleIn(p, id)) }

  const applyPreset = (name: string) => {
    const p = config.presets.find((x) => x.name === name)
    if (!p) return
    if (p.liquid) setLiquid(p.liquid)
    setMixins(new Set(p.mixins))
    setToppings(new Set(p.toppings))
    setPreset(name)
    // A preset is its own amounts: what was typed before it no longer applies.
    amounts.reset()
  }

  const heading = 'mt-6 font-sans text-[0.8rem] text-ink-faint'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-6">
        <p className="font-sans text-[0.88rem] leading-relaxed text-ink-soft">{intro}</p>
        {config.presets.length > 0 && (
          <div>
            <span className={fieldLabel}>{say('Färdiga kombinationer')}</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {config.presets.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => applyPreset(p.name)}
                  aria-pressed={preset === p.name}
                  className={`border px-3 py-1 font-sans text-[0.82rem] transition-colors ${
                    preset === p.name ? 'border-accent bg-accent text-paper' : 'border-rule text-ink hover:border-ink-faint'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <p className="mt-1.5 font-sans text-[0.8rem] text-ink-faint">{say('Ändra fritt efteråt — lägg till, byt eller ta bort.')}</p>
          </div>
        )}
        <KcalFigure kcal={totalKcal(rows)} caption={labels.caption} />
        <KcalSlider value={scale.kcal} onChange={scale.setKcal} label={say('Kalorier {0}', labels.caption)} />
      </div>
      <div>
        <h3 className={heading.replace('mt-6 ', '')}>{labels.inside}</h3>
        <RowList rows={evening} actions={actions} onAmount={onAmount} edited={amounts.edits} />
        {config.mixins.length > 0 && (
          <AddButton label={mixins.size ? labels.changeMix : labels.addMix} onClick={() => setOpen('mixins')} />
        )}

        {config.toppings.length > 0 && (
          <>
            <h3 className={heading}>{labels.top}</h3>
            {morning.length > 0 ? (
              <RowList rows={morning} actions={actions} onAmount={onAmount} edited={amounts.edits} />
            ) : (
              <p className="mt-2 font-sans text-[0.85rem] text-ink-faint">{say('Ingen topping vald.')}</p>
            )}
            <AddButton label={toppings.size ? say('Ändra topping') : say('Lägg till topping')} onClick={() => setOpen('toppings')} />
          </>
        )}
        <SaveBar dirty={amounts.dirty} onSave={saveAmounts} onReset={amounts.reset} />
      </div>

      {open === 'liquid' && (
        <SlotPicker
          slot={`${jar}.liquids`}
          promote={promote}
          title={say('Välj vätska')}
          options={options(config.liquids, config.shelves.liquids, shelves)}
          selected={liquid}
          onChoose={(id) => {
            setLiquid(id)
            close()
          }}
          onClose={close}
        />
      )}
      {open === 'mixins' && (
        <SlotPicker
          slot={`${jar}.mixins`}
          promote={promote}
          title={labels.mixTitle}
          options={options(config.mixins, config.shelves.mixins, shelves)}
          selected={mixins}
          multi
          onChoose={(id) => setMixins((p) => toggleIn(p, id))}
          onClose={close}
        />
      )}
      {open === 'toppings' && (
        <SlotPicker
          slot={`${jar}.toppings`}
          promote={promote}
          title={labels.topTitle}
          options={options(config.toppings, config.shelves.toppings, shelves)}
          selected={toppings}
          multi
          onChoose={(id) => setToppings((p) => toggleIn(p, id))}
          onClose={close}
        />
      )}
    </div>
  )
}

/** A multi-choice picker over a fixed list (no shelves): toggles ids, "Klar" closes. */
function ListPicker({
  title,
  options,
  selected,
  onToggle,
  onClose,
}: {
  title: string
  options: PickerOption[]
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onClose: () => void
}) {
  return <ProductPicker title={title} options={options} selected={selected} multi onSelect={onToggle} onClose={onClose} />
}

/**
 * Gröt: pick the grain, and the water and salt follow it — each grain carries
 * the water its package asks for (havregryn 2,5 dl per dl, sportgryn 2 dl).
 * Toppings and presets as for a jar; the slider scales the whole bowl.
 */
function PorridgeBuilder({
  config,
  pantry,
  shelves,
  save,
}: {
  config: Porridge
  pantry: readonly PantryIngredient[]
  shelves: Shelves
  save: SaveConfig
}) {
  const { price, image, options } = usePricer(pantry)
  const first = config.presets[0]
  const [grainId, setGrainId] = useState(config.grains[0]!.pantryId)
  const [toppings, setToppings] = useState<ReadonlySet<string>>(() => new Set(first?.toppings ?? []))
  const [preset, setPreset] = useState<string | null>(first?.name ?? null)
  const [open, setOpen] = useState<'grain' | 'toppings' | null>(null)
  const close = useCallback(() => setOpen(null), [])

  const grain = config.grains.find((g) => g.pantryId === grainId) ?? config.grains[0]!
  const amounts = useAmounts()
  // Water and salt are kept per dl gryn, so a changed amount of gryn takes them
  // along in proportion; typing the water or the salt changes that proportion.
  const grainQty = amounts.edits.get('grain') ?? grain.quantity
  const waterPer = amounts.edits.get('water') ?? (grain.water ? grain.water.quantity / grain.quantity : null)
  const saltPer = amounts.edits.get('salt') ?? config.salt.quantity
  const base = [
    ...amounts.apply([price('grain', { ...grain, quantity: grainQty })].filter(isRow)),
    grain.water && waterPer !== null
      ? price('water', { pantryId: config.water, quantity: waterPer * grainQty, unit: grain.water.unit, note: '' })
      : null,
    price('salt', { ...config.salt, quantity: saltPer * grainQty }),
    ...amounts.apply(
      config.toppings.flatMap((t) => (toppings.has(t.pantryId) ? [price(`top-${t.pantryId}`, t)] : [])).filter(isRow),
    ),
  ].filter(isRow)

  const scale = useScale(base)
  const rows = scale.rows
  const pot = rows.filter((r) => !r.key.startsWith('top-'))
  const bowl = rows.filter((r) => r.key.startsWith('top-'))
  const onAmount = (key: string, q: number) =>
    amounts.set(key, key === 'water' || key === 'salt' ? q / scale.factor / grainQty : q / scale.factor)
  const saveAmounts = () =>
    save((c) => {
      const g = c.grot.grains.find((x) => x.pantryId === grain.pantryId)
      const newGrain = amounts.edits.get('grain')
      // Water is per grain, written for the grain's (new) amount; salt is one figure per dl for every grain.
      if (g?.water && waterPer !== null && (amounts.edits.has('water') || newGrain !== undefined)) {
        g.water.quantity = roundForUnit(waterPer * (newGrain ?? g.quantity), g.water.unit)
      }
      if (newGrain !== undefined) setItemAmount(g, newGrain)
      if (amounts.edits.has('salt')) setItemAmount(c.grot.salt, saltPer)
      for (const [key, q] of amounts.edits) {
        if (key.startsWith('top-')) setItemAmount(c.grot.toppings.find((t) => `top-${t.pantryId}` === key), q)
      }
    }).then(amounts.reset)

  const actions: Record<string, RowAction> = {
    grain: { image: image(grainId), onOpen: () => setOpen('grain') },
  }
  for (const id of toppings) actions[`top-${id}`] = { onRemove: () => setToppings((p) => toggleIn(p, id)) }

  const heading = 'mt-6 font-sans text-[0.8rem] text-ink-faint'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-6">
        <p className="font-sans text-[0.88rem] leading-relaxed text-ink-soft">
          {say('Kokas på vatten med en nypa salt; mjölken och resten kommer på i skålen. Byt gryn genom att klicka på det — vatten och salt följer med.')}
        </p>
        {config.presets.length > 0 && (
          <div>
            <span className={fieldLabel}>{say('Färdiga kombinationer')}</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {config.presets.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setToppings(new Set(p.toppings))
                    setPreset(p.name)
                    amounts.reset()
                  }}
                  aria-pressed={preset === p.name}
                  className={`border px-3 py-1 font-sans text-[0.82rem] transition-colors ${
                    preset === p.name ? 'border-accent bg-accent text-paper' : 'border-rule text-ink hover:border-ink-faint'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <KcalFigure kcal={totalKcal(rows)} caption={say('i skålen')} />
        <KcalSlider value={scale.kcal} onChange={scale.setKcal} label={say('Kalorier i skålen')} />
      </div>
      <div>
        <h3 className={heading.replace('mt-6 ', '')}>{say('I kastrullen')}</h3>
        <RowList rows={pot} actions={actions} onAmount={onAmount} edited={amounts.edits} />
        <p className="mt-2 font-sans text-[0.85rem] leading-relaxed text-ink-faint">
          {!grain.water && say('Vatten: följ paketet. ')}
          {grain.cookNote}
        </p>
        <h3 className={heading}>{say('I skålen')}</h3>
        {bowl.length > 0 ? (
          <RowList rows={bowl} actions={actions} onAmount={onAmount} edited={amounts.edits} />
        ) : (
          <p className="mt-2 font-sans text-[0.85rem] text-ink-faint">{say('Inget valt.')}</p>
        )}
        <AddButton label={toppings.size ? say('Ändra') : say('Lägg till')} onClick={() => setOpen('toppings')} />
        <SaveBar dirty={amounts.dirty} onSave={saveAmounts} onReset={amounts.reset} />
      </div>

      {open === 'grain' && (
        <ProductPicker
          title={say('Välj gryn')}
          options={options(config.grains, [], shelves)}
          selected={grainId}
          onSelect={(id) => {
            setGrainId(id)
            close()
          }}
          onClose={close}
        />
      )}
      {open === 'toppings' && (
        <ListPicker
          title={say('I skålen')}
          options={options(config.toppings, [], shelves)}
          selected={toppings}
          onToggle={(id) => setToppings((p) => toggleIn(p, id))}
          onClose={close}
        />
      )}
    </div>
  )
}

/**
 * Ägg: boiled or fried. Äggröra and omelett are the same thing cooked two
 * ways, so "Stekt" covers both: butter in the pan, an optional splash of milk
 * per egg, and fillings. No slider — the number of eggs is the size.
 */
function EggBuilder({
  config,
  pantry,
  shelves,
  save,
}: {
  config: EggBreakfast
  pantry: readonly PantryIngredient[]
  shelves: Shelves
  save: SaveConfig
}) {
  const { price, options } = usePricer(pantry)
  const [mode, setMode] = useState<'kokt' | 'stekt'>('kokt')
  const [count, setCount] = useState(2)
  const [milk, setMilk] = useState(true)
  const [extras, setExtras] = useState<ReadonlySet<string>>(() => new Set())
  const [fillings, setFillings] = useState<ReadonlySet<string>>(() => new Set())
  const [open, setOpen] = useState(false)

  // Toppings and fillings are keyed by mode: kaviar on boiled eggs and in an omelett are two amounts.
  const amounts = useAmounts()
  const milkPerEgg = amounts.edits.get('milk') ?? config.fried.milk.quantity
  const egg = { ...config.egg, quantity: config.egg.quantity * count }
  // Milk is kept per egg, so it is priced here rather than by the generic apply.
  const milkRow = milk ? price('milk', { ...config.fried.milk, quantity: milkPerEgg * count }) : null
  const rows = (
    mode === 'kokt'
      ? [
          price('egg', egg),
          ...amounts.apply(
            config.boiled.toppings.flatMap((t) => (extras.has(t.pantryId) ? [price(`kokt-${t.pantryId}`, t)] : [])).filter(isRow),
          ),
        ]
      : [
          price('egg', egg),
          ...amounts.apply([price('fat', config.fried.fat)].filter(isRow)),
          milkRow,
          ...amounts.apply(
            config.fried.fillings.flatMap((f) => (fillings.has(f.pantryId) ? [price(`stekt-${f.pantryId}`, f)] : [])).filter(isRow),
          ),
        ]
  ).filter(isRow)
  const onAmount = (key: string, q: number) => amounts.set(key, key === 'milk' ? q / count : q)
  const saveAmounts = () =>
    save((c) => {
      for (const [key, q] of amounts.edits) {
        if (key === 'milk') setItemAmount(c.agg.fried.milk, q)
        else if (key === 'fat') setItemAmount(c.agg.fried.fat, q)
        else if (key.startsWith('kokt-')) setItemAmount(c.agg.boiled.toppings.find((t) => t.pantryId === key.slice(5)), q)
        else if (key.startsWith('stekt-')) setItemAmount(c.agg.fried.fillings.find((f) => f.pantryId === key.slice(6)), q)
      }
    }).then(amounts.reset)

  const list = mode === 'kokt' ? config.boiled.toppings : config.fried.fillings
  const chosen = mode === 'kokt' ? extras : fillings
  const setChosen = mode === 'kokt' ? setExtras : setFillings
  // The number of eggs is the − / + above, not a typed amount.
  const actions: Record<string, RowAction> = { egg: { fixed: true } }
  for (const id of chosen) actions[`${mode}-${id}`] = { onRemove: () => setChosen((p) => toggleIn(p, id)) }
  if (mode === 'stekt' && milk) actions['milk'] = { onRemove: () => setMilk(false) }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-6">
        <div className="inline-flex overflow-hidden rounded-full border border-rule" role="group" aria-label={say('Kokt eller stekt')}>
          {(['kokt', 'stekt'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`px-4 py-1.5 font-sans text-[0.82rem] capitalize ${mode === m ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink'}`}
            >
              {m === 'kokt' ? say('Kokt') : say('Stekt')}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className={fieldLabel}>{say('Antal')}</span>
          <div className="flex items-center overflow-hidden rounded-full border border-rule">
            <button
              type="button"
              onClick={() => setCount((n) => Math.max(1, n - 1))}
              aria-label={say('Färre ägg')}
              className="px-3 py-1 font-sans text-lg text-ink-soft hover:bg-accent hover:text-paper"
            >
              −
            </button>
            <span className="numerals w-10 text-center font-sans text-[0.95rem] font-semibold text-ink">{count}</span>
            <button
              type="button"
              onClick={() => setCount((n) => Math.min(4, n + 1))}
              aria-label={say('Fler ägg')}
              className="px-3 py-1 font-sans text-lg text-ink-soft hover:bg-accent hover:text-paper"
            >
              +
            </button>
          </div>
          <span className={fieldLabel}>{say('ägg')}</span>
        </div>
        <KcalFigure kcal={totalKcal(rows)} caption={say('för {0} ägg', count)} />
        <p className="font-sans text-[0.85rem] leading-relaxed text-ink-soft">
          {mode === 'kokt'
            ? say('Lägg äggen i kokande vatten: 6 minuter för löskokt, 8–9 för hårdkokt. Kyl i kallt vatten.')
            : say('Äggröra: vispa äggen med mjölken och rör över medelvärme tills det stelnat krämigt. Omelett: häll i den varma pannan, låt stelna, lägg fyllningen på ena halvan och vik. Kalorierna är desamma.')}
        </p>
      </div>
      <div>
        <RowList rows={rows} actions={actions} onAmount={onAmount} edited={amounts.edits} />
        <SaveBar dirty={amounts.dirty} onSave={saveAmounts} onReset={amounts.reset} />
        {mode === 'stekt' && !milk && (
          <AddButton label={say('Med en skvätt mjölk')} onClick={() => setMilk(true)} />
        )}
        <AddButton
          label={chosen.size ? say('Ändra') : mode === 'kokt' ? say('Lägg till något på') : say('Lägg till fyllning')}
          onClick={() => setOpen(true)}
        />
      </div>

      {open && (
        <ListPicker
          title={mode === 'kokt' ? say('Till de kokta äggen') : say('Fyllning')}
          options={options(list, [], shelves)}
          selected={chosen}
          onToggle={(id) => setChosen((p) => toggleIn(p, id))}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

const fieldLabel = 'font-sans text-[0.8rem] text-ink-faint'

// ---------------------------------------------------------------------------

export function BreakfastView({ recipes, pantry, onIngredientSaved, onRecipeSaved }: Props) {
  const [config, setConfig] = useState<BreakfastConfig | null>(null)
  const [shelves, setShelves] = useState<Shelves>([])
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('recept')
  /** No data/frukost.json yet: a new bank, before breakfast is set up. */
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    loadFrukost().then((loaded) => (loaded ? setConfig(loaded) : setMissing(true)), (e: Error) => setError(e.message))
    // A failure only costs the shelf cards; the saved choices still work.
    loadShelves().then(setShelves, () => setShelves([]))
  }, [])

  const promote: Promote = async (slot, ref) => {
    const { ingredient, frukost } = await promoteProduct({ ...ref, slot })
    onIngredientSaved(ingredient)
    if (frukost) setConfig(frukost)
    return ingredient
  }

  /** "Spara" in a builder: apply its changed amounts to a copy of frukost.json and write it. */
  const save: SaveConfig = async (update) => {
    if (!config) return
    const next = structuredClone(config)
    update(next)
    setConfig(await saveFrukost(next))
  }

  if (missing) {
    return (
      <EmptyBox title={say('Frukosten är inte uppsatt än')}>
        <p>{say('Be din AI om det i samma verktyg som kopplade in den:')}</p>
        <CopyText text={say('Sätt upp Frukost i Receptbanken. Fråga mig vad jag brukar äta.')} />
      </EmptyBox>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-full px-3.5 py-1.5 font-sans text-[0.95rem] transition-colors ${
              tab === id ? 'bg-accent font-semibold text-paper' : 'text-ink-soft hover:bg-sunk hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-10">
        {tab === 'recept' && config && (
          <div className="space-y-16">
            <PorridgeBuilder config={config.grot} pantry={pantry} shelves={shelves} save={save} />
            {recipes
              .filter((r) => !config.grot.hidesRecipes.includes(r.id))
              .map((r) => (
                <ScalableRecipe
                  key={r.id}
                  recipe={r}
                  pantry={pantry}
                  shelves={shelves}
                  onIngredientSaved={onIngredientSaved}
                  onRecipeSaved={onRecipeSaved}
                />
              ))}
          </div>
        )}

        {!config && (
          <p className="font-sans text-[0.9rem] text-ink-faint">{error ? say('Kunde inte hämta frukostlistan: {0}', error) : <Working>{say('Laddar…')}</Working>}</p>
        )}
        {tab === 'smorgas' && config && (
          <SandwichBuilder config={config.smorgas} pantry={pantry} shelves={shelves} promote={promote} save={save} />
        )}
        {tab === 'oats' && config && (
          <JarBuilder
            key="oats"
            jar="overnightOats"
            config={config.overnightOats}
            pantry={pantry}
            shelves={shelves}
            promote={promote}
            save={save}
            intro={say('Blanda havregryn med vätska och det som ska röras i kvällen innan, ställ burken i kylen över natten och lägg på toppingen på morgonen. Späd med en skvätt om den blivit för tjock.')}
          />
        )}
        {tab === 'fil' && config && (
          <JarBuilder
            key="fil"
            jar="filYoghurt"
            config={config.filYoghurt}
            pantry={pantry}
            shelves={shelves}
            promote={promote}
            save={save}
            intro={say('Fil eller yoghurt i skålen och något krispigt eller sött på toppen.')}
            labels={{ ...JAR_LABELS, inside: say('I skålen'), top: say('På toppen'), topTitle: say('På toppen'), caption: say('i skålen') }}
          />
        )}
        {tab === 'smoothie' && config && (
          <JarBuilder
            key="smoothie"
            jar="smoothie"
            config={config.smoothie}
            pantry={pantry}
            shelves={shelves}
            promote={promote}
            save={save}
            intro={say('Allt i mixern med vätskan. Frysta bär och frukt ger en kall, tjock smoothie utan is; havregryn gör den mättande.')}
            labels={{ ...JAR_LABELS, inside: say('I mixern'), addMix: say('Lägg i mixern'), changeMix: say('Ändra innehåll'), mixTitle: say('I mixern'), caption: say('i glaset') }}
          />
        )}
        {tab === 'agg' && config && <EggBuilder config={config.agg} pantry={pantry} shelves={shelves} save={save} />}
        {tab === 'chia' && config && (
          <JarBuilder
            key="chia"
            jar="chiapudding"
            config={config.chiapudding}
            pantry={pantry}
            shelves={shelves}
            promote={promote}
            save={save}
            intro={say('Rör ner chiafröna i mjölken med det som ska röras i, rör om igen efter tio minuter så att de inte klumpar sig, och låt stå i kylen minst fyra timmar eller över natten. Toppa på morgonen.')}
          />
        )}
      </div>
    </div>
  )
}
