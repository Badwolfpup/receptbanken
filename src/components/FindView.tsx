import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { lockScroll } from '../scrollLock.ts'
import {
  findRecipes,
  loadFoundRecipe,
  loadQueue,
  queueRecipe,
  unqueueRecipe,
  type FoundRecipe,
  type FoundRecipeFull,
} from '../api.ts'
import type { Recipe, RecipeQueue } from '../schema.ts'
import { fold } from '../filtering.ts'
import { recipeHref } from '../routing.ts'

type Props = {
  /** The recipe bank, to mark what has already been imported. */
  recipes: readonly Recipe[]
}

const fieldLabel = 'font-sans text-[0.8rem] text-ink-faint'

/** "via ReceptAPI" recipes carry their ReceptAPI page in origin.viaUrl, ending in the slug. */
const importedSlug = (recipe: Recipe): string | null =>
  recipe.origin?.via === 'ReceptAPI' && recipe.origin.viaUrl ? recipe.origin.viaUrl.split('/').pop() ?? null : null

/**
 * Hitta recept: search ReceptAPI, browse, queue what looks good.
 *
 * ReceptAPI allows 50 requests a day without a key, so the tab is frugal by
 * design: a search is one request and returns up to 100 hits; narrowing them
 * down (text, tags) happens here, for free; opening one is one more request.
 * Both are cached on the server, so the same search or recipe twice is free.
 * Importing needs judgement — which saved ingredient, which calorie band — so
 * "Vill ha" only queues the recipe for Claude.
 */
export function FindView({ recipes }: Props) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<FoundRecipe[] | null>(null)
  const [searched, setSearched] = useState('')
  const [total, setTotal] = useState<number | null>(null)
  const [left, setLeft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [tags, setTags] = useState<ReadonlySet<string>>(new Set())
  const [open, setOpen] = useState<FoundRecipeFull | null>(null)
  const [queue, setQueue] = useState<RecipeQueue>({ schemaVersion: 1, items: [] })

  useEffect(() => {
    loadQueue().then(setQueue, () => undefined)
  }, [])

  const imported = useMemo(
    () => new Map(recipes.flatMap((r) => (importedSlug(r) ? [[importedSlug(r)!, r.id] as const] : []))),
    [recipes],
  )
  const archivedIds = useMemo(() => new Set(recipes.filter((r) => r.meta.archived).map((r) => r.id)), [recipes])
  const queued = new Set(queue.items.map((i) => i.slug))

  const search = async (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (q.length < 2 || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await findRecipes(q)
      setHits(result.hits)
      setTotal(result.total)
      setSearched(q)
      setLeft(result.left)
      setFilter('')
      setTags(new Set())
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  /** The next hundred hits for the same search — one more request. */
  const more = async () => {
    if (!hits || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await findRecipes(searched, hits.length)
      const seen = new Set(hits.map((h) => h.slug))
      setHits([...hits, ...result.hits.filter((h) => !seen.has(h.slug))])
      if (result.left !== null) setLeft(result.left)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const show = async (slug: string) => {
    setBusy(true)
    setError(null)
    try {
      const result = await loadFoundRecipe(slug)
      setOpen(result.recipe)
      if (result.left !== null) setLeft(result.left)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const h of hits ?? []) for (const t of h.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
    return [...counts.entries()]
      .filter(([, n]) => n > 1 && n < (hits?.length ?? 0))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([t]) => t)
  }, [hits])

  const words = fold(filter).split(/\s+/).filter(Boolean)
  const visible = (hits ?? []).filter(
    (h) =>
      words.every((w) => fold(`${h.title} ${h.description ?? ''} ${h.tags.join(' ')}`).includes(w)) &&
      [...tags].every((t) => h.tags.includes(t)),
  )

  const toggleTag = (tag: string) =>
    setTags((prev) => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })

  return (
    <div>
      {queue.items.length > 0 && (
        <section className="mb-8 rounded-[14px] border border-rule p-4">
          <h2 className={fieldLabel}>I kön till Claude · {queue.items.length}</h2>
          <ul className="mt-2 space-y-1">
            {queue.items.map((item) => (
              <li key={item.slug} className="flex items-baseline justify-between gap-3 font-sans text-[0.9rem] text-ink">
                <span>
                  {item.title}
                  {item.source && <span className="text-ink-faint"> · {item.source}</span>}
                  {item.note && <span className="text-ink-soft"> — {item.note}</span>}
                </span>
                <button
                  type="button"
                  onClick={() => unqueueRecipe(item.slug).then(setQueue)}
                  aria-label={`Ta bort ${item.title} ur kön`}
                  className="font-sans text-[1rem] leading-none text-ink-faint hover:text-accent"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 font-sans text-[0.85rem] text-ink-faint">
            Säg till Claude att lägga in recepten i kön, så kopplas de till dina ingredienser och kalorier.
          </p>
        </section>
      )}

      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <label className="min-w-[14rem] flex-1">
          <span className={fieldLabel}>Sök recept</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="t.ex. kycklinggryta, kokos, lax i ugn…"
            className="mt-1 w-full border-b border-dotted border-ink-faint bg-transparent py-1 font-sans text-[0.95rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={busy || query.trim().length < 2}
          className="border border-accent bg-accent font-semibold px-4 py-1.5 font-sans text-[0.85rem] text-paper hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Hämtar…' : 'Sök'}
        </button>
      </form>
      <p className="mt-2 font-sans text-[0.8rem] text-ink-faint">
        En sökning kostar ett av dagens 50 anrop och ger upp till 100 träffar; att filtrera i dem är gratis, och samma
        sökning igen likaså.{left !== null && <> Anrop kvar i dag: <span className="numerals">{left}</span>.</>}
      </p>
      {error && <p className="mt-3 font-sans text-[0.85rem] text-over">{error}</p>}

      {hits && (
        <section className="mt-8">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[12rem] flex-1">
              <span className={fieldLabel}>
                Filtrera i {hits.length}
                {total !== null && total > hits.length ? ` av ${total}` : ''} träffar för ”{searched}”
              </span>
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="ord i titel eller beskrivning"
                className="mt-1 w-full border-b border-dotted border-ink-faint bg-transparent py-1 font-sans text-[0.9rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
            </label>
            <span className="numerals font-sans text-[0.85rem] text-ink-soft">{visible.length} visas</span>
          </div>
          {tagCounts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tagCounts.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  aria-pressed={tags.has(tag)}
                  className={`border px-2 py-0.5 font-sans text-[0.8rem] ${
                    tags.has(tag) ? 'border-accent bg-accent text-paper' : 'border-rule text-ink-soft hover:text-ink'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}

          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((h) => (
              <li key={h.slug}>
                <button
                  type="button"
                  onClick={() => show(h.slug)}
                  disabled={busy}
                  className="group block h-full w-full rounded-[14px] border border-rule p-3 text-left hover:border-ink-faint disabled:opacity-60"
                >
                  <span className="block font-sans text-[0.95rem] font-medium text-ink group-hover:text-accent">{h.title}</span>
                  {h.description && (
                    <span className="mt-1 line-clamp-2 block font-sans text-[0.85rem] leading-snug text-ink-soft">
                      {h.description}
                    </span>
                  )}
                  <span className="numerals mt-2 block font-sans text-[0.8rem] text-ink-faint">
                    {[h.servings && `${h.servings} port`, h.total_minutes && `${h.total_minutes} min`, h.difficulty]
                      .filter(Boolean)
                      .join(' · ')}
                    {imported.has(h.slug) && (
                      <span className="ml-2 text-teal">
                        {archivedIds.has(imported.get(h.slug)!) ? 'finns redan, arkiverat' : 'finns redan'}
                      </span>
                    )}
                    {queued.has(h.slug) && <span className="ml-2 text-accent">i kön</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {total !== null && total > hits.length && (
            <button
              type="button"
              onClick={() => void more()}
              disabled={busy}
              className="mt-5 border border-rule px-4 py-1.5 font-sans text-[0.85rem] text-ink-soft hover:border-ink hover:text-ink disabled:opacity-50"
            >
              {busy ? 'Hämtar…' : `Visa ${Math.min(100, total - hits.length)} till (ett anrop) — ${total - hits.length} kvar`}
            </button>
          )}
        </section>
      )}

      <p className="mt-12 font-sans text-[0.8rem] text-ink-faint">
        Data från{' '}
        <a href="https://receptapi.se" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent">
          ReceptAPI – receptapi.se
        </a>
        . Recepten kommer från ICA, Arla, Köket med flera; varje recept länkar till sitt original.
      </p>

      {open && (
        <FoundRecipeDialog
          recipe={open}
          importedId={imported.get(open.slug) ?? null}
          importedArchived={archivedIds.has(imported.get(open.slug) ?? '')}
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
              Stäng
            </button>
          </div>
          <p className="numerals mt-1 font-sans text-[0.85rem] text-ink-faint">
            {[recipe.servings && `${recipe.servings} portioner`, recipe.total_minutes && `${recipe.total_minutes} min`, recipe.difficulty]
              .filter(Boolean)
              .join(' · ')}
            {recipe.source && (
              <>
                {' · original: '}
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
              {importedArchived ? 'Finns redan, i arkivet — öppna det' : 'Finns redan i receptbanken — öppna det'}
            </a>
          ) : queued ? (
            <p className="font-sans text-[0.85rem] text-accent">I kön till Claude.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Önskemål till Claude (valfritt), t.ex. utan svamp"
                className="min-w-[12rem] flex-1 border-b border-dotted border-ink-faint bg-transparent py-1 font-sans text-[0.88rem] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void onQueue(note.trim())}
                className="border border-accent bg-accent font-semibold px-4 py-1.5 font-sans text-[0.85rem] text-paper hover:opacity-90"
              >
                Vill ha
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>
  )
}
