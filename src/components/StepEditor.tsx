import { useEffect, useMemo, useRef, useState } from 'react'
import { askConfirm } from '../ask.ts'
import { hasMethods, type Method } from '../method.ts'
import type { CatalogShelf, PantryIngredient, Recipe } from '../schema.ts'
import { lockScroll } from '../scrollLock.ts'
import { clipsOf } from '../stepClips.ts'
import { editRows, listOf, withRows, type EditRow, type StepList } from '../stepEdit.ts'
import { afterPreparing, clipsWithFood, definite, withFood } from '../stepWords.ts'
import { clipsOn } from '../clipsOn.ts'
import { newRow, StepRows } from './StepRows.tsx'
import { say } from '../language.ts'

/** Why it was opened: to change the steps, or because an ingredient was added that is to be in one of them. */
export type StepEditStart = { food: string; as: 'inStep' | 'ownStep' } | null

type Props = {
  /** With the ingredients as they are on the page, saved or not. */
  recipe: Recipe
  method: Method
  pantry: readonly PantryIngredient[]
  shelves: readonly CatalogShelf[]
  side: string | null
  start: StepEditStart
  /** The ingredients have changes too, and they are saved with the steps. */
  alsoRows: boolean
  busy: boolean
  error: string | null
  onSave: (recipe: Recipe) => void
  onClose: () => void
}

const BUTTON = 'min-h-12 rounded-[14px] border px-5 font-sans text-[1rem]'

/** "Ändra stegen", over the recipe's page (2026-12-30, the user); what a change does to the recipe is src/stepEdit.ts. */
export function StepEditor({ recipe, method, pantry, shelves, side, start, alsoRows, busy, error, onSave, onClose }: Props) {
  const data = useMemo(() => ({ pantry, shelves }), [pantry, shelves])
  const names = useMemo(() => recipe.ingredients.map((i) => i.name), [recipe])
  /** Changed so far in the other list, and the one that is changed now. */
  const [open, setOpen] = useState(() => {
    const list: StepList = clipsOn || method === 'airfryer' ? listOf(recipe, method) : 'steps'
    const rows = editRows(recipe, list, data)
    if (start?.as !== 'ownStep') return { recipe, list, rows, own: null }
    const row = newRow(), at = afterPreparing(rows)
    return { recipe, list, rows: [...rows.slice(0, at), row, ...rows.slice(at)], own: { id: row.id, food: start.food } }
  })
  const [picking, setPicking] = useState(start?.as === 'inStep')
  const [told, setTold] = useState<string | null>(null)
  const { list, rows } = open
  const small = list === 'moments'
  /** Its clips lie on the small steps. */
  const textOnly = !clipsOn || (list === 'steps' && !!recipe.moments)
  const body = useRef<HTMLDivElement>(null)

  const wanted = rows.filter((r) => r.text.trim() || r.from !== undefined || r.brought || r.clips?.length)
  const empty = wanted.find((r) => !r.text.trim())
  const changed = open.recipe !== recipe || JSON.stringify(wanted) !== JSON.stringify(editRows(open.recipe, list, data))
  const result = (): Recipe => withRows(open.recipe, list, wanted.map((r) => ({ ...r, text: r.text.trim() })), data)
  const show = (id: number) => requestAnimationFrame(() => body.current?.querySelector(`[data-row="${id}"]`)?.scrollIntoView({ block: 'center' }))

  /** The first empty row is pointed out instead of being saved without a word. */
  const ready = (): boolean => {
    if (wanted.length === 0) return false
    if (!empty) return true
    setTold(say('Ett steg saknar text. Skriv något, eller ta bort det.'))
    show(empty.id)
    return false
  }
  const turnTo = (to: StepList) => {
    if (to === list || !ready()) return
    const next = result()
    setTold(null)
    setOpen({ recipe: next, list: to, rows: editRows(next, to, data), own: null })
    body.current?.scrollTo(0, 0)
  }
  const pick = (row: EditRow) => {
    const food = start!.food
    setOpen({ ...open, rows: rows.map((r) => (r.id === row.id ? { ...r, text: withFood(r.text, food), clips: r.clips && clipsWithFood(r.clips, food) } : r)) })
    setPicking(false)
    setTold(say('Nu är {0} med i steget. Läs igenom det och ändra om något låter fel.', definite(food)))
    show(row.id)
  }

  const leave = async () => {
    if (changed && !(await askConfirm(say('Stänga utan att spara?'), say('Det du har ändrat i stegen försvinner.'), say('Stäng')))) return
    onClose()
  }
  const leaveRef = useRef(leave)
  leaveRef.current = leave
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The clip dialog and the questions over it have their own.
      if (e.key === 'Escape' && document.querySelectorAll('[role=dialog], [role=alertdialog]').length === 1) void leaveRef.current()
    }
    window.addEventListener('keydown', onKey)
    const unlock = lockScroll()
    return () => {
      window.removeEventListener('keydown', onKey)
      unlock()
    }
  }, [])

  // As on the recipe's page: read out of the text, for a fetched recipe only.
  const ideas = useMemo(
    () => (small || textOnly || !recipe.origin ? null : clipsOf(recipe, rows.map((r) => ({ text: r.text, ...(r.clips ? { clips: r.clips } : {}) })), method)),
    [small, textOnly, recipe, rows, method],
  )

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label={say('Ändra stegen')} className="flex h-full max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:max-h-[92vh] sm:rounded-[28px]">
        <header className="border-b border-rule px-4 py-3 sm:px-6">
          <h2 className="font-display text-[1.4rem] font-semibold text-ink">{picking ? say('Vilket steg ska {0} vara med i?', definite(start!.food)) : say('Ändra stegen')}</h2>
          {!picking && recipe.moments && clipsOn && list !== 'airfryerSteps' && (
            <div role="tablist" aria-label={say('Vilka steg')} className="mt-2 flex flex-wrap gap-2">
              {(['moments', 'steps'] as const).map((l) => (
                <button key={l} type="button" role="tab" aria-selected={l === list} onClick={() => turnTo(l)} className={`min-h-11 rounded-[12px] px-4 font-sans text-[0.95rem] font-semibold ${l === list ? 'bg-accent text-paper' : 'bg-accent-soft text-ink'}`}>
                  {l === 'moments' ? say('Laga-lägets små steg') : say('Texten i receptet')}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 font-sans text-[0.95rem] leading-snug text-ink-soft">
            {picking
              ? say('Tryck på Lägg in här vid steget.')
              : small
                ? say('Tryck på bilden för att byta klipp. Texten i receptet ändras med, i de meningar som hör till.')
                : textOnly && recipe.moments
                  ? say('Så står det i receptet. Laga-lägets små steg ändras för sig.')
                  : textOnly
                    ? say('Ett steg på varje rad.')
                    : say('Tryck på bilden för att byta klipp.')}
            {!picking && hasMethods(recipe) && say(' Ugnens och airfryerns steg ändras var för sig.')}
          </p>
        </header>

        <div ref={body} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
          {told && <p role="status" className="mb-3 rounded-[14px] bg-accent-soft px-4 py-2.5 font-sans text-[1rem] text-ink">{told}</p>}
          <StepRows
            key={list}
            rows={rows}
            onChange={(next) => setOpen({ ...open, rows: next })}
            suggested={ideas ? (_, i) => ideas[i]?.clips ?? [] : undefined}
            textOnly={textOnly}
            hides={!textOnly}
            side={side}
            names={names}
            start={open.own}
            // Back to the question on the page, unless something else has been changed here.
            onCalledOff={() => { if (!changed) onClose() }}
            onPick={picking ? pick : null}
          />
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-rule px-4 py-3 sm:px-6">
          <p role={error ? 'alert' : undefined} className={`mr-auto font-sans text-[0.95rem] ${error ? 'text-over' : 'text-ink-soft'}`}>{error ?? (alsoRows ? say('Dina ändringar i ingredienserna sparas också.') : '')}</p>
          <button type="button" onClick={() => void leave()} className={`${BUTTON} border-ink-soft text-ink hover:border-ink`}>{say('Avbryt')}</button>
          {!picking && (
            <button type="button" disabled={busy || !changed} onClick={() => ready() && onSave(result())} className={`${BUTTON} border-accent bg-accent font-semibold text-paper hover:opacity-90 disabled:opacity-40`}>
              {say('Spara')}
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
