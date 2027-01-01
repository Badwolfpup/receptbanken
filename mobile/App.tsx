import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { MEALS, withMeal, type Meal, type PlanEntry, type Recipe } from '../src/schema.ts'
import type { Method } from '../src/method.ts'
import { formatBuy, shoppingList, type ShoppingDay } from '../src/shoppingList.ts'
import { together } from '../src/together.ts'
import { sideNote, withSide } from '../src/serving.ts'
import { isFreeText, sameExtra } from '../src/sortiment.ts'
import { dayIn, dateLabel, fromIso, isoLocal, shortDay, tonightDate, weekdayIn, windowDays } from '../src/planDays.ts'
import {
  installApp,
  installedVersion,
  latestApp,
  loadLink,
  loadBasket,
  loadCooking,
  loadChoices,
  loadHome,
  loadNotShopping,
  loadOwnAisles,
  loadOwnAislesCitygross,
  loadShop,
  loadRecentExtras,
  saveBasket,
  saveLink,
  saveCooking,
  saveChoices,
  saveHome,
  saveNotShopping,
  saveOwnAisles,
  saveOwnAislesCitygross,
  saveShop,
  saveRecentExtras,
  type AppVersion,
} from './store.ts'
import { aislesFor, shopsOf, type Shop } from './stores.ts'
import { placementOfKey, withShop, type Choice, type Placement } from './plan.ts'
import { atHome, EMPTY_HOME, type Home } from './home.ts'
import { WeekView, type WeekDay } from './WeekView.tsx'
import { RecipeBrowser } from './RecipeBrowser.tsx'
import { RecipeSheet, type SheetDay } from './RecipeSheet.tsx'
import { HomeList } from './HomeList.tsx'
import { ShopList, ShopPicker } from './ShopList.tsx'
import { ExtraList } from './ExtraList.tsx'
import { Menu, type Tab } from './Menu.tsx'
import { AddItem } from './AddItem.tsx'
import { EditExtra } from './EditExtra.tsx'
import { CookMode } from './CookMode.tsx'
import { phoneKit } from './phoneKit.ts'
import { setCookOpener } from '../src/cook.ts'
import { askConfirm } from '../src/ask.ts'
import { cookPages, cookSteps, cookingOver, mergeTimers, startCooking, type Cooking } from './cooking.ts'
import { connect, hostPort, LinkError, reach, useLink as holdLink, type Link } from './link.ts'
import { ScanCode } from './ScanCode.tsx'
import { onTimers, stopTimers } from './timers.ts'
import { More } from './More.tsx'
import { takeOver } from './old.ts'
import { onBank, openBank, pictureUrl, readLists, readPackage, type Package } from './bank/index.ts'
import { forgetLast, syncBank, waiting, type Progress } from './bank/sync.ts'
import { View } from '../src/App.tsx'
import { AskHost } from '../src/components/AskHost.tsx'
import { FirstRun } from '../src/components/FirstRun.tsx'
import { onBreakfastPage } from '../src/aiOn.ts'
import { readAi } from '../src/ai.ts'
import { AiBar } from '../src/components/AiView.tsx'
import { ChangeHost } from '../src/components/ChangeRecipe.tsx'
import { FIND_HREF, recipeHref, useRoute } from '../src/routing.ts'
import { useTheme } from '../src/theme.ts'
import { isFirstTime, loadSettings, useSettings, usualPortions } from '../src/settings.ts'
import {
  extraKey,
  extraLines,
  inBasket,
  renameAisle,
  withRecent,
  type Extra,
  type RecentExtra,
  type ShopLine,
} from './extras.ts'
import { locale, say } from '../src/language.ts'
import { Working } from '../src/components/Working.tsx'

/**
 * The phone app (docs/mobilapp-plan.html), five pages in a menu at the bottom (2026-12-29).
 * Veckan is the start page: the PC's plan, changed here too and sent back, plus dishes for
 * "Någon dag". The ticked dishes make the shopping list under Handla: Har hemma, then I
 * butiken. The whole bank is on the phone (mobile/bank/), so everything works without a
 * network and without a computer; the program's own pages are shown for what is not special
 * to a phone, one at a time in place of the tabs (by address, src/routing.ts).
 */

/** The address typed in before there was a code: until the phone is connected, a mended app is still found there. */
const ADDRESS_KEY = 'receptbanken.address'
/** ISO time of the last sync, also when there was nothing new. */
const SYNCED_KEY = 'receptbanken.synkad'
/** The day the whole network was last searched for the computer unasked: once a day is enough. */
const SEARCHED_KEY = 'receptbanken.letade'
/** Which half of Handla was shown last: closed in the middle of the shop, it opens there again. */
const IN_SHOP_KEY = 'receptbanken.butiken'
/** Opened again within this, the app does not sync anew. */
const REST = 60_000
/** While it is open at home, how often it asks whether something is new on the computer. */
const LISTEN = 20_000

const fetchedLabel = (iso: string): string =>
  new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

const toTop = () => document.querySelector('main:not([hidden])')?.scrollTo(0, 0)

const PAGE_TITLE = 'wonk flex min-h-12 items-center font-display text-[1.9rem] leading-tight font-semibold text-ink'

/** A tab's page. The others stay where they were scrolled, and what is typed in them. */
function Page({ shown, label, children }: { shown: boolean; label: string; children: ReactNode }) {
  return (
    <main hidden={!shown} aria-label={label} className="pt-safe h-full overflow-y-auto px-4">
      <div className="pt-3 pb-10">{children}</div>
    </main>
  )
}

const BREAKFAST = { name: 'breakfast' } as const
const NO_ENTRIES: PlanEntry[] = []

type Sheet = { recipeId: string; current: Placement | null; suggested: Placement | null }

export function App() {
  const { portions: usual } = useSettings()
  const [link, setLink] = useState<Link | null>(null)
  const linkRef = useRef(link)
  linkRef.current = link
  const [scanning, setScanning] = useState(false)
  const [synced, setSynced] = useState(() => localStorage.getItem(SYNCED_KEY))
  /** The bank as the phone's own pages want it; null until there is one. */
  const [stored, setStored] = useState<Package | null>(null)
  /** A new bank whose first page is not answered yet. */
  const [first, setFirst] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [someday, setSomeday] = useState<Choice[]>([])
  /** Something was changed here that the computer has not got. */
  const [pending, setPending] = useState(false)
  const [notShopping, setNotShopping] = useState<string[]>([])
  const [home, setHome] = useState<Home>(EMPTY_HOME)
  const [basket, setBasket] = useState<string[]>([])
  const [ownAisles, setOwnAisles] = useState<Record<string, string>>({})
  const [ownAislesCitygross, setOwnAislesCitygross] = useState<Record<string, string>>({})
  const [shop, setShop] = useState<Shop>('willys')
  /** Veckan's Middag or Lunch (2026-12-05): which meal's days the start page shows. */
  const [meal, setMeal] = useState<Meal>('middag')
  useEffect(() => {
    void loadShop().then(setShop)
    void loadOwnAislesCitygross().then(setOwnAislesCitygross)
  }, [])
  const [recentExtras, setRecentExtras] = useState<RecentExtra[]>([])
  const [adding, setAdding] = useState(false)
  /** The shelf opened in "Lägg till vara", to choose a sort from. */
  const [sorts, setSorts] = useState<string | null>(null)
  /** The extra vara open in "Ändra vara", by id. */
  const [editing, setEditing] = useState<string | null>(null)
  const [browse, setBrowse] = useState<{ target: string } | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const route = useRoute()
  /** One of the program's pages is open, in place of the tab. */
  const inside = route.name !== 'list'
  const [tab, setTabState] = useState<Tab>('veckan')
  const setTab = (next: Tab) => {
    if (inside) window.location.hash = ''
    setTabState(next)
  }
  // A link to Veckan is to the phone's own.
  useEffect(() => {
    if (route.name !== 'plan') return
    window.location.replace('#')
    setTabState('veckan')
  }, [route.name])
  // The clock and the battery stay readable whatever was chosen in Inställningar.
  const dark = useTheme() === 'dark'
  useEffect(() => {
    if (Capacitor.isNativePlatform()) void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
  }, [dark])
  const [inShop, setInShopState] = useState(() => localStorage.getItem(IN_SHOP_KEY) === '1')
  const setInShop = (next: boolean) => {
    localStorage.setItem(IN_SHOP_KEY, next ? '1' : '0')
    setInShopState(next)
    toTop()
  }
  const [version, setVersion] = useState<number | null>(null)
  const [newApp, setNewApp] = useState<AppVersion | null>(null)
  const [installing, setInstalling] = useState(false)
  const [installNote, setInstallNote] = useState<string | null>(null)
  const [cooking, setCookingState] = useState<Cooking | null>(null)
  const cookingRef = useRef<Cooking | null>(null)
  const [cookOpen, setCookOpen] = useState(false)
  /** Begun on the recipe's own page, with what was not saved there: cooked as it was seen. */
  const [cookAs, setCookAs] = useState<Recipe | null>(null)

  /** What is on the screen, read from the bank again. */
  const showBank = () => {
    setFirst(isFirstTime())
    const bank = readPackage()
    setCookAs(null)
    setStored(bank.recipes.length > 0 || !isFirstTime() ? bank : null)
  }

  /** The first page is answered: what a shared app from before had of its own is put in the new bank. */
  const begun = async () => {
    await loadSettings()
    await takeOver(false)
    showBank()
  }

  useEffect(() => {
    void (async () => {
      await openBank()
      void readAi()
      const [, saved, own, homeSaved, skipped, basketSaved, aislesSaved, recentSaved, cookingSaved, linkSaved] = await Promise.all([
        loadSettings(),
        loadChoices(),
        installedVersion(),
        loadHome(),
        loadNotShopping(),
        loadBasket(),
        loadOwnAisles(),
        loadRecentExtras(),
        loadCooking(),
        loadLink(),
      ])
      keepLink(linkSaved)
      if (cookingSaved && cookingOver(cookingSaved)) {
        stopTimers(cookingSaved.timers)
        void saveCooking(null)
      } else {
        cookingRef.current = cookingSaved
        setCookingState(cookingSaved)
      }
      setRecentExtras(recentSaved)
      setBasket(basketSaved)
      setOwnAisles(aislesSaved)
      setSomeday(saved)
      setVersion(own)
      setHome(homeSaved)
      setNotShopping(skipped)
      if (!isFirstTime() && !linkSaved) await takeOver(false)
      showBank()
      setLoaded(true)
      if (linkSaved) void sync(false)
      else {
        void lookForApp()
      }
    })()
    // sync, showBank and lookForApp read refs and the bank only, so they are safe to call from here once.
  }, [])

  // Everything written in the bank, here or by the sync, is shown at once and sent on.
  const sending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(
    () =>
      onBank(({ paths, from }) => {
        const any = (what: RegExp) => paths.some((p) => what.test(p))
        if (any(/^data\/(recipes|ingredients|katalog|images|varor|gangar|butik)/)) showBank()
        else if (any(/^data\/(plan|inkopslista)\.json$/)) setStored((bank) => bank && { ...bank, ...readLists() })
        if (from === 'computer' || !linkRef.current) return
        setPending(true)
        clearTimeout(sending.current)
        sending.current = setTimeout(() => void syncRef.current(false), 400)
      }),
    [],
  )

  // -------------------------------------------------------------------------
  // The plan and the extra varor
  // -------------------------------------------------------------------------

  /** Asked of the bank here in the phone; it only fails when the phone's storage does. */
  const tellBank = (method: 'PUT' | 'DELETE', path: string, body?: unknown) =>
    void fetch(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) })
      .then(async (r) => (r.ok ? undefined : Promise.reject(new Error(((await r.json()) as { error: string }).error))))
      .catch((e: Error) => window.alert(e.message))
  const putDay = (entry: PlanEntry) => tellBank('PUT', '/api/plan?meals=1', entry)
  const clearDay = ({ date, meal: m }: { date: string; meal: Meal }) => tellBank('DELETE', `/api/plan/${date}${m === 'lunch' ? '/lunch' : ''}?meals=1`)
  const putExtra = (item: Extra) => tellBank('PUT', '/api/inkopslista', item)
  const removeExtra = (id: string) => tellBank('DELETE', `/api/inkopslista/${id}`)

  const setSomedayList = (next: Choice[]) => {
    setSomeday(next)
    void saveChoices(next)
  }

  const appAddress = () => hostPort() ?? localStorage.getItem(ADDRESS_KEY)

  async function runInstall() {
    setInstalling(true)
    setInstallNote(null)
    try {
      const outcome = await installApp(appAddress() ?? '')
      if (outcome === 'permission') {
        setInstallNote(say('Tillåt Receptbanken att installera appar, gå tillbaka hit och tryck Installera igen.'))
      }
    } catch (e) {
      setInstallNote(String(e instanceof Error ? e.message : e))
    } finally {
      setInstalling(false)
    }
  }

  /** On its own, so a package that fails to arrive cannot hide the app that might be its fix. */
  async function lookForApp() {
    const address = appAddress()
    if (!address) return
    try {
      const [latest, own] = await Promise.all([latestApp(address), installedVersion()])
      setNewApp(latest && own !== null && latest.versionCode > own ? latest : null)
    } catch {
      // Not at home, or the program is closed.
    }
  }

  // -------------------------------------------------------------------------
  // The sync: by itself when the app is opened at home, or on "Synka"
  // -------------------------------------------------------------------------

  const syncing = useRef<Promise<void> | null>(null)
  const lastSync = useRef(0)
  /** The computer answered last time; when not, it is asked again more seldom. */
  const answers = useRef(false)

  function keepLink(next: Link | null) {
    setLink(next)
    linkRef.current = next
    holdLink(next, (found) => {
      setLink(found)
      void saveLink(found)
    })
  }

  /** `asked`: the button was pressed, so it says what goes wrong and looks for the computer everywhere. */
  async function sync(asked: boolean): Promise<void> {
    if (syncing.current) {
      await syncing.current
      if (!asked) return
    }
    const run = syncOnce(asked).finally(() => (syncing.current = null))
    syncing.current = run
    return run
  }

  async function syncOnce(asked: boolean) {
    lastSync.current = Date.now()
    if (asked) {
      setUpdating(true)
      setError(null)
    }
    try {
      const day = isoLocal(new Date())
      const search = asked || localStorage.getItem(SEARCHED_KEY) !== day
      if (search) localStorage.setItem(SEARCHED_KEY, day)
      await reach(search)
      await lookForApp()
      await syncBank(setProgress)
      await loadSettings()
      // What an older app had waiting is put in the bank now that it has come, and goes with the next round.
      await takeOver(true)
      showBank()
      setPending(await waiting())
      const now = new Date().toISOString()
      localStorage.setItem(SYNCED_KEY, now)
      setSynced(now)
      answers.current = true
      setError(null)
    } catch (e) {
      answers.current = false
      if (asked || (e instanceof LinkError && e.why === 'removed')) setError(String(e instanceof Error ? e.message : e))
    } finally {
      setUpdating(false)
      setProgress(null)
    }
  }

  const syncRef = useRef(sync)
  syncRef.current = sync
  useEffect(() => {
    const handle = NativeApp.addListener('resume', () => {
      if (linkRef.current && Date.now() - lastSync.current > REST) void syncRef.current(false)
    })
    const timer = setInterval(() => {
      if (!linkRef.current || document.visibilityState !== 'visible' || syncing.current) return
      if (answers.current || Date.now() - lastSync.current > REST) void syncRef.current(false)
    }, LISTEN)
    return () => {
      clearInterval(timer)
      void handle.then((h) => h.remove())
    }
  }, [])

  const onCode = async (text: string) => {
    const next = await connect(text)
    if (next.id !== linkRef.current?.id) await forgetLast()
    await saveLink(next)
    keepLink(next)
    setScanning(false)
    void sync(true)
  }

  // -------------------------------------------------------------------------
  // Laga-läget: one dish at a time, saved so it survives the app closing, and
  // ended by itself once the recipe's time plus an hour has passed
  // -------------------------------------------------------------------------

  const setCooking = (next: Cooking | null) => {
    cookingRef.current = next
    setCookingState(next)
    void saveCooking(next)
  }

  // Once the saved cooking is read: what was pressed on a timer's notification meanwhile, and from then on.
  const cookingRead = cooking !== null
  useEffect(() => {
    if (!cookingRead) return
    return onTimers((native) => {
      const now = cookingRef.current
      if (!now) return
      const timers = mergeTimers(now.timers, native)
      if (JSON.stringify(timers) !== JSON.stringify(now.timers)) setCooking({ ...now, timers })
    })
  }, [cookingRead])

  const endCooking = () => {
    if (cooking) stopTimers(cooking.timers)
    setCooking(null)
    setCookAs(null)
    setCookOpen(false)
  }

  useEffect(() => {
    if (!cooking) return
    const check = setInterval(() => {
      if (cookingOver(cooking)) endCooking()
    }, 60_000)
    return () => clearInterval(check)
  }, [cooking])

  const startCook = async (recipeId: string, portions: number, side: string | undefined, method: Method, seen: Recipe | null = null) => {
    const recipe = seen ?? byId.get(recipeId)
    if (!recipe) return
    // Pressed again for the one that is being cooked: go on with it.
    if (seen && cooking?.recipeId === recipeId && cooking.portions === portions && (cooking.method ?? 'ugn') === method) {
      setCookAs(seen)
      return setCookOpen(true)
    }
    if (cooking && cooking.recipeId !== recipeId) {
      const other = byId.get(cooking.recipeId)?.title ?? say('en annan rätt')
      if (!(await askConfirm(say('Börja med {0}?', recipe.title), say('Du lagar {0}. Den avslutas då.', other), say('Börja')))) return
      stopTimers(cooking.timers)
    }
    setCookAs(seen)
    setCooking(startCooking(recipe, portions, side, method))
    setCookOpen(true)
  }
  // "Laga receptet" on the recipe's own page (src/cook.ts).
  useEffect(() => {
    setCookOpener((recipe, portions, method) => void startCook(recipe.id, portions, undefined, method, recipe))
    return () => setCookOpener(null)
  })

  /** Where a dish is in the week, for opening its sheet from laga-läget's home button. */
  const placementOf = (recipeId: string): Placement | null => {
    // planned is sorted by date, lunch first on a day.
    const at = planned.filter((e) => e.recipeId === recipeId)
    const upcoming = at.find((e) => e.date >= isoLocal(new Date())) ?? at[at.length - 1]
    if (upcoming) return { date: upcoming.date, meal: upcoming.meal ?? 'middag' }
    return someday.some((c) => c.recipeId === recipeId) ? 'someday' : null
  }

  /** The home button: back to the dish's overview, the cooking still going. */
  const cookHome = () => {
    setCookOpen(false)
    if (cooking && !inside && sheet?.recipeId !== cooking.recipeId) {
      setSheet({ recipeId: cooking.recipeId, current: placementOf(cooking.recipeId), suggested: null })
    }
  }

  // The phone's back button closes what is on top before it leaves the app.
  const cookBack = useRef<(() => boolean) | null>(null)
  const backRef = useRef<() => void>(() => {})
  backRef.current = () => {
    if (document.querySelector('[role=dialog], [role=alertdialog]')) return void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    if (scanning) return setScanning(false)
    if (cookOpen) {
      if (!cookBack.current?.()) cookHome()
    }
    else if (editedExtra) setEditing(null)
    else if (adding && sorts) setSorts(null)
    else if (adding) setAdding(false)
    else if (sheet) setSheet(null)
    else if (browse) setBrowse(null)
    else if (inside) window.history.back()
    else if (tab !== 'veckan') setTab('veckan')
    else void NativeApp.exitApp()
  }
  useEffect(() => {
    const handle = NativeApp.addListener('backButton', () => backRef.current())
    return () => void handle.then((h) => h.remove())
  }, [])

  // -------------------------------------------------------------------------

  const pantry = stored?.ingredients ?? []
  const shelves = stored?.shelves ?? []
  const shopData = { pantry, shelves, notAtWillys: stored?.notAtWillys ?? [] }
  const extras = stored?.extras ?? []
  const data = { pantry, shelves }
  const image = pictureUrl
  const plannable = useMemo(
    () => (stored?.recipes ?? []).filter((r) => !r.meta.archived && !onBreakfastPage(r)),
    [stored],
  )
  const byId = useMemo(() => new Map((stored?.recipes ?? []).map((r) => [r.id, r])), [stored])
  const planned = stored?.plan.entries ?? NO_ENTRIES
  /** Each meal's entries by date; `entries` is the meal Veckan shows. */
  const byMeal = useMemo(
    (): Record<Meal, Map<string, PlanEntry>> => ({
      middag: new Map(planned.filter((e) => !e.meal).map((e) => [e.date, e])),
      lunch: new Map(planned.filter((e) => e.meal === 'lunch').map((e) => [e.date, e])),
    }),
    [planned],
  )
  const entries = byMeal[meal]
  const entryAt = (p: { date: string; meal: Meal }) => byMeal[p.meal].get(p.date)

  const now = new Date()
  const today = isoLocal(now)
  const tomorrow = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  // "I kväll" is a dinner's; a lunch's days are the plain window.
  const tonight = tonightDate(now, new Set(byMeal.middag.keys()))
  const datesOf = (m: Meal) => (m === 'middag' && tonight ? [tonight, ...windowDays(now)] : windowDays(now))
  const weekDaysOf = (m: Meal): WeekDay[] =>
    datesOf(m).map((date) => ({
      date,
      label: date === tonight && m === 'middag' ? say('I kväll') : date === today ? say('I dag') : date === tomorrow ? say('I morgon') : shortDay(date),
      sub: date === today || date === tomorrow || date === tonight ? `${weekdayIn(date)} ${dateLabel(date)}` : dateLabel(date),
    }))
  const weekDays = weekDaysOf(meal)
  const sheetDaysOf = (m: Meal): SheetDay[] =>
    weekDaysOf(m).map((d) => ({
      date: d.date,
      label: d.label.startsWith('I ') ? d.label : `${d.label} ${fromIso(d.date).getDate()}`,
    }))
  const sheetDays: Record<Meal, SheetDay[]> = { middag: sheetDaysOf('middag'), lunch: sheetDaysOf('lunch') }

  /** A dish's Handla tick: `d:`/`l:` + date for a day's dinner or lunch, `r:` + recipe for "Någon dag". */
  const shopping = (key: string) => {
    const at = placementOfKey(key)
    return at ? entryAt(at)?.shop !== false : !notShopping.includes(key)
  }
  const toggleShop = (key: string) => {
    const at = placementOfKey(key)
    if (at) {
      const entry = entryAt(at)
      if (entry) putDay(withShop(entry, !shopping(key)))
      return
    }
    const next = shopping(key) ? [...notShopping, key] : notShopping.filter((k) => k !== key)
    setNotShopping(next)
    void saveNotShopping(next)
  }

  // The ticked dishes, each with its portions and what it is eaten with, and the key of its tick.
  const ticked: (ShoppingDay & { key: string })[] = [
    // Both meals' days, whichever Veckan shows.
    ...MEALS.flatMap((m) =>
      datesOf(m).flatMap((date) => {
        const entry = byMeal[m].get(date)
        const recipe = entry && byId.get(entry.recipeId)
        const key = `${m === 'lunch' ? 'l' : 'd'}:${date}`
        return recipe && shopping(key)
          ? [{ key, recipe: withSide(recipe, entry.side, data), portions: entry.portions ?? usual }]
          : []
      }),
    ),
    ...someday.flatMap((c) => {
      const recipe = byId.get(c.recipeId)
      const key = `r:${c.recipeId}`
      return recipe && shopping(key) ? [{ key, recipe: withSide(recipe, c.side, data), portions: c.portions }] : []
    }),
  ]
  const lines = shoppingList(ticked, pantry, data.shelves)

  const addExtra = (item: RecentExtra, amount: string | undefined) => {
    const there = extras.find((x) => sameExtra(x, item))
    if (!there) putExtra({ ...item, id: newId(), ...(amount ? { amount } : {}) })
    else {
      // It is there once. Wanted again in the middle of the shop it comes back out of the basket.
      if (amount && amount !== there.amount) putExtra({ ...there, amount })
      if (basket.includes(extraKey(there))) {
        const next = basket.filter((k) => k !== extraKey(there))
        setBasket(next)
        void saveBasket(next)
      }
    }
    const recent = withRecent(recentExtras, item)
    setRecentExtras(recent)
    void saveRecentExtras(recent)
  }
  const editedExtra = extras.find((x) => x.id === editing)
  /** "Ändra vara": the same item with another amount; a free-text one may get another name too. */
  const saveExtra = (extra: Extra, name: string, amount: string | undefined) => {
    setEditing(null)
    if (name === extra.name && amount === extra.amount) return
    const { amount: _, ...rest } = extra
    putExtra({ ...rest, name, ...(amount ? { amount } : {}) })
    if (name === extra.name) return
    // What is kept under the old name follows: the aisle in each store and the quick chip.
    const willys = renameAisle(ownAisles, extra.name, name)
    setOwnAisles(willys)
    void saveOwnAisles(willys)
    const citygross = renameAisle(ownAislesCitygross, extra.name, name)
    setOwnAislesCitygross(citygross)
    void saveOwnAislesCitygross(citygross)
    const recent = withRecent(recentExtras.filter((r) => !(isFreeText(r) && r.name === extra.name)), { name })
    setRecentExtras(recent)
    void saveRecentExtras(recent)
  }
  // Extras skip Har hemma: they are only on the list because they are to be bought. One that a
  // recipe needs too is one row with it (src/together.ts), while the recipe's part is to be bought.
  const both = together(lines.filter((l) => !atHome(home, l)), extras, pantry, shelves)
  const toBuy: ShopLine[] = [...both.lines, ...extraLines(both.alone, pantry)]
  const listed = new Set(together(lines, extras, pantry, shelves).lines.filter((l) => l.joined).map((l) => l.key))

  /**
   * The trip is over: the basket and this trip's Har hemma exceptions go, and the dishes
   * shopped for are unticked so the next list does not buy them again — a day's on its plan
   * entry, so the PC sees it too. What was not in the basket was asked about ("Inte i
   * korgen", 2026-12-05): `keep` is what to buy another time. A kept extra stays; a kept
   * recipe line becomes an extra with the amount the list showed; every other extra goes. A row
   * that was both is one extra from then on, with what the row said.
   */
  const finishTrip = (keep: readonly ShopLine[]) => {
    const kept = new Set(keep.map((l) => l.key))
    const stays = new Set(keep.flatMap((l) => (l.joined ? [l.joined.extras[0]!.id] : [])))
    for (const x of extras) if (!kept.has(extraKey(x)) && !stays.has(x.id)) removeExtra(x.id)
    for (const line of keep) {
      if (line.extra) continue
      if (line.joined) {
        const { extras: mine, amount, enough } = line.joined
        if (!enough || mine.length > 1) putExtra({ ...mine[0]!, amount: amount.slice(0, 40) })
        continue
      }
      const amount = formatBuy(line).slice(0, 40)
      const saved = pantry.some((p) => p.id === line.key)
      putExtra({
        id: newId(),
        name: line.name.slice(0, 120),
        category: line.category.slice(0, 40),
        ...(saved ? { pantryId: line.key } : {}),
        ...(amount ? { amount } : {}),
      })
    }
    setBasket([])
    void saveBasket([])
    const nextHome = { ...home, home: [], buy: [] }
    setHome(nextHome)
    void saveHome(nextHome)
    for (const t of ticked) {
      const at = placementOfKey(t.key)
      const entry = at ? entryAt(at) : undefined
      if (entry) putDay(withShop(entry, false))
    }
    const next = [...new Set([...notShopping, ...ticked.filter((t) => t.key.startsWith('r:')).map((t) => t.key)])]
    setNotShopping(next)
    void saveNotShopping(next)
    setInShop(false)
  }

  /** Where each recipe already is, for the browser's card corner. */
  const placedAt = new Map<string, string[]>()
  for (const m of MEALS) {
    for (const d of weekDaysOf(m)) {
      const entry = byMeal[m].get(d.date)
      const label = m === 'lunch' ? say('Lunch {0}', dayIn(d.label)) : d.label
      if (entry) placedAt.set(entry.recipeId, [...(placedAt.get(entry.recipeId) ?? []), label])
    }
  }
  for (const c of someday) placedAt.set(c.recipeId, [...(placedAt.get(c.recipeId) ?? []), say('Någon dag')])

  const takenBy: Record<Meal, Map<string, string>> = {
    middag: new Map([...byMeal.middag].map(([date, e]) => [date, e.title])),
    lunch: new Map([...byMeal.lunch].map(([date, e]) => [date, e.title])),
  }

  /** Save from the recipe sheet: move or add the dish, with its portions and side. */
  const place = (recipeId: string, from: Placement | null, to: Placement, portions: number, side: string | undefined) => {
    const recipe = byId.get(recipeId)
    if (!recipe) return
    // A dish already shopped for stays unticked wherever it goes.
    const shopped = from === 'someday' ? !shopping(`r:${recipeId}`) : from ? entryAt(from)?.shop === false : false
    if (to === 'someday' && shopped && shopping(`r:${recipeId}`)) toggleShop(`r:${recipeId}`)
    let nextSomeday = someday
    if (from && from !== 'someday' && (to === 'someday' || to.date !== from.date || to.meal !== from.meal)) {
      clearDay(from)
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
        portions,
        ...(side ? { side } : {}),
        ...(shopped ? { shop: false as const } : {}),
      }
      putDay(withMeal(entry, to.meal))
    }
    if (nextSomeday !== someday) setSomedayList(nextSomeday)
  }

  const remove = (recipeId: string, from: Placement) => {
    if (from === 'someday') setSomedayList(someday.filter((c) => c.recipeId !== recipeId))
    else clearDay(from)
  }

  const sheetRecipe = sheet ? byId.get(sheet.recipeId) : undefined
  const sheetStart = (() => {
    if (!sheet) return { portions: usual, side: undefined }
    const from = sheet.current
    if (from === 'someday') {
      const c = someday.find((x) => x.recipeId === sheet.recipeId)
      return { portions: c?.portions ?? usual, side: c?.side }
    }
    if (from) {
      const e = entryAt(from)
      return { portions: e?.portions ?? usual, side: e?.side }
    }
    return { portions: usualPortions(sheetRecipe), side: undefined }
  })()
  const cookingRecipe = cooking ? (cookAs?.id === cooking.recipeId ? cookAs : byId.get(cooking.recipeId)) : undefined
  /** As many as Laga-läget shows: they follow what the dish is eaten with. */
  const stepCount = (recipe: Recipe, c: Cooking): number =>
    cookPages(cookSteps(withSide(recipe, c.side, data), c.method ?? 'ugn', data)).length

  const half = (on: boolean) => `min-h-12 px-2 py-2 font-sans text-[1rem] ${on ? 'bg-ink text-paper' : 'text-ink'}`
  const syncState =
    progress && progress.total > 0
      ? say('Bilder {0} av {1}', progress.done, progress.total)
      : updating
        ? <Working>{say('Synkar…')}</Working>
        : !link
          ? `${say('Har du Receptbanken på datorn också, så håller de varandra uppdaterade hemma på wifi.')}${first ? ` ${say('Du kan också använda appen helt för sig.')}` : ''}`
          : stored && synced
            ? say('Synkad {0}', fetchedLabel(synced))
            : say('Inget hämtat än. Tryck Synka hemma på wifi.')
  /** The link to the computer: under Mer, and on Veckan until there is something to show there. */
  const syncBox = loaded && (
    <div className="mt-6 bg-sunk px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 font-sans">
          <p className="text-[1.05rem] font-semibold text-ink">{link ? say('Kopplad till datorn') : say('Inte kopplad till någon dator')}</p>
          <p className="mt-0.5 text-[0.9rem] text-ink-soft">
            {syncState}
            {pending && !updating && say('. Dina ändringar väntar på datorn.')}
          </p>
        </div>
        {link && (
          <button type="button" onClick={() => void sync(true)} disabled={updating} className="min-h-12 shrink-0 border border-ink px-5 font-sans text-[1rem] text-ink disabled:opacity-40">
            {say('Synka')}
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-3 font-sans text-[0.95rem] break-words whitespace-pre-wrap text-accent">{error}</p>}
      {!link && (
        <button type="button" onClick={() => setScanning(true)} className="mt-4 min-h-12 w-full bg-ink px-4 font-sans text-[1rem] text-paper">
          {say('Koppla till datorn')}
        </button>
      )}
    </div>
  )
  const appBox = (newApp || installNote) && (
    <div className="mt-4 border border-accent bg-accent-soft px-3 py-2.5">
      {newApp && (
        <div className="flex items-center justify-between gap-3">
          <span className="font-sans text-[0.95rem] text-ink">{say('Ny version av appen finns.')}</span>
          <button type="button" onClick={runInstall} disabled={installing} className="min-h-11 shrink-0 bg-accent px-4 font-sans text-[0.95rem] text-paper disabled:opacity-50">
            {installing ? <Working>{say('Hämtar…')}</Working> : say('Installera')}
          </button>
        </div>
      )}
      {installNote && <p className="mt-1 font-sans text-[0.9rem] break-words text-ink-soft">{installNote}</p>}
    </div>
  )

  if (loaded && first && !link) {
    return (
      <div data-scroller className="pt-safe pb-safe program h-dvh overflow-y-auto">
        <FirstRun before={<div className="mb-8">{syncBox}</div>} onDone={begun} />
        <AskHost />
        {scanning && <ScanCode onCode={onCode} onClose={() => setScanning(false)} />}
      </div>
    )
  }

  return (
    <>
      <div className="flex h-dvh flex-col">
        <div className="min-h-0 flex-1">
          {inside && (
            <section aria-label={say('Sida')} className="flex h-full flex-col">
              <header className="pt-safe shrink-0 border-b border-ink px-4">
                <button type="button" onClick={() => window.history.back()} className="flex h-14 items-center gap-2 pr-4 font-sans text-[1.15rem] text-ink">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 5l-7 7 7 7" />
                  </svg>
                  {say('Tillbaka')}
                </button>
              </header>
              <div data-scroller className="program min-h-0 flex-1 overflow-y-auto">
                {stored && <View route={route} />}
              </div>
            </section>
          )}
          <Page shown={!inside && tab === 'veckan'} label={say('Veckan')}>
            <h1 className={PAGE_TITLE}>{say('Veckan')}</h1>
            {appBox}
            {cooking && cookingRecipe && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-teal px-4 py-3 text-paper">
                <span className="min-w-0 font-sans text-[1.05rem] leading-tight">
                  {say('Du lagar {0}', cookingRecipe.title)}
                  <span className="block text-[0.9rem] opacity-85">
                    {cooking.page === 0 ? say('Ta fram') : say('Steg {0} av {1}', cooking.page, stepCount(cookingRecipe, cooking))}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setCookOpen(true)}
                  className="h-12 shrink-0 rounded-xl bg-paper px-4 font-sans text-[1rem] font-semibold text-teal"
                >
                  {say('Fortsätt')}
                </button>
              </div>
            )}
            {!stored && syncBox}
            {stored && (
              <div className="mt-4">
                <WeekView
                  meal={meal}
                  onMeal={setMeal}
                  days={weekDays}
                  entries={entries}
                  someday={someday}
                  byId={byId}
                  image={image}
                  sideNote={(side) => sideNote(side, data)}
                  sideTitle={(recipe, side) => withSide(recipe, side, data).title}
                  shopping={shopping}
                  onToggleShop={toggleShop}
                  onOpenDay={(date) =>
                    setSheet({ recipeId: entries.get(date)!.recipeId, current: { date, meal }, suggested: null })
                  }
                  onPickDay={(date) => setBrowse({ target: date })}
                  onOpenSomeday={(recipeId) => setSheet({ recipeId, current: 'someday', suggested: null })}
                  onAdd={() => setTab('recept')}
                />
              </div>
            )}
          </Page>

          <Page shown={!inside && tab === 'recept'} label={say('Recept')}>
            <RecipeBrowser
              recipes={plannable}
              pantry={pantry}
              forDay={false}
              image={image}
              title={say('Recept')}
              placedAt={placedAt}
              lunchFirst={false}
              onOpen={(recipeId) => setSheet({ recipeId, current: null, suggested: null })}
              above={
                <a href={FIND_HREF} className="mt-3 flex min-h-12 items-center justify-center bg-ink px-4 font-sans text-[1.05rem] font-semibold text-paper">
                  {say('Nytt recept')}
                </a>
              }
            />
          </Page>

          <Page shown={!inside && tab === 'handla'} label={say('Handla')}>
            <div className="flex min-h-12 items-center justify-between gap-3">
              <h1 className={PAGE_TITLE}>{say('Handla')}</h1>
              {inShop && (
                <ShopPicker
                  shop={shop}
                  image={image}
                  onShop={(next) => {
                    setShop(next)
                    void saveShop(next)
                  }}
                />
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 border border-ink" role="tablist" aria-label={say('Hemma eller i butiken')}>
              <button type="button" role="tab" aria-selected={!inShop} onClick={() => setInShop(false)} className={half(!inShop)}>
                {say('Har hemma')}
              </button>
              <button type="button" role="tab" aria-selected={inShop} onClick={() => setInShop(true)} className={half(inShop)}>
                {say('I butiken')}
              </button>
            </div>
            {!inShop && (
              <>
                <HomeList
                  lines={lines}
                  pantry={pantry}
                  home={home}
                  image={image}
                  shopsOf={(line) => shopsOf(line, shopData)}
                  listed={(line) => listed.has(line.key)}
                  onHome={(next) => {
                    setHome(next)
                    void saveHome(next)
                  }}
                />
                <ExtraList
                  extras={extras}
                  pantry={pantry}
                  image={image}
                  shopsOf={(line) => shopsOf(line, shopData)}
                  onAdd={() => setAdding(true)}
                  onEdit={setEditing}
                  onRemove={removeExtra}
                />
              </>
            )}
            {/* Only while it is looked at: it keeps the screen on. */}
            {inShop && tab === 'handla' && !inside && (
              <ShopList
                lines={toBuy}
                pantry={pantry}
                shop={shop}
                shopsOf={(line) => shopsOf(line, shopData)}
                aisles={aislesFor(shop, stored?.aisles ?? null, stored?.citygrossAisles ?? null)}
                ownAisles={shop === 'citygross' ? ownAislesCitygross : ownAisles}
                basket={basket}
                image={image}
                onBasket={(next) => {
                  setBasket(next)
                  void saveBasket(next)
                }}
                onAisle={(key, aisle) => {
                  if (shop === 'citygross') {
                    const next = { ...ownAislesCitygross, [key]: aisle }
                    setOwnAislesCitygross(next)
                    void saveOwnAislesCitygross(next)
                  } else {
                    const next = { ...ownAisles, [key]: aisle }
                    setOwnAisles(next)
                    void saveOwnAisles(next)
                  }
                }}
                onAdd={() => setAdding(true)}
                onEdit={(key) => setEditing(extras.find((x) => extraKey(x) === key)?.id ?? null)}
                onDone={finishTrip}
              />
            )}
          </Page>

          <section hidden={inside || tab !== 'frukost'} aria-label={say('Frukost')} className="pt-safe program h-full overflow-y-auto">
            {stored && <View route={BREAKFAST} />}
          </section>

          <Page shown={!inside && tab === 'mer'} label={say('Mer')}>
            <h1 className={PAGE_TITLE}>{say('Mer')}</h1>
            {appBox}
            {stored && <More />}
            {syncBox}
            {link && (
              <button type="button" onClick={() => setScanning(true)} className="mt-4 block min-h-12 w-full text-center font-sans text-[0.95rem] text-ink-soft underline underline-offset-4">
                {say('Koppla till en annan dator')}
              </button>
            )}
            {version !== null && <p className="numerals mt-6 text-center font-sans text-[0.85rem] text-ink-soft">{say('Appversion {0}', version)}</p>}
          </Page>
        </div>
        {route.name !== 'ai' && <AiBar />}
        <Menu
          tab={tab}
          onTab={(next) => (next === tab && !inside ? toTop() : setTab(next))}
          toBuy={toBuy.filter((l) => !inBasket(l, basket)).length}
          news={newApp !== null || (error !== null && link !== null)}
        />
      </div>

      <ChangeHost />
      <AskHost />
      {scanning && <ScanCode onCode={onCode} onClose={() => setScanning(false)} />}

      {browse && (
        <RecipeBrowser
          recipes={plannable}
          pantry={pantry}
          forDay
          image={image}
          title={say('Välj {0} till {1} {2}', meal === 'lunch' ? say('lunch') : say('rätt'), weekdayIn(browse.target), dateLabel(browse.target))}
          placedAt={placedAt}
          lunchFirst={meal === 'lunch'}
          onOpen={(recipeId) => setSheet({ recipeId, current: null, suggested: { date: browse.target, meal } })}
          onClose={() => setBrowse(null)}
        />
      )}

      {adding && (
        <AddItem
          pantry={pantry}
          shelves={shelves}
          goods={stored?.goods ?? []}
          recent={recentExtras}
          extras={extras}
          sorts={sorts}
          onSorts={setSorts}
          onAdd={addExtra}
          onClose={() => setAdding(false)}
        />
      )}

      {editedExtra && (
        <EditExtra
          key={editedExtra.id}
          extra={editedExtra}
          onSave={(name, amount) => saveExtra(editedExtra, name, amount)}
          onCancel={() => setEditing(null)}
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
          meal={meal}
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
          onEdit={() => {
            setSheet(null)
            setBrowse(null)
            window.location.hash = recipeHref(sheet.recipeId)
          }}
          cooking={
            cooking && cooking.recipeId === sheet.recipeId
              ? { page: cooking.page, steps: stepCount(sheetRecipe, cooking) }
              : null
          }
          onCook={(portions, side, method) => startCook(sheet.recipeId, portions, side, method)}
          onResume={() => setCookOpen(true)}
          onEndCooking={endCooking}
        />
      )}

      {cookOpen && cooking && cookingRecipe && (
        <CookMode
          recipe={cookingRecipe}
          cooking={cooking}
          pantry={pantry}
          shelves={shelves}
          onChange={setCooking}
          onHome={cookHome}
          onDone={endCooking}
          back={cookBack}
          kit={phoneKit}
        />
      )}
    </>
  )
}
