import { useEffect, useMemo, useRef, useState } from 'react'
import { App as NativeApp } from '@capacitor/app'
import type { PlanEntry } from '../src/schema.ts'
import { shoppingList, type ShoppingDay } from '../src/shoppingList.ts'
import { sideNote, withSide } from '../src/serving.ts'
import { WEEKDAYS, dateLabel, fromIso, isoLocal, tonightDate, windowDays } from '../src/planDays.ts'
import {
  imageBase,
  installApp,
  installedVersion,
  latestApp,
  loadBasket,
  loadChoices,
  loadExtraQueue,
  loadHome,
  loadKnownExtras,
  loadKnownPlan,
  loadNotShopping,
  loadOwnAisles,
  loadRecentExtras,
  loadQueue,
  loadStored,
  saveBasket,
  saveChoices,
  saveExtraQueue,
  saveHome,
  saveKnownExtras,
  saveKnownPlan,
  saveNotShopping,
  saveOwnAisles,
  saveRecentExtras,
  saveQueue,
  sendExtraQueue,
  sendQueue,
  takePhoneOnlyExtras,
  update,
  type AppVersion,
  type Progress,
  type Stored,
} from './store.ts'
import { applyOps, queueOp, withShop, type Choice, type Placement, type PlanOp } from './plan.ts'
import { atHome, EMPTY_HOME, type Home } from './home.ts'
import { WeekView, type WeekDay } from './WeekView.tsx'
import { RecipeBrowser } from './RecipeBrowser.tsx'
import { RecipeSheet, type SheetDay } from './RecipeSheet.tsx'
import { HomeList } from './HomeList.tsx'
import { ShopList } from './ShopList.tsx'
import { AddItem } from './AddItem.tsx'
import {
  applyExtraOps,
  extraKey,
  extraLines,
  queueExtraOp,
  withRecent,
  type Extra,
  type ExtraOp,
  type RecentExtra,
} from './extras.ts'

/**
 * The phone app (docs/mobilapp-plan.html). Veckan is the start page: the PC's
 * plan, changed here too and sent back, plus dishes for "Någon dag". The ticked
 * dishes make the shopping list: Har hemma, then Handla. Everything is drawn from
 * the copy on the phone, so it works in the shop without a network.
 */

/** Typed once on the phone: the PC's address on the home network and the LAN port. */
const DEFAULT_ADDRESS = ''
const ADDRESS_KEY = 'receptbanken.address'

function savedAddress(): string {
  try {
    return localStorage.getItem(ADDRESS_KEY) ?? DEFAULT_ADDRESS
  } catch {
    return DEFAULT_ADDRESS
  }
}

const fetchedLabel = (iso: string): string =>
  new Date(iso).toLocaleString('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

type Sheet = { recipeId: string; current: Placement | null; suggested: Placement | null }

export function App() {
  const [address, setAddress] = useState(savedAddress)
  const [stored, setStored] = useState<Stored | null>(null)
  const [base, setBase] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [someday, setSomeday] = useState<Choice[]>([])
  const [known, setKnown] = useState<PlanEntry[] | null>(null)
  const [queue, setQueue] = useState<PlanOp[]>([])
  const [notShopping, setNotShopping] = useState<string[]>([])
  const [home, setHome] = useState<Home>(EMPTY_HOME)
  const [basket, setBasket] = useState<string[]>([])
  const [ownAisles, setOwnAisles] = useState<Record<string, string>>({})
  const [knownExtras, setKnownExtras] = useState<Extra[] | null>(null)
  const [extraQueue, setExtraQueue] = useState<ExtraOp[]>([])
  const [recentExtras, setRecentExtras] = useState<RecentExtra[]>([])
  const [adding, setAdding] = useState(false)
  const [browse, setBrowse] = useState<{ target: string | null } | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [showHome, setShowHome] = useState(false)
  const [showShop, setShowShop] = useState(false)
  const [version, setVersion] = useState<number | null>(null)
  const [newApp, setNewApp] = useState<AppVersion | null>(null)
  const [installing, setInstalling] = useState(false)
  const [installNote, setInstallNote] = useState<string | null>(null)

  useEffect(() => {
    void Promise.all([
      loadStored(),
      imageBase(),
      loadChoices(),
      installedVersion(),
      loadHome(),
      loadKnownPlan(),
      loadQueue(),
      loadNotShopping(),
      loadBasket(),
      loadOwnAisles(),
      loadKnownExtras(),
      loadExtraQueue(),
      takePhoneOnlyExtras(),
      loadRecentExtras(),
    ]).then(([pkg, url, saved, own, homeSaved, knownSaved, queued, skipped, basketSaved, aislesSaved, extrasKnown, extrasQueued, phoneOnly, recentSaved]) => {
      setKnownExtras(extrasKnown)
      // Extra varor from before the PC kept them are queued for it, once.
      let extraOps = extrasQueued
      for (const item of phoneOnly) extraOps = queueExtraOp(extraOps, { id: newId(), kind: 'put', item })
      extraQueueRef.current = extraOps
      setExtraQueue(extraOps)
      if (phoneOnly.length > 0) void saveExtraQueue(extraOps)
      setRecentExtras(recentSaved)
      setBasket(basketSaved)
      setOwnAisles(aislesSaved)
      setStored(pkg)
      setBase(url)
      setSomeday(saved)
      setVersion(own)
      setHome(homeSaved)
      setKnown(knownSaved)
      // Days' Handla ticks were kept here before the plan carried them: moved over once.
      let planOps = queued
      const dayKeys = skipped.filter((k) => k.startsWith('d:'))
      if (dayKeys.length > 0) {
        const today = isoLocal(new Date())
        const current = new Map(applyOps(knownSaved ?? pkg?.plan.entries ?? [], queued).map((e) => [e.date, e]))
        for (const key of dayKeys) {
          const entry = current.get(key.slice(2))
          if (entry && entry.date >= today && entry.shop !== false) {
            planOps = queueOp(planOps, { id: newId(), kind: 'put', entry: withShop(entry, false) })
          }
        }
        void saveQueue(planOps)
        void saveNotShopping(skipped.filter((k) => !k.startsWith('d:')))
      }
      setQueue(planOps)
      setNotShopping(skipped.filter((k) => !k.startsWith('d:')))
      setLoaded(true)
      queueRef.current = planOps
      if (planOps.length > 0 || extraOps.length > 0) void flush()
    })
    // flush reads refs only, so it is safe to call from here once.
  }, [])

  // -------------------------------------------------------------------------
  // The plan and the extra varor: changes applied here at once, queued, and sent
  // when the PC answers
  // -------------------------------------------------------------------------

  const queueRef = useRef<PlanOp[]>([])
  const extraQueueRef = useRef<ExtraOp[]>([])
  const addressRef = useRef(address)
  addressRef.current = address
  const flushing = useRef<Promise<void> | null>(null)

  const setQueued = (next: PlanOp[]) => {
    queueRef.current = next
    setQueue(next)
    void saveQueue(next)
  }

  const setExtraQueued = (next: ExtraOp[]) => {
    extraQueueRef.current = next
    setExtraQueue(next)
    void saveExtraQueue(next)
  }

  /** Send what is queued; changes made meanwhile wait for the next round. */
  function flush(): Promise<void> {
    if (flushing.current) return flushing.current
    const run = (async () => {
      const snapshot = queueRef.current
      if (snapshot.length > 0) {
        const { sent, entries } = await sendQueue(addressRef.current, snapshot)
        if (entries) {
          setKnown(entries)
          void saveKnownPlan(entries)
        }
        if (sent.length > 0) setQueued(queueRef.current.filter((op) => !sent.includes(op.id)))
      }
      const extraSnapshot = extraQueueRef.current
      if (extraSnapshot.length > 0) {
        const { sent, items } = await sendExtraQueue(addressRef.current, extraSnapshot)
        if (items) {
          setKnownExtras(items)
          void saveKnownExtras(items)
        }
        if (sent.length > 0) setExtraQueued(extraQueueRef.current.filter((op) => !sent.includes(op.id)))
      }
    })().finally(() => {
      flushing.current = null
    })
    flushing.current = run
    return run
  }

  const change = (op: PlanOp) => {
    setQueued(queueOp(queueRef.current, op))
    void flush()
  }

  const changeExtra = (op: ExtraOp) => {
    setExtraQueued(queueExtraOp(extraQueueRef.current, op))
    void flush()
  }

  const setSomedayList = (next: Choice[]) => {
    setSomeday(next)
    void saveChoices(next)
  }

  async function runInstall() {
    setInstalling(true)
    setInstallNote(null)
    try {
      const outcome = await installApp(address)
      if (outcome === 'permission') {
        setInstallNote('Tillåt Receptbanken att installera appar, gå tillbaka hit och tryck Installera igen.')
      }
    } catch (e) {
      setInstallNote(String(e instanceof Error ? e.message : e))
    } finally {
      setInstalling(false)
    }
  }

  async function runUpdate() {
    setUpdating(true)
    setError(null)
    setProgress(null)
    try {
      localStorage.setItem(ADDRESS_KEY, address)
    } catch {
      // Only a convenience; the update below is what matters.
    }
    // A newer app is looked for on its own, so a package that fails to arrive cannot
    // hide the update that might be its fix.
    try {
      const latest = await latestApp(address)
      setNewApp(latest && version !== null && latest.versionCode > version ? latest : null)
    } catch {
      // Reported by the package fetch below if the PC cannot be reached at all.
    }
    try {
      // The phone's changes go first, so the plan that comes back already has them.
      await flush()
      const pkg = await update(address, setProgress)
      setStored(pkg)
      setKnown(pkg.plan.entries)
      void saveKnownPlan(pkg.plan.entries)
      if (pkg.extras) {
        setKnownExtras(pkg.extras)
        void saveKnownExtras(pkg.extras)
      }
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e))
    } finally {
      setUpdating(false)
      setProgress(null)
    }
  }

  // The phone's back button closes what is on top before it leaves the app.
  const backRef = useRef<() => void>(() => {})
  backRef.current = () => {
    if (adding) setAdding(false)
    else if (sheet) setSheet(null)
    else if (showShop) setShowShop(false)
    else if (showHome) setShowHome(false)
    else if (browse) setBrowse(null)
    else void NativeApp.exitApp()
  }
  useEffect(() => {
    const handle = NativeApp.addListener('backButton', () => backRef.current())
    return () => void handle.then((h) => h.remove())
  }, [])

  // -------------------------------------------------------------------------

  const pantry = stored?.ingredients ?? []
  const shelves = stored?.shelves ?? []
  const extras = applyExtraOps(knownExtras ?? stored?.extras ?? [], extraQueue)
  const data = { pantry, shelves }
  const versions = useMemo(() => new Map(stored?.images.map((i) => [i.file, i.version])), [stored])
  const image = (file: string) => `${base}${file}?v=${versions.get(file) ?? ''}`
  const plannable = useMemo(
    () => (stored?.recipes ?? []).filter((r) => !r.meta.archived && !r.tags.includes('frukost')),
    [stored],
  )
  const byId = useMemo(() => new Map((stored?.recipes ?? []).map((r) => [r.id, r])), [stored])
  const entries = useMemo(
    () => new Map(applyOps(known ?? stored?.plan.entries ?? [], queue).map((e) => [e.date, e])),
    [known, stored, queue],
  )

  const now = new Date()
  const today = isoLocal(now)
  const tomorrow = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  const tonight = tonightDate(now, new Set(entries.keys()))
  const dates = tonight ? [tonight, ...windowDays(now)] : windowDays(now)
  const weekday = (date: string) => WEEKDAYS[fromIso(date).getDay()]!
  const weekDays: WeekDay[] = dates.map((date) => ({
    date,
    label: date === tonight ? 'I kväll' : date === today ? 'I dag' : date === tomorrow ? 'I morgon' : weekday(date).slice(0, 3),
    sub: date === today || date === tomorrow || date === tonight ? `${weekday(date).toLowerCase()} ${dateLabel(date)}` : dateLabel(date),
  }))
  const sheetDays: SheetDay[] = weekDays.map((d) => ({
    date: d.date,
    label: d.label.startsWith('I ') ? d.label : `${d.label} ${fromIso(d.date).getDate()}`,
  }))

  const shopping = (key: string) =>
    key.startsWith('d:') ? entries.get(key.slice(2))?.shop !== false : !notShopping.includes(key)
  const toggleShop = (key: string) => {
    if (key.startsWith('d:')) {
      const entry = entries.get(key.slice(2))
      if (entry) change({ id: newId(), kind: 'put', entry: withShop(entry, !shopping(key)) })
      return
    }
    const next = shopping(key) ? [...notShopping, key] : notShopping.filter((k) => k !== key)
    setNotShopping(next)
    void saveNotShopping(next)
  }

  // The ticked dishes, each with its portions and what it is eaten with, and the key of its tick.
  const ticked: (ShoppingDay & { key: string })[] = [
    ...dates.flatMap((date) => {
      const entry = entries.get(date)
      const recipe = entry && byId.get(entry.recipeId)
      const key = `d:${date}`
      return recipe && shopping(key)
        ? [{ key, recipe: withSide(recipe, entry.side, data), portions: entry.portions ?? 1 }]
        : []
    }),
    ...someday.flatMap((c) => {
      const recipe = byId.get(c.recipeId)
      const key = `r:${c.recipeId}`
      return recipe && shopping(key) ? [{ key, recipe: withSide(recipe, c.side, data), portions: c.portions }] : []
    }),
  ]
  const shoppingDays: ShoppingDay[] = ticked
  const lines = shoppingList(shoppingDays, pantry)
  const dishCount = shoppingDays.length

  const removeExtra = (itemId: string) => changeExtra({ id: newId(), kind: 'delete', itemId })
  const addExtra = (item: RecentExtra, amount: string | undefined) => {
    changeExtra({ id: newId(), kind: 'put', item: { ...item, id: newId(), ...(amount ? { amount } : {}) } })
    const recent = withRecent(recentExtras, item)
    setRecentExtras(recent)
    void saveRecentExtras(recent)
  }
  // Extras go straight to Handla; with no dish ticked there is nothing to check at home.
  const startShopping = () => (dishCount > 0 ? setShowHome(true) : setShowShop(true))

  /**
   * The trip is over: the basket and this trip's Har hemma exceptions go, and the
   * dishes shopped for are unticked so the next list does not buy them again — a
   * day's on its plan entry, so the PC sees it too.
   */
  const finishTrip = () => {
    for (const x of extras) if (basket.includes(extraKey(x))) removeExtra(x.id)
    setBasket([])
    void saveBasket([])
    const nextHome = { ...home, home: [], buy: [] }
    setHome(nextHome)
    void saveHome(nextHome)
    for (const t of ticked) {
      const entry = t.key.startsWith('d:') ? entries.get(t.key.slice(2)) : undefined
      if (entry) change({ id: newId(), kind: 'put', entry: withShop(entry, false) })
    }
    const next = [...new Set([...notShopping, ...ticked.filter((t) => t.key.startsWith('r:')).map((t) => t.key)])]
    setNotShopping(next)
    void saveNotShopping(next)
    setShowShop(false)
    setShowHome(false)
  }

  /** Where each recipe already is, for the browser's card corner. */
  const placedAt = new Map<string, string[]>()
  for (const d of weekDays) {
    const entry = entries.get(d.date)
    if (entry) placedAt.set(entry.recipeId, [...(placedAt.get(entry.recipeId) ?? []), d.label])
  }
  for (const c of someday) placedAt.set(c.recipeId, [...(placedAt.get(c.recipeId) ?? []), 'Någon dag'])

  const takenBy = new Map([...entries].map(([date, e]) => [date, e.title]))

  /** Save from the recipe sheet: move or add the dish, with its portions and side. */
  const place = (recipeId: string, from: Placement | null, to: Placement, portions: number, side: string | undefined) => {
    const recipe = byId.get(recipeId)
    if (!recipe) return
    // A dish already shopped for stays unticked wherever it goes.
    const shopped = from === 'someday' ? !shopping(`r:${recipeId}`) : from ? entries.get(from.date)?.shop === false : false
    if (to === 'someday' && shopped && shopping(`r:${recipeId}`)) toggleShop(`r:${recipeId}`)
    let nextSomeday = someday
    if (from && from !== 'someday' && (to === 'someday' || to.date !== from.date)) {
      change({ id: newId(), kind: 'delete', date: from.date })
    }
    if (from === 'someday' && to !== 'someday') nextSomeday = nextSomeday.filter((c) => c.recipeId !== recipeId)
    if (to === 'someday') {
      const choice: Choice = { recipeId, portions, ...(side ? { side } : {}) }
      nextSomeday = nextSomeday.some((c) => c.recipeId === recipeId)
        ? nextSomeday.map((c) => (c.recipeId === recipeId ? choice : c))
        : [...nextSomeday, choice]
    } else {
      const entry: PlanEntry = {
        date: to.date,
        recipeId,
        title: recipe.title,
        ...(portions !== 1 ? { portions } : {}),
        ...(side ? { side } : {}),
        ...(shopped ? { shop: false as const } : {}),
      }
      change({ id: newId(), kind: 'put', entry })
    }
    if (nextSomeday !== someday) setSomedayList(nextSomeday)
  }

  const remove = (recipeId: string, from: Placement) => {
    if (from === 'someday') setSomedayList(someday.filter((c) => c.recipeId !== recipeId))
    else change({ id: newId(), kind: 'delete', date: from.date })
  }

  const sheetRecipe = sheet ? byId.get(sheet.recipeId) : undefined
  const sheetStart = (() => {
    if (!sheet) return { portions: 1, side: undefined }
    const from = sheet.current
    if (from === 'someday') {
      const c = someday.find((x) => x.recipeId === sheet.recipeId)
      return { portions: c?.portions ?? 1, side: c?.side }
    }
    if (from) {
      const e = entries.get(from.date)
      return { portions: e?.portions ?? 1, side: e?.side }
    }
    return { portions: 1, side: undefined }
  })()
  const pending = queue.length + extraQueue.length

  return (
    <>
      <main className="pt-safe px-4 pb-28">
        <header className="flex items-center justify-between gap-3 pt-4">
          <h1 className="wonk font-display text-[1.9rem] leading-none font-semibold text-ink">Veckan</h1>
          <button
            type="button"
            onClick={runUpdate}
            disabled={updating}
            className="border border-ink px-3 py-2 font-sans text-[0.8rem] text-ink disabled:opacity-40"
          >
            Uppdatera
          </button>
        </header>
        <p className="mt-2 font-sans text-[0.78rem] text-ink-faint">
          {updating
            ? progress && progress.total > 0
              ? `Bilder ${progress.done} av ${progress.total}`
              : 'Hämtar…'
            : stored
              ? `Hämtat ${fetchedLabel(stored.fetchedAt)}`
              : loaded && 'Inget hämtat än. Tryck Uppdatera hemma på wifi.'}
          {pending > 0 && ` · ${pending} ${pending === 1 ? 'ändring' : 'ändringar'} väntar på datorn`}
        </p>
        {error && <p className="mt-1 font-sans text-[0.8rem] break-words whitespace-pre-wrap text-accent">{error}</p>}
        {newApp && (
          <div className="mt-3 flex items-center justify-between gap-3 border border-accent bg-accent-soft px-3 py-2.5">
            <span className="font-sans text-[0.85rem] text-ink">Ny version av appen finns.</span>
            <button
              type="button"
              onClick={runInstall}
              disabled={installing}
              className="shrink-0 bg-accent px-3 py-2 font-sans text-[0.8rem] text-paper disabled:opacity-50"
            >
              {installing ? 'Hämtar…' : 'Installera'}
            </button>
          </div>
        )}
        {installNote && <p className="mt-1 font-sans text-[0.8rem] break-words text-ink-soft">{installNote}</p>}
        {(error || !stored) && loaded && (
          <label className="mt-3 block font-sans text-[0.75rem] text-ink-soft">
            Datorns adress
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              inputMode="url"
              placeholder="t.ex. 192.168.0.10:8274"
              className="mt-1 block w-full border border-ink-faint bg-raised px-3 py-2 font-sans text-[1rem] text-ink"
            />
          </label>
        )}

        {stored && (
          <div className="mt-4">
            <WeekView
              days={weekDays}
              entries={entries}
              someday={someday}
              extras={extras}
              byId={byId}
              image={image}
              sideNote={(side) => sideNote(side, data)}
              shopping={shopping}
              onToggleShop={toggleShop}
              onOpenDay={(date) =>
                setSheet({ recipeId: entries.get(date)!.recipeId, current: { date }, suggested: null })
              }
              onPickDay={(date) => setBrowse({ target: date })}
              onOpenSomeday={(recipeId) => setSheet({ recipeId, current: 'someday', suggested: null })}
              onAdd={() => setBrowse({ target: null })}
              onAddItem={() => setAdding(true)}
              onRemoveItem={removeExtra}
            />
          </div>
        )}
        {version !== null && (
          <p className="numerals mt-8 text-center font-sans text-[0.7rem] text-ink-faint">Appversion {version}</p>
        )}
      </main>

      {stored && (
        <button
          type="button"
          onClick={startShopping}
          disabled={dishCount === 0 && extras.length === 0}
          className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-ink bg-ink text-paper disabled:opacity-60"
        >
          <span className="flex items-center justify-between px-4 py-3.5 font-sans text-[0.95rem]">
            <span>
              {dishCount === 0 && extras.length === 0
                ? 'Inget att handla till'
                : `${dishCount > 0 ? 'Har hemma' : 'Handla'} · ` +
                  [
                    dishCount > 0 ? `${dishCount} ${dishCount === 1 ? 'rätt' : 'rätter'}` : null,
                    extras.length > 0 ? `${extras.length} ${extras.length === 1 ? 'vara' : 'varor'}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </span>
            <span aria-hidden="true">›</span>
          </span>
        </button>
      )}

      {browse && (
        <RecipeBrowser
          recipes={plannable}
          image={image}
          title={
            browse.target
              ? `Välj rätt till ${weekday(browse.target).toLowerCase()} ${dateLabel(browse.target)}`
              : 'Lägg till recept'
          }
          placedAt={placedAt}
          onOpen={(recipeId) =>
            setSheet({ recipeId, current: null, suggested: browse.target ? { date: browse.target } : null })
          }
          onClose={() => setBrowse(null)}
        />
      )}

      {showHome && (
        <HomeList
          lines={lines}
          pantry={pantry}
          home={home}
          image={image}
          extraCount={extras.length}
          onHome={(next) => {
            setHome(next)
            void saveHome(next)
          }}
          onShop={() => setShowShop(true)}
          onClose={() => setShowHome(false)}
        />
      )}

      {showShop && (
        <ShopList
          lines={[...lines.filter((l) => !atHome(home, l)), ...extraLines(extras, pantry)]}
          pantry={pantry}
          aisles={stored?.aisles ?? null}
          ownAisles={ownAisles}
          basket={basket}
          image={image}
          onBasket={(next) => {
            setBasket(next)
            void saveBasket(next)
          }}
          onAisle={(key, aisle) => {
            const next = { ...ownAisles, [key]: aisle }
            setOwnAisles(next)
            void saveOwnAisles(next)
          }}
          onAdd={() => setAdding(true)}
          onDone={finishTrip}
          onClose={() => setShowShop(false)}
        />
      )}

      {adding && (
        <AddItem
          pantry={pantry}
          shelves={shelves}
          goods={stored?.goods ?? []}
          recent={recentExtras}
          image={image}
          onAdd={addExtra}
          onClose={() => setAdding(false)}
        />
      )}

      {sheet && sheetRecipe && (
        <RecipeSheet
          key={`${sheet.recipeId}-${JSON.stringify(sheet.current)}`}
          recipe={sheetRecipe}
          pantry={pantry}
          shelves={shelves}
          image={image}
          days={sheetDays}
          takenBy={takenBy}
          current={sheet.current}
          suggested={sheet.suggested}
          portions={sheetStart.portions}
          side={sheetStart.side}
          onSave={(to, portions, side) => {
            place(sheet.recipeId, sheet.current, to, portions, side)
            setSheet(null)
            setBrowse(null)
          }}
          onRemove={() => {
            if (sheet.current) remove(sheet.recipeId, sheet.current)
            setSheet(null)
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}
