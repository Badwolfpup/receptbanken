import { formatServings, formatMinutes } from '../format.ts'
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { addressOf } from '../written.ts'
import { FIELD } from './fields.ts'
import { handOver } from './WriteView.tsx'
import { lockScroll, scroller } from '../scrollLock.ts'
import {
  dropWritten,
  findRecipes,
  readAddress,
  loadFoundRecipe,
  loadQueue,
  queueRecipe,
  unqueueRecipe,
  type FoundRecipe,
  type FoundRecipeFull,
} from '../api.ts'
import type { Recipe, RecipeQueue } from '../schema.ts'
import { fold } from '../filtering.ts'
import { shrink, useAi } from '../ai.ts'
import { handToAi } from './AiView.tsx'
import { aiOn } from '../aiOn.ts'
import { aiHref, importHref, recipeHref, writeHref } from '../routing.ts'
import { askConfirm } from '../ask.ts'
import type { Found, Waiting } from '../foundList.ts'
import { onPhone } from '../onPhone.ts'
import { onOutside } from '../outside.ts'
import { dateLabel, isoLocal } from '../planDays.ts'
import { forgetOpened, forgetSearch, loadFound, noteOpened, noteSearch } from '../recent.ts'
import { useSettings } from '../settings.ts'
import { isSwedish, say, shownNumber } from '../language.ts'
import { Working } from './Working.tsx'

type Props = {
  /** The recipe bank, to mark what has already been imported. */
  recipes: readonly Recipe[]
}

type Tab = 'search' | 'earlier' | 'own'
/** ReceptAPI's recipes are Swedish: in another language a recipe is fetched by its address or written in. */
const searchable = isSwedish()
const TABS: readonly (readonly [Tab, string])[] = searchable
  ? [['search', say('Sök')], ['earlier', say('Tidigare')], ['own', say('Lägg in själv')]]
  : [['own', say('Lägg in ett recept')], ['earlier', say('Tidigare')]]
/** Where the page was left, there when it is come back to from a recipe. */
const last: { tab: Tab; hits: FoundRecipe[] | null; searched: string; total: number | null; left: string | null } = { tab: searchable ? 'search' : 'own', hits: null, searched: '', total: null, left: null }

const fieldLabel = 'font-sans text-[0.8rem] text-ink-faint'
const HEADING = 'wonk font-display text-[1.45rem] leading-tight font-semibold text-ink'
const QUIET = 'font-sans text-[1rem] leading-relaxed text-ink-soft'
const MAIN = 'inline-flex min-h-12 items-center justify-center rounded-[14px] bg-accent px-6 font-sans text-[1.05rem] font-semibold text-paper hover:opacity-90 disabled:opacity-50'
const OTHER = 'inline-flex min-h-12 items-center justify-center rounded-[14px] border border-ink-soft px-5 font-sans text-[1.05rem] font-semibold text-ink hover:border-ink disabled:opacity-50'
const CROSS = 'flex size-11 shrink-0 items-center justify-center font-sans text-[1.3rem] leading-none text-ink-soft hover:text-over'

/** ReceptAPI writes it without its å and ä. */
const difficulty = (said: string | null): string | null => (said === 'latt' ? say('lätt') : said === 'svar' ? say('svår') : said)

/** "i dag", "i går", "28 dec". */
function dayOf(at: string): string {
  const [day, now] = [isoLocal(new Date(at)), new Date()]
  if (day === isoLocal(now)) return say('i dag')
  return day === isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)) ? say('i går') : dateLabel(day)
}

/** The page's own tabs: pills on the computer, one row side by side on the phone. */
const Tabs = ({ tab, onPick }: { tab: Tab; onPick: (tab: Tab) => void }) => (
  <div className={onPhone ? `grid ${searchable ? 'grid-cols-3' : 'grid-cols-2'} border border-ink` : 'flex flex-wrap gap-2'}>
    {TABS.map(([id, name]) => (
      <button
        key={id}
        type="button"
        aria-pressed={tab === id}
        onClick={() => onPick(id)}
        className={onPhone
          ? `min-h-12 px-1 font-sans text-[1rem] font-semibold ${tab === id ? 'bg-ink text-paper' : 'bg-raised text-ink'}`
          : `min-h-[46px] rounded-[14px] px-[22px] font-sans text-[1.05rem] font-semibold ${tab === id ? 'bg-accent text-paper' : 'bg-accent-soft text-ink hover:bg-rule'}`}
      >
        {name}
      </button>
    ))}
  </div>
)

/** One of the ways in under "Lägg in själv". */
const Way = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <section className="flex flex-wrap items-center gap-x-10 gap-y-4 border-b border-rule py-7 last:border-b-0 max-sm:flex-col max-sm:items-stretch max-sm:py-5">
    <div className="sm:min-w-0 sm:flex-[1_1_18rem]">
      <h2 className={HEADING}>{title}</h2>
      <p className={`${QUIET} mt-1`}>{text}</p>
    </div>
    <div className="flex flex-wrap gap-2.5 sm:flex-[1_1_27rem]">{children}</div>
  </section>
)

/** "via ReceptAPI" recipes carry their ReceptAPI page in origin.viaUrl, ending in the slug. */
const importedSlug = (recipe: Recipe): string | null =>
  recipe.origin?.via === 'ReceptAPI' && recipe.origin.viaUrl ? recipe.origin.viaUrl.split('/').pop() ?? null : null

/**
 * Hitta recept, in three tabs (2026-12-31, the user): Sök with its hits right under, Tidigare with what was
 * searched for and what is not added yet, Lägg in själv for a recipe from anywhere else.
 *
 * ReceptAPI allows 50 requests a day without a key, so the page is frugal by design: a search is one request
 * and returns up to 100 hits; narrowing them down by a word happens here, for free; opening one is one more
 * request. Both are cached on the server, so the same search or recipe twice is free. ReceptAPI's own tags are
 * not shown: hardly half of the wok recipes are tagged as wok.
 * "Lägg till nu" lets the program make the recipe (ImportView); "Spara till Claude" queues it with
 * a wish, for the one who would rather have it made with judgement (2026-12-28, the user: both). It says
 * the AI chosen in Inställningar, and is not there for someone who uses none.
 */
export function FindView({ recipes }: Props) {
  const settings = useSettings()
  const ai = aiOn ? settings.ai : null
  const { ready: aiReady } = useAi()
  const [tab, setTab] = useState(last.tab)
  const [query, setQuery] = useState(last.searched)
  const [hits, setHits] = useState(last.hits)
  const [searched, setSearched] = useState(last.searched)
  const [total, setTotal] = useState(last.total)
  const [left, setLeft] = useState(last.left)
  useEffect(() => void Object.assign(last, { tab, hits, searched, total, left }), [tab, hits, searched, total, left])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [found, setFound] = useState<Found>({ searches: [], waiting: [] })
  const [open, setOpen] = useState<FoundRecipeFull | null>(null)
  const [queue, setQueue] = useState<RecipeQueue>({ schemaVersion: 1, items: [] })
  /** On the phone Tidigare shows one of its two lists at a time. */
  const [part, setPart] = useState<'waiting' | 'searches'>('waiting')

  useEffect(() => {
    const read = () => {
      loadFound().then(setFound, (e: Error) => setError(e.message))
      loadQueue().then(setQueue, () => undefined)
    }
    read()
    // The other device has searched, opened or added one.
    return onOutside((paths) => {
      if (!paths || paths.some((p) => /^data\/(sokningar|receptko|oppnade|egna-recept)\b/.test(p))) read()
    })
  }, [])

  const imported = useMemo(
    () => new Map(recipes.flatMap((r) => (importedSlug(r) ? [[importedSlug(r)!, r.id] as const] : []))),
    [recipes],
  )
  const archivedIds = useMemo(() => new Set(recipes.filter((r) => r.meta.archived).map((r) => r.id)), [recipes])
  const queued = new Set(queue.items.map((i) => i.slug))
  const seen = new Set(found.waiting.map((w) => w.slug))
  /** The page a recipe is from, for one whose address is pasted again. */
  const byAddress = useMemo(() => new Map(recipes.flatMap((r) => (r.origin ? [[addressOf(r.origin.url), r.id] as const] : []))), [recipes])
  const bankIdOf = (r: { slug: string; source: { url: string } | null }) => imported.get(r.slug) ?? (r.source && byAddress.get(addressOf(r.source.url))) ?? null
  /** What is in the bank or in the queue is found there. */
  const undecided = found.waiting.filter((o) => !imported.has(o.slug) && !queued.has(o.slug))

  const pick = (next: Tab) => {
    setTab(next)
    setError(null)
    setLinkError(null)
  }

  const [address, setAddress] = useState('')
  const [reading, setReading] = useState(false)
  const [linkError, setLinkError] = useState<{ text: string; id?: string } | null>(null)
  const openAddress = async (text: string) => {
    const wanted = addressOf(text)
    if (!wanted) return setLinkError({ text: say('Det där är ingen webbadress. Kopiera den från webbläsarens adressfält.') })
    const id = byAddress.get(wanted)
    if (id) return setLinkError({ text: say('Det receptet har du redan.'), id })
    setLinkError(null)
    setReading(true)
    try {
      const result = await readAddress(wanted)
      if ('slug' in result) {
        setAddress('')
        await show(result.slug)
      } else if (aiReady) {
        // A page the program cannot read by itself is no trouble for the AI.
        handToAi(wanted)
        window.location.hash = aiHref()
      } else {
        handOver(result.found, result.why)
        window.location.hash = writeHref()
      }
    } catch (err) {
      setLinkError({ text: (err as Error).message })
    } finally {
      setReading(false)
    }
  }

  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const photos = async (files: FileList | null) => {
    if (!files?.length) return
    setError(null)
    try {
      handToAi('', await Promise.all([...files].slice(0, 4).map(shrink)))
      window.location.hash = aiHref()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const search = async (wanted: string) => {
    const q = wanted.trim()
    if (q.length < 2 || busy) return
    // An address in the search field is what it looks like.
    if (/^https?:\/\//i.test(q) && addressOf(q)) {
      pick('own')
      setAddress(q)
      return openAddress(q)
    }
    setBusy(true)
    setError(null)
    try {
      const result = await findRecipes(q)
      setHits(result.hits)
      setTotal(result.total)
      setSearched(q)
      if (result.left !== null) setLeft(result.left)
      setFilter('')
      if (result.hits.length > 0) setFound(await noteSearch(q))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const again = (q: string) => {
    setTab('search')
    setQuery(q)
    scroller().scrollTo({ top: 0, behavior: 'instant' })
    void search(q)
  }

  /** The next hundred hits for the same search — one more request. */
  const more = async () => {
    if (!hits || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await findRecipes(searched, hits.length)
      const had = new Set(hits.map((h) => h.slug))
      setHits([...hits, ...result.hits.filter((h) => !had.has(h.slug))])
      if (result.left !== null) setLeft(result.left)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const drop = async ({ slug, title, source, begun, own }: Waiting) => {
    if (own) {
      if (!(await askConfirm(say('Ta bort receptet?'), source ? say('{0} är inte tillagt än. Det går att hämta igen från {1}.', title, source) : say('{0} är inte tillagt än, och det du har skrivit går inte att få tillbaka.', title), say('Ta bort')))) return
    } else if (begun && !(await askConfirm(say('Ta bort ur listan?'), say('Det du har ändrat i {0} försvinner. Själva receptet går att söka fram igen.', title), say('Ta bort')))) return
    try {
      if (own) await dropWritten(slug)
      setFound(await forgetOpened(slug))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const show = async (slug: string) => {
    setBusy(true)
    setError(null)
    try {
      const result = await loadFoundRecipe(slug)
      setOpen(result.recipe)
      if (result.left !== null) setLeft(result.left)
      setFound(await noteOpened(slug))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const words = fold(filter).split(/\s+/).filter(Boolean)
  const visible = (hits ?? []).filter((h) => words.every((w) => fold(`${h.title} ${h.description ?? ''}`).includes(w)))

  const waitingList = undecided.length === 0 ? (
    <p className={QUIET}>{say('Recept du öppnar eller lägger in själv ligger här tills de är tillagda.')}</p>
  ) : (
    <ul className={onPhone ? '' : 'border-t border-rule'}>
      {undecided.map((o) => {
        const look = 'block min-w-0 flex-1 py-2.5 text-left font-sans text-ink hover:text-accent disabled:opacity-60'
        const inside = (
          <>
            <span className="block text-[1.1rem] leading-snug font-semibold">{o.title}</span>
            <span className="mt-0.5 block text-[0.95rem] text-ink-soft">{o.source ?? say('skrivet själv')}, {dayOf(o.at)}</span>
          </>
        )
        return (
          <li key={o.slug} className="flex items-center gap-2 border-b border-rule">
            {/* Begun on: straight back to where they were. */}
            {o.begun || o.own
              ? <a href={importHref(o.slug)} className={look}>{inside}</a>
              : <button type="button" disabled={busy} onClick={() => void show(o.slug)} className={look}>{inside}</button>}
            {o.begun && <span className="shrink-0 rounded-[10px] bg-accent-soft px-2.5 py-1 font-sans text-[0.95rem] font-semibold text-ink">{say('påbörjat')}</span>}
            <button type="button" onClick={() => void drop(o)} aria-label={say('Ta bort {0} ur listan', o.title)} className={CROSS}>×</button>
          </li>
        )
      })}
    </ul>
  )
  const searchList = found.searches.length === 0 ? (
    <p className={QUIET}>{say('Dina sökningar sparas också här, så att du kan göra om dem.')}</p>
  ) : (
    <ul className="flex flex-wrap gap-2">
      {found.searches.map((q) => (
        <li key={q} className="inline-flex max-w-full items-center rounded-[14px] border border-rule bg-raised">
          <button type="button" disabled={busy} onClick={() => again(q)} className="min-h-11 min-w-0 truncate pl-3.5 font-sans text-[1.05rem] font-medium text-ink hover:text-accent disabled:opacity-60">{q}</button>
          <button type="button" onClick={() => void forgetSearch(q).then(setFound, (e: Error) => setError(e.message))} aria-label={say('Ta bort {0} ur listan', q)} className={CROSS}>×</button>
        </li>
      ))}
    </ul>
  )
  const queueList = queue.items.length > 0 && (
    <section className="mb-9">
      <h2 className={HEADING}>{ai ? say('I kön till min AI') : say('Sparade recept')}</h2>
      {ai && <p className={`${QUIET} mt-1`}>{say('Säg till din AI att lägga in recepten i kön, så kopplas de till dina ingredienser och kalorier.')}</p>}
      <ul className="mt-3 border-t border-rule">
        {queue.items.map((item) => (
          <li key={item.slug} className="flex items-center gap-2 border-b border-rule font-sans text-ink">
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-5 gap-y-1 py-2.5">
              <p className="min-w-0 flex-1 basis-60">
                <span className="block text-[1.1rem] leading-snug font-semibold">{item.title}</span>
                <span className="block text-[0.95rem] text-ink-soft">{[item.source, item.note].filter(Boolean).join(', ')}</span>
              </p>
              {aiOn && <a href={aiHref(item.slug)} className="py-1 font-semibold text-accent underline underline-offset-4">{say('Lägg till med AI')}</a>}
              <a href={importHref(item.slug)} className="py-1 font-semibold text-accent underline underline-offset-4">{say('Lägg till nu')}</a>
            </div>
            <button type="button" onClick={() => void unqueueRecipe(item.slug).then(setQueue)} aria-label={say('Ta bort {0} ur kön', item.title)} className={CROSS}>×</button>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <div>
      <Tabs tab={tab} onPick={pick} />
      {error && <p role="alert" className="mt-5 rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}

      {tab === 'search' && (
        <div className="mt-6">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              void search(query)
            }}
            className="flex gap-2.5"
          >
            <input
              type="search"
              aria-label={say('Sök recept')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={say('kycklinggryta, kokos, lax i ugn')}
              className={`${FIELD} min-h-12 min-w-0 flex-1`}
            />
            <button type="submit" disabled={busy || query.trim().length < 2} className={`${MAIN} shrink-0`}>
              {busy ? <Working>{say('Hämtar…')}</Working> : say('Sök')}
            </button>
          </form>
          <p className="numerals mt-2 font-sans text-[0.95rem] text-ink-soft">
            {left !== null ? say('{0} nya sökningar kvar i dag', left) : say('Du kan göra 50 nya sökningar om dagen.')}
          </p>

          {hits && (
            <section className={onPhone ? 'mt-5' : 'mt-7'}>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <h2 className={HEADING}>
                  {total !== null && total > hits.length
                    ? say('{0} av {1} träffar för ”{2}”', hits.length, shownNumber(total, 0), searched)
                    : say('{0} träffar för ”{1}”', hits.length, searched)}
                </h2>
                {hits.length > 0 && (
                  <input
                    type="search"
                    aria-label={say('Visa bara träffar med ett visst ord')}
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder={say('Visa bara träffar med ordet …')}
                    className={`${FIELD} sm:w-80`}
                  />
                )}
              </div>
              {hits.length > 0 && visible.length === 0 && <p className={`${QUIET} mt-4`}>{say('Ingen av träffarna har det ordet.')}</p>}
              <ul className={onPhone ? 'mt-4 border-t border-rule' : 'mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3'}>
                {visible.map((h) => (
                  <li key={h.slug}>
                    <button
                      type="button"
                      onClick={() => void show(h.slug)}
                      disabled={busy}
                      className={`group flex h-full w-full flex-col gap-1 text-left font-sans disabled:opacity-60 ${onPhone ? 'border-b border-rule py-3.5' : 'rounded-[16px] border border-rule bg-raised px-[18px] py-4 hover:border-ink-soft'}`}
                    >
                      <span className="block text-[1.1rem] leading-snug font-semibold text-ink group-hover:text-accent">{h.title}</span>
                      {h.description && <span className="line-clamp-2 text-[1rem] leading-snug text-ink-soft">{h.description}</span>}
                      <span className="numerals block text-[0.95rem] text-ink-soft">
                        {[h.servings && say('{0} port', h.servings), h.total_minutes && say('{0} min', h.total_minutes), difficulty(h.difficulty)].filter(Boolean).join(', ')}
                        {imported.has(h.slug) ? (
                          <span className="ml-2.5 font-semibold text-teal">{archivedIds.has(imported.get(h.slug)!) ? say('finns redan, arkiverat') : say('finns redan')}</span>
                        ) : queued.has(h.slug) ? (
                          <span className="ml-2.5 font-semibold text-teal">{say('i kön')}</span>
                        ) : seen.has(h.slug) && (
                          <span className="ml-2.5 font-semibold text-teal">{say('öppnat förut')}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {total !== null && total > hits.length && (
                <button type="button" onClick={() => void more()} disabled={busy} className={`${OTHER} mt-5 max-sm:w-full`}>
                  {busy ? <Working>{say('Hämtar…')}</Working> : say('Visa {0} till, räknas som en sökning', Math.min(100, total - hits.length))}
                </button>
              )}
            </section>
          )}
        </div>
      )}

      {tab === 'earlier' && (!searchable ? (
        <div className="mt-6 max-w-3xl">
          {queueList}
          {waitingList}
        </div>
      ) : onPhone ? (
        <div className="mt-3">
          <div className="mb-5 grid grid-cols-2 border-b border-rule">
            {([['waiting', say('Inte tillagda'), undecided.length], ['searches', say('Sökningar'), found.searches.length]] as const).map(([id, name, n]) => (
              <button key={id} type="button" aria-pressed={part === id} onClick={() => setPart(id)} className={`-mb-px min-h-12 border-b-[3px] px-1 font-sans text-[1.05rem] font-semibold ${part === id ? 'border-accent text-ink' : 'border-transparent text-ink-soft'}`}>
                {name} <span className="numerals">{n}</span>
              </button>
            ))}
          </div>
          {part === 'waiting' ? <>{queueList}{waitingList}</> : searchList}
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-x-11 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            {queueList}
            <h2 className={`${HEADING} mb-3`}>{say('Inte tillagda än')}</h2>
            {waitingList}
          </div>
          <section className="min-w-0">
            <h2 className={`${HEADING} mb-3`}>{say('Sökningar')}</h2>
            {searchList}
          </section>
        </div>
      ))}

      {tab === 'own' && (
        <div className="mt-1">
          <Way title={say('Från en webbsida')} text={say('Klistra in adressen till receptet, så hämtas det.')}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void openAddress(address)
              }}
              className="flex w-full flex-wrap gap-2.5"
            >
              <input
                type="text"
                inputMode="url"
                aria-label={say('Sidans adress')}
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value)
                  setLinkError(null)
                }}
                placeholder={searchable ? 'https://www.koket.se/…' : 'https://…'}
                className={`${FIELD} min-h-12 min-w-0 flex-[1_1_14rem]`}
              />
              <button type="submit" disabled={reading || !address.trim()} className={`${MAIN} max-sm:w-full`}>
                {reading ? <Working>{say('Läser sidan…')}</Working> : say('Hämta receptet')}
              </button>
            </form>
            {linkError && (
              <p role="alert" className="font-sans text-[1rem] text-ink">
                {linkError.text} {linkError.id && <a href={recipeHref(linkError.id)} className="font-semibold text-accent underline underline-offset-4">{say('Öppna det')}</a>}
              </p>
            )}
          </Way>
          {aiOn && (
            <Way title={say('Från text eller foto')} text={say('AI:n gör klart receptet på ungefär en minut.')}>
              {onPhone && <button type="button" onClick={() => camera.current?.click()} className={`${MAIN} w-full`}>{say('Ta kort på receptet')}</button>}
              <button type="button" onClick={() => picker.current?.click()} className={onPhone ? `${OTHER} flex-1 px-2` : MAIN}>{say('Välj en bild')}</button>
              <a href={aiHref()} className={`${OTHER} ${onPhone ? 'flex-1 px-2' : ''}`}>{say('Klistra in text')}</a>
              <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label={say('Ta kort på receptet')} onChange={(e) => void photos(e.target.files)} />
              <input ref={picker} type="file" accept="image/*" multiple hidden aria-label={say('Välj bilder av receptet')} onChange={(e) => void photos(e.target.files)} />
            </Way>
          )}
          <Way title={say('Skriv själv')} text={say('Välj ingredienser ur listan och skriv stegen.')}>
            <a href={writeHref()} className={`${OTHER} max-sm:w-full`}>{say('Skriv ett eget recept')}</a>
          </Way>
        </div>
      )}

      {tab === 'search' && (
        <p className="mt-12 font-sans text-[0.95rem] leading-relaxed text-ink-soft">
          {say('Data från ')}
          <a href="https://receptapi.se" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent">
            ReceptAPI – receptapi.se
          </a>
          {say('. Recepten kommer från ICA, Arla, Köket med flera; varje recept länkar till sitt original.')}
        </p>
      )}

      {open && (
        <FoundRecipeDialog
          recipe={open}
          importedId={bankIdOf(open)}
          importedArchived={archivedIds.has(bankIdOf(open) ?? '')}
          queued={queued.has(open.slug)}
          onQueue={(note) =>
            queueRecipe({ slug: open.slug, title: open.title, source: open.source?.name ?? null, note }).then(setQueue)
          }
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

function FoundRecipeDialog({
  recipe,
  importedId,
  importedArchived,
  queued,
  onQueue,
  onClose,
}: {
  recipe: FoundRecipeFull
  importedId: string | null
  /** The imported recipe has since been put in Arkivet. */
  importedArchived: boolean
  queued: boolean
  onQueue: (note: string) => Promise<void>
  onClose: () => void
}) {
  const [note, setNote] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const unlock = lockScroll()
    return () => {
      window.removeEventListener('keydown', onKey)
      unlock()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const settings = useSettings()
  const ai = aiOn ? settings.ai : null
  const button = 'inline-flex min-h-11 items-center rounded-[14px] px-5 font-sans text-[0.95rem] font-semibold'
  const main = 'bg-accent text-paper hover:opacity-90'
  const addNow = (
    <span className="flex flex-wrap gap-3">
      <a href={importHref(recipe.slug)} className={`${button} ${aiOn ? 'border border-ink-soft text-ink hover:border-ink' : main}`}>
        {say('Lägg till nu')}
      </a>
      {aiOn && <a href={aiHref(recipe.slug)} className={`${button} ${main}`}>{say('Lägg till med AI')}</a>}
    </span>
  )

  // Ingredient lines under their group headings ("Sås", "Raita"), in order.
  const groups: { name: string | null; lines: string[] }[] = []
  for (const i of recipe.ingredients) {
    const last = groups[groups.length - 1]
    if (last && last.name === i.group) last.lines.push(i.raw_text)
    else groups.push({ name: i.group, lines: [i.raw_text] })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={recipe.title} className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:max-h-[85vh] sm:rounded-[28px]">
        <header className="border-b border-rule px-5 pt-4 pb-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="wonk font-display text-2xl font-semibold text-ink">{recipe.title}</h2>
            <button type="button" onClick={onClose} className="font-sans text-[0.85rem] text-ink-soft hover:text-accent">
              {say('Stäng')}
            </button>
          </div>
          <p className="numerals mt-1 font-sans text-[0.85rem] text-ink-faint">
            {[recipe.servings && formatServings(recipe.servings), recipe.total_minutes && formatMinutes(recipe.total_minutes), difficulty(recipe.difficulty)]
              .filter(Boolean)
              .join(' · ')}
            {recipe.source && (
              <>
                {say(' · original: ')}
                <a href={recipe.source.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent">
                  {recipe.source.name}
                </a>
              </>
            )}
          </p>
        </header>

        <div className="grid gap-6 overflow-y-auto px-5 py-4 md:grid-cols-[1fr_1.3fr]">
          <div>
            {recipe.description && <p className="font-sans text-[0.85rem] leading-relaxed text-ink-soft">{recipe.description}</p>}
            {groups.map((g, gi) => (
              <div key={gi} className="mt-4">
                {g.name && <h3 className={fieldLabel}>{g.name}</h3>}
                <ul className="mt-1 space-y-0.5 font-sans text-[0.88rem] text-ink">
                  {g.lines.map((line, li) => (
                    <li key={li}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <ol className="space-y-3">
            {recipe.steps.map((s, i) => (
              <li key={i} className="flex gap-3 font-sans text-[0.86rem] leading-relaxed text-ink">
                <span className="numerals shrink-0 font-semibold text-accent">{i + 1}</span>
                {s.text}
              </li>
            ))}
          </ol>
        </div>

        <footer className="border-t border-rule px-5 py-3">
          {importedId ? (
            <a href={recipeHref(importedId)} className="font-sans text-[0.85rem] text-teal underline underline-offset-2">
              {importedArchived ? say('Finns redan, i arkivet — öppna det') : say('Finns redan i receptbanken — öppna det')}
            </a>
          ) : queued ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-sans text-[0.95rem] text-accent">{ai ? say('I kön till min AI.') : say('Sparat.')}</p>
              {addNow}
            </div>
          ) : !ai ? (
            <div className="flex justify-end">{addNow}</div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={say('Önskemål (valfritt), t.ex. utan svamp')}
                className="min-w-[12rem] flex-1 border-b border-dotted border-ink-faint bg-transparent py-1 font-sans text-[0.88rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void onQueue(note.trim())}
                className="min-h-11 rounded-[14px] border border-ink-soft px-5 font-sans text-[0.95rem] font-semibold text-ink hover:border-ink"
              >
                {say('Spara till min AI')}
              </button>
              {addNow}
            </div>
          )}
        </footer>
      </div>
    </div>
  )
}
