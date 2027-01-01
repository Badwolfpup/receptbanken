import { useEffect, useRef, useState } from 'react'
import { forgetJob, money, NONE, readAi, shrink, startAi, useAi, useLastCost } from '../ai.ts'
import { jobName, working, type AiJob, type AiPicture } from '../aiJobs.ts'
import { dropFetchedFood, loadFoundRecipe, loadIngredients, loadRecipes, type FoundRecipeFull } from '../api.ts'
import { askConfirm } from '../ask.ts'
import { say } from '../language.ts'
import { onPhone } from '../onPhone.ts'
import { openChange } from '../changeRecipe.ts'
import { hearOutside } from '../outside.ts'
import { aiOn } from '../aiOn.ts'
import { NoAi } from './ConnectAi.tsx'
import { aiHref, FIND_HREF, importHref, recipeHref } from '../routing.ts'
import type { PantryIngredient, Recipe } from '../schema.ts'
import { scroller } from '../scrollLock.ts'
import { addressOf } from '../written.ts'
import { AiKey } from './AiPart.tsx'
import { ChoicesOf } from './ChoiceBox.tsx'
import { KindSwitch } from './BakingFields.tsx'
import { FIELD } from './fields.ts'
import { OwnFoodDialog } from './OwnFoodDialog.tsx'
import { PhotoPicker } from './PhotoPicker.tsx'
import { Working } from './Working.tsx'

const LINK = 'font-sans text-[1rem] font-semibold text-accent underline underline-offset-4'
const MAIN = 'inline-flex min-h-12 items-center rounded-[14px] bg-accent px-6 font-sans text-[1.05rem] font-semibold text-paper hover:opacity-90 disabled:opacity-50'
const OTHER = 'inline-flex min-h-12 items-center rounded-[14px] border border-ink-soft px-5 font-sans text-[1rem] font-semibold text-ink hover:border-ink'
const MOST_PICTURES = 4

/** What Hitta recept sends along: an address the program could not read by itself, or the pictures chosen there. */
let handed: { text: string; pictures: AiPicture[] } | null = null
export const handToAi = (text: string, pictures: AiPicture[] = []): void => void (handed = { text, pictures })

/**
 * A recipe made by the AI (2026-12-30, the user: wholly done at once, fitted and with steps and clips): one found in
 * Hitta recept, or whatever is pasted or photographed. It goes on although the page is left (AiBar).
 */
export function AiView({ slug }: { slug: string | null }) {
  const ai = useAi()
  const { ready, jobs } = ai
  const cost = useLastCost()
  const [found, setFound] = useState<FoundRecipeFull | null>(null)
  const [given] = useState(() => { const was = handed; handed = null; return was })
  const [text, setText] = useState(given?.text ?? '')
  const [pictures, setPictures] = useState<AiPicture[]>(given?.pictures ?? [])
  const [baked, setBaked] = useState(false)
  const [wish, setWish] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  /** When this page's own recipe was handed in: its form is put away until it has failed. */
  const [begun, setBegun] = useState<number | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (slug === null) return
    loadFoundRecipe(slug).then(({ recipe }) => {
      setFound(recipe)
      setBaked(/^(bakning|efterratt)$/.test(recipe.category ?? ''))
    }, (e: Error) => setError(e.message))
  }, [slug])

  const addPictures = async (files: FileList | null) => {
    setError(null)
    try {
      const more = await Promise.all([...(files ?? [])].slice(0, MOST_PICTURES - pictures.length).map(shrink))
      setPictures((all) => [...all, ...more].slice(0, MOST_PICTURES))
    } catch (e) {
      setError((e as Error).message)
    }
    for (const input of [pick.current, camera.current]) if (input) input.value = ''
  }

  const start = async () => {
    setError(null)
    setSending(true)
    try {
      const only = text.trim()
      const address = pictures.length === 0 && !/\s/.test(only) ? addressOf(only) : null
      await startAi({ from: slug !== null ? { slug } : address ? { url: address } : { text: only, pictures }, baked, wish })
      if (slug !== null) setBegun(Date.now())
      else {
        setText('')
        setPictures([])
        setWish('')
        // What is being made stands at the top, and the button is far down.
        scroller().scrollTo({ top: 0, behavior: 'smooth' })
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  if (!aiOn) return <NoAi />
  if (ai === NONE) return null
  if (!ready) {
    return (
      <div className="max-w-2xl space-y-5">
        <p><a href={FIND_HREF} className={LINK}>{say('Till Hitta recept')}</a></p>
        <p className="font-sans text-[1.05rem] leading-relaxed text-ink">{say('AI:n gör klart ett recept åt dig: väljer varor, räknar om till ditt kalorimål och skriver stegen. Den behöver först en nyckel.')}</p>
        <AiKey />
      </div>
    )
  }
  const empty = slug === null && !text.trim() && pictures.length === 0
  const putAway = begun !== null && !jobs.some((j) => j.stage === 'failed' && j.startedAt >= begun - 5000)
  return (
    <div className="max-w-2xl space-y-7">
      <p><a href={FIND_HREF} className={LINK}>{say('Till Hitta recept')}</a></p>
      {jobs.length > 0 && <ul className="space-y-3">{jobs.map((job) => <JobCard key={job.id} job={job} />)}</ul>}
      {error && <p role="alert" className="rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}
      {!putAway && (
        <form onSubmit={(e) => { e.preventDefault(); void start() }} className="space-y-7">
          {slug !== null ? (
            <div>
              <h2 className="wonk font-display text-[1.7rem] leading-tight font-semibold text-ink">{found?.title ?? <Working>{say('Läser receptet…')}</Working>}</h2>
              <p className="mt-1 font-sans text-[1rem] text-ink-soft">
                {found?.source && <>{found.source.name}{'. '}</>}
                <a href={importHref(slug)} className="underline underline-offset-4 hover:text-accent">{say('Lägg till det utan AI i stället')}</a>
              </p>
            </div>
          ) : (
            <div>
              <label className="block">
                <span className="block font-sans text-[1.05rem] font-semibold text-ink">{say('Klistra in receptet eller sidans adress')}</span>
                <textarea value={text} maxLength={30_000} onChange={(e) => setText(e.target.value)} className={`${FIELD} mt-1.5 field-sizing-content max-h-[50vh] min-h-40 resize-y`} />
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                {onPhone && <button type="button" disabled={pictures.length >= MOST_PICTURES} onClick={() => camera.current?.click()} className={OTHER}>{say('Ta kort på det')}</button>}
                <button type="button" disabled={pictures.length >= MOST_PICTURES} onClick={() => pick.current?.click()} className={OTHER}>{say('Välj en bild')}</button>
                <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label={say('Ta kort på receptet')} onChange={(e) => void addPictures(e.target.files)} />
                <input ref={pick} type="file" accept="image/*" multiple hidden aria-label={say('Välj bilder av receptet')} onChange={(e) => void addPictures(e.target.files)} />
              </div>
              {pictures.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-3">
                  {pictures.map((p, i) => (
                    <li key={i} className="relative">
                      <img src={`data:${p.type};base64,${p.data}`} alt={say('Bild {0} av receptet', i + 1)} className="h-36 rounded-[12px] border border-rule object-cover" />
                      <button type="button" onClick={() => setPictures(pictures.filter((_, n) => n !== i))} aria-label={say('Ta bort bild {0}', i + 1)} className="absolute top-1.5 right-1.5 flex size-9 items-center justify-center bg-paper font-sans text-[1.2rem] text-ink">×</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div>
            <h3 className="mb-2 font-sans text-[1.05rem] font-semibold text-ink">{say('Vad är det?')}</h3>
            <KindSwitch baked={baked} onChange={setBaked} />
          </div>
          <label className="block">
            <span className="block font-sans text-[1.05rem] font-semibold text-ink">{say('Önskemål')} <span className="font-normal text-ink-soft">{say('(valfritt)')}</span></span>
            <input value={wish} maxLength={300} onChange={(e) => setWish(e.target.value)} placeholder={say('utan svamp')} className={`${FIELD} mt-1.5`} />
          </label>
          <div>
            <button type="submit" disabled={sending || empty || (slug !== null && !found)} className={MAIN}>{say('Gör klart receptet')}</button>
            <p className="mt-2.5 font-sans text-[0.95rem] leading-relaxed text-ink-soft">{say('Det tar ungefär en minut.')} {cost} {onPhone ? say('Du kan gå till en annan sida under tiden, men låt appen vara öppen.') : say('Du kan gå till en annan sida under tiden.')} {say('AI:n kan ha fel, så läs igenom receptet innan du lagar det.')}</p>
          </div>
        </form>
      )}
    </div>
  )
}

const STAGES = { waits: () => say('Väntar på receptet före.'), reads: () => say('Väljer varor, mängder och skriver stegen.'), goods: () => say('Hämtar varor som saknas.'), clips: () => say('Gör de små stegen och klippen.') }

/** Varor the program fetched for the recipe (server/ai/goods.ts): each can be put right, or taken away again. */
function Added({ job }: { job: AiJob }) {
  const [entry, setEntry] = useState<PantryIngredient | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (job.added.length === 0) return error && <p role="alert" className="mt-2 text-[1rem]">{error}</p>
  const changed = async (id: string) => {
    hearOutside([`data/ingredients/${id}.json`, `data/recipes/${job.recipeId}.json`])
    await readAi()
  }
  const act = (what: () => Promise<void>) => {
    setError(null)
    what().catch((e: Error) => setError(e.message))
  }
  const change = (id: string) => act(async () => {
    const food = (await loadIngredients()).find((p) => p.id === id)
    if (!food) throw new Error(say('Varan finns inte längre.'))
    setEntry(food)
  })
  const remove = (id: string, name: string) => act(async () => {
    if (!(await askConfirm(say('Ta bort varan?'), say('{0} står kvar i receptet och på inköpslistan, men räknas inte i kalorierna.', name), say('Ta bort')))) return
    await dropFetchedFood(id)
    await changed(id)
  })
  const small = 'min-h-11 px-2 text-[1rem] font-semibold text-accent underline underline-offset-4'
  return (
    <>
      <ul className="mt-2 divide-y divide-rule border-y border-rule">
        {job.added.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 py-1.5 text-[1rem]">
            <span className="min-w-0 leading-snug">{a.from ? say('Ny vara: {0}, från {1}.', a.name, a.from) : say('Ny vara: {0}.', a.name)} <span className="numerals text-ink-soft">{say('{0} kcal per 100 g', Math.round(a.kcal))}</span></span>
            <span className="-mx-2 flex shrink-0">
              <button type="button" onClick={() => change(a.id)} aria-label={say('Ändra {0}', a.name)} className={small}>{say('Ändra')}</button>
              <button type="button" onClick={() => remove(a.id, a.name)} aria-label={say('Ta bort {0}', a.name)} className={small}>{say('Ta bort')}</button>
            </span>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-2 text-[1rem]">{error}</p>}
      {entry && <OwnFoodDialog entry={entry} onCancel={() => setEntry(null)} onSaved={(saved) => { setEntry(null); void changed(saved.id) }} />}
    </>
  )
}

/** "Välj bild" where the recipe has just been made: no photo comes with it. */
function PhotoOf({ recipeId }: { recipeId: string }) {
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => void loadRecipes().then(({ recipes }) => setRecipe(recipes.find((r) => r.id === recipeId) ?? null), () => undefined), [recipeId])
  if (!recipe) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={OTHER}>{recipe.image ? say('Byt bild') : say('Välj bild')}</button>
      {open && <PhotoPicker recipe={recipe} onClose={() => setOpen(false)} onChosen={(next) => { setRecipe(next); hearOutside([`data/recipes/${next.id}.json`]) }} />}
    </>
  )
}

function JobCard({ job }: { job: AiJob }) {
  const [now, setNow] = useState(Date.now())
  const busy = working(job)
  useEffect(() => {
    if (!busy) return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [busy])
  const name = jobName(job) || say('Receptet')
  // Paid for, and thrown away only where it is read.
  const proposed = job.change?.proposal && !job.recipeId
  return (
    <li role="status" className={`rounded-[18px] px-5 py-4 font-sans text-ink ${job.stage === 'failed' ? 'bg-over-soft' : 'bg-accent-soft'}`}>
      <div className="flex items-start justify-between gap-4">
        <p className="text-[1.15rem] leading-snug font-semibold">{name}</p>
        {!busy && !proposed && <button type="button" onClick={() => void forgetJob(job)} aria-label={say('Ta bort {0} ur listan', name)} className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center text-[1.3rem] text-ink-soft hover:text-ink">×</button>}
      </div>
      {job.stage === 'failed' ? (
        <p className="mt-1 text-[1rem] leading-relaxed">{job.error}{job.dollars > 0 && ` ${say('Det kostade {0}.', money(job.dollars))}`}</p>
      ) : proposed ? (
        <>
          <p className="numerals mt-1 text-[1rem] text-ink-soft">{say('Klart på {0} sekunder. Det kostade {1}.', job.seconds ?? 0, money(job.dollars))}</p>
          <button type="button" onClick={() => openChange(job.change!.ask.recipeId)} className={`${MAIN} mt-3.5`}>{say('Visa förslaget')}</button>
        </>
      ) : job.stage === 'done' ? (
        <>
          <p className="numerals mt-1 text-[1rem] text-ink-soft">{say('Klart på {0} sekunder. Det kostade {1}.', job.seconds ?? 0, money(job.dollars))}</p>
          {job.check.map((c) => <p key={c} className="mt-2 text-[1rem] leading-relaxed">{c}</p>)}
          <Added job={job} />
          <ChoicesOf recipeId={job.recipeId!} />
          <div className="mt-3.5 flex flex-wrap gap-2.5">
            <a href={recipeHref(job.recipeId!)} onClick={() => void forgetJob(job)} className={MAIN}>{say('Öppna receptet')}</a>
            <PhotoOf recipeId={job.recipeId!} />
          </div>
        </>
      ) : (
        <p className="numerals mt-1 text-[1rem] text-ink-soft"><Working>{job.stage === 'goods' && job.looking.length > 0 ? say('Hämtar varor som saknas: {0}.', job.looking.join(', ')) : STAGES[job.stage]()}{job.stage !== 'waits' && ` ${say('{0} sekunder.', Math.max(0, Math.round((now - job.startedAt) / 1000)))}`}</Working></p>
      )}
    </li>
  )
}

/** On every other page: that a recipe is being made, and then where it is. */
export function AiBar() {
  const { jobs } = useAi()
  // A changed recipe that is saved has been told of in its own box.
  const job = jobs.find(working) ?? jobs.find((j) => (j.stage === 'done' && !(j.change && j.recipeId)) || j.stage === 'failed')
  if (!job) return null
  const name = job.title || say('receptet')
  const { change } = job
  const button = 'inline-flex min-h-11 shrink-0 items-center rounded-[12px] px-4 text-[0.95rem] font-semibold'
  return (
    <div role="status" className="ai-bar fixed right-4 bottom-24 z-[44] flex max-w-[calc(100vw-2rem)] items-center gap-4 rounded-[18px] bg-ink px-5 py-3 font-sans text-paper shadow-2xl">
      {working(job) && <span aria-hidden="true" className="turning" />}
      <span className="min-w-0 text-[1rem] leading-snug">{change ? (working(job) ? say('AI:n ändrar {0}', name) : job.stage === 'done' ? say('Förslaget till {0} är klart', name) : say('{0} blev inte ändrat', name)) : working(job) ? say('AI:n gör klart {0}', name) : job.stage === 'done' ? say('{0} är klart', name) : say('{0} blev inte klart', name)}</span>
      {change ? <button type="button" onClick={() => openChange(change.ask.recipeId)} className={`${button} bg-paper text-ink`}>{say('Visa')}</button> : job.stage === 'done'
        ? <a href={recipeHref(job.recipeId!)} onClick={() => void forgetJob(job)} className={`${button} bg-paper text-ink`}>{say('Öppna')}</a>
        : <a href={aiHref()} className={`${button} bg-paper text-ink`}>{say('Visa')}</a>}
      {!working(job) && !(change?.proposal && !job.recipeId) && <button type="button" onClick={() => void forgetJob(job)} aria-label={say('Stäng')} className="-mx-3 flex size-11 shrink-0 items-center justify-center text-[1.3rem]">×</button>}
    </div>
  )
}
