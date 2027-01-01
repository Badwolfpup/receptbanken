import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { imageSrc, saveOwnFood } from '../api.ts'
import { kindPicture } from '../pictures.ts'
import { kindByName, KIND_NAMES } from '../foodKinds.ts'
import { ownFoodOf, type OwnFood } from '../ownFood.ts'
import type { PantryIngredient } from '../schema.ts'
import { lockScroll } from '../scrollLock.ts'
import { readLabel, searchShops, shopsHere, shopsNamed, type ShopAnswer, type ShopHit, type ShopLabel } from '../shops.ts'
import { tableDensity } from '../units.ts'
import { FIELD } from './fields.ts'
import { parseNumber, say, typedNumber } from '../language.ts'
import { Working } from './Working.tsx'

type Props = {
  /** What was searched for, as a new vara's name. */
  name?: string
  /** One of the user's own, to be changed. */
  entry?: PantryIngredient
  onSaved: (entry: PantryIngredient, recipes: number) => void
  onCancel: () => void
}

const number = (text: string): number | null => (text.trim() === '' ? null : parseNumber(text))
const shown = (n: number | null): string => (n === null ? '' : typedNumber(n, 1))

/** Small enough for a card, whatever the camera made of it. */
async function smaller(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error(say('Bilden gick inte att läsa. Välj en JPEG, PNG eller WebP.'))
  })
  const scale = Math.min(1, 800 / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const pen = canvas.getContext('2d')!
  // A cut-out has nothing behind it, and JPEG would make that black.
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height)
  return new Promise((done, failed) => canvas.toBlob((b) => (b ? done(b) : failed(new Error(say('Bilden gick inte att läsa.')))), 'image/jpeg', 0.86))
}

/** "Egen vara" (2026-12-29, the user): the name and the calories off the packet, and what one weighs if it is counted so. */
export function OwnFoodDialog({ name, entry, onSaved, onCancel }: Props) {
  const before = entry && ownFoodOf(entry)
  const start = (name ?? '').trim()
  const [called, setCalled] = useState(before?.name ?? start.charAt(0).toUpperCase() + start.slice(1))
  const [kcal, setKcal] = useState(before ? shown(before.kcal) : '')
  /** Null until the user chooses: then it follows the name. */
  const [kind, setKind] = useState<string | null>(before?.category ?? null)
  const [piece, setPiece] = useState(shown(before?.pieceGrams ?? null))
  const [dl, setDl] = useState(shown(before?.dlGrams ?? null))
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  /** Begun from a packet in a shop (2026-12-31): what its label says, to be looked through and saved. */
  const [label, setLabel] = useState<ShopLabel | null>(null)
  const take = (from: ShopLabel) => {
    setLabel(from)
    setCalled(from.name)
    setKcal(shown(from.kcal))
    setDl(from.perVolume ? '100' : shown((tableDensity(from.name)?.density ?? 0) * 100 || null))
  }
  const file = useRef<HTMLInputElement>(null)
  const cancel = useRef(onCancel)
  useEffect(() => void (cancel.current = onCancel))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // This box only, not what it was opened from.
      e.stopImmediatePropagation()
      cancel.current()
    }
    window.addEventListener('keydown', onKey, true)
    const unlock = lockScroll()
    return () => {
      window.removeEventListener('keydown', onKey, true)
      unlock()
    }
  }, [])
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture])

  const category = kind ?? kindByName(called)
  const energy = number(kcal)
  const poured = number(dl)
  const weights = [number(piece), poured]
  const kilojoule = energy !== null && energy > 900
  const ready = called.trim().length > 0 && energy !== null && energy >= 0 && !kilojoule && weights.every((w) => w === null || w > 0)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    // It may be opened from inside another form.
    e.stopPropagation()
    if (!ready || saving) return
    setSaving(true)
    setError(null)
    try {
      const food: OwnFood = { name: called.trim(), kcal: energy, category: category as OwnFood['category'], pieceGrams: weights[0]!, dlGrams: weights[1]! }
      const { ingredient, recipes } = await saveOwnFood(label ? { ...food, from: { shop: label.shop, code: label.code } } : food, entry?.id, picture?.blob)
      onSaved(ingredient, recipes)
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  const photo = picture?.url ?? (entry?.image ? imageSrc(entry.image.file) : null)
  const image = photo ?? kindPicture(entry?.kind)
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={entry ? say('Ändra varan') : say('Egen vara')}
        onSubmit={(e) => void save(e)}
        className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:rounded-[28px]"
      >
        <div className="space-y-5 overflow-y-auto px-6 pt-6 pb-4">
          <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">{entry ? say('Ändra varan') : say('Egen vara')}</h2>
          <Labelled label={say('Namn')}>
            <input autoFocus value={called} maxLength={80} onChange={(e) => setCalled(e.target.value)} className={FIELD} />
          </Labelled>
          {!entry && <FromShop query={called.trim()} label={label} onTake={take} onDrop={() => { setLabel(null); setKcal(''); setDl('') }} />}
          <Labelled label={say('Kalorier per 100 g')} hint={kilojoule || label ? undefined : say('Står på förpackningen. Ta siffran före kcal, inte den före kJ.')}>
            <Number_ value={kcal} onChange={setKcal} unit="kcal" />
            {kilojoule && <span role="alert" className="mt-1.5 block text-[0.95rem] text-over">{say('Det är för mycket för att vara kcal. Är det kJ du har skrivit?')}</span>}
          </Labelled>
          <Labelled label={say('Var i butiken')}>
            <select value={category} onChange={(e) => setKind(e.target.value)} className={FIELD}>
              {KIND_NAMES().map(([id, text]) => <option key={id} value={id}>{text}</option>)}
            </select>
          </Labelled>
          <fieldset>
            <legend className="font-sans text-[1rem] font-semibold text-ink">{say('Vikt, om du inte väger den i gram')}</legend>
            <p className="mt-0.5 font-sans text-[0.95rem] leading-snug text-ink-soft">{say('Lämna tomt det som inte passar varan.')}</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Labelled label={say('1 st väger')} plain><Number_ value={piece} onChange={setPiece} unit="g" /></Labelled>
              <Labelled label={say('1 dl väger')} plain><Number_ value={dl} onChange={setDl} unit="g" /></Labelled>
            </div>
          </fieldset>
          <div className="flex items-center gap-4">
            <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-sunk">
              {image && <img src={image} alt="" className="size-full object-cover" />}
            </span>
            <button type="button" onClick={() => file.current?.click()} className="min-h-11 rounded-[12px] border border-ink-soft px-4 font-sans text-[1rem] text-ink hover:border-ink">
              {photo ? say('Byt bild') : say('Välj en bild')}
            </button>
            {!photo && <span className="font-sans text-[0.95rem] text-ink-soft">{label ? say('Annars tas butikens bild.') : say('Går bra utan.')}</span>}
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={(e) => {
                const chosen = e.target.files?.[0]
                e.target.value = ''
                if (chosen) void smaller(chosen).then((blob) => (setError(null), setPicture({ blob, url: URL.createObjectURL(blob) })), (err: Error) => setError(err.message))
              }}
            />
          </div>
          {entry && <p className="font-sans text-[0.95rem] leading-snug text-ink-soft">{say('Recept som använder varan räknas om när du sparar.')}</p>}
          {error && <p role="alert" className="rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}
        </div>
        <div className="flex justify-end gap-3 border-t border-rule px-6 py-4">
          <button type="button" onClick={onCancel} className="min-h-11 rounded-full px-4 font-sans text-[1rem] text-ink-soft hover:bg-sunk hover:text-ink">{say('Avbryt')}</button>
          <button type="submit" disabled={!ready || saving} className="min-h-11 rounded-full bg-accent px-6 font-sans text-[1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-40">
            {saving ? <Working>{say('Sparar…')}</Working> : say('Spara varan')}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Instead of copying the packet: the shops searched for the name typed, and only when asked, since they are to be asked sparingly. */
function FromShop({ query, label, onTake, onDrop }: { query: string; label: ShopLabel | null; onTake: (label: ShopLabel) => void; onDrop: () => void }) {
  const [answer, setAnswer] = useState<ShopAnswer | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (work: () => Promise<void>) => {
    setError(null)
    setWorking(true)
    await work().catch((e: Error) => setError(e.message))
    setWorking(false)
  }
  const take = (hit: ShopHit) =>
    run(async () => {
      onTake(await readLabel(hit))
      setAnswer(null)
    })
  const quiet = 'font-sans text-[0.95rem] leading-snug text-ink-soft'
  if (label) {
    return (
      <div className="rounded-[14px] bg-accent-soft px-4 py-3">
        <p className="font-sans text-[1rem] text-ink">{say('Hämtad från {0}: {1}', label.shop, label.description)}</p>
        {label.perVolume && <p className={`mt-1 ${quiet}`}>{say('Förpackningen räknar kalorierna per 100 ml. Programmet har räknat med att 1 dl väger 100 g.')}</p>}
        <button type="button" onClick={onDrop} className="min-h-11 font-sans text-[1rem] font-semibold text-accent underline underline-offset-4">{say('Ta en annan')}</button>
      </div>
    )
  }
  return (
    <div>
      <button type="button" disabled={working || query.length < 2} onClick={() => void run(async () => setAnswer(await searchShops(query)))} className="min-h-11 rounded-[12px] border border-ink-soft px-4 font-sans text-[1rem] text-ink hover:border-ink disabled:opacity-50">
        {working ? <Working>{say('Hämtar…')}</Working> : say('Sök hos {0}', shopsNamed())}
      </button>
      <p className={`mt-1.5 ${quiet}`}>{say('Då fylls kalorierna i. Annars skriver du av förpackningen.')}</p>
      {error && <p role="alert" className="mt-2 rounded-[14px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}
      {answer && answer.hits.length > 0 && (
        <ul className="mt-2 max-h-64 divide-y divide-rule overflow-y-auto rounded-[14px] border border-rule bg-raised">
          {answer.hits.map((h) => (
            <li key={`${h.shop}-${h.code}`}>
              <button type="button" disabled={working} onClick={() => void take(h)} className="block min-h-12 w-full px-3.5 py-2 text-left font-sans text-ink hover:bg-accent-soft disabled:opacity-60">
                <span className="block text-[1rem] leading-snug">{h.name}</span>
                <span className="block text-[0.9rem] text-ink-soft">{[h.shop, h.detail].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {answer && answer.silent.length > 0 && <p role="status" className={`mt-2 ${quiet}`}>{answer.silent.length > 1 ? say('Butikerna svarar inte just nu.') : say('{0} svarar inte just nu.', answer.silent[0]!)}</p>}
      {answer && answer.hits.length === 0 && answer.silent.length < shopsHere().length && <p role="status" className={`mt-2 ${quiet}`}>{say('Ingen vara hittades. Pröva ett kortare namn.')}</p>}
    </div>
  )
}

export function Labelled({ label, hint, plain, children }: { label: string; hint?: string; plain?: boolean; children: ReactNode }) {
  return (
    <label className="block font-sans">
      <span className={`block text-[1rem] text-ink ${plain ? '' : 'font-semibold'}`}>{label}</span>
      {hint && <span className="mt-0.5 block text-[0.95rem] leading-snug text-ink-soft">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </label>
  )
}

const Number_ = ({ value, onChange, unit }: { value: string; onChange: (text: string) => void; unit: string }) => (
  <span className="flex items-center gap-3 text-[1rem] text-ink">
    <input type="text" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} numerals w-32! text-right`} />
    {unit}
  </span>
)
