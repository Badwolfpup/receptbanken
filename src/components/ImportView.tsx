import { amountText } from '../amounts.ts'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { adapt, gramsOf, kcalOf, measurable, type Adapted, type AdaptRow } from '../adapt.ts'
import { goodsPicture } from '../pictures.ts'
import { loadShelves, loadProposal, readRowAs, addFoundRecipe } from '../api.ts'
import { formatMakes, PER, type MakesUnit } from '../baking.ts'
import { bandText, bandVerdict, BOWL_CLASS } from '../bands.ts'
import { formatAmount, formatKcal, formatServings } from '../format.ts'
import { countsSomething, type Free, type From, type Proposal, type ProposedRow, type Reading } from '../proposal.ts'
import { rawFor } from '../rawAmount.ts'
import { forgetChanges, keepChanges, loadChanges, noteOpened } from '../recent.ts'
import { canCount, plain, PORTION, roughWeight, withWeight, type Weighs } from '../rough.ts'
import { FIND_HREF, recipeHref, SETTINGS_HREF, writeHref } from '../routing.ts'
import type { CatalogShelf, PantryIngredient } from '../schema.ts'
import { parseGoodId, parseShelfId, SERVING_SECTION, sideChoices, SIDE_KINDS, sideKindOf, type SideKind } from '../pickerOptions.ts'
import { shelfHas } from '../servingBase.ts'
import { shelfIngredient } from '../katalog.ts'
import { loadSettings, useSettings } from '../settings.ts'
import { AmountDialog } from './AmountDialog.tsx'
import { KindSwitch, MadeField } from './BakingFields.tsx'
import { IngredientSearch } from './IngredientSearch.tsx'
import { inMeasure, MEASURES } from './measures.ts'
import { newRow, StepRows } from './StepRows.tsx'
import type { EditRow } from '../stepEdit.ts'
import { suggestClips } from '../clipSuggest.ts'
import { clipsOn } from '../clipsOn.ts'
import { sideLook } from '../../mobile/clips/recept.mjs'
import { ProductPicker, Thumb } from './ProductPicker.tsx'
import { inSentence, say } from '../language.ts'
import { Working } from './Working.tsx'

const LINK = 'font-sans text-[0.95rem] font-semibold text-accent underline underline-offset-4'
const AMOUNT = 'numerals min-h-11 rounded-[12px] border border-rule px-3 text-right font-sans text-[1rem] text-ink hover:border-ink-soft'
const WAY = 'inline-flex min-h-11 items-center rounded-[12px] border px-4 font-sans text-[1rem]'

type Props = {
  slug: string
  pantry: readonly PantryIngredient[]
  onAdded: () => Promise<void>
  /** One of the user's own varor was made on the way. */
  onIngredientSaved: (entry: PantryIngredient) => void
}

export function ImportView(props: Props) {
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [shelves, setShelves] = useState<readonly CatalogShelf[]>([])
  const [error, setError] = useState<string | null>(null)
  /** As it was left, here or on another device. */
  const [before, setBefore] = useState<Begun | null>(null)
  /** Raised by "Börja om": everything below is made anew. */
  const [round, setRound] = useState(0)
  useEffect(() => {
    let gone = false
    Promise.all([loadProposal(props.slug), loadShelves(), loadChanges<Begun>(props.slug)]).then(
      async ([p, s, b]) => {
        // On the list before anything is changed on it: only what is there keeps its changes.
        await noteOpened(p.slug).catch(() => undefined)
        if (gone) return
        setShelves(s)
        setBefore(b)
        setProposal(p)
      },
      (e: Error) => !gone && setError(e.message),
    )
    return () => {
      gone = true
    }
  }, [props.slug])
  if (error) return <Trouble text={error} />
  if (!proposal) return <p className="font-sans text-[1rem] text-ink-soft"><Working>{say('Läser receptet…')}</Working></p>
  return (
    <Review
      key={round}
      {...props}
      proposal={proposal}
      before={before}
      shelves={shelves}
      onAgain={() => {
        void forgetChanges(proposal.slug)
        setBefore(null)
        setRound(round + 1)
      }}
    />
  )
}

const Trouble = ({ text }: { text: string }) => (
  <p role="alert" className="rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{text}</p>
)

/** What the user has said about a line. */
type Answer = {
  reading?: Reading
  /** Chosen by searching, and whether it is to be so in every recipe from now on. */
  swapped?: boolean
  always?: boolean
  /** Chosen, but how much of it is not known until the amount is given. */
  unsure?: boolean
  /** An amount given here, for so many portions: nothing changes it but another number of them. */
  typed?: { quantity: number; unit: string; portions: number; weighs?: Weighs }
  /** Said in the notes but not counted, or not in the recipe at all. */
  out?: 'note' | 'gone'
}

/** What they have chosen to eat with it, and how much for so many portions. */
type Side = { from: From; entry: PantryIngredient; quantity: number; unit: string; portions: number; weighs?: Weighs }

/** How many it makes, for what is baked. */
type Makes = { count: number; unit: MakesUnit }

/** What the user had changed when they left the page. `portions` only when it is not their usual number, `makes` when they have said (null: it is Mat). */
type Begun = { title: string; steps: string[]; clips?: Proposal['clips']; answers: Record<string, Answer>; refused: string[]; fit: boolean; side: Side | null; portions?: number; makes?: Makes | null }

/** An answer kept from before, with the ingredient as it is saved now; nothing if it is gone. */
function current(answer: Answer, pantry: readonly PantryIngredient[]): Answer {
  const from = answer.reading?.from
  if (!answer.reading || !from || !('saved' in from)) return answer
  const entry = pantry.find((p) => p.id === from.saved)
  return entry ? { ...answer, reading: { ...answer.reading, entry } } : {}
}

function currentSide(side: Side | string | null | undefined, pantry: readonly PantryIngredient[]): Side | null {
  // Until 0.1.7 only its id was kept, with an amount worked out by the program.
  if (!side || typeof side === 'string') return null
  const { from } = side
  const entry = 'saved' in from ? pantry.find((p) => p.id === from.saved) : side.entry
  return entry ? { ...side, entry } : null
}

/** An ordinary helping for so many, in the ingredient's own measure. */
function helping(entry: PantryIngredient, shelf: string, portions: number): { quantity: number; unit: string } {
  const unit = canCount(entry, entry.units[0] ?? 'g') ? (entry.units[0] ?? 'g') : 'g'
  const one = gramsOf({ entry, quantity: 1, unit })
  const each = (PORTION[shelf] ?? PORTION.matbrod!) / one
  // Slices and rolls in whole ones each; a loaf or a baguette in parts.
  if (unit === 'st') return { quantity: portions * (each >= 0.6 ? Math.round(each) : Math.max(0.25, measurable(each, unit))), unit }
  return { quantity: Math.max(0.25, measurable(each * portions, unit)), unit }
}

/** A line of the original for the portions there are now, or as it stands with what it is for. */
const originalFor = (raw: string, portions: number, servings: number): string =>
  rawFor(raw, portions / servings) ?? say('{0} (för {1})', raw, formatServings(servings))

const sameReading = (a: Reading | null, b: Reading): boolean =>
  !!a && a.quantity === b.quantity && a.unit === b.unit && JSON.stringify(a.from) === JSON.stringify(b.from)

function Review({ proposal, before: left, shelves, pantry, onAdded, onIngredientSaved, onAgain }: Props & { proposal: Proposal; before: Begun | null; shelves: readonly CatalogShelf[]; onAgain: () => void }) {
  const settings = useSettings()
  /** The user's own: left as they wrote it, unless they ask for something else. */
  const own = proposal.written === 'own'
  const usual = own ? proposal.servings : settings.portions
  const [before] = useState(left)
  /** Null is Mat; undefined until the user has said, and then it is as the program read it. */
  const [saidMakes, setSaidMakes] = useState(before?.makes)
  const makes: Makes | null = saidMakes === undefined ? (proposal.kind === 'bake' ? proposal.makes : null) : saidMakes
  const kind = makes ? 'bake' : proposal.kind === 'bake' ? 'meal' : proposal.kind
  const [dishFor, setPortions] = useState(before?.portions ?? usual)
  /** What the amounts are for. Those of a cake are the original's, whatever number of pieces it is cut in. */
  const portions = makes ? proposal.servings : dishFor
  const pieces = makes?.count ?? portions
  const [title, setTitle] = useState(before?.title ?? proposal.title)
  const [stepRows, setStepRows] = useState<EditRow[]>(() => {
    const clips = before?.steps ? before.clips : proposal.clips
    return (before?.steps ?? proposal.steps).map((text, i) => newRow(text, clips?.[i] ?? null))
  })
  const steps = useMemo(() => stepRows.map((r) => r.text), [stepRows])
  const clips = useMemo(() => (stepRows.some((r) => r.clips) ? stepRows.map((r) => r.clips && [...r.clips]) : null), [stepRows])
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(Object.entries(before?.answers ?? {}).map(([key, a]) => [key, current(a, pantry)])),
  )
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set(before?.refused))
  const [fit, setFit] = useState(before?.fit ?? !own)
  const [side, setSide] = useState<Side | null>(() => currentSide(before?.side, pantry))
  /** The kind being chosen from, and the one chosen whose amount is being decided. */
  const [sideKind, setSideKind] = useState<SideKind | null>(null)
  const [sideDraft, setSideDraft] = useState<Side | null>(null)
  const added = useRef(false)
  /** What the bank has of this, so that only looking at it writes nothing. */
  const inBank = useRef(JSON.stringify(before))
  const changed =
    title !== proposal.title || JSON.stringify([steps, clips]) !== JSON.stringify([proposal.steps, proposal.clips]) || Object.keys(answers).length > 0 || refused.size > 0 || fit === own || side !== null || dishFor !== usual || saidMakes !== undefined
  useEffect(() => {
    const state: Begun = { title, steps, ...(clips ? { clips } : {}), answers, refused: [...refused], fit, side, ...(dishFor === usual ? {} : { portions: dishFor }), ...(saidMakes === undefined ? {} : { makes: saidMakes }) }
    const now = JSON.stringify(changed ? state : null)
    if (added.current || now === inBank.current) return
    inBank.current = now
    keepChanges(proposal.slug, changed ? state : null)
  }, [proposal.slug, changed, title, steps, clips, answers, refused, fit, side, dishFor, usual, saidMakes])
  const [open, setOpen] = useState<{ key: string; what: 'amount' | 'search' } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alert = useRef<HTMLDivElement>(null)
  useEffect(() => void (error && alert.current?.scrollIntoView({ block: 'center' })), [error])

  /** What the ingredients are called, for their clips; and the clips read out of a fetched recipe's text, as its own page shows them then. */
  const names = useMemo(() => proposal.rows.flatMap((r) => { const reading = answers[r.key]?.reading ?? r.reading; return reading && !answers[r.key]?.out ? [reading.entry.name] : [] }), [proposal, answers])
  const ideas = useMemo(() => (clipsOn && !own ? suggestClips(steps, names) : null), [own, steps, names])

  const answer = (key: string, change: Answer) => setAnswers((all) => ({ ...all, [key]: { ...all[key], ...change } }))
  const readingOf = (row: ProposedRow): Reading | null => answers[row.key]?.reading ?? row.reading
  /** Has to be answered before the recipe can be added: nothing found, or no idea how much. */
  const open_ = (row: ProposedRow): boolean => {
    const a = answers[row.key]
    if (a?.out || row.free) return false
    if (!readingOf(row)) return true
    if (a?.unsure) return !a.typed
    return !!row.question && row.ways.length === 0 && !a?.typed && !a?.reading
  }
  /** An amount given for some portions, for the ones there are now. */
  const given = (entry: PantryIngredient, a: { quantity: number; unit: string; portions: number; weighs?: Weighs }) => ({
    entry: a.weighs ? withWeight(entry, a.weighs) : entry,
    quantity: a.portions === portions ? a.quantity : measurable((a.quantity * portions) / a.portions, a.unit),
    unit: a.unit,
    fixed: true,
  })

  const fitted = (answers: Record<string, Answer>, side: Side | null): Adapted => {
    const rows = proposal.rows.filter((r) => !r.free && !answers[r.key]?.out && (!open_(r) || answers[r.key]?.typed)).map((row): AdaptRow => {
      const reading = (answers[row.key]?.reading ?? row.reading)!
      const typed = answers[row.key]?.typed
      const section = row.section ? { section: row.section } : {}
      if (!typed) return { key: row.key, entry: reading.entry, quantity: reading.quantity, unit: reading.unit, ...section }
      return { key: row.key, ...given(reading.entry, typed), ...section }
    })
    return adapt(rows, {
      from: proposal.servings,
      to: portions,
      band: kind === 'meal' && fit ? settings.band : null,
      pantry,
      shelves,
      steps: proposal.steps,
      refused,
      side: kind === 'meal' && side ? { key: 'tillbehor', from: side.from, section: SERVING_SECTION, ...given(side.entry, side) } : null,
    })
  }
  // `fitted` follows from these.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const adapted = useMemo(() => fitted(answers, side), [proposal, answers, portions, kind, fit, refused, side, pantry, shelves, settings.band])

  /** For one of them, or for a portion. */
  const each = (all: Adapted) => (all.kcal * portions) / pieces

  const original = (raw: string) => originalFor(raw, portions, proposal.servings)
  const shown = new Map(adapted.rows.map((r) => [r.key, r]))
  const waiting = proposal.rows.filter(open_)
  const asked = proposal.rows.filter((r) => r.question && !answers[r.key]?.out)
  const rest = proposal.rows.filter((r) => !r.question && !answers[r.key]?.out)
  const out = proposal.rows.filter((r) => answers[r.key]?.out)
  const sideRow = shown.get('tillbehor')

  /** Something not counted, for the portions there are now. */
  const freeNow = (free: Free): Free => (portions === proposal.servings ? free : { ...free, quantity: measurable((free.quantity * portions) / proposal.servings, free.unit) })

  const pick = async (row: ProposedRow, from: From) => {
    setError(null)
    try {
      const entry = 'saved' in from ? pantry.find((p) => p.id === from.saved) : undefined
      const { reading, sure } = await readRowAs(proposal.slug, row.key, from)
      answer(row.key, { reading: entry ? { ...reading, entry } : reading, typed: undefined, unsure: !sure, out: undefined, swapped: true, always: false })
      setOpen(sure ? null : { key: row.key, what: 'amount' })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const save = async () => {
    setError(null)
    setSaving(true)
    try {
      const free = proposal.rows.flatMap((r) => (r.free && !answers[r.key]?.out ? [{ key: r.key, row: { free: freeNow(r.free), ...(r.section ? { section: r.section } : {}) } }] : []))
      const kept = adapted.rows.map((r) => {
        const row = proposal.rows.find((x) => x.key === r.key)
        const reading = row && readingOf(row)
        // Cream made lighter is another ingredient than the line said, and one of the bank's own.
        const from: From = reading && reading.entry.id === r.entry.id ? reading.from : (r.from ?? { saved: r.entry.id })
        const weighs = r.key === 'tillbehor' ? side?.weighs : reading?.entry.id === r.entry.id ? (answers[r.key]?.typed?.weighs ?? reading?.weighs) : undefined
        return { key: r.key, row: { from, quantity: r.quantity, unit: r.unit, ...(r.section ? { section: r.section } : {}), ...(weighs ? { weighs } : {}) } }
      })
      // Where they were written, with what is eaten to it last.
      const place = (key: string) => (proposal.rows.findIndex((r) => r.key === key) + 1 || Infinity)
      const rows = [...kept, ...free].sort((a, b) => (place(a.key) === place(b.key) ? 0 : place(a.key) - place(b.key))).map((x) => x.row)
      const done = adapted.changes.filter((c) => c.on).map((c) => c.text)
      const uncounted = [...proposal.uncounted, ...out.filter((r) => answers[r.key]!.out === 'note').map((r) => r.raw)].map(original)
      const notes = [
        portions !== proposal.servings && say('Omräknat från {0} till {1}.', proposal.servings, formatServings(portions)),
        done.length > 0 && say('Ändrat för kaloriernas skull: {0}.', done.join('; ')),
        uncounted.length > 0 && say('Ska också i men räknas inte: {0}.', uncounted.join(', ')),
        free.length > 0 && say('Räknas inte i kalorierna: {0}.', free.map((f) => f.row.free.name).join(', ')),
        proposal.toTaste.length > 0 && say('Utan mängd i originalet: {0}.', proposal.toTaste.join(', ')),
      ]
      const always = proposal.rows.flatMap((r) => {
        const a = answers[r.key]
        return a?.always && a.reading && !a.out ? [{ ...r.term, from: a.reading.from }] : []
      })
      const recipe = await addFoundRecipe({
        always,
        slug: proposal.slug,
        title: title.trim(),
        servings: pieces,
        makes: makes?.unit ?? null,
        rows,
        steps: stepRows.flatMap((r) => (r.text.trim() ? [r.clips ? { text: r.text.trim(), clips: [...r.clips] } : r.text.trim()] : [])),
        notes: notes.filter(Boolean).join(' '),
      })
      added.current = true
      await Promise.all([onAdded(), loadSettings()])
      window.location.hash = recipeHref(recipe.id)
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  const dialogRow = open?.what === 'amount' ? proposal.rows.find((r) => r.key === open.key) : undefined
  const dialogReading = dialogRow && readingOf(dialogRow)
  const dialogNow = dialogRow && dialogReading && (shown.get(dialogRow.key) ?? dialogReading)

  const chooseSide = (kind: SideKind, id: string) => {
    const ref = parseShelfId(id)
    const shelf = ref && shelves.find((s) => s.id === ref.shelf)
    const product = shelf?.products.find((p) => p.code === ref?.code)
    const entry = shelf && product ? shelfIngredient(shelf, product, new Date().toISOString().slice(0, 10)) : (pantry.find((p) => p.id === id) ?? parseGoodId(id))
    if (!entry) return
    const good = parseGoodId(id) && { good: `${entry.fdcDataType}-${entry.fdcId}` }
    setSideKind(null)
    setSideDraft({ from: ref ? { shelf: ref.shelf, code: ref.code } : (good ?? { saved: entry.id }), entry, ...helping(entry, kind.shelves.find((s) => shelves.some((x) => x.id === s && shelfHas(x, entry))) ?? kind.id, portions), portions })
  }
  const editSide = () => side && setSideDraft({ ...side, ...given(side.entry, side), portions })
  const canHaveSide = kind === 'meal' && (!!side || adapted.roomForSide)
  /** What a portion comes to with the amount being chosen, against the goal if there is one. */
  const comesTo = (then: Adapted) => (
    <>
      {makes ? say('Det blir') : say('En portion blir')} <strong className="numerals">{say('{0} kcal', formatKcal(each(then)))}</strong>{makes && ` ${PER[makes.unit]}`}
      {kind === 'meal' && settings.band && <span className="block text-[0.95rem] text-ink-soft">{bandText(then.kcal)}</span>}
    </>
  )

  const line = (row: ProposedRow) => row.free ? (
    <li key={row.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 font-sans text-ink">
      <Thumb image={null} alt="" className="w-10 shrink-0" />
      <div className="min-w-0 flex-1 basis-52">
        <p className="text-[1rem]">{row.free.name}</p>
        <p className="text-[0.9rem] text-ink-soft">{say('Fri text, räknas inte')}</p>
      </div>
      <span className="numerals px-3 text-[1rem]">{amountText(freeNow(row.free).quantity, row.free.unit)}</span>
      <button type="button" onClick={() => answer(row.key, { out: 'gone' })} aria-label={say('Ta bort {0}', row.free.name)} className={`${LINK} min-h-11`}>{say('Ta bort')}</button>
    </li>
  ) : (
    <Line
      key={row.key}
      row={row}
      original={original(row.raw)}
      written={portions === proposal.servings ? undefined : say('Skrivet för {0}: {1}', formatServings(proposal.servings), row.raw)}
      portions={pieces}
      reading={readingOf(row)}
      now={shown.get(row.key)}
      waiting={open_(row)}
      always={answers[row.key]?.swapped ? answers[row.key]!.always === true : null}
      onAlways={(always) => answer(row.key, { always })}
      guess={answers[row.key]?.reading || answers[row.key]?.typed ? undefined : row.guess}
      searching={open?.key === row.key && open.what === 'search'}
      pantry={pantry}
      onWay={(reading) => answer(row.key, { reading, typed: undefined, unsure: false, swapped: false, always: false })}
      onAmount={() => setOpen({ key: row.key, what: 'amount' })}
      onSearch={() => setOpen(open?.key === row.key ? null : { key: row.key, what: 'search' })}
      onPick={(from) => void pick(row, from)}
      onCreated={onIngredientSaved}
      onOut={(how) => {
        answer(row.key, { out: how })
        setOpen(null)
      }}
    />
  )

  /** An amount from the dialog in the measures the recipes, Veckan and the shopping list use. */
  const kept = ([amount, chosen, one]: [number, string, { grams: number; guessed: boolean }?], before: Weighs | undefined) => {
    return { ...(before ? { weighs: before } : {}), ...inMeasure(amount, chosen, one), portions }
  }

  const ready = waiting.length === 0 && adapted.rows.length > 0 && title.trim().length > 0 && steps.some((s) => s.trim())

  return (
    <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div data-rows className="min-w-0 space-y-10">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
            <a href={FIND_HREF} className={LINK}>{say('Till Hitta recept')}</a>
            {changed && <button type="button" onClick={onAgain} className={LINK}>{own ? say('Ångra ändringarna här') : say('Börja om från originalet')}</button>}
            {proposal.written && <a href={writeHref(proposal.slug)} className={LINK}>{own ? say('Ändra receptet') : say('Ändra texten')}</a>}
          </div>
          <div className="mt-5">
            <KindSwitch baked={makes !== null} onChange={(baked) => setSaidMakes(baked ? (makes ?? { count: proposal.makes.count, unit: proposal.makes.unit }) : null)} />
          </div>
          <label className="mt-5 block">
            <span className="font-sans text-[0.95rem] text-ink-soft">{say('Namn')}</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="wonk mt-1 w-full rounded-[14px] border border-rule bg-raised px-4 py-2 font-display text-[1.7rem] leading-tight font-semibold text-ink focus:border-accent focus:outline-none"
            />
          </label>
          {proposal.source && (
            <p className="mt-2 font-sans text-[0.95rem] text-ink-soft">
              {say('Från ')}<a href={proposal.source.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{proposal.source.name}</a>{say(', skrivet för {0}.', formatServings(proposal.servings))}
            </p>
          )}
        </div>

        <HowItWorks proposal={proposal} kind={kind} portions={portions} own={own} />

        {asked.length > 0 && (
          <Section title={say('Det här behöver du svara på')}>
            <ul className="divide-y divide-rule border-y border-rule">{asked.map(line)}</ul>
          </Section>
        )}

        <Section title={asked.length > 0 ? say('Resten är klart') : say('Ingredienser')} lead={say('{0} Tryck på en mängd eller Byt vara om något är fel.', makes ? say('Mängderna är originalets, kalorierna {0}.', PER[makes.unit]) : say('Mängderna är för {0}, kalorierna för en.', formatServings(portions)))}>
          <ul className="divide-y divide-rule border-y border-rule">
            {rest.map(line)}
            {sideRow && (
              <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 font-sans text-ink">
                <Thumb image={goodsPicture(sideRow.entry)} alt="" className="w-10 shrink-0" />
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-[1rem]">{sideRow.entry.name}</p>
                  <p className="text-[0.9rem] text-ink-soft">{say('Ditt val till servering')}</p>
                </div>
                <button type="button" onClick={editSide} aria-label={say('Ändra mängd {0}', sideRow.entry.name)} className={AMOUNT}>
                  {amountText(sideRow.quantity, sideRow.unit)}
                </button>
                <span className="numerals w-20 text-right text-[0.95rem] text-ink-soft">{say('{0} kcal', formatKcal(kcalOf(sideRow) / portions))}</span>
                <button type="button" onClick={() => setSide(null)} className={`${LINK} min-h-11`}>{say('Ta bort')}</button>
              </li>
            )}
          </ul>
          {proposal.toTaste.length > 0 && (
            <p className="mt-3 font-sans text-[0.95rem] text-ink-soft">{say('Utan mängd i receptet, skrivs i anteckningen: {0}.', proposal.toTaste.join(', '))}</p>
          )}
          {proposal.uncounted.length > 0 && (
            <p className="mt-3 font-sans text-[0.95rem] text-ink-soft">{say('Finns inte bland dina varor, skrivs i anteckningen: {0}.', proposal.uncounted.map(original).join(', '))}</p>
          )}
          {out.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {out.map((r) => (
                <li key={r.key} className="font-sans text-[0.95rem] text-ink-soft">
                  {original(r.raw)}: {answers[r.key]!.out === 'note' ? say('står i anteckningen men räknas inte') : say('tas bort')}.{' '}
                  <button type="button" onClick={() => answer(r.key, { out: undefined })} className="font-semibold text-accent underline underline-offset-4">{say('Ångra')}</button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={say('Gör så här')} lead={own ? say('Så som du skrev dem.') : say('Stegen är originalets. Skriv om dem om du vill.')}>
          <StepRows
            rows={stepRows}
            onChange={setStepRows}
            suggested={ideas ? (_, i) => ideas[i] ?? [] : undefined}
            textOnly={!clipsOn}
            side={sideLook(side?.entry.name)}
            names={names}
            remark={(row) => {
              const stated = portions === proposal.servings ? null : countsSomething(row.text)
              return stated && say('”{0}” gäller {1}, inte {2}.', stated, formatServings(proposal.servings), portions)
            }}
          />
        </Section>
      </div>

      <aside className="space-y-6 lg:sticky lg:top-6">
        <div className="rounded-[22px] border border-rule bg-raised p-5">
          {makes ? (
            <>
              <p className="font-sans text-[1rem] text-ink">{say('Hur många blir det?')}</p>
              <div className="mt-2"><MadeField count={makes.count} unit={makes.unit} onChange={(count, unit) => setSaidMakes({ count, unit })} /></div>
              {!proposal.makes.sure && saidMakes === undefined && <p className="mt-2 font-sans text-[0.95rem] leading-snug text-ink-soft">{say('I receptet står bara {0}. Skriv hur många du brukar få.', formatServings(proposal.servings))}</p>}
              {/* A number for pieces nobody has counted would only be wrong. */}
              {(proposal.makes.sure || saidMakes !== undefined) && (
                <p className="numerals mt-4 border-t border-rule pt-4 font-sans text-[1rem] text-ink-soft">
                  {say('Ungefär {0} kcal {1}, om det blir {2}.', formatKcal(each(adapted)), PER[makes.unit], formatMakes(makes.count, makes.unit))}
                </p>
              )}
            </>
          ) : (
            <>
          <p className="font-sans text-[1rem] text-ink-soft">{say('En portion')}</p>
          <div className={`bowl mt-2 px-5 pt-4 pb-6 text-center ${BOWL_CLASS[kind === 'meal' ? bandVerdict(adapted.kcal) : 'none']}`}>
            <span className="numerals font-display text-[2.6rem] leading-none font-semibold">{formatKcal(adapted.kcal)}</span>
            <span className="block font-sans text-[0.95rem]">{say('kcal')}</span>
          </div>
          {kind === 'meal' && settings.band && <p className="mt-2 text-center font-sans text-[0.95rem] text-ink-soft">{bandText(adapted.kcal)}</p>}
            </>
          )}
          {waiting.length > 0 && <p className="mt-2 text-center font-sans text-[0.95rem] text-over">{waiting.length === 1 ? say('En vara är inte medräknad än.') : say('{0} varor är inte medräknade än.', waiting.length)}</p>}

          {!makes && (
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-rule pt-4">
              <span className="font-sans text-[1rem] text-ink">{say('Portioner')}</span>
              <Stepper value={portions} min={1} max={24} onChange={setPortions} />
            </div>
          )}

          {kind === 'meal' && settings.band && (
            <div className="mt-4 border-t border-rule pt-4">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 font-sans text-[1rem] font-semibold text-ink">
                <input type="checkbox" checked={fit} onChange={(e) => setFit(e.target.checked)} className="size-[22px] shrink-0 accent-[var(--accent)]" />
                {say('Anpassa till {0}–{1} kcal', settings.band.min, settings.band.max)}
              </label>
              {fit && adapted.changes.length > 0 && (
                <ul className="mt-1 space-y-1">
                  {adapted.changes.map((c) => (
                    <li key={c.id}>
                      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 font-sans text-[0.95rem] leading-snug text-ink">
                        <input
                          type="checkbox"
                          checked={c.on}
                          onChange={() => setRefused((all) => { const next = new Set(all); if (!next.delete(c.id)) next.add(c.id); return next })}
                          className="size-[20px] shrink-0 accent-[var(--accent)]"
                        />
                        <span>
                          {c.text} <span className="numerals whitespace-nowrap text-ink-soft">{say('({0}{1} kcal)', c.kcal > 0 ? '+' : '−', formatKcal(Math.abs(c.kcal)))}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {fit && adapted.changes.length === 0 && !adapted.wantsSide && waiting.length === 0 && bandVerdict(adapted.kcal) === 'in' && (
                <p className="font-sans text-[0.95rem] text-ink-soft">{say('Inget behövde ändras.')}</p>
              )}
            </div>
          )}
          {canHaveSide && (
            <div className="mt-4 border-t border-rule pt-4">
              <p className="font-sans text-[0.95rem] leading-snug text-ink">
                {side ? say('Till servering') : adapted.wantsSide ? say('Det räcker inte som en hel måltid. Vad äter du till?') : say('Äter du något till?')}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SIDE_KINDS.map((k) => {
                  const chosen = !!side && k === sideKindOf(side.entry, shelves)
                  return (
                    <button key={k.id} type="button" aria-pressed={chosen} onClick={() => setSideKind(k)} className={`${WAY} ${chosen ? 'border-accent bg-accent text-paper' : 'border-ink-soft text-ink hover:border-ink'}`}>
                      {k.name}
                    </button>
                  )
                })}
              </div>
              {sideRow && (
                <p className="mt-3 flex flex-wrap items-center gap-x-4 font-sans text-[1rem] text-ink">
                  <span className="min-w-0 flex-1">{sideRow.entry.name}, <span className="numerals whitespace-nowrap">{amountText(sideRow.quantity, sideRow.unit)}</span></span>
                  <button type="button" onClick={editSide} className={`${LINK} min-h-11`}>{say('Ändra mängd')}</button>
                </p>
              )}
            </div>
          )}
        </div>

        <div ref={alert}>{error && <Trouble text={error} />}</div>
        <button
          type="button"
          disabled={!ready || saving}
          onClick={() => void save()}
          className="min-h-13 w-full rounded-[16px] bg-accent px-6 font-sans text-[1.1rem] font-semibold text-paper hover:opacity-90 disabled:opacity-50"
        >
          {saving ? <Working>{say('Lägger till…')}</Working> : say('Lägg till receptet')}
        </button>
        <p className="font-sans text-[0.95rem] leading-snug text-ink-soft">
          {waiting.length > 0 ? say('Svara på frågorna först.') : say('Allt går att ändra på receptets sida sedan.')}{!makes && <>{say(' Portioner och kalorier ställer du in under ')}<a href={SETTINGS_HREF} className="font-semibold text-accent underline underline-offset-4">{say('Inställningar')}</a>.</>}
        </p>
      </aside>

      {dialogRow && dialogReading && dialogNow && (
        <AmountDialog
          name={dialogReading.entry.name}
          quantity={dialogNow.quantity}
          unit={dialogNow.unit}
          units={[...new Set([...(MEASURES.includes(dialogNow.unit) ? [] : [dialogNow.unit]), ...MEASURES, ...dialogNow.entry.units])]}
          hint={say('I receptet: {0}. Mängden är för {1}.', original(dialogRow.raw), makes ? say('hela satsen') : formatServings(portions))}
          suggested={open_(dialogRow)}
          weightOf={(unit) => (canCount(dialogNow.entry, unit) ? undefined : roughWeight(dialogNow.entry.name, unit))}
          tells={(...amount) => comesTo(fitted({ ...answers, [dialogRow.key]: { ...answers[dialogRow.key], typed: kept(amount, answers[dialogRow.key]?.typed?.weighs) } }, side))}
          onCancel={() => setOpen(null)}
          onSave={(...amount) => {
            answer(dialogRow.key, { typed: kept(amount, answers[dialogRow.key]?.typed?.weighs) })
            setOpen(null)
          }}
        />
      )}

      {sideKind && (
        <ProductPicker
          title={say('Vilken sorts {0}?', inSentence(sideKind.name))}
          {...sideChoices(sideKind, pantry, shelves)}
          selected={side && 'saved' in side.from ? side.from.saved : null}
          initialTab={sideKind.shelves.find((id) => side && shelves.some((s) => s.id === id && shelfHas(s, side.entry))) ?? sideKind.shelves[0]}
          onSelect={(id) => chooseSide(sideKind, id)}
          onClose={() => setSideKind(null)}
        />
      )}
      {sideDraft && (
        <AmountDialog
          name={sideDraft.entry.name}
          quantity={sideDraft.quantity}
          unit={sideDraft.unit}
          units={[...new Set([sideDraft.unit, ...sideDraft.entry.units, ...MEASURES])]}
          hint={say('Ange mängden för {0}.', formatServings(portions))}
          suggested={sideDraft.entry !== side?.entry}
          weightOf={(unit) => (canCount(sideDraft.entry, unit) ? undefined : roughWeight(sideDraft.entry.name, unit))}
          tells={(...amount) => comesTo(fitted(answers, { ...sideDraft, ...kept(amount, sideDraft.weighs) }))}
          onCancel={() => setSideDraft(null)}
          onSave={(...amount) => {
            setSide({ ...sideDraft, ...kept(amount, sideDraft.weighs) })
            setSideDraft(null)
          }}
        />
      )}
    </div>
  )
}

const EXPLAINED = 'receptbanken-forklarat'

/** What the program does to a recipe, in the order it does it (2026-12-28, the user). Open until it is closed. */
function HowItWorks({ proposal, kind, portions, own }: { proposal: Proposal; kind: Proposal['kind']; portions: number; own: boolean }) {
  const { band } = useSettings()
  const [first] = useState(() => localStorage.getItem(EXPLAINED) !== '1')
  const settingsLink = <a href={SETTINGS_HREF} className="font-semibold text-accent underline underline-offset-4">{say('Inställningar')}</a>
  return (
    <details
      open={first}
      onToggle={(e) => (e.currentTarget.open ? localStorage.removeItem(EXPLAINED) : localStorage.setItem(EXPLAINED, '1'))}
      className="rounded-[18px] bg-accent-soft px-5 py-4 font-sans text-[1rem] leading-relaxed text-ink"
    >
      <summary className="cursor-pointer text-[1.05rem] font-semibold">{say('Så anpassas receptet')}</summary>
      <div className="mt-3 max-w-[62ch] space-y-3">
        {kind === 'bake' ? (
          <p>{say('Bakning och desserter anpassas inte: mängderna är originalets och kalorimålet gäller inte. Du säger själv hur många det blir. Vill du göra en halv eller dubbel sats väljer du det på receptets sida sedan. Är det mat, tryck på Mat överst.')}</p>
        ) : (
          <p>
            {say('{0} {1} {2}, som du har valt.', portions === proposal.servings ? say('Receptet är redan') : say('Alla mängder räknas om från {0}', proposal.servings), portions === proposal.servings ? say('för') : say('till'), formatServings(portions))}
          </p>
        )}
        {own && kind === 'meal' && band && <p>{say('Det är ditt eget recept, så inget annat ändras om du inte själv bockar i Anpassa till {0}–{1} kcal.', band.min, band.max)}</p>}
        {kind === 'meal' && band && (
          <>
            <p>{say('{0} att en portion hamnar mellan {1} och {2} kcal:', own ? say('Gör du det anpassas det så') : say('Sedan anpassas det så'), band.min, band.max)}</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>{say('För många kalorier:')}</strong>{say(' kaloririka varor byts mot lättare, till exempel vispgrädde mot matlagningsgrädde och crème fraiche mot lätt crème fraiche. Räcker det inte kan grädden bli mjölk, om rätten tål det. Därefter minskas det du äter till, sedan matfettet och sist allt annat lite grann.')}
              </li>
              <li>
                <strong>{say('För få kalorier:')}</strong>{say(' du får mer ris, pasta, nudlar eller bröd till. Är potatisen en del av rätten, som i en gratäng eller soppa, blir det lite mer av allt. Har receptet inget sådant väljer du själv vad du vill äta till, och hur mycket. Då fylls inget på av sig självt.')}
              </li>
            </ul>
            <p>{say('Programmet slutar så fort portionen hamnar rätt. Varje ändring syns under En portion, och du kan bocka av den du inte vill ha.')}</p>
          </>
        )}
        {kind === 'meal' && !band && <p>{say('Du har inget kalorimål, så inget annat ändras. Vill du ha ett ställer du in det under ')}{settingsLink}.</p>}
        {kind === 'other' && <p>{say('Kalorimålet gäller lunch och middag, så inget annat ändras i det här receptet.')}</p>}
        <p>{say('{0} och skrivs inte om.{1}', own ? say('Stegen är dina') : say('Stegen är originalets'), kind === 'meal' && band && say(' Där kan det alltså stå vispgrädde fast du har matlagningsgrädde i listan.'))}</p>
      </div>
    </details>
  )
}

function Section({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="wonk font-display text-[1.6rem] leading-tight font-semibold text-ink">{title}</h2>
      {lead && <p className="mt-1 font-sans text-[1rem] text-ink-soft">{lead}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Line({ row, original, written, portions, reading, now, waiting, always, onAlways, guess, searching, pantry, onWay, onAmount, onSearch, onPick, onCreated, onOut }: {
  row: ProposedRow
  /** The recipe's own line for these portions, and as it was written when that was for others. */
  original: string
  written: string | undefined
  portions: number
  reading: Reading | null
  now: AdaptRow | undefined
  waiting: boolean
  /** Null when nothing has been swapped here. */
  always: boolean | null
  onAlways: (always: boolean) => void
  guess: string | undefined
  searching: boolean
  pantry: readonly PantryIngredient[]
  onWay: (reading: Reading) => void
  onAmount: () => void
  onSearch: () => void
  onPick: (from: From) => void
  onCreated: (entry: PantryIngredient) => void
  onOut: (how: 'note' | 'gone') => void
}) {
  const name = now?.entry.name ?? reading?.entry.name
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Thumb image={goodsPicture(now?.entry)} alt="" className="w-10 shrink-0" />
        <div className="min-w-0 flex-1 basis-52 font-sans">
          <p className="text-[1rem] text-ink" title={name ? undefined : written}>{name ?? original}</p>
          <p className="text-[0.9rem] text-ink-soft">
            {name && !(row.chosen && now?.entry.id === row.reading?.entry.id) && <span title={written}>{say('I receptet: {0}', original)}</span>}
            {guess && <span className="ml-2 rounded-[8px] bg-ochre-soft px-2 py-0.5 whitespace-nowrap text-ochre">{guess}</span>}
          </p>
        </div>
        {now && (
          <button type="button" onClick={onAmount} aria-label={say('Ändra mängd {0}', now.entry.name)} className={AMOUNT}>
            {amountText(now.quantity, now.unit)}
          </button>
        )}
        {now && <span className="numerals w-20 text-right font-sans text-[0.95rem] text-ink-soft">{say('{0} kcal', formatKcal(kcalOf(now) / portions))}</span>}
        <button type="button" onClick={onSearch} aria-expanded={searching} className={`${LINK} min-h-11`}>
          {searching ? say('Stäng') : reading ? say('Byt vara') : say('Välj vara')}
        </button>
      </div>

      {(row.question || waiting) && (
        <div className="mt-2 sm:ml-13">
          {(waiting || row.ways.length > 0) && <p className="font-sans text-[1rem] text-ink">{row.question && !(reading && row.reading === null) ? row.question : say('Hur mycket är det?')}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {row.ways.map((way, i) => {
              const chosen = sameReading(reading, way.reading)
              return (
                <button key={way.label} type="button" aria-pressed={chosen} onClick={() => onWay(way.reading)} className={`${WAY} ${chosen ? 'border-accent bg-accent text-paper' : 'border-ink-soft text-ink hover:border-ink'}`}>
                  {way.label}{i === 0 ? say(' (föreslås)') : ''}
                </button>
              )
            })}
            {waiting && reading && <button type="button" onClick={onAmount} className={`${WAY} border-ink-soft text-ink hover:border-ink`}>{say('Ange mängd')}</button>}
            {waiting && <button type="button" onClick={() => onOut('note')} className={`${WAY} border-ink-soft text-ink hover:border-ink`}>{say('Ta med utan att räkna')}</button>}
            {waiting && <button type="button" onClick={() => onOut('gone')} className={`${WAY} border-ink-soft text-ink hover:border-ink`}>{say('Ta bort')}</button>}
          </div>
        </div>
      )}

      {/* What is called so already is found by its name the next time. */}
      {always !== null && reading && !searching && plain(reading.entry.name) !== row.term.key && (
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 font-sans text-[0.95rem] text-ink sm:ml-13">
          <input type="checkbox" checked={always} onChange={(e) => onAlways(e.target.checked)} className="size-[20px] shrink-0 accent-[var(--accent)]" />
          {say('Byt alltid ”{0}” mot {1}, även i andra recept', row.term.text, reading.entry.name)}
        </label>
      )}

      {searching && (
        <div className="mt-3 space-y-3 sm:ml-13">
          <IngredientSearch start={reading ? reading.entry.name.split(',')[0]! : row.raw.replace(/^[\d\s,.½¼¾-]+(?:\S{1,3}\s)?/, '').replace(/[,(].*$/, '').trim()} pantry={pantry} onPick={onPick} onCreated={onCreated} />
          {!waiting && (
            <div className="flex flex-wrap gap-5">
              <button type="button" onClick={() => onOut('note')} className={LINK}>{say('Ta med utan att räkna')}</button>
              <button type="button" onClick={() => onOut('gone')} className={LINK}>{say('Ta bort raden')}</button>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

export function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  const button = 'size-11 rounded-[12px] border border-ink-soft font-sans text-[1.3rem] leading-none text-ink hover:border-ink disabled:opacity-40'
  return (
    <span className="flex items-center gap-2">
      <button type="button" aria-label={say('Färre portioner')} disabled={value <= min} onClick={() => onChange(value - 1)} className={button}>−</button>
      <span className="numerals w-8 text-center font-sans text-[1.25rem] font-semibold text-ink" aria-live="polite">{formatAmount(value)}</span>
      <button type="button" aria-label={say('Fler portioner')} disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>+</button>
    </span>
  )
}
