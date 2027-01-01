import { amountText } from '../amounts.ts'
import { useEffect, useMemo, useState } from 'react'
import { onPhone } from '../onPhone.ts'
import {
  imageUrl,
  imageSrc,
  saveRecipe,
  deleteRecipe,
  loadShelves,
  loadMarinades,
  loadSauces,
  promoteProduct,
  setUnitGrams,
} from '../api.ts'
import {
  deriveNutrition,
  scaleToGrams,
  totalMinutes,
  type CatalogShelf,
  type ClipSpec,
  type Ingredient,
  type PantryIngredient,
  type Recipe,
} from '../schema.ts'
import {
  PARTS,
  copyAmount,
  marinadeCopy,
  noSauce,
  partRows,
  sauceCopy,
  withPartRows,
  type PartFile,
  type PartKind,
} from '../parts.ts'
import type { Marinade, Sauce } from '../schema.ts'
import { BuyDialog } from './BuyDialog.tsx'
import { BAKNING, KindSwitch, MadeField, MAT } from './BakingFields.tsx'
import { PartPreview } from './PartPreview.tsx'
import { PartSteps } from './PartSteps.tsx'
import { GramsDialog } from './GramsDialog.tsx'
import { swapTitle } from '../title.ts'

const KINDS: readonly PartKind[] = ['marinade', 'sauce']
/** The words around each kind on the recipe page. */
const PART_TEXT = {
  marinade: { none: null, inTitle: say('I marinaden'), note: say('hela marinaden räknas i kalorierna') },
  sauce: { none: say('Ingen sås'), inTitle: say('I såsen'), note: say('räknat för receptets portioner') },
} as const
import { resolveGrams, overridesFor, normalizeUnit, MASS_TO_GRAMS } from '../units.ts'
import { formatKcal, formatMinutes, formatAmount } from '../format.ts'
import { ARCHIVE_HREF, goToList } from '../routing.ts'
import { OwnFoodDialog } from './OwnFoodDialog.tsx'
import { usualPortions } from '../settings.ts'
import { ChangeButton } from './ChangeRecipe.tsx'
import { IngredientTable, shownQuantity, type TableRow } from './IngredientTable.tsx'
import { PhotoDropzone } from './PhotoDropzone.tsx'
import { PhotoCredit, PhotoPicker } from './PhotoPicker.tsx'
import { Stars } from './Stars.tsx'
import { CopyImageButton } from './CopyImageButton.tsx'
import type { CardSpec } from '../recipeImage.ts'
import { goodsPicture } from '../pictures.ts'
import { ProductPicker, Thumb } from './ProductPicker.tsx'
import { PlanChips } from './PlanChips.tsx'
import { MethodTabs } from './MethodTabs.tsx'
import { hasMethods } from '../method.ts'
import { meatRow, swapMeatTitle } from '../meat.ts'
import { plannedSteps } from '../stepPlan.ts'
import { clipsOn } from '../clipsOn.ts'
import { clipsOf, withClips } from '../stepClips.ts'
import { sideLook } from '../../mobile/clips/recept.mjs'
import { ClipDialog } from './ClipDialog.tsx'
import { StepEditor, type StepEditStart } from './StepEditor.tsx'
import { cookingChanged, openCooking } from '../cook.ts'
import { ClipsLine, StepClipRow } from './StepClipRow.tsx'
import { BatchSize } from './BatchSize.tsx'
import { ChoiceBox } from './ChoiceBox.tsx'
import { useMethod } from '../useMethod.ts'
import { askPieceGrams } from '../ask.ts'
import { asBaking, BATCHES, batchOf, formatBatches, formatMakes, formatYield, isBaking, perOne, type MakesUnit } from '../baking.ts'
import { bandText, bandVerdict } from '../bands.ts'
import { blendParts, withBeefPercent } from '../blend.ts'
import { onBreakfastPage } from '../aiOn.ts'
import { roundForUnit } from '../breakfast.ts'
import {
  parseShelfId,
  goesLast,
  lastWithinSections,
  isServingBase,
  servingEntries,
  SERVING_SECTION,
  TOPPINGS_SECTION,
  meatOptions,
  replacementOptions,
  sideOptions,
  shelvesFor as shelvesForRow,
  sideAtSameKcal,
  withProduct,
  withProductSameGrams,
} from '../pickerOptions.ts'
import { inSentence, parseNumber, say, word } from '../language.ts'
import { tablesNamed } from '../shops.ts'

type Props = {
  recipe: Recipe
  /** The whole pantry, for pricing side-dish swaps at view time. */
  pantry: readonly PantryIngredient[]
  onUpdated: (recipe: Recipe) => void
  onDeleted: (id: string) => void
  /** A product picked from a katalog shelf was saved as an ingredient. */
  onIngredientSaved: (entry: PantryIngredient) => void
}

export function RecipeDetail({ recipe, pantry, onUpdated, onDeleted, onIngredientSaved }: Props) {
  /**
   * How many portions you intend to cook, which is not the same as how many the
   * recipe is recorded as making. Raising it scales the shopping list and the
   * total; calories per portion are unchanged, because cooking more of something
   * does not make a portion of it more fattening. The UI says so explicitly,
   * because a number that refuses to move looks broken otherwise.
   *
   * Starts at the portions in Inställningar, whatever the recipe makes.
   */
  const [cookFor, setCookFor] = useState(usualPortions(recipe))
  /** Baked by the batch, so this follows how many the recipe makes when that is corrected. */
  const baked = isBaking(recipe)
  const batch = cookFor / batchOf(recipe)
  /** Mat or Bakning och dessert, and how many it makes, while it is being changed. */
  const [kindDraft, setKindDraft] = useState<{ count: number; unit: MakesUnit | null } | null>(null)
  const [buying, setBuying] = useState(false)
  /** Ugn or Airfryer over the steps, for a recipe that has both (src/method.ts). */
  const [method, setMethod] = useMethod()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const scale = cookFor / recipe.servings

  /**
   * The working copy of the ingredient list: the recipe's rows plus any the user
   * has added from the pantry, minus any deleted, each with its typed amount and
   * chosen unit. Keys are stable so edits survive adds, deletes and re-sorting.
   * Everything is display-only until "Spara ändringar"; Återställ rebuilds from
   * the recipe.
   */
  type WorkingRow = {
    key: number
    /** The row as the recipe knows it; for added rows, as it was when added. */
    asWritten: Ingredient
    text?: string
    unit: string
    /** Set while a side dish is swapped: the row the recipe wrote, to swap back to. */
    original?: Ingredient
    /** Set once "Byt produkt" has replaced the row's product: the row as it was before. */
    replacedFrom?: Ingredient
  }

  const initialRows = (from: Recipe): WorkingRow[] =>
    from.ingredients.map((ingredient, index) => ({
      key: index + 1,
      asWritten: ingredient,
      unit: ingredient.unit,
    }))

  /** The working copy; `parts` are the marinade and sauce on screen, which their "Byt" changes. */
  type Parts = { marinade: Recipe['marinade']; sauce: Recipe['sauce'] }
  type Working = { source: Recipe; rows: WorkingRow[]; nextKey: number; parts: Parts }
  const freshWorking = (from: Recipe): Working => ({
    source: from,
    rows: initialRows(from),
    nextKey: from.ingredients.length + 1,
    parts: { marinade: from.marinade, sauce: from.sauce },
  })
  const [working, setWorking] = useState<Working>(() => freshWorking(recipe))
  // A fresh recipe (navigation or a completed save) discards the working copy.
  if (working.source !== recipe) {
    setWorking(freshWorking(recipe))
  }

  const parseAmount = (text: string): number | null => {
    const value = parseNumber(text)
    return Number.isFinite(value) && value > 0 ? value : null
  }

  // (fdcDataType, fdcId) is the identity: a Livsmedelsverket number and a USDA
  // id never collide in practice, but the pair is what the schema promises.
  const pantryFor = (ingredient: Ingredient): PantryIngredient | undefined =>
    ingredient.fdcId === null
      ? undefined
      : pantry.find((p) => p.fdcId === ingredient.fdcId && p.fdcDataType === ingredient.fdcDataType)

  /**
   * Price a working row. Same-unit edits scale the stored grams — every
   * conversion in units.ts is linear in quantity, so this is exact. A changed
   * unit re-resolves through the pantry entry, the same resolveGrams the CLI
   * and the Kalkylator use.
   */
  const priceRow = (row: WorkingRow): Ingredient => {
    const base = row.asWritten
    // The field shows the scaled amount, so what was typed is scaled too.
    const typed = row.text !== undefined ? parseAmount(row.text) : null
    const quantity = typed !== null ? Math.round((typed / scale) * 1000) / 1000 : base.quantity
    if (row.unit === base.unit) {
      if (quantity === base.quantity) return base
      const grams = Math.round(base.grams * (quantity / base.quantity) * 100) / 100
      return {
        ...base,
        quantity,
        grams,
        computed: scaleToGrams(base.per100g, grams),
        conversionNote: say('{0} = {1} g (skalat från receptets {2}); {3}', amountText(quantity, base.unit), formatAmount(grams), amountText(base.quantity, base.unit), base.conversionNote),
      }
    }
    const entry = pantryFor(base)
    if (!entry) return base
    try {
      const { grams, note } = resolveGrams(quantity, row.unit, entry.name, entry.portions, overridesFor(entry))
      return {
        ...base,
        quantity,
        unit: row.unit,
        grams,
        computed: scaleToGrams(base.per100g, grams),
        conversionNote: note,
      }
    } catch {
      // validate guarantees every declared unit resolves, so this is belt and braces.
      return base
    }
  }

  /** Katalog shelves, for "Byt produkt". Loaded once; a failure only hides the button. */
  const [shelves, setShelves] = useState<readonly CatalogShelf[]>([])
  useEffect(() => {
    loadShelves().then(setShelves, () => setShelves([]))
  }, [])
  const [replacing, setReplacing] = useState<number | null>(null)

  /** The marinades and sauces, for a recipe that has one to swap. A failure only hides "Byt". */
  const [marinades, setMarinades] = useState<readonly Marinade[]>([])
  const [sauces, setSauces] = useState<readonly Sauce[]>([])
  const hasMarinade = recipe.marinade !== null
  const hasSauce = recipe.sauce !== null
  useEffect(() => {
    if (hasMarinade) loadMarinades().then(setMarinades, () => setMarinades([]))
  }, [hasMarinade])
  useEffect(() => {
    if (hasSauce) loadSauces().then(setSauces, () => setSauces([]))
  }, [hasSauce])
  const filesOf = (kind: PartKind): readonly PartFile[] => (kind === 'marinade' ? marinades : sauces)
  const [choosing, setChoosing] = useState<PartKind | null>(null)
  const [previewing, setPreviewing] = useState<string | null>(null)
  /** Rows of a swappable part are changed as a whole, never one by one. */
  const lockedRow = (row: WorkingRow): boolean =>
    KINDS.some((kind) => working.parts[kind] !== null && row.asWritten.section === PARTS[kind].section)

  /**
   * Shelves that can stand in for this row's product: the product is on the
   * shelf, or the shelf names the saved ingredient (raw chicken from
   * Livsmedelsverket on the kyckling shelf). Only shelves that can be chosen from.
   */
  const shelvesFor = (ingredient: Ingredient): CatalogShelf[] => shelvesForRow(ingredient, pantry, shelves)

  /** The dish's meat, when it can be another kind (src/meat.ts). */
  const isMeat = (key: number): boolean => {
    if (!recipe.swapMeat) return false
    const row = working.rows.find((r) => r.key === key)
    return row !== undefined && meatRow(working.rows.map((r) => r.asWritten)) === row.asWritten
  }

  /**
   * The kinds a side-dish row can be: the four bases for a row under "Till
   * servering" (Ris, Pasta, Potatis, Bröd), otherwise its own ingredient and
   * its alternatives; empty for any other row.
   */
  const sideKinds = (row: WorkingRow): PantryIngredient[] => {
    const written = row.original ?? row.asWritten
    if (isServingBase(written, pantry, shelves)) {
      return servingEntries(pantry)
    }
    if (written.alternatives.length === 0) return []
    const own = pantryFor(written)
    const others = written.alternatives.flatMap((id) => pantry.filter((p) => p.id === id && p.per100g.kcal > 0))
    return [...(own ? [own] : []), ...others]
  }

  /**
   * What the replaced product would give at the row's current amount, so the
   * "Var X" line compares like with like after the amount is edited. Hidden if
   * the unit has changed since, when the old figure no longer scales.
   */
  const wasBefore = (row: WorkingRow): TableRow['replacedFrom'] => {
    const before = row.replacedFrom
    if (!before) return null
    const now = priceRow(row)
    if (now.unit !== before.unit || before.quantity <= 0) return null
    return { name: before.name, kcal: (before.computed.kcal * now.quantity) / before.quantity }
  }

  const tableRows: TableRow[] = useMemo(
    () =>
      working.rows.map((row) => {
        const entry = pantryFor(row.asWritten)
        return {
          key: row.key,
          ingredient: priceRow(row),
          text: row.text,
          unit: row.unit,
          units: entry?.units ?? [row.asWritten.unit],
          side: !lockedRow(row) && sideKinds(row).length > 0,
          replaceable: !lockedRow(row) && (shelvesFor(row.asWritten).length > 0 || isMeat(row.key)),
          locked: lockedRow(row),
          weighable: entry !== undefined && !blendParts(entry, pantry) && MASS_TO_GRAMS[normalizeUnit(row.unit)] === undefined,
          replacedFrom: wasBefore(row),
          image: goodsPicture(entry),
          beefPercent: blendParts(entry, pantry) ? (row.asWritten.beefPercent ?? 50) : null,
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [working, scale, pantry, shelves],
  )

  /**
   * The order on screen: spices and water after the real ingredients. Only the
   * view — `effective` below keeps the recipe's order, which is what is saved.
   */
  const displayRows = useMemo(
    () =>
      lastWithinSections(
        tableRows,
        (r) => r.ingredient.section,
        (r) => goesLast(pantryFor(r.ingredient), r.ingredient.name),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tableRows, pantry],
  )

  const effective: readonly Ingredient[] = useMemo(
    () => tableRows.map((row) => row.ingredient),
    [tableRows],
  )

  /** The steps follow what is chosen under Till servering, also before it is saved. */
  const breakfast = onBreakfastPage(recipe)
  const planned = plannedSteps({ ...recipe, ingredients: [...effective] }, method, { pantry, shelves })
  const steps = planned.map((s) => s.text)
  /** Clips for Laga-läget. A recipe taken apart in small steps has its own, except in the air fryer. */
  const smallSteps = clipsOn && method === 'ugn' && !!recipe.moments
  const [askClips, setAskClips] = useState(false)
  const [clipStep, setClipStep] = useState<number | null>(null)
  const stepClips = clipsOn && !smallSteps && !breakfast ? clipsOf({ ...recipe, ingredients: [...effective] }, planned, method, askClips) : null
  /** The steps being changed (StepEditor.tsx), and the ingredient added last, which may belong in one of them. */
  const [stepEdit, setStepEdit] = useState<{ start: StepEditStart } | null>(null)
  const [justAdded, setJustAdded] = useState<string | null>(null)
  const clipSide = sideLook(effective.find((i) => i.section === SERVING_SECTION)?.name)

  const dirty =
    working.parts.marinade !== recipe.marinade ||
    working.parts.sauce !== recipe.sauce ||
    effective.length !== recipe.ingredients.length ||
    effective.some((ingredient, index) => ingredient !== recipe.ingredients[index])
  const nutrition = dirty ? deriveNutrition(effective, recipe.servings) : recipe.nutrition

  /**
   * The title as the rows now have it: a row the recipe had whose product was swapped (Byt, or
   * the base under Till servering) swaps its word in the title — "Kycklingklubbor med sötpotatis"
   * becomes "Kycklingben med sötpotatis". Saved with the rows (src/title.ts).
   */
  const shownTitle = working.rows.reduce((title, row) => {
    const written = row.key <= recipe.ingredients.length ? recipe.ingredients[row.key - 1] : undefined
    if (!written || written.name === row.asWritten.name) return title
    const swapped = swapTitle(title, pantryFor(written), pantryFor(row.asWritten))
    return swapped === title ? swapMeatTitle(title, written.name, row.asWritten.name) : swapped
  }, recipe.title)

  /** Köttfärs at another share of nötfärs: the grams stay, the calories follow (src/blend.ts). */
  const setBlend = (key: number, beefPercent: number) =>
    setWorking((prev) => ({
      ...prev,
      rows: prev.rows.map((row) => {
        if (row.key !== key) return row
        const parts = blendParts(pantryFor(row.asWritten), pantry)
        return parts ? { ...row, asWritten: withBeefPercent(row.asWritten, beefPercent, parts) } : row
      }),
    }))

  const editRow = (key: number, text: string) =>
    setWorking((prev) => ({
      ...prev,
      rows: prev.rows.map((row) =>
        row.key === key ? { ...row, text: text === '' ? undefined : text } : row,
      ),
    }))

  const changeUnit = (key: number, unit: string) =>
    setWorking((prev) => ({
      ...prev,
      rows: prev.rows.map((row) => (row.key === key ? { ...row, unit } : row)),
    }))

  /**
   * Swap a side dish for another kind at equal calories: the new amount is what
   * carries the same kcal as the row currently holds, in the entry's own first
   * unit (dl for rice, g for potatoes). The result is an ordinary editable row;
   * saving it writes the swap into the recipe, with the original offered back as
   * an alternative so the picker still has its tab. Null swaps back to the row
   * as written.
   */
  const swapTo = (key: number, entry: PantryIngredient | null) =>
    setWorking((prev) => ({
      ...prev,
      rows: prev.rows.map((row) => {
        if (row.key !== key) return row
        const written = row.original ?? row.asWritten
        if (entry === null) {
          return { key: row.key, asWritten: written, unit: written.unit }
        }
        const ingredient = sideAtSameKcal(written, pantryFor(written)?.id, priceRow(row).computed.kcal, entry)
        if (!ingredient) return row
        return { key: row.key, asWritten: ingredient, unit: ingredient.unit, original: written }
      }),
    }))

  /** The side-dish picker's tabs and cards for a row, priced at the amount on screen. */
  const sideChoice = (key: number) => {
    const row = working.rows.find((r) => r.key === key)
    if (!row) return null
    const current = priceRow(row)
    const shown = Math.round(current.quantity * scale * 1000) / 1000
    return sideOptions(row.asWritten, sideKinds(row), shown, current.unit, pantry, shelves)
  }

  /**
   * Choosing in the side-dish picker. Within the tab the row is on (another
   * rice), the amount stays and the calories follow the label — "Byt produkt".
   * From another tab (rice to potatoes), the calories stay and the amount is
   * worked out. Choosing the recipe's own ingredient again restores the row.
   */
  const chooseSide = async (key: number, id: string) => {
    const choice = sideChoice(key)
    const option = choice?.options.find((o) => o.id === id)
    const row = working.rows.find((r) => r.key === key)
    if (!choice || !option || !row) return
    const ref = parseShelfId(id)
    let entry: PantryIngredient | undefined
    if (ref) {
      entry = (await promoteProduct(ref)).ingredient
      onIngredientSaved(entry)
    } else entry = pantry.find((p) => p.id === id)
    if (!entry) return
    const written = row.original ?? row.asWritten
    if (row.original && entry.id === pantryFor(written)?.id) swapTo(key, null)
    else if (option.tab !== choice.currentTab) swapTo(key, entry)
    else if (entry.id !== pantryFor(row.asWritten)?.id) replaceProduct(key, entry)
    setReplacing(null)
  }

  /**
   * Replace the product on a row — Garant's chicken for Livsmedelsverket's, one
   * matlagningsgrädde for another — keeping the amount and the unit exactly.
   * Not a side-dish swap: that holds the calories and changes the amount; this
   * holds the amount and lets the calories follow the new label. A side-dish
   * swap already on the row is kept, so the picker can still swap back.
   * Display-only until "Spara ändringar", like every other edit.
   */
  const replacedRow = (row: WorkingRow, entry: PantryIngredient, sameGrams = false): WorkingRow | null => {
    const current = priceRow(row)
    const fromShare = pantryFor(row.asWritten)?.edibleShare ?? 1
    const ingredient = sameGrams ? withProductSameGrams(current, entry, fromShare) : withProduct(current, entry)
    if (!ingredient) return null
    return {
      key: row.key,
      asWritten: ingredient,
      unit: ingredient.unit,
      original: row.original,
      replacedFrom: row.replacedFrom ?? current,
    }
  }

  /** Throws if the new product cannot be counted in the row's unit; the picker shows why. */
  const replaceProduct = (key: number, entry: PantryIngredient, sameGrams = false) => {
    const row = working.rows.find((r) => r.key === key)
    if (!row) return
    if (!replacedRow(row, entry, sameGrams)) throw new Error(say('{0} går inte att räkna i {1}', entry.name, row.unit))
    // Re-derived from the latest rows, so an amount typed while a product was saving survives.
    setWorking((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.key === key ? (replacedRow(r, entry, sameGrams) ?? r) : r)),
    }))
  }

  /** The picker's cards for a row: what is there now, saved alternatives, then the shelves. */
  const replaceOptions = (key: number): ReturnType<typeof replacementOptions> => {
    const row = working.rows.find((r) => r.key === key)
    if (!row) return { options: [], selected: null }
    const current = priceRow(row)
    const shown = Math.round(current.quantity * scale * 1000) / 1000
    if (isMeat(key)) return meatOptions(recipe, current, current.grams * scale, pantry, shelves)
    return replacementOptions(row.asWritten, shown, current.unit, pantry, shelves, current.grams * scale)
  }

  const sideRow = (() => {
    const row = replacing === null ? undefined : working.rows.find((r) => r.key === replacing)
    return row && sideKinds(row).length > 0 ? sideChoice(row.key) : null
  })()

  /**
   * A shelf product is saved as an ingredient first (asking for a piece weight
   * when the row counts pieces and the pack does not say); choosing what is
   * already there just closes.
   */
  const chooseReplacement = async (key: number, id: string) => {
    const ref = parseShelfId(id)
    let entry: PantryIngredient | undefined
    const choice = replaceOptions(key)
    const option = choice.options.find((o) => o.id === id)
    // Grouped shelves (filé, med ben): keep the grams of meat — klubbor for filé, or vingar for klubbor.
    const sameGrams = choice.initialTab !== undefined
    if (ref) {
      const pieceGrams = option?.askPieceGrams ? await askPieceGrams(option.name) : undefined
      if (pieceGrams === null) return
      entry = (await promoteProduct({ ...ref, pieceGrams })).ingredient
      onIngredientSaved(entry)
    } else entry = pantry.find((p) => p.id === id)
    const row = working.rows.find((r) => r.key === key)
    if (entry && row && entry.id !== pantryFor(row.asWritten)?.id) replaceProduct(key, entry, sameGrams)
    setReplacing(null)
  }

  /** The row whose "Vad väger det?" is open, and what saving it did elsewhere. */
  const [weighing, setWeighing] = useState<number | null>(null)
  const [weighNote, setWeighNote] = useState<string | null>(null)

  /**
   * The user's weight for one of a row's unit: saved on the ingredient (and, ticked, moved into
   * every other recipe's rows in that unit by the server); here the row — or, ticked, every row
   * of it in that unit — is re-weighed on screen, to be saved with Spara ändringar.
   */
  const saveGrams = (key: number, grams: number, everywhere: boolean) =>
    run(async () => {
      const row = working.rows.find((r) => r.key === key)
      const entry = row && pantryFor(row.asWritten)
      if (!row || !entry) return
      const unit = priceRow(row).unit
      const result = await setUnitGrams(entry.id, { unit, grams, everywhere, except: recipe.id })
      onIngredientSaved(result.ingredient)
      const weighed = result.ingredient
      setWorking((prev) => ({
        ...prev,
        rows: prev.rows.map((r) => {
          const current = priceRow(r)
          const same = r.key === key || (everywhere && pantryFor(r.asWritten)?.id === weighed.id && current.unit === unit)
          if (!same) return r
          const resolved = resolveGrams(current.quantity, unit, weighed.name, weighed.portions, overridesFor(weighed))
          const asWritten = {
            ...current,
            grams: resolved.grams,
            conversionNote: resolved.note,
            computed: scaleToGrams(current.per100g, resolved.grams),
          }
          return { ...r, asWritten, text: undefined, unit }
        }),
      }))
      setWeighNote(
        result.recipes.length === 0
          ? null
          : say('Även ändrat i {0}.', result.recipes.map((c) => say('{0} ({1} → {2} kcal)', c.title, formatKcal(c.before), formatKcal(c.after))).join(', ')),
      )
    })

  const deleteRow = (key: number) =>
    setWorking((prev) => ({ ...prev, rows: prev.rows.filter((row) => row.key !== key) }))

  /** A saved ingredient as a recipe row; null if the unit will not resolve (validate prevents it). */
  const rowFor = (entry: PantryIngredient, quantity: number, unit: string): Ingredient | null => {
    try {
      const { grams, note } = resolveGrams(quantity, unit, entry.name, entry.portions, overridesFor(entry))
      return {
        name: entry.name,
        quantity,
        unit,
        grams,
        conversionNote: note,
        fdcId: entry.fdcId,
        fdcDataType: entry.fdcDataType,
        fdcDescription: entry.fdcDescription,
        per100g: entry.per100g,
        computed: scaleToGrams(entry.per100g, grams),
        optional: false,
        alternatives: [],
      }
    } catch {
      return null
    }
  }

  /**
   * The recipe's quick-pick toppings, each with the row it has on screen (if chosen).
   * A row counts as the topping when it is that saved ingredient under "Tillbehör".
   */
  const toppingPicks = recipe.toppings.flatMap((pick) => {
    const entry = pantry.find((p) => p.id === pick.pantryId)
    if (!entry) return []
    const row = working.rows.find(
      (r) => r.asWritten.section === TOPPINGS_SECTION && pantryFor(r.asWritten)?.id === entry.id,
    )
    const perPortion = rowFor(entry, pick.quantity, pick.unit)
    return perPortion ? [{ pick, entry, row, perPortion }] : []
  })

  /**
   * Choose or drop a topping. Chosen, it is a row under "Tillbehör" at its amount per
   * portion times the recipe's portions: after the toppings already there, else just
   * before "Till servering", else last. Saved with "Spara ändringar", like any edit.
   */
  const toggleTopping = (pantryId: string) => {
    const choice = toppingPicks.find((t) => t.entry.id === pantryId)
    if (!choice) return
    if (choice.row) return deleteRow(choice.row.key)
    const ingredient = rowFor(choice.entry, choice.pick.quantity * recipe.servings, choice.pick.unit)
    if (!ingredient) return
    setWorking((prev) => {
      const lastTopping = prev.rows.findLastIndex((r) => r.asWritten.section === TOPPINGS_SECTION)
      const serving = prev.rows.findIndex((r) => r.asWritten.section === SERVING_SECTION)
      const at = lastTopping !== -1 ? lastTopping + 1 : serving !== -1 ? serving : prev.rows.length
      const row = { key: prev.nextKey, asWritten: { ...ingredient, section: TOPPINGS_SECTION }, unit: ingredient.unit }
      return { ...prev, rows: [...prev.rows.slice(0, at), row, ...prev.rows.slice(at)], nextKey: prev.nextKey + 1 }
    })
  }

  /**
   * Each marinade and sauce priced for this recipe: its rows for the recipe's amount (grams
   * of meat, portions), kcal per portion, and the lines its card lists at the portions being
   * cooked — so what is missing at home shows before choosing. Left out if a row will not resolve.
   */
  type PartChoice = { file: PartFile; rows: Ingredient[]; kcal: number }
  const partChoices = useMemo(() => {
    const priced = (kind: PartKind): PartChoice[] => {
      const slot = working.parts[kind]
      if (!slot) return []
      const amount = copyAmount(kind, slot)
      return filesOf(kind).flatMap((file) => {
        try {
          const rows = partRows(kind, file, amount, pantry)
          return [{ file, rows, kcal: rows.reduce((sum, r) => sum + r.computed.kcal, 0) / recipe.servings }]
        } catch {
          return []
        }
      })
    }
    return { marinade: priced('marinade'), sauce: priced('sauce') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marinades, sauces, working.parts, pantry, recipe.servings])

  const partLine = (row: Ingredient): string => {
    const quantity = scale === 1 ? row.quantity : roundForUnit(row.quantity * scale, row.unit)
    return `${amountText(quantity, row.unit)} ${row.name}`
  }

  /**
   * Swap a whole part: its rows where the old ones were (or where such a part goes), its name
   * and steps. Null is "Ingen sås": the rows go, the slot stays. Saved with Spara ändringar.
   */
  const choosePart = (kind: PartKind, id: string | null) => {
    const slot = working.parts[kind]
    if (!slot) return
    const choice = id === null ? null : partChoices[kind].find((c) => c.file.id === id)
    if (id !== null && !choice) return
    const amount = copyAmount(kind, slot)
    const section = PARTS[kind].section
    const written = recipe[kind]
    // Back to what the recipe has: its own rows and copy, so "dirty" clears.
    const same = written !== null && written.id === id && copyAmount(kind, written) === amount
    setWorking((prev) => {
      const ingredients = same
        ? recipe.ingredients.filter((r) => r.section === section)
        : (choice?.rows ?? [])
      const added = ingredients.map((ingredient, i) => ({ key: prev.nextKey + i, asWritten: ingredient, unit: ingredient.unit }))
      const copy: Parts[PartKind] = same
        ? written
        : kind === 'marinade'
          ? marinadeCopy(choice!.file as Marinade, amount)
          : choice
            ? sauceCopy(choice.file as Sauce, amount)
            : noSauce(amount)
      return {
        ...prev,
        rows: withPartRows(prev.rows, (r) => r.asWritten.section, kind, added),
        nextKey: prev.nextKey + added.length,
        parts: { ...prev.parts, [kind]: copy },
      }
    })
    setChoosing(null)
    setPreviewing(null)
  }

  /** The card a part is shown as: picture, name, "Byt" (or "Välj" when there is none). */
  const partCard = (kind: PartKind) => {
    const slot = working.parts[kind]
    if (!slot) return null
    const file = filesOf(kind).find((f) => f.id === slot.id)
    const canChoose = partChoices[kind].length > 0
    return (
      <button
        type="button"
        onClick={() => setChoosing(kind)}
        disabled={!canChoose}
        title={say('{0} (sparas med Spara ändringar)', PARTS[kind].pick)}
        className="group/card flex w-full items-center gap-3 rounded-[14px] border border-rule p-1.5 text-left font-sans hover:border-ink-faint disabled:cursor-default disabled:hover:border-rule"
      >
        <Thumb
          image={file?.image ? imageSrc(file.image.file) : null}
          alt={slot.name}
          className="w-11 shrink-0"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.95rem] font-medium text-ink group-hover/card:text-accent">{slot.name}</span>
          {file?.description && <span className="block truncate text-[0.8rem] text-ink-faint">{file.description}</span>}
        </span>
        {canChoose && (
          <span className="shrink-0 pr-1.5 text-[0.85rem] text-ink-faint group-hover/card:text-accent">
            {slot.id === null ? say('Välj') : say('Byt')}
          </span>
        )}
      </button>
    )
  }

  /** The name of a vara of the user's own being made in "Lägg till en ingrediens". */
  const [creating, setCreating] = useState<string | null>(null)
  const addRow = (pantryId: string) => {
    const entry = pantry.find((p) => p.id === pantryId)
    if (entry) addEntry(entry)
  }

  /**
   * A product from a shelf, found in "Lägg till en ingrediens": saved as an ingredient first
   * (or the entry already saved for it), then added like any saved ingredient. The new entry
   * is passed on, not looked up: the pantry prop has not caught up yet.
   */
  const addProduct = (shelf: string, code: string) =>
    run(async () => {
      const { ingredient } = await promoteProduct({ shelf, code })
      onIngredientSaved(ingredient)
      addEntry(ingredient)
    })

  const addEntry = (entry: PantryIngredient) => {
    // Its first unit at its default amount; a product counted in pieces whose pack gives
    // no piece weight falls back to grams, which always resolve.
    const ingredient =
      rowFor(entry, entry.defaultQuantity ?? 1, entry.units[0] ?? 'g') ?? rowFor(entry, 100, 'g')
    if (!ingredient) return
    const unit = ingredient.unit
    // A new row belongs to the dish, not to what it is eaten with: it goes in just
    // before "Till servering", in the part before it (if any); otherwise last, in the last part.
    // Never into a marinade or sauce, which change as a whole: before such a part instead.
    setWorking((prev) => {
      const serving = prev.rows.findIndex((r) => r.asWritten.section === SERVING_SECTION)
      let at = serving === -1 ? prev.rows.length : serving
      const swappable = (section: string | undefined) =>
        KINDS.some((kind) => prev.parts[kind] !== null && section === PARTS[kind].section)
      while (at > 0 && swappable(prev.rows[at - 1]?.asWritten.section)) at--
      const section = prev.rows[at - 1]?.asWritten.section
      const row = { key: prev.nextKey, asWritten: section ? { ...ingredient, section } : ingredient, unit }
      return { ...prev, rows: [...prev.rows.slice(0, at), row, ...prev.rows.slice(at)], nextKey: prev.nextKey + 1 }
    })
    setJustAdded(entry.name)
  }

  /**
   * The phone images are built from what is on screen, not from the file: the
   * chosen portion count, and any unsaved amount, unit or row changes. The
   * amounts are formatted exactly as the table and the shopping list show them.
   */
  const ingredientCard = (): CardSpec => ({
    kind: 'ingredients',
    kicker: say('Ingredienser'),
    title: shownTitle,
    subtitle: hasMethods(recipe) ? `${formatYield(recipe, cookFor)}, ${method === 'airfryer' ? 'airfryer' : 'ugn'}` : formatYield(recipe, cookFor),
    items: displayRows.flatMap((row, i) => [
      ...(row.ingredient.section && row.ingredient.section !== displayRows[i - 1]?.ingredient.section
        ? [{ lead: '', text: word(row.ingredient.section), heading: true }]
        : []),
      {
        lead: amountText(shownQuantity(row, scale), row.unit),
        text: row.ingredient.optional ? `${row.ingredient.name} (valfritt)` : row.ingredient.name,
      },
    ]),
  })

  const stepsCard = (): CardSpec => ({
    kind: 'steps',
    kicker: say('Gör så här'),
    title: shownTitle,
    subtitle: formatYield(recipe, cookFor),
    items: [
      ...(working.parts.marinade
        ? [
            { lead: '', text: `${PARTS.marinade.steps}: ${working.parts.marinade.name}`, heading: true },
            ...working.parts.marinade.steps.map((step) => ({ lead: '·', text: step })),
            { lead: '', text: say('Sedan'), heading: true },
          ]
        : []),
      ...steps.map((step, index) => ({ lead: String(index + 1), text: step })),
      ...(working.parts.sauce && working.parts.sauce.steps.length > 0
        ? [
            { lead: '', text: `${PARTS.sauce.steps}: ${working.parts.sauce.name}`, heading: true },
            ...working.parts.sauce.steps.map((step) => ({ lead: '·', text: step })),
          ]
        : []),
    ],
  })

  const perServing = nutrition.perServing.kcal
  const total = nutrition.total.kcal * scale
  const src = imageUrl(recipe)

  async function run(action: () => Promise<void>): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const toggleVerified = () =>
    run(async () => {
      onUpdated(await saveRecipe({ ...recipe, meta: { ...recipe.meta, verified: !recipe.meta.verified } }))
    })

  /** As it is on the page, saved or not. */
  const onScreen: Recipe = { ...recipe, ingredients: [...effective], title: shownTitle, marinade: working.parts.marinade, sauce: working.parts.sauce }

  const saveChanges = () =>
    run(async () => {
      const saved = await saveRecipe({
        ...onScreen,
        // New numbers invalidate the old eyeball check, and the recipe file is
        // now ahead of its draft — source says so.
        meta: { ...recipe.meta, verified: false, source: 'user-edited' },
      })
      onUpdated(saved)
    })

  /** Only the steps' clips: amounts typed in the list and not saved yet stay as they are on the screen. */
  const saveClips = (changes: ReadonlyMap<number, readonly ClipSpec[]>) =>
    run(async () => {
      const saved = await saveRecipe(withClips(recipe, method, changes))
      setWorking((w) => ({ ...w, source: saved }))
      setClipStep(null)
      onUpdated(saved)
    })

  /** The steps, and with them what is typed in the ingredients: a step may be about one that is not saved yet. */
  const saveSteps = (next: Recipe) =>
    run(async () => {
      const { steps, airfryerSteps, moments, follows } = next
      const saved = await saveRecipe({
        ...onScreen,
        steps,
        ...(airfryerSteps ? { airfryerSteps } : {}),
        ...(moments ? { moments } : {}),
        ...(follows ? { follows } : {}),
        meta: dirty ? { ...recipe.meta, verified: false, source: 'user-edited' } : recipe.meta,
      })
      setStepEdit(null)
      setJustAdded(null)
      cookingChanged(saved)
      onUpdated(saved)
    })

  const cook = () => void openCooking(onScreen, cookFor, method)

  const setRating = (rating: number | null) =>
    run(async () => {
      onUpdated(await saveRecipe({ ...recipe, meta: { ...recipe.meta, rating } }))
    })

  /** What is typed in the table and not saved yet is on the recipe as it was: it is saved first, or not at all. */
  const saveKind = ({ count, unit }: { count: number; unit: MakesUnit | null }) =>
    run(async () => {
      const saved = await saveRecipe(asBaking({ ...recipe, servings: count }, unit))
      setCookFor(unit ? count : usualPortions())
      setKindDraft(null)
      onUpdated(saved)
    })

  /** With what is typed in the ingredients, which the chosen vara may be one of. */
  const saveChoice = (next: Recipe) =>
    run(async () => {
      const saved = await saveRecipe({ ...next, meta: dirty ? { ...recipe.meta, verified: false, source: 'user-edited' } : recipe.meta })
      cookingChanged(saved)
      onUpdated(saved)
    })

  const saveBatch = (next: Recipe) =>
    run(async () => {
      const saved = await saveRecipe(next)
      setCookFor(batchOf(saved) * batch)
      onUpdated(saved)
    })

  /** Put the recipe in Arkivet, or take it back. The file stays; only the flag and its date change. */
  const setArchived = (archived: boolean) =>
    run(async () => {
      const archivedAt = archived ? new Date().toISOString().slice(0, 10) : null
      onUpdated(await saveRecipe({ ...recipe, meta: { ...recipe.meta, archived, archivedAt } }))
    })

  const remove = () =>
    run(async () => {
      await deleteRecipe(recipe.id)
      onDeleted(recipe.id)
      goToList()
    })

  return (
    <article className="mx-auto max-w-6xl px-6 pb-24">
      {/* The phone has its own way back over every page. */}
      {!onPhone && (
        <a
          href={recipe.meta.archived ? ARCHIVE_HREF : '#'}
          className="mt-10 inline-block font-sans text-[0.85rem] text-ink-soft hover:text-accent"
        >
          {recipe.meta.archived ? say('← Arkivet') : say('← Alla recept')}
        </a>
      )}

      {recipe.meta.archived && (
        <p className="mt-4 flex flex-wrap items-center gap-3 rounded-[16px] bg-ochre-soft px-4 py-2 font-sans text-[0.85rem] text-ink-soft">
          <span>
            {say('Arkiverat{0} — syns inte i receptlistan eller i Veckan.', recipe.meta.archivedAt ? ` ${recipe.meta.archivedAt}` : '')}
          </span>
          <button
            type="button"
            onClick={() => setArchived(false)}
            disabled={busy}
            className="border-[1.5px] border-rule px-3 py-1 font-sans text-[0.85rem] text-ink transition-colors hover:border-accent disabled:opacity-50"
          >
            {say('Ta tillbaka')}
          </button>
        </p>
      )}

      <header className="mt-6 grid gap-8 md:grid-cols-[1.15fr_1fr] md:items-end">
        <div>
          <p className="font-sans text-[1rem] text-ink-soft">
            {recipe.cuisine ? word(recipe.cuisine) : say('Recept')}
          </p>
          <h1 className="wonk mt-2 font-display text-[clamp(2.2rem,6vw,3.4rem)] leading-[1.02] font-semibold text-balance text-ink">
            {shownTitle}
          </h1>
          <p className="mt-4 max-w-prose font-sans text-[1.02rem] leading-relaxed text-ink-soft">
            {recipe.description}
          </p>
          {recipe.origin && (
            // An imported recipe names its original — and ReceptAPI's free tier requires it.
            <p className="mt-3 font-sans text-[0.85rem] text-ink-soft">
              {say('Original: ')}
              <a
                href={recipe.origin.url}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-from-font underline-offset-2 hover:text-accent"
              >
                {recipe.origin.name}
              </a>
              {recipe.origin.rating && (
                <span className="numerals">
                  {say(' · {0} av 5 ({1} {2})', formatAmount(recipe.origin.rating.value), recipe.origin.rating.count, recipe.origin.rating.count === 1 ? say('röst') : say('röster'))}
                </span>
              )}
              {recipe.origin.via && (
                <>
                  {say(' · via ')}
                  {recipe.origin.viaUrl ? (
                    <a
                      href={recipe.origin.viaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-from-font underline-offset-2 hover:text-accent"
                    >
                      {recipe.origin.via}
                    </a>
                  ) : (
                    recipe.origin.via
                  )}
                </>
              )}
            </p>
          )}
          <p className="mt-5 font-sans text-[0.85rem] text-ink-faint">
            {[!baked && formatYield(recipe), totalMinutes(recipe) > 0 && formatMinutes(totalMinutes(recipe))].filter(Boolean).join(', ')}
            {recipe.prepMinutes > 0 && recipe.cookMinutes > 0 && (
              <span className="normal-case">
                {say(' ({0} min förberedelse, {1} min tillagning)', recipe.prepMinutes, recipe.cookMinutes)}
              </span>
            )}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button type="button" onClick={cook} className="min-h-12 rounded-[14px] bg-accent px-6 font-sans text-[1.05rem] font-semibold text-paper hover:opacity-90">
              {say('Laga receptet')}
            </button>
            <ChangeButton recipe={recipe} disabled={dirty} className="min-h-12 rounded-[14px] border border-ink-soft px-6 font-sans text-[1.05rem] font-semibold text-ink hover:border-ink disabled:opacity-50" />
          </div>
        </div>

        {!src && (
          <button type="button" onClick={() => setPicking(true)} className="flex aspect-[5/4] items-center justify-center rounded-[28px] bg-sunk font-sans text-[1.05rem] font-semibold text-accent underline underline-offset-4 hover:no-underline">
            {say('Välj bild')}
          </button>
        )}
        {picking && <PhotoPicker recipe={recipe} onChosen={onUpdated} onClose={() => setPicking(false)} />}
        {src && (
          <div className="aspect-[5/4] overflow-hidden rounded-[28px] bg-sunk">
            <img
              src={src}
              alt={recipe.image?.alt ?? recipe.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}
      </header>

      <ChoiceBox recipe={{ ...onScreen, nutrition }} pantry={pantry} onChange={saveChoice} className="mt-10" />

      {baked && recipe.makes ? (
        // What is baked is made by the batch; its calories are there, small, and nobody judges them.
        <section className="mt-10 rounded-[28px] bg-raised px-7 py-6 shadow-[0_0_0_1px_var(--rule)]">
          <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
            <div>
              <p className="wonk font-display text-[2.1rem] leading-tight font-semibold text-ink">{say('Ger {0}', formatMakes(cookFor, recipe.makes))}</p>
              <p className="numerals mt-1 font-sans text-[1rem] text-ink-soft">{say('Ungefär {0} kcal {1}', formatKcal(perServing), perOne(recipe))}</p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={say('Hur stor sats')}>
              {BATCHES.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={Math.abs(batch - n) < 0.001}
                  onClick={() => setCookFor(batchOf(recipe) * n)}
                  className={`min-h-11 rounded-[12px] border px-4 font-sans text-[1rem] ${Math.abs(batch - n) < 0.001 ? 'border-accent bg-accent text-paper' : 'border-ink-soft text-ink hover:border-ink'}`}
                >
                  {formatBatches(n)}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4"><BatchSize recipe={recipe} onChange={(next) => void saveBatch(next)} /></div>
          {cookFor !== recipe.servings && <p className="mt-1 font-sans text-[1rem] text-ink-soft">{say('Mängderna nedan är omräknade. Det som står i stegen gäller {0}.', formatMakes(recipe.servings, recipe.makes))}</p>}
          {!recipe.meta.archived && (
            <button type="button" onClick={() => setBuying(true)} className="mt-5 min-h-12 rounded-[14px] bg-accent px-5 font-sans text-[1rem] font-semibold text-paper hover:opacity-90">
              {say('Lägg på inköpslistan')}
            </button>
          )}
        </section>
      ) : (
      <section className="mt-10 rounded-[28px] bg-raised px-7 py-7 shadow-[0_0_0_1px_var(--rule)]">
        <div className="grid gap-8 sm:grid-cols-[auto_1fr] sm:items-end">
          <div className="flex items-end gap-3">
            <span
              className={`numerals font-sans text-[clamp(4rem,12vw,6.5rem)] leading-[0.8] font-bold ${
                breakfast ? 'text-ink' : bandVerdict(perServing) === 'over' ? 'text-over' : 'text-teal'
              }`}
            >
              {formatKcal(perServing)}
            </span>
            <span className="pb-1.5 font-sans text-[0.95rem] leading-snug text-ink-soft">
              {say('kcal per portion')}
              {!breakfast && (
                <>
                  <br />
                  <span className={bandVerdict(perServing) === 'over' ? 'text-over' : ''}>
                    {bandText(perServing).replace(/^Inom/, 'inom')}
                  </span>
                </>
              )}
            </span>
          </div>

          <div className="sm:justify-self-end sm:text-right">
            <div className="flex items-center gap-3 sm:justify-end">
              <span className="font-sans text-[0.8rem] text-ink-faint">
                {say('Laga för')}
              </span>
              <div className="flex items-center overflow-hidden rounded-full border-[1.5px] border-rule">
                <button
                  type="button"
                  onClick={() => setCookFor((n) => Math.max(1, n - 1))}
                  aria-label={say('Färre portioner')}
                  className="rounded-none px-3.5 py-1 font-sans text-lg text-ink-soft hover:bg-accent-soft hover:text-ink"
                >
                  −
                </button>
                <span className="numerals w-10 text-center font-sans text-[0.95rem] font-semibold text-ink">
                  {cookFor}
                </span>
                <button
                  type="button"
                  onClick={() => setCookFor((n) => Math.min(99, n + 1))}
                  aria-label={say('Fler portioner')}
                  className="rounded-none px-3.5 py-1 font-sans text-lg text-ink-soft hover:bg-accent-soft hover:text-ink"
                >
                  +
                </button>
              </div>
              <span className="font-sans text-[0.8rem] text-ink-faint">
                {say('portioner')}
              </span>
            </div>

            <p className="numerals mt-3 font-sans text-[0.85rem] text-ink-soft">
              {say('Totalt {0} kcal', formatKcal(total))}
              {scale !== 1 && (
                <span className="text-ink-faint">{say(' · mängderna nedan är omräknade')}</span>
              )}
            </p>
            <p className="mt-1 font-sans text-[0.8rem] text-ink-faint">
              {say('Kalorier per portion ändras inte när du lagar mer.')}
            </p>
          </div>
        </div>
      </section>
      )}
      {buying && <BuyDialog recipe={recipe} count={cookFor} pantry={pantry} shelves={shelves} onClose={() => setBuying(false)} />}

      {/* Veckan leaves out archived, breakfast and baking recipes, so they get no days either. */}
      {!recipe.meta.archived && !breakfast && !baked && <PlanChips recipe={recipe} />}

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-14 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <IngredientTable
            rows={displayRows}
            servings={recipe.servings}
            per={perOne(recipe)}
            pantry={pantry}
            scale={scale}
            onEdit={editRow}
            onUnit={changeUnit}
            onDelete={deleteRow}
            onAdd={addRow}
            shelves={shelves}
            onAddProduct={(shelf, code) => void addProduct(shelf, code)}
            onCreate={setCreating}
            onReplace={setReplacing}
            onBlend={setBlend}
            onGrams={setWeighing}
            headerAction={
              <CopyImageButton
                build={ingredientCard}
                fileStem={() => `${recipe.id}-ingredienser${baked ? '' : `-${cookFor}-portioner`}`}
              />
            }
            sectionCard={(section) => {
              const kind = KINDS.find((k) => PARTS[k].section === section)
              return kind ? partCard(kind) : null
            }}
          />
          {/* "Ingen sås" has no rows, so no heading to hang its card under: it waits here. */}
          {KINDS.filter((kind) => working.parts[kind]?.id === null).map((kind) => (
            <div key={kind} className="mt-4">
              <h3 className="mb-1.5 font-sans text-[0.8rem] font-semibold text-ochre">{word(PARTS[kind].section)}</h3>
              {partCard(kind)}
            </div>
          ))}
          {choosing !== null && (
            <ProductPicker
              title={PARTS[choosing].pick}
              tabNote={() => say('Mängderna är räknade för det här receptet; {0}.', PART_TEXT[choosing].note)}
              options={partChoices[choosing].map(({ file, rows, kcal }) => ({
                id: file.id,
                name: file.name,
                detail: file.description || undefined,
                image: file.image ? imageSrc(file.image.file) : null,
                kcal,
                per: say('per portion'),
                tags: [...file.tags, ...file.suits],
                lines: rows.map(partLine),
              }))}
              selected={working.parts[choosing]?.id ?? null}
              none={
                PART_TEXT[choosing].none
                  ? {
                      label: PART_TEXT[choosing].none,
                      selected: working.parts[choosing]?.id === null,
                      onSelect: () => choosePart(choosing, null),
                    }
                  : undefined
              }
              onSelect={(id) => choosePart(choosing, id)}
              onPreview={setPreviewing}
              onClose={() => setChoosing(null)}
            />
          )}
          {choosing !== null &&
            previewing !== null &&
            (() => {
              const kind = choosing
              const choice = partChoices[kind].find((c) => c.file.id === previewing)
              return choice ? (
                <PartPreview
                  part={choice.file}
                  inTitle={PART_TEXT[kind].inTitle}
                  stepsTitle={PARTS[kind].steps}
                  lines={choice.rows.map(partLine)}
                  kcal={choice.kcal}
                  chosen={working.parts[kind]?.id === choice.file.id}
                  onChoose={() => choosePart(kind, choice.file.id)}
                  onBack={() => setPreviewing(null)}
                />
              ) : null
            })()}
          {toppingPicks.length > 0 && (
            <div className="mt-6">
              <h3 className="font-sans text-[0.8rem] font-semibold text-ochre">
                {say('Tillbehör att välja')}
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {toppingPicks.map(({ pick, entry, row, perPortion }) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => toggleTopping(entry.id)}
                    aria-pressed={row !== undefined}
                    title={say('{0} per portion (sparas med Spara ändringar)', amountText(pick.quantity, pick.unit))}
                    className={`flex items-center gap-2 border p-1 pr-2.5 font-sans text-[0.8rem] transition-colors ${
                      row ? 'border-accent bg-accent text-paper' : 'border-rule text-ink hover:border-ink-faint'
                    }`}
                  >
                    <Thumb image={goodsPicture(entry)} alt={entry.name} className="w-7 shrink-0" />
                    <span>{entry.name}</span>
                    <span className={`numerals text-[0.8rem] ${row ? 'text-paper/80' : 'text-ink-faint'}`}>
                      {say('{0} kcal', formatKcal(perPortion.computed.kcal))}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {creating !== null && (
            <OwnFoodDialog
              name={creating}
              onCancel={() => setCreating(null)}
              onSaved={(entry) => {
                setCreating(null)
                onIngredientSaved(entry)
                addEntry(entry)
              }}
            />
          )}
          {replacing !== null && sideRow && (
            <ProductPicker
              title={say('Välj tillbehör')}
              tabs={sideRow.tabs}
              initialTab={sideRow.currentTab}
              tabNote={(tab) =>
                tab === sideRow.currentTab
                  ? say('Samma mängd som nu — kalorierna följer förpackningen.')
                  : say('Samma kalorier som nu — mängden räknas om.')
              }
              options={sideRow.options}
              selected={sideRow.selected}
              onSelect={(id) => chooseSide(replacing, id)}
              onClose={() => setReplacing(null)}
            />
          )}
          {replacing !== null && !sideRow && (
            <ProductPicker
              title={say('Byt produkt: {0}', tableRows.find((r) => r.key === replacing)?.ingredient.name ?? '')}
              {...replaceOptions(replacing)}
              tabNote={() =>
                replaceOptions(replacing).initialTab === undefined
                  ? undefined
                  : say('Samma mängd kött som nu (bitar räknas om) — kalorierna följer förpackningen.')
              }
              onSelect={(id) => chooseReplacement(replacing, id)}
              onClose={() => setReplacing(null)}
            />
          )}
          {weighing !== null &&
            (() => {
              const row = working.rows.find((r) => r.key === weighing)
              if (!row) return null
              const priced = priceRow(row)
              return (
                <GramsDialog
                  name={priced.name}
                  unit={priced.unit}
                  grams={priced.quantity > 0 ? priced.grams / priced.quantity : 0}
                  onSave={(grams, everywhere) => {
                    setWeighing(null)
                    void saveGrams(weighing, grams, everywhere)
                  }}
                  onCancel={() => setWeighing(null)}
                />
              )
            })()}
          {weighNote && (
            <p className="mt-4 rounded-[14px] bg-accent-soft px-3 py-2 font-sans text-[0.85rem] text-ink-soft">{weighNote}</p>
          )}
          {justAdded && effective.some((i) => i.name === justAdded) && (
            <div role="status" className="mt-4 rounded-[16px] bg-accent-soft px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="pt-1 font-sans text-[1rem] leading-snug text-ink">{say('{0} är tillagd. Ska den vara med i stegen?', justAdded)}</p>
                <button type="button" onClick={() => setJustAdded(null)} aria-label={say('Nej, stäng')} title={say('Nej, stäng')} className="size-9 shrink-0 rounded-full font-sans text-[1.2rem] text-ink-soft hover:bg-sunk hover:text-ink">×</button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => setStepEdit({ start: { food: justAdded, as: 'inStep' } })} className="min-h-11 rounded-[12px] border border-accent bg-paper px-4 font-sans text-[0.95rem] font-semibold text-accent hover:opacity-90">
                  {say('I ett steg som finns')}
                </button>
                <button type="button" onClick={() => setStepEdit({ start: { food: justAdded, as: 'ownStep' } })} className="min-h-11 rounded-[12px] border border-accent bg-paper px-4 font-sans text-[0.95rem] font-semibold text-accent hover:opacity-90">
                  {say('Som ett eget steg')}
                </button>
              </div>
            </div>
          )}
          {dirty && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={saveChanges}
                disabled={busy}
                className="border border-accent bg-accent font-semibold px-3 py-1.5 font-sans text-[0.85rem] text-paper transition-colors hover:opacity-90 disabled:opacity-50"
              >
                {say('Spara ändringar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorking(freshWorking(recipe))
                  setJustAdded(null)
                }}
                disabled={busy}
                className="border border-rule px-3 py-1.5 font-sans text-[0.85rem] text-ink-soft transition-colors hover:border-ink hover:text-ink disabled:opacity-50"
              >
                {say('Återställ')}
              </button>
              <span className="font-sans text-[0.85rem] text-ink-faint">
                {say('Ändringarna är bara på skärmen tills du sparar.')}
              </span>
            </div>
          )}
        </div>

        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-rule pb-2">
            <h2 className="wonk font-display text-2xl font-semibold text-ink">{say('Gör så här')}</h2>
            <CopyImageButton
              build={stepsCard}
              fileStem={() => `${recipe.id}-gor-sa-har${baked ? '' : `-${cookFor}-portioner`}`}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={cook} className="min-h-11 rounded-[12px] bg-accent px-5 font-sans text-[0.95rem] font-semibold text-paper hover:opacity-90">{say('Laga receptet')}</button>
            <button type="button" onClick={() => setStepEdit({ start: null })} className="min-h-11 rounded-[12px] border border-accent px-5 font-sans text-[0.95rem] font-semibold text-accent hover:bg-accent-soft">{say('Ändra stegen')}</button>
          </div>
          {hasMethods(recipe) && <MethodTabs method={method} onChange={setMethod} />}
          {smallSteps && <p className="mt-4 font-sans text-[0.9rem] text-ink-soft">{say('Laga-läget visar receptet i små steg med ett klipp till vart och ett.')}</p>}
          {stepClips && (
            <ClipsLine
              states={stepClips}
              asked={askClips || !!recipe.origin}
              busy={busy}
              onAsk={() => setAskClips(true)}
              onApproveAll={() =>
                void saveClips(new Map(stepClips.flatMap((s, i) => (s.state === 'suggested' ? [[planned[i]!.from!, s.clips] as const] : []))))
              }
            />
          )}
          {working.parts.marinade && <PartSteps title={PARTS.marinade.steps} part={working.parts.marinade} />}
          <ol className="mt-5 space-y-5">
            {steps.map((step, index) => (
              <li key={index} className="flex gap-4">
                <span className="numerals shrink-0 font-sans text-[0.8rem] font-semibold text-accent">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-sans text-[0.92rem] leading-relaxed text-ink">{step}</p>
                  {planned[index]!.hidden && <p className="mt-1 font-sans text-[0.9rem] text-ink-faint">{say('Visas inte i Laga-läget.')}</p>}
                  {stepClips && !planned[index]!.hidden && (
                    <StepClipRow
                      index={index}
                      state={stepClips[index]!}
                      side={clipSide}
                      busy={busy}
                      onOpen={() => setClipStep(index)}
                      onApprove={() => void saveClips(new Map([[planned[index]!.from!, stepClips[index]!.clips]]))}
                    />
                  )}
                </div>
              </li>
            ))}
          </ol>
          {working.parts.sauce && <PartSteps title={PARTS.sauce.steps} part={working.parts.sauce} />}
          {clipStep !== null && stepClips && planned[clipStep]?.from !== undefined && (
            <ClipDialog
              number={clipStep + 1}
              text={steps[clipStep]!}
              clips={stepClips[clipStep]!.clips}
              suggested={stepClips[clipStep]!.state === 'suggested'}
              before={stepClips.slice(0, clipStep).map((s) => s.clips)}
              side={clipSide}
              names={effective.map((i) => i.name)}
              busy={busy}
              onSave={(clips) => void saveClips(new Map([[planned[clipStep]!.from!, clips]]))}
              onClose={() => setClipStep(null)}
            />
          )}
          {stepEdit && (
            <StepEditor
              recipe={onScreen}
              method={method}
              pantry={pantry}
              shelves={shelves}
              side={clipSide}
              start={stepEdit.start}
              alsoRows={dirty}
              busy={busy}
              error={error}
              onSave={(next) => void saveSteps(next)}
              onClose={() => setStepEdit(null)}
            />
          )}

          {recipe.notes && (
            <div className="mt-8 rounded-[16px] bg-ochre-soft px-4 py-3">
              <h3 className="font-sans text-[0.8rem] font-semibold text-ochre">
                {say('Att tänka på')}
              </h3>
              <p className="mt-2 font-sans text-[0.85rem] leading-relaxed text-ink-soft">
                {recipe.notes}
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="mt-16 border-t border-rule pt-8">
        <div className="grid gap-8 md:grid-cols-[1fr_1fr]">
          <div>
            <h2 className="font-sans text-[0.8rem] font-semibold text-ink-faint">
              {say('Bild')}
            </h2>
            <p className="mt-2 font-sans text-[0.85rem] leading-relaxed text-ink-soft">
              <PhotoCredit recipe={recipe} />
            </p>
            <div className="mt-3 space-y-3">
              <button type="button" onClick={() => setPicking(true)} className="min-h-12 rounded-[14px] border border-ink-soft px-5 font-sans text-[1rem] font-semibold text-ink hover:border-ink">
                {recipe.image ? say('Byt bild') : say('Välj bild')}
              </button>
              <PhotoDropzone recipe={recipe} onUpdated={onUpdated} />
            </div>
          </div>

          <div>
            <h2 className="font-sans text-[0.8rem] font-semibold text-ink-faint">
              {say('Receptet')}
            </h2>
            <p className="mt-2 font-sans text-[0.85rem] leading-relaxed text-ink-soft">
              {say('Kalorierna kommer från {0} och förpackningarna. Tryck på Visa uträkning för att se hur varje rad är räknad. Markera receptet som kontrollerat när du har gått igenom siffrorna.', tablesNamed())}
            </p>

            <div className="mt-4">
              <Stars rating={recipe.meta.rating} onChange={setRating} disabled={busy} size="lg" />
            </div>

            {!breakfast && (
              <div className="mt-4">
                {kindDraft ? (
                  <div className="space-y-4 rounded-[18px] bg-raised px-5 py-4 shadow-[0_0_0_1px_var(--rule)]">
                    <KindSwitch baked={kindDraft.unit !== null} onChange={(b) => setKindDraft(b ? { count: recipe.servings, unit: recipe.makes ?? 'st' } : { count: recipe.makes ? 4 : recipe.servings, unit: null })} />
                    {(kindDraft.unit !== null || baked) && (
                      <div>
                        <p className="mb-2 font-sans text-[1rem] text-ink">{say('Hur många ger hela receptet?')}</p>
                        <MadeField key={String(kindDraft.unit === null)} count={kindDraft.count} unit={kindDraft.unit ?? 'portioner'} units={kindDraft.unit === null ? ['portioner'] : undefined} onChange={(count, unit) => setKindDraft({ count, unit: kindDraft.unit === null ? null : unit })} />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3">
                      <button type="button" disabled={busy || dirty} onClick={() => void saveKind(kindDraft)} className="min-h-11 rounded-[12px] bg-accent px-5 font-sans text-[1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-50">{say('Spara')}</button>
                      <button type="button" onClick={() => setKindDraft(null)} className="min-h-11 rounded-[12px] border border-ink-soft px-5 font-sans text-[1rem] text-ink hover:border-ink">{say('Avbryt')}</button>
                    </div>
                    {dirty && <p className="font-sans text-[0.95rem] text-ink-soft">{say('Spara eller återställ dina ändringar i ingredienserna först.')}</p>}
                  </div>
                ) : (
                  <p className="font-sans text-[1rem] text-ink">
                    {baked ? `${BAKNING}, ${inSentence(formatYield(recipe, recipe.servings))}` : MAT}.{' '}
                    <button type="button" onClick={() => setKindDraft({ count: recipe.servings, unit: recipe.makes ?? null })} className="font-semibold text-accent underline underline-offset-4">{say('Ändra')}</button>
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={toggleVerified}
                disabled={busy}
                className={`border px-3 py-1.5 font-sans text-[0.85rem] transition-colors disabled:opacity-50 ${
                  recipe.meta.verified
                    ? 'border-teal bg-teal text-paper'
                    : 'border-rule text-ink-soft hover:border-ink hover:text-ink'
                }`}
              >
                {recipe.meta.verified ? say('✓ Kontrollerad') : say('Markera som kontrollerad')}
              </button>

              <button
                type="button"
                onClick={() => setArchived(!recipe.meta.archived)}
                disabled={busy}
                title={recipe.meta.archived ? undefined : say('Lägg undan receptet; det finns kvar under Arkivet och kan tas tillbaka')}
                className="border border-rule px-3 py-1.5 font-sans text-[0.85rem] text-ink-soft transition-colors hover:border-ink hover:text-ink disabled:opacity-50"
              >
                {recipe.meta.archived ? say('Ta tillbaka') : say('Arkivera')}
              </button>

              {confirmDelete ? (
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={remove}
                    disabled={busy}
                    className="border border-accent bg-accent px-3 py-1.5 font-sans text-[0.85rem] text-paper disabled:opacity-50"
                  >
                    {say('Ta bort på riktigt')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="font-sans text-[0.85rem] text-ink-soft underline underline-offset-4"
                  >
                    {say('Avbryt')}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="font-sans text-[0.85rem] text-ink-faint underline decoration-from-font underline-offset-4 hover:text-accent"
                >
                  {say('Ta bort receptet')}
                </button>
              )}
            </div>

            <p className="numerals mt-4 font-sans text-[0.8rem] text-ink-faint">
              {say('Tillagt {0} · uppdaterat {1}', recipe.meta.createdAt, recipe.meta.updatedAt)}
            </p>

            {error && <p className="mt-3 font-sans text-[0.85rem] text-over">{error}</p>}
          </div>
        </div>
      </section>
    </article>
  )
}
