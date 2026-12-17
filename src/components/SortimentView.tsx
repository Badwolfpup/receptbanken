import { useEffect, useMemo, useState } from 'react'
import { loadGoods, loadShelves, imageSrc } from '../api.ts'
import type { CatalogShelf, Goods, PantryIngredient } from '../schema.ts'
import { brandNames, goodsItems, searchItems, sortimentFood, type CatalogItem } from '../sortiment.ts'
import { sameItem, useExtras } from '../useExtras.ts'

type Props = {
  /** Saved ingredients: each on its shelf, in its saved form, so nothing shows twice. */
  pantry: readonly PantryIngredient[]
}

type Tab = 'mat' | 'hem'

/** Cards shown per shelf before "Visa alla". */
const PREVIEW = 8
/** A shelf with this many products or fewer goes under the Övrigt chip. */
const SMALL_SHELF = 5
const OTHER = 'Övrigt'

/**
 * Sortiment (2026-10-30, the user): what can go on the shopping list besides the
 * saved ingredients. **Mat**: every shelf product, by shelf, where the brand is a choice (glass,
 * yoghurt, bröd), with the saved ingredients on the shelves they belong to (sortimentFood;
 * 2026-11-01: one place to find anything to buy; no nutrition here, Ingredienser has it). **Hem och hygien**: varor whose brand
 * does not matter (tandkräm, toapapper), one card per kind. A card puts it on the
 * shopping list, shared with the phone. What the user's own Willys does not sell
 * (data/butik.json) is left out unless asked for.
 */
export function SortimentView({ pantry }: Props) {
  const [tab, setTab] = useState<Tab>('mat')
  const [shelves, setShelves] = useState<CatalogShelf[]>([])
  const [goods, setGoods] = useState<Goods['goods']>([])
  /** Show the shelf products the user's store does not sell too. */
  const [everywhere, setEverywhere] = useState(false)
  const [query, setQuery] = useState('')
  /** The chip chosen (a shelf, a department or Övrigt), and the shelf within a department. */
  const [shelf, setShelf] = useState<string | null>(null)
  const [part, setPart] = useState<string | null>(null)
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  /** The Märke and Egenskaper chips chosen, for the shelf named by `key`. */
  const [filters, setFilters] = useState<{ key: string; brands: ReadonlySet<string>; tags: ReadonlySet<string> }>({
    key: '',
    brands: new Set(),
    tags: new Set(),
  })
  const { extras, add } = useExtras()

  useEffect(() => {
    loadShelves().then(setShelves, (e: Error) => setError(e.message))
    loadGoods().then(setGoods, (e: Error) => setError(e.message))
  }, [])

  // Varor with a department of their own (bakpulver under Bakning) are food; the rest Hem och hygien.
  const allGoods = useMemo(() => goodsItems(goods), [goods])
  const allFood = useMemo(
    () => [...sortimentFood(shelves, pantry), ...allGoods.filter((it) => it.department)],
    [shelves, pantry, allGoods],
  )
  const food = useMemo(() => (everywhere ? allFood : allFood.filter((it) => !it.elsewhere)), [allFood, everywhere])
  const elsewhere = allFood.filter((it) => it.elsewhere)
  const home = useMemo(() => allGoods.filter((it) => !it.department), [allGoods])
  const items = tab === 'mat' ? food : home

  /** Shelf names with how many products each brings, alphabetical, a department's together (its loose things first). */
  const groupCounts = useMemo(() => {
    const counts = new Map<string, { name: string; count: number; department?: string }>()
    for (const it of food) {
      const at = counts.get(it.group)
      if (at) at.count++
      else counts.set(it.group, { name: it.group, count: 1, ...(it.department ? { department: it.department } : {}) })
    }
    return [...counts.values()].sort(
      (a, b) =>
        (a.department ?? a.name).localeCompare(b.department ?? b.name, 'sv') ||
        Number(b.name === b.department) - Number(a.name === a.department) ||
        a.name.localeCompare(b.name, 'sv'),
    )
  }, [food])
  // A department (Bakning) is one chip, and the small shelves (fisksås, citronsaft) share one, so the row stays readable.
  const small = (g: { count: number; department?: string }) => !g.department && g.count <= SMALL_SHELF
  const chips = useMemo(() => {
    const counts = new Map<string, number>()
    for (const g of groupCounts) {
      const name = g.department ?? g.name
      if (!small(g)) counts.set(name, (counts.get(name) ?? 0) + g.count)
    }
    const other = groupCounts.filter(small).reduce((sum, g) => sum + g.count, 0)
    return other > 0 ? [...counts, [OTHER, other] as const] : [...counts]
  }, [groupCounts])
  const inView = groupCounts.filter(
    (g) => !shelf || shelf === (g.department ?? g.name) || (shelf === OTHER && small(g)),
  )
  /** The chosen department's shelves, as a second row of chips. */
  const parts = shelf && inView.some((g) => g.department === shelf) ? inView : []

  const found: { group: string; items: CatalogItem[] }[] = query.trim()
    ? searchItems(items, query)
    : tab === 'hem'
      ? [{ group: 'Hem och hygien', items: [...home].sort((a, b) => a.item.name.localeCompare(b.item.name, 'sv')) }]
      : inView
          .filter((g) => !part || g.name === part)
          .map(({ name }) => ({
            group: name,
            items: food.filter((it) => it.group === name).sort((a, b) => a.item.name.localeCompare(b.item.name, 'sv')),
          }))

  /*
   * One shelf in view (its chip, or a search that only finds it): its own chips,
   * Märke (any of those chosen) and Egenskaper (all of those chosen). They are
   * kept per shelf, so another shelf starts unfiltered.
   */
  const single = found.length === 1 && found[0]!.items.some((it) => it.tags) ? found[0]! : null
  const filterKey = single?.group ?? ''
  const chosenBrands = filters.key === filterKey ? filters.brands : new Set<string>()
  const chosenTags = filters.key === filterKey ? filters.tags : new Set<string>()
  const brandOf = useMemo(() => brandNames(single?.items.flatMap((it) => (it.brand ? [it.brand] : [])) ?? []), [single])
  const brandMatch = (it: CatalogItem, brands: ReadonlySet<string>) =>
    brands.size === 0 || (it.brand !== undefined && brands.has(brandOf.get(it.brand) ?? it.brand))
  const tagMatch = (it: CatalogItem, tags: ReadonlySet<string>) => [...tags].every((t) => it.tags?.includes(t))
  const toggle = (kind: 'brands' | 'tags', value: string) => {
    const current = kind === 'brands' ? chosenBrands : chosenTags
    const next = new Set(current)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    setFilters({ key: filterKey, brands: kind === 'brands' ? next : chosenBrands, tags: kind === 'tags' ? next : chosenTags })
  }
  const countBy = (values: (it: CatalogItem) => string[], pool: CatalogItem[]) => {
    const counts = new Map<string, number>()
    for (const it of pool) for (const v of new Set(values(it))) counts.set(v, (counts.get(v) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv'))
  }
  // Each row is counted against the other row's choice, so a chip says what choosing it would leave.
  const brandChips = single
    ? countBy((it) => (it.brand ? [brandOf.get(it.brand) ?? it.brand] : []), single.items.filter((it) => tagMatch(it, chosenTags)))
    : []
  const tagChips = single
    ? countBy((it) => it.tags ?? [], single.items.filter((it) => brandMatch(it, chosenBrands) && tagMatch(it, chosenTags)))
    : []
  const groups = single
    ? [{ ...single, items: single.items.filter((it) => brandMatch(it, chosenBrands) && tagMatch(it, chosenTags)) }]
    : found

  const onList = (item: CatalogItem) => extras.filter((x) => sameItem(x, item.item)).length
  const put = (item: CatalogItem) =>
    add(item.item).catch((e: Error) => setError(`Kunde inte lägga till: ${e.message}`))

  const tabButton = (id: Tab, label: string, count: number) => (
    <button
      type="button"
      onClick={() => {
        setTab(id)
        setShelf(null)
        setPart(null)
      }}
      className={`rounded-full px-4 py-1.5 font-sans text-[0.95rem] ${
        tab === id ? 'bg-accent font-semibold text-paper' : 'text-ink-soft hover:bg-sunk hover:text-ink'
      }`}
    >
      {label} <span className="numerals text-[0.85rem] opacity-70">{count}</span>
    </button>
  )

  const chip = (name: string, count: number, on: boolean, onClick: () => void) => (
    <button
      key={name}
      type="button"
      onClick={onClick}
      className={`border px-2.5 py-1 font-sans text-[0.85rem] transition-colors ${
        on ? 'border-accent bg-accent text-paper' : 'border-rule text-ink-soft hover:border-ink-soft hover:text-ink'
      }`}
    >
      {name}
      <span className="ml-1.5 opacity-55">{count}</span>
    </button>
  )

  return (
    <div>
      <div className="flex gap-1">
        {tabButton('mat', 'Mat', food.length)}
        {tabButton('hem', 'Hem och hygien', home.length)}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-rule pb-4">
        <label className="relative min-w-[14rem] flex-1">
          <span className="sr-only">Sök i sortimentet</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'mat' ? 'Sök: glass, vanilj, Arla…' : 'Sök: tandkräm, påsar…'}
            className="w-full border-0 border-b border-rule bg-transparent py-1.5 font-sans text-[0.95rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
        </label>
        {elsewhere.length > 0 && tab === 'mat' && (
          <label className="flex items-center gap-1.5 font-sans text-[0.85rem] text-ink-soft">
            <input type="checkbox" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} className="accent-accent" />
            Visa även det {elsewhere[0]!.elsewhere} inte har ({elsewhere.length})
          </label>
        )}
        <span className="font-sans text-[0.85rem] text-ink-soft">
          {extras.length} {extras.length === 1 ? 'vara' : 'varor'} på inköpslistan
        </span>
      </div>

      {error && <p className="mt-3 font-sans text-[0.85rem] text-over">{error}</p>}

      {tab === 'mat' && !query.trim() && (
        <div className="mt-4 flex flex-wrap gap-2">
          {chips.map(([name, count]) =>
            chip(name, count, shelf === name, () => {
              setShelf(shelf === name ? null : name)
              setPart(null)
            }),
          )}
        </div>
      )}

      {tab === 'mat' && !query.trim() && parts.length > 1 && (
        <div className="mt-4 flex flex-wrap items-baseline gap-2">
          <span className="w-24 shrink-0 font-sans text-[0.8rem] text-ink-faint">{shelf}</span>
          {parts.map((g) =>
            chip(g.name === shelf ? 'Blandat' : g.name, g.count, part === g.name, () => setPart(part === g.name ? null : g.name)),
          )}
        </div>
      )}

      {groups.length === 0 && query.trim() && (
        <p className="py-12 font-sans text-[0.9rem] text-ink-soft">Inget i sortimentet matchar.</p>
      )}

      {single &&
        (
          [
            ['Märke', 'brands', brandChips, chosenBrands],
            ['Egenskaper', 'tags', tagChips, chosenTags],
          ] as const
        ).map(([label, kind, list, chosen]) =>
          list.length > 1 || chosen.size > 0 ? (
            <div key={kind} className="mt-4 flex flex-wrap items-baseline gap-2">
              <span className="w-24 shrink-0 font-sans text-[0.8rem] text-ink-faint">{label}</span>
              {[...list, ...[...chosen].filter((v) => !list.some(([n]) => n === v)).map((v) => [v, 0] as const)].map(
                ([name, count]) => chip(name, count, chosen.has(name), () => toggle(kind, name)),
              )}
            </div>
          ) : null,
        )}

      {groups.map(({ group, items: found }) => {
        const all = open.has(group) || (part ?? shelf) === group || tab === 'hem' || query.trim() !== ''
        const shown = all ? found : found.slice(0, PREVIEW)
        return (
          <section key={group} className="mt-8">
            <h2 className="flex items-baseline justify-between border-b border-rule pb-1.5">
              <span className="font-display text-lg font-semibold text-ink">{group}</span>
              <span className="numerals font-sans text-[0.85rem] text-ink-faint">{found.length}</span>
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
              {shown.map((it) => {
                const count = onList(it)
                return (
                  <li key={it.key} className="flex flex-col">
                    <div className="aspect-square overflow-hidden bg-white">
                      {it.picture ? (
                        <img src={imageSrc(it.picture.file)} alt="" loading="lazy" className="h-full w-full object-contain p-2" />
                      ) : (
                        <div className="h-full w-full bg-rule/40" />
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 min-h-[2lh] font-sans text-[0.82rem] leading-snug text-ink" title={it.item.name}>
                      {it.item.name}
                    </p>
                    {it.detail && <p className="font-sans text-[0.8rem] text-ink-faint">{it.detail}</p>}
                    {it.elsewhere && <p className="font-sans text-[0.8rem] text-ochre">Inte på {it.elsewhere}</p>}
                    <button
                      type="button"
                      onClick={() => void put(it)}
                      className={`mt-1.5 border px-2 py-1 font-sans text-[0.8rem] transition-colors ${
                        count > 0
                          ? 'border-accent text-accent hover:bg-accent hover:text-paper'
                          : 'border-ink text-ink hover:border-accent hover:bg-accent hover:text-paper'
                      }`}
                    >
                      {count > 0 ? `På listan${count > 1 ? ` ×${count}` : ''} · en till` : '+ Inköpslistan'}
                    </button>
                  </li>
                )
              })}
            </ul>
            {!all && found.length > PREVIEW && (
              <button
                type="button"
                onClick={() => setOpen(new Set([...open, group]))}
                className="mt-3 font-sans text-[0.85rem] text-ink-soft underline decoration-from-font underline-offset-4 hover:text-accent"
              >
                Visa alla {found.length}
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}
