import { useEffect, useState } from 'react'
import { loadWritten, saveWrittenRecipe } from '../api.ts'
import { forgetChanges, forgetDraft, keepDraft, keptDraft } from '../recent.ts'
import { formatServings } from '../format.ts'
import { FIND_HREF, importHref } from '../routing.ts'
import type { PantryIngredient } from '../schema.ts'
import { EMPTY_FORM, type WrittenForm } from '../written.ts'
import { FIELD } from './fields.ts'
import { Stepper } from './ImportView.tsx'
import { Labelled } from './OwnFoodDialog.tsx'
import { RowsField } from './RowsField.tsx'
import { newRow, StepRows } from './StepRows.tsx'
import type { EditRow } from '../stepEdit.ts'
import { clipsOn } from '../clipsOn.ts'
import { SERVING_SECTION } from '../pickerOptions.ts'
import { sideLook } from '../../mobile/clips/recept.mjs'
import { say } from '../language.ts'
import { Working } from './Working.tsx'

/** What a page gave that could not be read to the end, and why: put in the form it is sent on to. */
let handed: { form: Partial<WrittenForm>; why: string } | null = null
export function handOver(form: Partial<WrittenForm>, why: string): void {
  handed = { form, why }
}

/** The user's own is chosen from the list, unless it was begun as text. */
const begin = (form: WrittenForm): WrittenForm => ({ ...form, rows: form.rows ?? (form.source || form.ingredients ? null : []) })

const LINK = 'font-sans text-[0.95rem] font-semibold text-accent underline underline-offset-4'

/**
 * An own recipe (2026-12-29, the user): the ingredients chosen from the list, the steps in rows, each
 * with its clip for Laga-läget chosen beside it if one wants to (2026-12-30, the user). Copied from a page the program cannot read, the ingredients may be text too: those lines
 * are read when it is saved. Then it is gone through on the same page as a recipe that was found.
 */
export function WriteView({ slug, pantry, onIngredientSaved }: { slug: string | null; pantry: readonly PantryIngredient[]; onIngredientSaved: (entry: PantryIngredient) => void }) {
  const [given] = useState(() => {
    const from = slug === null ? handed : null
    handed = null
    return from
  })
  const [form, setForm] = useState<WrittenForm | null>(() => (slug !== null ? null : begin(keptDraft<WrittenForm>(given?.form.source?.url) ?? { ...EMPTY_FORM, ...given?.form })))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  /** Raised when the steps are to be read from the form again. */
  const [emptied, setEmptied] = useState(0)

  useEffect(() => {
    if (slug !== null) loadWritten(slug).then(setForm, (e: Error) => setError(e.message))
  }, [slug])
  // Left half written: it is there the next time.
  useEffect(() => {
    if (slug === null && form && !saving && (form.title || form.ingredients || form.rows?.length || form.steps)) keepDraft(form)
  }, [slug, form, saving])

  if (!form) return error ? <p role="alert" className="rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p> : <p className="font-sans text-[1rem] text-ink-soft"><Working>{say('Läser receptet…')}</Working></p>
  const set = (change: Partial<WrittenForm>) => setForm({ ...form, ...change })
  const { rows } = form
  const empty = !form.title && !form.ingredients && !rows?.length && !form.steps
  const ready = form.title.trim() && (rows ? rows.some((r) => !('heading' in r)) : form.ingredients.trim()) && form.steps.trim()

  const save = async () => {
    if (!ready || saving) return
    setSaving(true)
    setError(null)
    try {
      const saved = await saveWrittenRecipe({ ...form, rows: rows && rows.filter((r) => !('heading' in r) || r.heading.trim()) }, slug)
      if (slug === null) forgetDraft(form.source?.url)
      // The answers were to other lines.
      else await forgetChanges(slug)
      window.location.hash = importHref(saved)
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-8">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <a href={slug === null ? FIND_HREF : importHref(slug)} className={LINK}>{slug === null ? say('Till Hitta recept') : say('Tillbaka utan att ändra')}</a>
        {slug === null && !empty && (
          <button type="button" onClick={() => { forgetDraft(form.source?.url); setForm(begin(EMPTY_FORM)); setEmptied(emptied + 1) }} className={LINK}>{say('Töm allt')}</button>
        )}
      </div>
      {given && <p role="status" className="rounded-[16px] bg-ochre-soft px-4 py-3 font-sans text-[1rem] leading-relaxed text-ink">{given.why}</p>}
      {form.source && (
        <p className="font-sans text-[1rem] text-ink-soft">
          {say('Från ')}<a href={form.source.url} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">{form.source.name}</a>{say(', och det står på receptet sedan.')}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="min-w-64 flex-1">
          <Labelled label={say('Namn')}>
            <input value={form.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} className={FIELD} />
          </Labelled>
        </div>
        <div className="font-sans">
          <span className="block text-[1rem] font-semibold text-ink">{say('Portioner')}</span>
          <span className="mt-1.5 block"><Stepper value={form.servings} min={1} max={100} onChange={(servings) => set({ servings })} /></span>
        </div>
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-2">
        {rows ? (
          <div>
            <h2 className="font-sans text-[1rem] font-semibold text-ink">{say('Ingredienser')}</h2>
            <p className="mt-0.5 mb-3 font-sans text-[0.95rem] leading-snug text-ink-soft">{say('Mängderna är för {0}.', formatServings(form.servings))}</p>
            <RowsField rows={rows} servings={form.servings} pantry={pantry} onChange={(next) => set({ rows: next })} onCreated={onIngredientSaved} />
            {/* Text is read in Swedish only (server/propose.ts). */}
            {rows.length === 0 && (
              <p className="mt-5 font-sans text-[0.95rem] leading-snug text-ink-soft">
                {say('Har du receptet som text? ')}<button type="button" onClick={() => set({ rows: null })} className={`${LINK} min-h-11`}>{say('Klistra in ingredienserna i stället')}</button>
              </p>
            )}
          </div>
        ) : (
        <div>
        <Labelled label={say('Ingredienser')} hint={say('En på varje rad. En rubrik skrivs med kolon, som Sås:')}>
          <textarea
            value={form.ingredients}
            onChange={(e) => set({ ingredients: e.target.value })}
            placeholder={say('500 g köttfärs\n1 gul lök\n2 dl grädde\nSås:\n2 dl yoghurt\nsalt och peppar')}
            className={`${FIELD} field-sizing-content min-h-72 resize-y`}
          />
        </Labelled>
        {!form.source && !form.ingredients.trim() && <button type="button" onClick={() => set({ rows: [], ingredients: '' })} className={`${LINK} mt-2 min-h-11`}>{say('Välj från listan i stället')}</button>}
        </div>
        )}
        <div>
          <h2 className="font-sans text-[1rem] font-semibold text-ink">{say('Gör så här')}</h2>
          <p className="mt-0.5 mb-3 font-sans text-[0.95rem] leading-snug text-ink-soft">
            {clipsOn ? say('Skriv ett steg i taget, och välj ett klipp till Laga-läget om du vill. Enter börjar på nästa.') : say('Skriv ett steg i taget. Enter börjar på nästa.')}
          </p>
          <StepsField key={emptied} form={form} onChange={set} />
        </div>
      </div>
      {error && <p role="alert" className="rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" onClick={() => void save()} disabled={!ready || saving} className="min-h-13 rounded-[16px] bg-accent px-8 font-sans text-[1.1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-50">
          {saving ? <Working>{say('Läser…')}</Working> : rows ? say('Fortsätt') : say('Räkna ut kalorierna')}
        </button>
        <p className="max-w-md font-sans text-[0.95rem] leading-snug text-ink-soft">
          {rows ? say('Sedan ser du hela receptet med kalorierna, innan det läggs till.') : slug === null ? say('Sedan ser du hur varje rad har tolkats, innan receptet läggs till.') : say('Alla rader läses om, så det du har svarat på dem får du svara på igen.')}
        </p>
      </div>
    </div>
  )
}

/** The steps as rows; in the form they are lines of text with their clips beside them. */
function StepsField({ form, onChange }: { form: WrittenForm; onChange: (change: Pick<WrittenForm, 'steps' | 'clips'>) => void }) {
  const [rows, setRows] = useState<EditRow[]>(() => form.steps.split('\n').map((text, i) => newRow(text.trim(), form.clips?.[i] ?? null)))
  const names = form.rows ? form.rows.flatMap((r) => ('reading' in r ? [r.reading.entry.name] : 'free' in r ? [r.free.name] : [])) : form.ingredients.split('\n')
  const change = (next: EditRow[]) => {
    setRows(next)
    const said = next.filter((r) => r.text.trim())
    onChange({ steps: said.map((r) => r.text).join('\n'), clips: said.some((r) => r.clips) ? said.map((r) => r.clips && [...r.clips]) : null })
  }
  return <StepRows rows={rows} onChange={change} textOnly={!clipsOn} side={sideLook(servingOf(form))} names={names} />
}

/** What it is eaten with, for the clips: the first ingredient under Till servering. */
function servingOf({ rows }: WrittenForm): string | undefined {
  const at = rows?.findIndex((r) => 'heading' in r && r.heading === SERVING_SECTION) ?? -1
  const row = at < 0 ? undefined : rows![at + 1]
  return row && 'reading' in row ? row.reading.entry.name : undefined
}
