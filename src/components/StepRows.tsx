import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MAX_CLIPS, ClipDialog } from './ClipDialog.tsx'
import { ClipStill } from './ClipView.tsx'
import type { ClipSpec } from '../schema.ts'
import type { EditRow } from '../stepEdit.ts'
import { clipName } from '../stepClips.ts'
import { sentenceOf } from '../stepWords.ts'
import { say } from '../language.ts'

/** A new row's number: never one that a row has had. */
let last = 10_000
export const newRow = (text = '', clips: readonly ClipSpec[] | null = null): EditRow => ({ id: ++last, text, clips })

type Props = {
  rows: readonly EditRow[]
  onChange: (rows: EditRow[]) => void
  /** What the program suggests to a row where nothing is decided. */
  suggested?: (row: EditRow, index: number) => readonly ClipSpec[]
  /** The text only: the recipe's clips lie on its small steps. */
  textOnly?: boolean
  /** Whether one can be passed over in Laga-läget and still be read; not while a recipe is first written. */
  hides?: boolean
  side: string | null
  /** The recipe's ingredients. */
  names: readonly string[]
  /** A row whose clip is chosen at once, for a new ingredient. */
  start?: { id: number; food: string } | null
  /** That one was called off, and the row made for it is gone. */
  onCalledOff?: () => void
  /** Instead of being changed, a row is pointed out: "Lägg in här". */
  onPick?: ((row: EditRow, index: number) => void) | null
  /** Shown over a row, for a moment's remark about it. */
  remark?: (row: EditRow, index: number) => string | null
}

const ICON = 'flex size-11 shrink-0 items-center justify-center rounded-[12px] font-sans text-[1.25rem] text-ink-soft hover:bg-sunk hover:text-ink disabled:opacity-25'
const WORDS = 'min-h-11 rounded-[12px] px-3 font-sans text-[0.95rem] text-accent hover:bg-accent-soft'

/**
 * The steps as rows to be changed (2026-12-30, the user): the text, the clip beside it, and buttons to move it, pass it
 * over or take it away. For a recipe's own page (StepEditor.tsx) and for one being written (WriteView.tsx).
 * Enter, or several lines pasted, makes several rows: one row is one step.
 */
export function StepRows({ rows, onChange, suggested, textOnly = false, hides = false, side, names, start = null, onCalledOff, onPick = null, remark }: Props) {
  const list = useRef<HTMLOListElement>(null)
  const [clipFor, setClipFor] = useState<{ id: number; food?: string } | null>(start)
  /** Taken away last, to be put back. */
  const [gone, setGone] = useState<{ row: EditRow; at: number } | null>(null)
  const focus = useRef<{ id: number; at: 'start' | 'end' } | null>(null)
  const rowOf = (id: number) => list.current?.querySelector<HTMLElement>(`[data-row="${id}"]`) ?? null

  useEffect(() => {
    if (!focus.current) return
    const { id, at } = focus.current
    focus.current = null
    const field = rowOf(id)?.querySelector('textarea')
    field?.focus()
    const place = at === 'start' ? 0 : (field?.value.length ?? 0)
    field?.setSelectionRange(place, place)
  })

  // The row that is moved stays where the finger or the pointer is, so it can be moved on at once.
  const moved = useRef<{ id: number; top: number; button: string } | null>(null)
  useLayoutEffect(() => {
    if (!moved.current) return
    const { id, top, button } = moved.current
    moved.current = null
    const el = rowOf(id)
    if (!el) return
    let box: HTMLElement | null = el.parentElement
    while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
    ;(box ?? document.documentElement).scrollTop += el.getBoundingClientRect().top - top
    el.querySelector<HTMLElement>(`[data-move="${button}"]`)?.focus({ preventScroll: true })
  })

  const change = (id: number, next: Partial<EditRow>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...next } : r)))
  const move = (index: number, by: -1 | 1) => {
    const row = rows[index]!, next = [...rows]
    moved.current = { id: row.id, top: rowOf(row.id)?.getBoundingClientRect().top ?? 0, button: by < 0 ? 'up' : 'down' }
    next.splice(index, 1)
    next.splice(index + by, 0, row)
    onChange(next)
  }
  const insert = (at: number) => {
    const row = newRow()
    focus.current = { id: row.id, at: 'end' }
    onChange([...rows.slice(0, at), row, ...rows.slice(at)])
  }
  const write = (index: number, text: string) => {
    const row = rows[index]!
    if (!text.includes('\n')) return change(row.id, { text })
    // Copied from somewhere they may have numbers or dots before them.
    const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').replace(/^\s*(?:(?:steg )?\d{1,2}[.):]\s+|[•·▢☐*–-]\s+)/i, '').trim())
    // Several pasted at once have no use for the empty ones between them.
    const [first = '', ...rest] = lines.length > 2 ? lines.filter(Boolean) : lines
    const more = rest.map((l) => newRow(l))
    if (more.length === 0) return change(row.id, { text: first })
    focus.current = { id: more.at(-1)!.id, at: more.length === 1 ? 'start' : 'end' }
    onChange([...rows.slice(0, index), { ...row, text: first }, ...more, ...rows.slice(index + 1)])
  }
  const hide = (row: EditRow, hidden: boolean) =>
    onChange(rows.map((r) => {
      if (r.id !== row.id) return r
      const { hidden: _, ...rest } = r
      return hidden ? { ...rest, hidden: true } : rest
    }))
  const remove = (index: number) => {
    setGone({ row: rows[index]!, at: index })
    onChange(rows.filter((_, i) => i !== index))
  }

  const clipsAt = (row: EditRow, i: number): readonly ClipSpec[] => row.clips ?? suggested?.(row, i) ?? []
  const all = textOnly ? [] : rows.map(clipsAt)
  const open = clipFor ? rows.findIndex((r) => r.id === clipFor.id) : -1
  const shown = open >= 0 ? rows[open]! : null
  // Only those shown in Laga-läget have a number there.
  let number = 0

  const undo = gone && (
    <li key="gone" className="flex flex-wrap items-center justify-between gap-x-4 rounded-[14px] bg-sunk px-4 py-1.5 font-sans text-[0.95rem] text-ink-soft">
      <span className="min-w-0 flex-1 truncate">{say('Borttaget: {0}', gone.row.text || say('ett tomt steg'))}</span>
      <button type="button" onClick={() => { onChange([...rows.slice(0, gone.at), gone.row, ...rows.slice(gone.at)]); setGone(null) }} className={WORDS}>
        {say('Ångra')}
      </button>
    </li>
  )

  return (
    <>
      <ol ref={list} className="space-y-1.5">
        {rows.map((row, i) => {
          const clips = all[i] ?? []
          const n = row.hidden ? null : ++number
          const note = remark?.(row, i)
          return [
            gone?.at === i && undo,
            <li key={row.id} data-row={row.id} className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-[18px] px-3 py-3 shadow-[0_0_0_1px_var(--rule)] sm:px-4 ${row.hidden ? 'bg-sunk' : 'bg-raised'}`}>
              <div className="flex gap-3 sm:row-span-2">
                <span className="numerals w-6 shrink-0 pt-2 text-center font-sans text-[1rem] font-semibold text-accent">{n}</span>
                {!textOnly && (
                  <button
                    type="button"
                    disabled={!!onPick}
                    onClick={() => setClipFor({ id: row.id })}
                    aria-label={clips.length ? say('Ändra klippet: {0}', clips.map(clipName).join(', ')) : say('Välj ett klipp')}
                    title={clips.map(clipName).join(', ')}
                    className={`relative size-20 shrink-0 overflow-hidden rounded-[14px] sm:size-24 ${row.hidden ? 'opacity-40' : ''} ${clips.length ? '' : 'border-[1.5px] border-dashed border-ink-faint font-sans text-[0.9rem] leading-tight text-accent hover:border-accent'}`}
                  >
                    {clips.length ? <ClipStill specs={[...all.slice(0, i), clips]} side={side} wait={40 + i * 25} className="w-full" /> : say('Välj klipp')}
                    {clips.length > 1 && <span className="numerals absolute right-1 bottom-1 rounded-[8px] bg-ink/70 px-1.5 font-sans text-[0.8rem] text-paper">{clips.length}</span>}
                    {!row.clips && clips.length > 0 && <span className="absolute inset-x-0 top-0 bg-ink/60 py-0.5 text-center font-sans text-[0.75rem] text-paper">{say('förslag')}</span>}
                  </button>
                )}
              </div>
              <div className="min-w-0">
                <textarea
                  value={row.text}
                  readOnly={!!onPick}
                  rows={1}
                  maxLength={4000}
                  aria-label={say('Steg {0}', i + 1)}
                  placeholder={say('Skriv vad man gör')}
                  onChange={(e) => write(i, e.target.value)}
                  onKeyDown={(e) => {
                    // An empty row is taken away the way it was made.
                    if (e.key !== 'Backspace' || row.text || row.brought || rows.length < 2) return
                    e.preventDefault()
                    focus.current = { id: rows[i === 0 ? 1 : i - 1]!.id, at: 'end' }
                    onChange(rows.filter((r) => r.id !== row.id))
                  }}
                  className={`field-sizing-content block min-h-11 w-full resize-none rounded-[12px] border border-rule bg-paper px-3 py-2 font-sans text-[1rem] leading-relaxed focus:border-accent focus:outline-none ${row.hidden ? 'text-ink-faint' : 'text-ink'}`}
                />
                {row.brought && <p className="mt-1 font-sans text-[0.9rem] leading-snug text-ink-faint">{say('Programmet lägger till det här efter vad rätten äts med.')}</p>}
                {row.hidden && <p className="mt-1 font-sans text-[0.9rem] leading-snug text-ink-soft">{say('Visas inte i Laga-läget. Texten står kvar i receptet.')}</p>}
                {note && <p className="mt-1 font-sans text-[0.95rem] text-over">{note}</p>}
              </div>
              {onPick ? (
                <div className="col-span-2 mt-2 flex items-end justify-end sm:col-span-1">
                  <button type="button" onClick={() => onPick(row, i)} className="min-h-11 rounded-[12px] border border-accent px-4 font-sans text-[0.95rem] font-semibold text-accent hover:bg-accent-soft">
                    {say('Lägg in här')}
                  </button>
                </div>
              ) : (
                <div className="col-span-2 mt-1.5 flex flex-wrap items-center justify-end gap-x-1 self-end sm:col-span-1">
                  {hides && (
                    <button type="button" title={say('Hoppa över i Laga-läget')} onClick={() => hide(row, !row.hidden)} className={`${WORDS} mr-auto`}>
                      {row.hidden ? say('Visa igen') : <><span className="sm:hidden">{say('Hoppa över')}</span><span className="hidden sm:inline">{say('Hoppa över i Laga-läget')}</span></>}
                    </button>
                  )}
                  <button type="button" data-move="up" disabled={i === 0} onClick={() => move(i, -1)} aria-label={say('Flytta upp steg {0}', i + 1)} className={ICON}>↑</button>
                  <button type="button" data-move="down" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={say('Flytta ner steg {0}', i + 1)} className={ICON}>↓</button>
                  <button type="button" onClick={() => insert(i + 1)} aria-label={say('Nytt steg efter steg {0}', i + 1)} title={say('Nytt steg här under')} className={ICON}>+</button>
                  {!row.brought && (
                    <button type="button" disabled={rows.length < 2} onClick={() => remove(i)} aria-label={say('Ta bort steg {0}', i + 1)} title={say('Ta bort')} className={ICON}>×</button>
                  )}
                </div>
              )}
            </li>,
          ]
        })}
        {gone && gone.at >= rows.length && undo}
      </ol>
      {!onPick && (
        <button type="button" onClick={() => insert(rows.length)} className="mt-3 min-h-12 w-full rounded-[14px] border-[1.5px] border-dashed border-ink-faint font-sans text-[1rem] text-accent hover:border-accent">
          {say('Lägg till ett steg')}
        </button>
      )}
      {shown && (
        <ClipDialog
          number={open + 1}
          text={shown.text}
          clips={clipsAt(shown, open).slice(0, MAX_CLIPS)}
          suggested={!shown.clips && clipsAt(shown, open).length > 0}
          before={all.slice(0, open)}
          side={side}
          names={names}
          food={clipFor!.food}
          busy={false}
          onSave={(clips) => {
            // Said in words too, when nothing is written yet.
            const text = shown.text.trim() ? shown.text : clips.map((c) => sentenceOf(c, clipFor!.food ? [clipFor!.food, ...names] : names)).filter(Boolean).join(' ')
            change(shown.id, { clips, text })
            focus.current = { id: shown.id, at: 'end' }
            setClipFor(null)
          }}
          onClose={() => {
            setClipFor(null)
            // Nothing written and nothing chosen: no step (2026-12-31, the user).
            if (shown.text.trim() || shown.clips || shown.brought || shown.from !== undefined || rows.length < 2) return
            onChange(rows.filter((r) => r.id !== shown.id))
            if (clipFor!.food) onCalledOff?.()
          }}
        />
      )}
    </>
  )
}
