import { useEffect, useRef, useState } from 'react'
import { chooseFoodPhoto, choosePhoto, findPhotos, pictureFood, uploadImage, type Pictured } from '../api.ts'
import { shrink } from '../ai.ts'
import { say } from '../language.ts'
import type { FoundPhoto, FoundPhotos, PhotoSource } from '../photos.ts'
import type { PantryIngredient, Recipe, RecipeImage } from '../schema.ts'
import { lockScroll } from '../scrollLock.ts'
import { FIELD } from './fields.ts'
import { Working } from './Working.tsx'

const OTHER = 'inline-flex min-h-12 items-center rounded-[14px] border border-ink-soft px-5 font-sans text-[1rem] font-semibold text-ink hover:border-ink disabled:opacity-50'

export const PhotoPicker = ({ recipe, onChosen, onClose }: { recipe: Recipe; onChosen: (recipe: Recipe) => void; onClose: () => void }) => (
  <Picker of={`recipes/${recipe.id}`} name={recipe.title} onClose={onClose}
    onTake={async (photo) => onChosen(await choosePhoto(recipe.id, photo))}
    onOwn={async (file) => onChosen(await uploadImage(recipe.id, file))} />
)

/** The same for a vara, which has its category's picture or none until then. */
export const FoodPhotoPicker = ({ food, onChosen, onClose }: { food: PantryIngredient; onChosen: () => void; onClose: () => void }) => (
  <Picker of={`ingredients/${food.id}`} name={food.name} onClose={onClose}
    onTake={async (photo) => { await chooseFoodPhoto(food.id, photo); onChosen() }}
    onOwn={async (file) => { await pictureFood(food.id, file); onChosen() }} />
)

/** "Välj bild" (2026-12-31, the user): photos of the dish or the vara to choose among, or one of the user's own. The chosen one is saved in the bank. */
function Picker({ of, name, onTake, onOwn, onClose }: { of: Pictured; name: string; onTake: (photo: FoundPhoto) => Promise<void>; onOwn: (file: File) => Promise<void>; onClose: () => void }) {
  const [found, setFound] = useState<FoundPhotos | null>(null)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(true)
  /** Wikipedia is often busy and is asked again: said, so that it is not taken for having stopped. */
  const [slow, setSlow] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const own = useRef<HTMLInputElement>(null)
  /** Only the last search's answer counts. */
  const asked = useRef(0)
  const close = useRef(onClose)
  useEffect(() => void (close.current = onClose))

  const search = async (words: string | null, from: PhotoSource | null) => {
    const mine = ++asked.current
    setSearching(true)
    setError(null)
    try {
      const answer = await findPhotos(of, words, from)
      if (mine !== asked.current) return
      setFound(answer)
      setQuery(answer.query)
    } catch (e) {
      if (mine === asked.current) setError((e as Error).message)
    }
    if (mine === asked.current) setSearching(false)
  }

  useEffect(() => {
    void search(null, null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    const unlock = lockScroll()
    return () => {
      asked.current++
      window.removeEventListener('keydown', onKey, true)
      unlock()
    }
  }, [of])

  useEffect(() => {
    if (!searching) return
    const later = setTimeout(() => setSlow(true), 4000)
    return () => {
      clearTimeout(later)
      setSlow(false)
    }
  }, [searching])

  const save = async (what: string, make: () => Promise<void>) => {
    if (saving) return
    setSaving(what)
    setError(null)
    try {
      await make()
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(null)
    }
  }
  const take = (photo: FoundPhoto) => save(photo.full, () => onTake(photo))
  const takeOwn = (file: File) =>
    save('own', async () => {
      const { type, data } = await shrink(file)
      await onOwn(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'egen.jpg', { type }))
    })

  const from = found?.from ?? 'wikimedia'
  const other: PhotoSource | null = from === 'pexels' ? 'wikimedia' : found?.pexels ? 'pexels' : null
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label={say('Välj bild')} className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:rounded-[28px]">
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">{say('Välj bild')}</h2>
          <button type="button" onClick={onClose} aria-label={say('Stäng')} className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center font-sans text-[1.4rem] text-ink-soft hover:text-ink">×</button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (query.trim()) void search(query, from) }} className="flex items-end gap-2.5 px-6 pt-3 pb-4">
          <label className="min-w-0 flex-1 font-sans">
            <span className="block text-[0.95rem] text-ink-soft">{say('Engelska ord ger flest träffar')}</span>
            <input value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} className={`${FIELD} mt-1`} />
          </label>
          <button type="submit" disabled={searching || !query.trim()} className="min-h-12 rounded-[14px] bg-accent px-5 font-sans text-[1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-50">{say('Sök')}</button>
        </form>
        <div className="min-h-48 flex-1 overflow-y-auto px-6 pb-4" aria-busy={searching}>
          {error && <p role="alert" className="mb-4 rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}
          {searching ? (
            <p role="status" className="py-10 text-center font-sans text-[1rem] text-ink-soft"><Working>{slow ? say('Det tar lite längre än vanligt. Letar fortfarande…') : say('Letar efter bilder…')}</Working></p>
          ) : found && !error && found.photos.length === 0 ? (
            <p className="py-10 text-center font-sans text-[1rem] text-ink-soft">{say('Inga bilder för de orden. Prova andra ord.')}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
              {found?.photos.map((photo) => (
                <li key={photo.full}>
                  <button type="button" disabled={saving !== null} onClick={() => void take(photo)} className="group block w-full text-left disabled:opacity-50">
                    <span className="block aspect-[5/4] overflow-hidden rounded-[16px] bg-sunk outline-accent group-hover:outline-3">
                      <img src={photo.thumb} alt={photo.alt || name} className="size-full object-cover" />
                    </span>
                    <span className="mt-1 block truncate font-sans text-[0.85rem] text-ink-soft">{saving === photo.full ? <Working>{say('Sparar…')}</Working> : [photo.by, photo.license].filter(Boolean).join(', ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5 border-t border-rule px-6 py-4">
          {other && <button type="button" disabled={searching} onClick={() => void search(query || null, other)} className={OTHER}>{other === 'wikimedia' ? say('Sök på Wikipedia') : say('Sök på Pexels')}</button>}
          <button type="button" disabled={saving !== null} onClick={() => own.current?.click()} className={OTHER}>{saving === 'own' ? <Working>{say('Sparar…')}</Working> : say('Egen bild')}</button>
          <input ref={own} type="file" accept="image/*" hidden aria-label={say('Egen bild')} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void takeOwn(file) }} />
        </div>
      </div>
    </div>
  )
}

export const PhotoCredit = ({ recipe }: { recipe: Recipe }) =>
  recipe.image ? (
    <>
      <Whose image={recipe.image} />
      {(recipe.image.source === 'pexels' || recipe.image.source === 'wikimedia') && say('. Den föreställer inte din maträtt.')}
    </>
  ) : <>{say('Receptet saknar bild.')}</>

/** Whose the photo is, as Commons asks for. */
export function Whose({ image }: { image: RecipeImage }) {
  if (image.source !== 'pexels' && image.source !== 'wikimedia') return <>{say('Din egen bild.')}</>
  const name = image.source === 'pexels' ? say('Arkivbild från Pexels') : say('Bild från Wikimedia Commons')
  return (
    <>
      {image.sourceUrl ? <a href={image.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent">{name}</a> : name}
      {image.photographer && say(', foto {0}', image.photographer)}
      {image.license && `, ${image.license}`}
    </>
  )
}
