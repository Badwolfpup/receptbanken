import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { amountText } from '../amounts.ts'
import { loadGoods, loadShelves, pictureFood, removeOwnFood, replaceEverywhere, type ReplaceResult } from '../api.ts'
import { askConfirm, askPieceGrams } from '../ask.ts'
import { formatAmount, formatKcal } from '../format.ts'
import { inSentence, isSwedish, locale, say } from '../language.ts'
import { shopsNamed } from '../shops.ts'
import { parseShelfId, replacementOptions, shelvesFor } from '../pickerOptions.ts'
import { kindPicture, goodsPicture } from '../pictures.ts'
import { GOODS_HREF, goodsHref } from '../routing.ts'
import { sourceLabel, sourceUrl, type CatalogShelf, type Goods, type PantryIngredient } from '../schema.ts'
import { anyOf, goodsItems, sameExtra, searchItems, sortimentFood, type CatalogItem, type ExtraItem } from '../sortiment.ts'
import { useExtras } from '../useExtras.ts'
import { EmptyBox, EMPTY_BUTTON } from './EmptyBox.tsx'
import { OwnFoodDialog } from './OwnFoodDialog.tsx'
import { FoodPhotoPicker, Whose } from './PhotoPicker.tsx'
import { ProductPicker, Thumb } from './ProductPicker.tsx'

type Props = {
  pantry: readonly PantryIngredient[]
  /** The category that is open, by its name; null for all of them. */
  category: string | null
  /** Recipes and ingredients changed on disk (a product replaced everywhere); reload both. */
  onChanged: () => Promise<void>
}

/** The headings in the order one thinks of a shop; one not named here comes after them. */
const PARTS = [
  'Mejeri och ägg', 'Ost', 'Pålägg', 'Bröd', 'Kött och korv', 'Fisk och skaldjur', 'Frukt och grönt', 'Fryst', 'Torrvaror', 'Kryddor och smaksättning',
  'Bakning', 'Konserver', 'Såser', 'Taco och tex-mex', 'Dryck', 'Snacks och godis', 'Kakor och fikabröd', 'Hem och hygien',
]
const partRank = (part: string) => (PARTS.includes(part) ? PARTS.indexOf(part) : PARTS.length)
/** Rows of one category shown in a search before "Visa alla". */
const PREVIEW = 8

type Category = { name: string; part: string; items: CatalogItem[]; shelf?: CatalogShelf }

/**
 * Varor (2026-12-30, the user: one list, not ingredients and an assortment beside each other). Everything there is, each
 * thing once, in one category, which gives it its picture. Food is an ingredient to use in recipes; what is not eaten lies
 * under Hem och hygien. All of it can be put on the shopping list.
 */
export function GoodsView({ pantry, category, onChanged }: Props) {
  const [shelves, setShelves] = useState<readonly CatalogShelf[]>([])
  const [goods, setGoods] = useState<Goods['goods']>([])
  const [loaded, setLoaded] = useState(false)
  const [query, setQuery] = useState('')
  const [part, setPart] = useState<string | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [replacing, setReplacing] = useState<PantryIngredient | null>(null)
  const [result, setResult] = useState<{ from: string; to: string; changes: ReplaceResult } | null>(null)
  /** One of the user's own varor: a new one, called what was searched for, or one to be changed. */
  const [ownFood, setOwnFood] = useState<{ entry?: PantryIngredient } | null>(null)
  /** The vara a picture is being chosen for. */
  const [picturing, setPicturing] = useState<PantryIngredient | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { extras, add } = useExtras()

  useEffect(() => {
    Promise.all([loadShelves().then(setShelves), loadGoods().then(setGoods)])
      .catch((e: Error) => setMessage(e.message))
      .finally(() => setLoaded(true))
  }, [])

  const items = useMemo(() => (loaded ? [...sortimentFood(shelves, pantry, { unlisted: true }), ...goodsItems(goods, shelves)] : []), [loaded, shelves, pantry, goods])
  const categories = useMemo(() => {
    const all = new Map<string, Category>()
    for (const it of items) {
      const at = all.get(it.group)
      if (at) at.items.push(it)
      else all.set(it.group, { name: it.group, part: it.department ?? say('Övrigt'), items: [it], shelf: shelves.find((s) => s.id === it.shelf) })
    }
    for (const c of all.values()) c.items.sort((a, b) => a.item.name.localeCompare(b.item.name, locale()))
    return [...all.values()].sort((a, b) => partRank(a.part) - partRank(b.part) || a.part.localeCompare(b.part, locale()) || a.name.localeCompare(b.name, locale()))
  }, [items, shelves])
  const parts = [...new Set(categories.map((c) => c.part))]
  const open = categories.find((c) => c.name === category)
  const searching = query.trim() !== ''
  const empty = loaded && items.length === 0

  const entryOf = ({ item }: CatalogItem) => pantry.find((p) => p.id === item.pantryId)
  const pictureOf = (c: Category) => kindPicture(c.shelf?.kind) ?? goodsPicture(entryOf(c.items[0]!), c.items[0]!.item.kind)
  // A new bank has no pictures: a list of names rather than empty squares.
  const pictures = categories.some((c) => pictureOf(c))
  const onList = (item: ExtraItem) => extras.some((x) => sameExtra(x, item))
  const put = (item: ExtraItem) => add(item).catch((e: Error) => setMessage(say('Kunde inte lägga till: {0}', e.message)))

  const remove = async (entry: PantryIngredient) => {
    if (!(await askConfirm(say('Ta bort varan?'), say('{0} går inte att få tillbaka.', entry.name), say('Ta bort')))) return
    try {
      await removeOwnFood(entry.id)
      setMessage(say('{0} är borttagen.', entry.name))
      await onChanged()
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  /** Change the product behind an ingredient in every recipe that uses it, after a question: this rewrites recipe files. */
  const choose = async (entry: PantryIngredient, id: string, options: ReturnType<typeof replacementOptions>['options']) => {
    if (id === entry.id) return setReplacing(null)
    const option = options.find((o) => o.id === id)
    const ref = parseShelfId(id)
    const pieceGrams = ref && option?.askPieceGrams ? await askPieceGrams(option.name) : undefined
    if (pieceGrams === null) return
    const target = option?.name ?? id
    if (!(await askConfirm(say('Byta överallt?'), say('{0} byts mot {1} i alla recept och i frukosten. Mängderna behålls, kalorierna följer den nya produkten.', entry.name, target), say('Byt')))) return
    const changes = await replaceEverywhere(entry.id, ref ? { ...ref, pieceGrams } : { pantryId: id })
    await onChanged()
    setResult({ from: entry.name, to: changes.ingredient.name, changes })
    setReplacing(null)
  }
  const picker = (() => {
    if (!replacing) return null
    const { options, selected } = replacementOptions(replacing, replacing.defaultQuantity, replacing.units[0] ?? 'g', pantry, shelves)
    return (
      <ProductPicker
        title={say('Byt {0} i alla recept', inSentence(replacing.name))}
        options={options}
        selected={selected}
        onSelect={(id) => choose(replacing, id, options)}
        onClose={() => setReplacing(null)}
      />
    )
  })()

  const addButton = (item: ExtraItem, label = say('+ Inköpslistan')) => {
    const there = onList(item)
    return (
      <button
        type="button"
        disabled={there}
        onClick={() => void put(item)}
        aria-label={there ? undefined : say('Lägg {0} på inköpslistan', item.name)}
        className={`min-h-11 shrink-0 rounded-[12px] border px-3 font-sans text-[0.9rem] transition-colors ${
          there ? 'border-transparent bg-sunk text-ink-soft' : 'border-ink-soft text-ink hover:border-accent hover:bg-accent hover:text-paper'
        }`}
      >
        {there ? say('På listan') : label}
      </button>
    )
  }

  const row = (it: CatalogItem) => {
    const entry = entryOf(it)
    const shown = openKey === it.key
    const text = (
      <>
        <Thumb image={goodsPicture(entry, it.item.kind)} alt="" className="w-12 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block font-sans text-[1rem] leading-snug text-ink">{it.item.name}</span>
          {entry && <span className="numerals block font-sans text-[0.85rem] text-ink-soft">{say('{0} kcal/100 g', formatKcal(entry.per100g.kcal))}</span>}
          {it.elsewhere && <span className="block font-sans text-[0.8rem] text-ochre">{say('Inte på {0}', it.elsewhere)}</span>}
        </span>
      </>
    )
    return (
      <li key={it.key} className="border-b border-rule py-2">
        <div className="flex items-center gap-3">
          {entry ? (
            <button type="button" onClick={() => setOpenKey(shown ? null : it.key)} aria-expanded={shown} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left">
              {text}
            </button>
          ) : (
            <span className="flex min-h-12 min-w-0 flex-1 items-center gap-3">{text}</span>
          )}
          {addButton(it.item)}
        </div>
        {shown && entry && (
          <IngredientDetail
            ingredient={entry}
            onReplace={shelvesFor(entry, pantry, shelves).length > 0 ? () => setReplacing(entry) : undefined}
            onChange={entry.fdcDataType === 'Egen' || entry.fetched ? () => setOwnFood({ entry }) : undefined}
            onRemove={() => void remove(entry)}
            onPicture={() => setPicturing(entry)}
            onUnpicture={() => void pictureFood(entry.id, null).then(onChanged).catch((e: Error) => setMessage(e.message))}
          />
        )}
      </li>
    )
  }
  const rows = (list: readonly CatalogItem[]) => <ul className="grid items-start gap-x-8 md:grid-cols-2">{list.map(row)}</ul>

  /** "+ Yoghurt, vilken som helst": when which one does not matter. */
  const anyButton = (c: Category): ReactNode =>
    c.shelf && !c.shelf.mixed && c.items.length > 1 && !c.items.some((it) => it.item.name.toLowerCase() === c.name.toLowerCase())
      ? addButton(anyOf(c.shelf), say('+ Vilken som helst'))
      : null

  const found = searching ? searchItems(items, query) : []

  return (
    <div>
      {!empty && (
        <div className="flex flex-wrap items-center gap-3 border-b border-rule pb-4">
          <label className="relative min-w-[14rem] flex-1">
            <span className="sr-only">{say('Sök vara')}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={say('Sök vara: yoghurt, bacon, tandkräm…')}
              className="w-full border-0 border-b border-rule bg-transparent py-1.5 font-sans text-[1rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
          </label>
          <span className="numerals font-sans text-[0.9rem] text-ink-soft">{say('{0} varor', items.length)}</span>
          <button type="button" onClick={() => setOwnFood({})} className="min-h-11 rounded-[14px] border border-ink-soft px-5 font-sans text-[1rem] font-semibold text-ink hover:border-ink">
            {say('Lägg till egen vara')}
          </button>
        </div>
      )}

      {message && <p role="status" className="mt-6 rounded-[16px] bg-ochre-soft px-4 py-3 font-sans text-[1rem] text-ink">{message}</p>}
      {result && <Replaced {...result} onClose={() => setResult(null)} />}

      {searching ? (
        <>
          {found.length === 0 && (
            <p className="py-12 font-sans text-[1rem] text-ink-soft">{say('Ingen vara heter så. Med Lägg till egen vara hämtar du den från {0}, eller skriver av förpackningen.', shopsNamed())}</p>
          )}
          {found.map(({ group, items: list }) => (
            <section key={group} className="mt-8">
              <h2 className="flex items-baseline justify-between gap-4 border-b border-rule pb-1.5">
                <span className="font-display text-lg font-semibold text-ink">{group}</span>
                {list.length > PREVIEW && (
                  <a href={goodsHref(group)} onClick={() => setQuery('')} className="font-sans text-[0.9rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent">
                    {say('Visa alla {0}', list.length)}
                  </a>
                )}
              </h2>
              {rows(list.slice(0, PREVIEW))}
            </section>
          ))}
        </>
      ) : open ? (
        <section className="mt-6">
          <a href={GOODS_HREF} className="font-sans text-[1rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent">{say('← Alla varor')}</a>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {pictures && <Thumb image={pictureOf(open)} alt="" className="w-20 shrink-0" />}
            <h2 className="min-w-0 flex-1 font-display text-2xl font-semibold text-ink">{open.name}</h2>
            {anyButton(open)}
          </div>
          <div className="mt-4">{rows(open.items)}</div>
        </section>
      ) : empty ? (
        <EmptyBox title={say('Här är tomt än')}>
          <p>{say('När du lägger till ett recept sparas varorna i det här. Du kan också lägga till egna, från {0} eller från förpackningen.', shopsNamed())}</p>
          <button type="button" onClick={() => setOwnFood({})} className={EMPTY_BUTTON}>{say('Lägg till egen vara')}</button>
        </EmptyBox>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {[null, ...parts].map((name) => (
              <button
                key={name ?? ''}
                type="button"
                onClick={() => setPart(name)}
                aria-pressed={part === name}
                className={`min-h-9 rounded-full border px-3 font-sans text-[0.9rem] transition-colors ${
                  part === name ? 'border-accent bg-accent text-paper' : 'border-rule text-ink-soft hover:border-ink-soft hover:text-ink'
                }`}
              >
                {name ?? say('Alla')}
              </button>
            ))}
          </div>
          {parts.filter((name) => !part || part === name).map((name) => (
            <section key={name} className="mt-8">
              <h2 className="border-b border-rule pb-1.5 font-display text-lg font-semibold text-ink">{name}</h2>
              <ul className="mt-4 grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
                {categories.filter((c) => c.part === name).map((c) => (
                  <li key={c.name}>
                    <a href={goodsHref(c.name)} className="group block">
                      {pictures && <Thumb image={pictureOf(c)} alt="" />}
                      <span className="mt-1.5 block font-sans text-[0.95rem] leading-snug text-ink group-hover:text-accent">{c.name}</span>
                      <span className="numerals block font-sans text-[0.85rem] text-ink-soft">{c.items.length === 1 ? say('1 vara') : say('{0} varor', c.items.length)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {picker}
      {picturing && <FoodPhotoPicker food={picturing} onChosen={() => void onChanged()} onClose={() => setPicturing(null)} />}
      {ownFood && (
        <OwnFoodDialog
          {...ownFood}
          name={searching && found.length === 0 ? query : ''}
          onCancel={() => setOwnFood(null)}
          onSaved={(entry, recipes) => {
            setOwnFood(null)
            setMessage(say('{0} är sparad.{1}', entry.name, recipes === 1 ? ` ${say('Ett recept räknades om.')}` : recipes > 0 ? ` ${say('{0} recept räknades om.', recipes)}` : ''))
            setQuery(entry.name)
            void onChanged()
          }}
        />
      )}
    </div>
  )
}

/** What a product replaced everywhere did to each recipe. */
function Replaced({ from, to, changes, onClose }: { from: string; to: string; changes: ReplaceResult; onClose: () => void }) {
  return (
    <div className="mt-6 border border-accent p-3 font-sans text-[0.85rem] text-ink">
      <div className="flex items-baseline justify-between gap-3">
        <p>
          <strong>{from}</strong> → <strong>{to}</strong>
          {changes.recipes.length === 0 && changes.frukost === 0 && say(' — används inte i något recept än.')}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label={say('Stäng')}
          className="font-sans text-[1rem] leading-none text-ink-faint hover:text-accent"
        >
          ×
        </button>
      </div>
      {changes.recipes.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {changes.recipes.map((r) => (
            <li key={r.id} className="numerals flex justify-between gap-4 text-[0.8rem] text-ink-soft">
              <span>{r.title}</span>
              <span>
                {say('{0} → {1} kcal/portion', formatKcal(r.before), formatKcal(r.after))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {changes.frukost > 0 && (
        <p className="mt-1 text-[0.8rem] text-ink-soft">{say('Frukostlistan uppdaterad.')}</p>
      )}
    </div>
  )
}

/** What a dl weighs; 100 ml where nobody says dl. */
const poured = (density: number): [string, string] =>
  [isSwedish() ? '1 dl' : amountText(100, 'ml'), `${formatAmount(density * 100)} g`]

function IngredientDetail({ ingredient, onReplace, onChange, onRemove, onPicture, onUnpicture }: { ingredient: PantryIngredient; onReplace?: () => void; onChange?: () => void; onRemove: () => void; onPicture: () => void; onUnpicture: () => void }) {
  const { image } = ingredient
  const button = 'min-h-11 flex-1 rounded-[12px] border border-ink-soft px-3 font-sans text-[0.95rem] text-ink hover:border-ink'
  // Of the user's own only the calories are known.
  const rows: [string, string][] = onChange ? [
    ...(ingredient.pieceGrams ? [[amountText(1, 'st'), `${formatAmount(ingredient.pieceGrams)} g`] as [string, string]] : []),
    ...(ingredient.density ? [poured(ingredient.density)] : []),
  ] : [
    [say('Protein'), `${formatAmount(ingredient.per100g.protein)} g`],
    [say('Kolhydrater'), `${formatAmount(ingredient.per100g.carbs)} g`],
    [say('Fett'), `${formatAmount(ingredient.per100g.fat)} g`],
    [say('Mättat fett'), `${formatAmount(ingredient.per100g.satFat)} g`],
    [say('Fiber'), `${formatAmount(ingredient.per100g.fiber)} g`],
    [say('Socker'), `${formatAmount(ingredient.per100g.sugar)} g`],
    [say('Natrium'), `${formatAmount(ingredient.per100g.sodium)} mg`],
  ]

  return (
    <div className="mt-3 border-t border-rule pt-3">
      <div className="mb-3 flex gap-2">
        <button type="button" onClick={onPicture} className={button}>{image ? say('Byt bild') : say('Välj bild')}</button>
        {image && <button type="button" onClick={onUnpicture} className={button}>{say('Ta bort bilden')}</button>}
      </div>
      {onReplace && (
        <button
          type="button"
          onClick={onReplace}
          className="mb-3 w-full border-[1.5px] border-rule px-2 py-1 font-sans text-[0.8rem] text-ink hover:border-accent hover:bg-accent hover:text-paper"
        >
          {say('Byt produkt i alla recept')}
        </button>
      )}
      {onChange && (
        <div className="mb-3 flex gap-2">
          <button type="button" onClick={onChange} className={button}>{say('Ändra')}</button>
          <button type="button" onClick={onRemove} className={button}>{say('Ta bort varan')}</button>
        </div>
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
            {say('Mått')}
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

      {image && <p className="mt-3 font-sans text-[0.8rem] leading-relaxed text-ink-faint"><Whose image={image} /></p>}
      <p className="mt-3 font-sans text-[0.8rem] leading-relaxed text-ink-faint">
        {onChange ? (
          say('Egen vara, sparad {0}', ingredient.resolvedAt)
        ) : (
          <>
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
            {say(' · hämtad ')}
            {ingredient.resolvedAt}
          </>
        )}
      </p>
    </div>
  )
}
