import { useEffect, useRef, useState, type ReactNode } from 'react'
import { forgetJob, money, saveChange, startChange, useAi } from '../ai.ts'
import { working, type AiChangeAsk, type AiJob, type SaveAs } from '../aiJobs.ts'
import { amountText } from '../amounts.ts'
import { loadIngredients, loadRecipes, loadShelves } from '../api.ts'
import { formatMakes, isBaking, perOne } from '../baking.ts'
import { BOWL_CLASS, bandText, bandVerdict } from '../bands.ts'
import { roundForUnit } from '../breakfast.ts'
import { differences, hostChange, meatChoices, openChange, suitsSlowCooker, type MeatChoice, type RowChange, type StepChange } from '../changeRecipe.ts'
import { formatKcal, formatMinutes } from '../format.ts'
import { say } from '../language.ts'
import { onPhone } from '../onPhone.ts'
import { onOutside } from '../outside.ts'
import { recipeHref } from '../routing.ts'
import { totalMinutes, type CatalogShelf, type Ingredient, type PantryIngredient, type Recipe } from '../schema.ts'
import { lockScroll } from '../scrollLock.ts'
import { usualPortions } from '../settings.ts'
import { FIELD } from './fields.ts'
import { Working } from './Working.tsx'

const MAIN = 'flex min-h-12 w-full items-center justify-center rounded-[14px] bg-accent px-6 font-sans text-[1.05rem] font-semibold text-paper hover:opacity-90 disabled:opacity-50'
const OTHER = 'flex min-h-12 w-full items-center justify-center rounded-[14px] border border-ink-soft px-5 font-sans text-[1.05rem] font-semibold text-ink hover:border-ink disabled:opacity-50'
const LINK = 'min-h-11 px-2 font-sans text-[1rem] font-semibold text-accent underline underline-offset-4'

type Bank = { recipes: Recipe[]; pantry: PantryIngredient[]; shelves: CatalogShelf[] }

/** What the user wants, while it is being chosen. */
type Wanted = { lighter: boolean; other: boolean; meat: MeatChoice | null; slow: boolean; wish: string }
const NOTHING: Wanted = { lighter: false, other: false, meat: null, slow: false, wish: '' }

/** "Ändra receptet", over whatever page is open: there is one, and the bar at the bottom leads to it too. */
export function ChangeHost() {
  const [recipeId, setRecipeId] = useState<string | null>(null)
  useEffect(() => hostChange(setRecipeId), [])
  return recipeId === null ? null : <ChangeRecipe key={recipeId} recipeId={recipeId} onClose={() => setRecipeId(null)} />
}

/** Beside "Laga receptet", where there is an AI to ask. */
export function ChangeButton({ recipe, disabled = false, className }: { recipe: Recipe; disabled?: boolean; className: string }) {
  const { on, ready } = useAi()
  if (!on || !ready) return null
  return <button type="button" disabled={disabled} title={disabled ? say('Spara eller återställ dina ändringar först') : undefined} onClick={() => openChange(recipe.id)} className={className}>{say('Ändra receptet')}</button>
}

/** The job this recipe has, if it is one to change it. */
export const changeOf = (jobs: readonly AiJob[], recipeId: string): AiJob | undefined => jobs.find((j) => j.change?.ask.recipeId === recipeId)

function ChangeRecipe({ recipeId, onClose }: { recipeId: string; onClose: () => void }) {
  const job = changeOf(useAi().jobs, recipeId)
  const [bank, setBank] = useState<Bank | null>(null)
  const [wanted, setWanted] = useState<Wanted | null>(null)
  /** Asking again although there is a proposal. */
  const [again, setAgain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = useRef(onClose)
  useEffect(() => void (close.current = shut))
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const read = () => void Promise.all([loadRecipes(), loadIngredients(), loadShelves()]).then(([{ recipes }, pantry, shelves]) => setBank({ recipes, pantry, shelves }), (e: Error) => setError(e.message))
    read()
    const heard = onOutside((paths) => (!paths || paths.some((p) => /^data\/(recipes|ingredients)/.test(p))) && read())
    const onKey = (e: KeyboardEvent) => {
      // A question over it has its own keys.
      if (e.key !== 'Escape' || document.querySelector('[role=alertdialog]')) return
      e.stopImmediatePropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    const unlock = lockScroll()
    return () => {
      heard()
      window.removeEventListener('keydown', onKey, true)
      unlock()
    }
  }, [])

  const recipe = bank?.recipes.find((r) => r.id === recipeId)
  const view = !job || again || job.stage === 'failed' ? 'ask' : working(job) ? 'working' : job.recipeId ? 'saved' : 'proposal'
  useEffect(() => void body.current?.scrollTo(0, 0), [view])
  // One that is saved has nothing more to say once the box is closed.
  function shut() {
    if (view === 'saved' && job) void forgetJob(job)
    onClose()
  }

  const act = async (what: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await what()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  let title = say('Vad vill du ändra?'), content: ReactNode = null, foot: ReactNode = null
  const alert = error && <p role="alert" className="mb-4 rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>
  if (!bank) content = !error && <p role="status" className="py-8 font-sans text-[1rem] text-ink-soft"><Working>{say('Läser receptet…')}</Working></p>
  else if (!recipe && view !== 'saved' && view !== 'proposal') content = <p className="py-8 font-sans text-[1rem] text-ink">{say('Receptet finns inte')}</p>
  else if (view === 'ask' && recipe) {
    const meats = isBaking(recipe) ? [] : meatChoices(recipe, bank.pantry), slow = suitsSlowCooker(recipe, bank.pantry)
    const now = wanted ?? asWanted(job?.change?.ask, meats)
    const ask: AiChangeAsk = { recipeId, lighter: now.lighter, meat: now.other && now.meat ? { id: now.meat.id, beefPercent: now.meat.beefPercent } : null, slow: now.slow, wish: now.wish.trim() }
    const ready = (!now.other || now.meat !== null) && (ask.lighter || ask.meat !== null || ask.slow || ask.wish !== '')
    const start = () => act(async () => {
      await startChange(ask)
      setAgain(false)
    })
    content = (
      <form id="andra" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (ready) void start() }}>
        {job?.stage === 'failed' && !error && <p role="alert" className="mb-4 rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{job.error}{job.dollars > 0 && ` ${say('Det kostade {0}.', money(job.dollars))}`}</p>}
        <div role="group" aria-label={say('Vad vill du ändra?')} className="flex flex-wrap gap-2.5">
          <Toggle on={now.lighter} onClick={() => setWanted({ ...now, lighter: !now.lighter })}>{say('Lättare')}</Toggle>
          {meats.length > 0 && <Toggle on={now.other} onClick={() => setWanted({ ...now, other: !now.other })}>{say('Annat kött')}</Toggle>}
          {slow && <Toggle on={now.slow} onClick={() => setWanted({ ...now, slow: !now.slow })}>{say('Slow cooker')}</Toggle>}
        </div>
        {now.other && meats.length > 0 && (
          <div role="group" aria-label={say('Vilket kött?')} className="mt-5">
            <h3 className="mb-2 font-sans text-[1.05rem] font-semibold text-ink">{say('Vilket kött?')}</h3>
            <div className="flex flex-wrap gap-2.5">
              {meats.map((m) => <Toggle key={m.label} on={now.meat?.label === m.label} onClick={() => setWanted({ ...now, meat: m })}>{m.label}</Toggle>)}
            </div>
          </div>
        )}
        <label className="mt-6 block">
          <span className="block font-sans text-[1.05rem] font-semibold text-ink">{say('Eget önskemål')}</span>
          <input value={now.wish} maxLength={300} onChange={(e) => setWanted({ ...now, wish: e.target.value })} placeholder={say('utan svamp, mer sås')} className={`${FIELD} mt-1.5`} />
          <span className="mt-1.5 block font-sans text-[0.95rem] text-ink-soft">{say('Går att lämna tomt om du valt en knapp.')}</span>
        </label>
      </form>
    )
    foot = (
      <>
        <button type="submit" form="andra" disabled={!ready || busy} className={MAIN}>{say('Gör ett förslag')}</button>
        <p className="font-sans text-[0.95rem] text-ink-soft">{say('Det tar ungefär en minut. Inget ändras förrän du har sett förslaget.')}</p>
        <button type="button" onClick={() => (again ? setAgain(false) : onClose())} className={`${LINK} -ml-2 self-start`}>{again ? say('Tillbaka till förslaget') : say('Avbryt')}</button>
      </>
    )
  } else if (view === 'working' && job) {
    title = say('Gör ett förslag')
    content = <Progress job={job} />
  } else if (view === 'proposal' && job?.change?.proposal) {
    title = say('Förslaget')
    const { proposal, goods } = job.change
    const save = (as: SaveAs) => act(async () => {
      await saveChange(job, as)
      if (as === 'ny') return
      await forgetJob(job)
      onClose()
    })
    content = (
      <>
        <Proposal before={recipe ?? null} job={job} proposal={proposal} data={{ pantry: [...bank.pantry, ...goods.filter((g) => !bank.pantry.some((p) => p.id === g.id))], shelves: bank.shelves }} />
        {recipe && <button type="button" onClick={() => { setWanted(null); setError(null); setAgain(true) }} className={`${LINK} -mx-2 mt-4`}>{say('Be om något annat')}</button>}
      </>
    )
    foot = (
      <>
        {recipe && <button type="button" disabled={busy} onClick={() => void save('byt')} className={MAIN}>{say('Byt ut receptet')}</button>}
        <button type="button" disabled={busy} onClick={() => void save('ny')} className={recipe ? OTHER : MAIN}>{say('Spara som ett nytt recept')}</button>
        <button type="button" disabled={busy} onClick={() => void act(async () => { await forgetJob(job); onClose() })} className={`${LINK} -ml-2 self-start`}>{say('Kasta förslaget')}</button>
      </>
    )
  } else if (view === 'saved' && job) {
    title = say('Sparat som ett nytt recept')
    content = (
      <>
        <p className="font-sans text-[1.15rem] leading-snug font-semibold text-ink">{job.title}</p>
        <p className="mt-2 font-sans text-[1rem] text-ink-soft">{say('Det gamla ligger kvar oförändrat.')}</p>
      </>
    )
    foot = <a href={recipeHref(job.recipeId!)} onClick={() => { void forgetJob(job); onClose() }} className={MAIN}>{say('Till receptet')}</a>
  }
  return (
    <div className="change-box fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) shut() }}>
      <div role="dialog" aria-modal="true" aria-label={say('Ändra receptet')} className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:rounded-[28px]">
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
          <div>
            <h2 className="wonk font-display text-[1.5rem] leading-tight font-semibold text-ink">{title}</h2>
            {view === 'ask' && recipe && <p className="mt-1 font-sans text-[1rem] text-ink-soft">{recipe.title}</p>}
          </div>
          <button type="button" onClick={shut} aria-label={say('Stäng')} className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center font-sans text-[1.4rem] text-ink-soft hover:text-ink">×</button>
        </div>
        <div ref={body} className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          {alert}
          {content}
        </div>
        {foot && <div className="flex flex-col gap-2.5 border-t border-rule px-6 pt-4 pb-5">{foot}</div>}
      </div>
    </div>
  )
}

/** What was asked for last time, to go on from. */
function asWanted(ask: AiChangeAsk | undefined, meats: readonly MeatChoice[]): Wanted {
  if (!ask) return NOTHING
  const meat = meats.find((m) => m.id === ask.meat?.id && m.beefPercent === ask.meat.beefPercent) ?? null
  return { lighter: ask.lighter, other: meat !== null, meat, slow: ask.slow, wish: ask.wish }
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-12 rounded-[14px] border px-5 font-sans text-[1.05rem] font-semibold ${on ? 'border-accent bg-accent text-paper' : 'border-ink-soft text-ink hover:border-ink'}`}>
      {children}
    </button>
  )
}

function Progress({ job }: { job: AiJob }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])
  const what =
    job.stage === 'waits' ? say('Väntar på receptet före.')
    : job.stage === 'goods' ? say('Hämtar varor som saknas: {0}.', job.looking.join(', '))
    : job.stage === 'clips' ? say('Gör de små stegen och klippen.')
    : say('Väljer varor, räknar om och skriver stegen som ändras.')
  const seconds = job.stage === 'waits' ? 0 : Math.max(0, Math.round((now - job.startedAt) / 1000))
  return (
    <div role="status" className="pb-3 font-sans text-[1.05rem] leading-relaxed text-ink">
      {/* Of the minute it takes at most, as a rule. It never says that it is done before it is. */}
      <div aria-hidden className="mb-4 h-2.5 overflow-hidden rounded-full bg-raised shadow-[0_0_0_1px_var(--rule)]"><div className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${Math.min(95, 4 + (seconds / 60) * 100)}%` }} /></div>
      <p><Working>{what}{job.stage !== 'waits' && <span className="numerals text-ink-soft"> {say('{0} sekunder.', seconds)}</span>}</Working></p>
      <p className="mt-3 text-[1rem] text-ink-soft">{onPhone ? say('Du kan gå till en annan sida under tiden, men låt appen vara öppen.') : say('Du kan gå till en annan sida under tiden.')}</p>
    </div>
  )
}

function Bowl({ recipe }: { recipe: Recipe }) {
  const { kcal } = recipe.nutrition.perServing
  return (
    <span className={`bowl numerals flex w-32 flex-col items-center px-3 pt-2.5 pb-4 leading-none ${BOWL_CLASS[isBaking(recipe) ? 'none' : bandVerdict(kcal)]}`}>
      <span className="text-[1.9rem] font-bold">{formatKcal(kcal)}</span>
      <span className="text-[0.95rem]">{say('kcal')}</span>
    </span>
  )
}

/** Only what is different, the old struck out. */
function Proposal({ before, job, proposal, data }: { before: Recipe | null; job: AiJob; proposal: Recipe; data: { pantry: PantryIngredient[]; shelves: CatalogShelf[] } }) {
  const portions = usualPortions(proposal)
  const changed = before && differences(before, proposal, data)
  const [was, now] = [before && totalMinutes(before), totalMinutes(proposal)]
  const goal = isBaking(proposal) ? '' : bandText(proposal.nutrition.perServing.kcal)
  const amount = (r: Ingredient, of: Recipe) => {
    const quantity = (r.quantity * portions) / of.servings
    return `${r.name}, ${amountText(portions === of.servings ? r.quantity : roundForUnit(quantity, r.unit), r.unit)}`
  }
  const heading = 'mt-7 mb-1 font-sans text-[1.15rem] font-semibold text-ink'
  return (
    <div className="font-sans text-ink">
      {before && before.title !== proposal.title && <p className="mb-4 text-[1.15rem] leading-snug font-semibold">{proposal.title}</p>}
      <div className="flex flex-wrap items-center gap-4">
        {before && <><Bowl recipe={before} /><span className="text-[1.05rem]">{say('blir')}</span></>}
        <Bowl recipe={proposal} />
      </div>
      <p className="mt-3 text-[1rem] text-ink-soft">{[perOne(proposal), goal].filter(Boolean).join('. ')}</p>
      {was !== null && was !== now && now > 0 && <p className="mt-2 text-[1rem]">{say('{0} blir {1}, varav {2} arbete.', formatMinutes(was), formatMinutes(now), formatMinutes(proposal.prepMinutes))}</p>}
      {job.check.map((c) => <p key={c} className="mt-3 rounded-[16px] bg-over-soft px-4 py-3 text-[1rem] leading-relaxed">{c}</p>)}
      {changed && (
        <>
          <h3 className={heading}>{say('Ingredienser för {0}', formatMakes(portions, proposal.makes ?? 'portioner'))}</h3>
          {changed.rows.length > 0 ? (
            <>
              <ul className="divide-y divide-rule border-b border-rule">
                {changed.rows.map((r, i) => <Row key={i} row={r} amountWas={r.was && amount(r.was, before)} amountNow={r.now && amount(r.now, proposal)} fetched={job.change!.goods.some((g) => g.fdcId === r.now?.fdcId && g.fdcDataType === r.now?.fdcDataType)} />)}
              </ul>
              {changed.same > 0 && <p className="mt-2.5 text-[1rem] text-ink-soft">{changed.same === 1 ? say('Den andra är som förut.') : say('De andra {0} är som förut.', changed.same)}</p>}
            </>
          ) : <p className="text-[1rem] text-ink-soft">{say('Ingredienserna är som förut.')}</p>}
          {changed.steps.length > 0 ? <><h3 className={heading}>{say('Steg som ändras')}</h3><Steps steps={changed.steps} /></> : <p className="mt-5 text-[1rem] text-ink-soft">{say('Stegen är som förut.')}</p>}
          {changed.airfryer.length > 0 && <><h3 className={heading}>{say('Steg som ändras i airfryern')}</h3><Steps steps={changed.airfryer} /></>}
          {before.airfryerSteps && !proposal.airfryerSteps && <p className="mt-3 text-[1rem]">{say('Stegen för airfryer försvinner.')}</p>}
        </>
      )}
    </div>
  )
}

function Row({ row: { was, now, kcal }, amountWas, amountNow, fetched }: { row: RowChange; amountWas?: string; amountNow?: string; fetched: boolean }) {
  const n = Math.round(kcal)
  return (
    <li className="flex items-baseline justify-between gap-4 py-2.5 text-[1.05rem]">
      <span className="min-w-0 leading-snug">
        {was && <s className="block text-[1rem] text-ink-soft"><span className="sr-only">{say('Förut:')} </span>{amountWas}</s>}
        {now && <span className="block">{amountNow}{fetched && <span className="text-ink-soft">{` ${say('(ny vara)')}`}</span>}</span>}
      </span>
      <span className="numerals shrink-0 text-ink-soft">{n === 0 ? say('0 kcal') : say('{0} kcal', `${n > 0 ? '+' : '−'}${formatKcal(Math.abs(n))}`)}</span>
    </li>
  )
}

const Steps = ({ steps }: { steps: readonly StepChange[] }) => (
  <ul className="mt-2 space-y-2.5">
    {steps.map((s, i) => <li key={i} className="rounded-[16px] bg-raised px-4 py-3 text-[1rem] leading-relaxed shadow-[0_0_0_1px_var(--rule)]">{s.gone ? <s className="text-ink-soft">{s.text}</s> : s.text}</li>)}
  </ul>
)
