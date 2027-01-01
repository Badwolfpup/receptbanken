import { useEffect, useState } from 'react'
import { dropKey, dropOtherKey, money, readAi, saveCeiling, saveKey, saveOtherKey, useAi } from '../ai.ts'
import { KEY_PAGE } from '../aiModels.ts'
import { MOST, OTHER_KEYS, type OtherKey } from '../aiJobs.ts'
import { askConfirm } from '../ask.ts'
import { locale, say, shownNumber } from '../language.ts'
import { onPhone } from '../onPhone.ts'
import { FIELD } from './fields.ts'
import { Working } from './Working.tsx'

const BUTTON = 'inline-flex min-h-12 items-center rounded-[14px] px-5 font-sans text-[1rem] font-semibold disabled:opacity-50'
const dollars = (n: number) => shownNumber(n, 2)

/** Where the key is pasted. It is tried, which costs nothing, before it is kept. */
export function AiKey() {
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const save = async () => {
    setError(null)
    setWorking(true)
    try {
      await saveKey(key)
    } catch (e) {
      setError((e as Error).message)
      setWorking(false)
    }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }} className="w-full max-w-xl space-y-3 font-sans">
      <label className="block">
        <span className="block text-[1.05rem] font-semibold text-ink">{say('Din nyckel')}</span>
        <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder={say('Klistra in nyckeln här')} className={`${FIELD} mt-1.5`} />
      </label>
      {error && <p role="alert" className="rounded-[14px] bg-over-soft px-4 py-3 text-[1rem] text-ink">{error}</p>}
      <button type="submit" disabled={working || !key.trim()} className={`${BUTTON} bg-accent text-paper hover:opacity-90`}>{working ? <Working>{say('Provar nyckeln…')}</Working> : say('Spara nyckeln')}</button>
      <p className="text-[0.95rem] leading-relaxed text-ink-soft">
        {onPhone ? say('Den sparas krypterad i telefonen och följer inte med i synken eller säkerhetskopian.') : say('Den sparas krypterad på datorn och följer inte med i synken eller säkerhetskopian.')}
        {' '}<a href={KEY_PAGE} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">{say('Skapa en nyckel')}</a>
      </p>
    </form>
  )
}

/** What each of them gives, where a key is made, and what is done without one. */
const OTHERS: Record<OtherKey, { name: string; made: string; gives: () => string; without: () => string }> = {
  pexels: { name: 'Pexels', made: 'https://www.pexels.com/api/', gives: () => say('Foton av maträtter att välja bland.'), without: () => say('Utan nyckel hämtas bilderna från Wikipedia, som har färre.') },
  usda: { name: 'USDA', made: 'https://fdc.nal.usda.gov/api-key-signup', gives: () => say('Den amerikanska livsmedelstabellen, som har kryddorna de svenska källorna saknar.'), without: () => say('Utan nyckel står en krydda som saknas bara med sitt namn i receptet.') },
}

/** The two that do without (2026-12-31, the user: paste them if you want). */
export function OtherKeys() {
  return <div className="w-full max-w-xl space-y-7 font-sans text-ink">{OTHER_KEYS.map((name) => <OtherKeyRow key={name} name={name} />)}</div>
}

function OtherKeyRow({ name }: { name: OtherKey }) {
  const there = useAi().keys[name]
  const { name: called, made, gives, without } = OTHERS[name]
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [trying, setTrying] = useState(false)
  const act = async (what: () => Promise<void>) => {
    setError(null)
    setTrying(true)
    await what().then(() => setKey(''), (e: Error) => setError(e.message))
    setTrying(false)
  }
  const drop = async () => {
    if (await askConfirm(say('Ta bort nyckeln?'), without(), say('Ta bort'))) await act(() => dropOtherKey(name))
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act(() => saveOtherKey(name, key)) }} aria-label={called}>
      <h3 className="text-[1.05rem] font-semibold">{called}</h3>
      <p className="mt-0.5 text-[1rem] leading-relaxed text-ink-soft">{gives()} {!there && without()}</p>
      {there === 'here' ? (
        <p className="mt-1 text-[1rem]">{say('Nyckeln är sparad.')} <button type="button" disabled={trying} onClick={() => void drop()} className="min-h-11 px-2 font-semibold text-accent underline underline-offset-4">{say('Ta bort')}</button></p>
      ) : there === 'file' ? (
        <p className="mt-1 text-[1rem]">{say('Nyckeln läses från projektets mapp på den här datorn.')}</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} aria-label={say('Nyckel till {0}', called)} className={`${FIELD} min-w-48 flex-1`} />
          <button type="submit" disabled={trying || !key.trim()} className={`${BUTTON} bg-accent text-paper hover:opacity-90`}>{trying ? <Working>{say('Provar nyckeln…')}</Working> : say('Spara nyckeln')}</button>
          <a href={made} target="_blank" rel="noreferrer" className="basis-full font-semibold text-accent underline underline-offset-4">{say('Skapa en gratis nyckel')}</a>
        </div>
      )}
      {error && <p role="alert" className="mt-2 rounded-[14px] bg-over-soft px-4 py-3 text-[1rem]">{error}</p>}
    </form>
  )
}

/** Inställningar: the key, the limit for a month, and what each recipe has cost. */
export function AiPart() {
  const { ready, ceiling, spent, calls } = useAi()
  const [typed, setTyped] = useState(String(ceiling))
  const [error, setError] = useState<string | null>(null)
  const [waiting, setWaiting] = useState(false)
  useEffect(() => void readAi(), [])
  useEffect(() => setTyped(String(ceiling)), [ceiling])
  if (!ready) return <AiKey />
  const wanted = Number(typed)
  const right = Number.isInteger(wanted) && wanted >= 1 && wanted <= MOST
  const change = async () => {
    setError(null)
    setWaiting(true)
    await saveCeiling(wanted).catch((e: Error) => {
      setError(e.message)
      setTyped(String(ceiling))
    })
    setWaiting(false)
  }
  const drop = async () => {
    if (await askConfirm(say('Ta bort nyckeln?'), say('AI:n går inte att använda här förrän du klistrar in en igen. Nyckeln finns kvar hos tjänsten.'), say('Ta bort'))) await dropKey().catch((e: Error) => setError(e.message))
  }
  return (
    <div className="w-full space-y-5 font-sans text-ink">
      <div>
        <p className="numerals text-[1.05rem] font-semibold">{say('{0} av {1} dollar använt den här månaden', dollars(spent), ceiling)}</p>
        <div className="mt-2.5 h-3 max-w-md overflow-hidden rounded-full bg-accent-soft"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (spent / ceiling) * 100)}%` }} /></div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (right && wanted !== ceiling) void change() }} className="flex flex-wrap items-center gap-2.5 text-[1.05rem]">
        <label className="flex items-center gap-2.5 font-semibold">{say('Tak')}
          <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value.trim())} className="numerals w-20 rounded-[12px] border border-ink-soft bg-raised px-3 py-2 text-[1.1rem] font-normal text-ink focus:border-accent focus:outline-none" />
        </label>
        {say('dollar i månaden')}
        {typed !== String(ceiling) && <button type="submit" disabled={!right || waiting} className={`${BUTTON} bg-accent text-paper`}>{waiting ? <Working>{say('Väntar…')}</Working> : say('Spara taket')}</button>}
        {!right && <span className="basis-full text-[0.95rem] text-over">{say('Skriv ett helt tal mellan 1 och {0}.', MOST)}</span>}
      </form>
      {error && <p role="alert" className="rounded-[14px] bg-over-soft px-4 py-3 text-[1rem]">{error}</p>}
      {calls.length > 0 && (
        <ul className="max-w-md divide-y divide-rule border-y border-rule">
          {calls.slice(0, 6).map((c) => (
            <li key={c.at} className="flex items-baseline justify-between gap-4 py-2 text-[1rem]">
              <span className="min-w-0">{c.what || say('Blev inte klart')} <span className="numerals text-[0.95rem] text-ink-soft">{new Date(c.at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}</span></span>
              <span className="numerals shrink-0">{money(c.dollars)}</span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => void drop()} className="min-h-11 text-[1rem] font-semibold text-accent underline underline-offset-4">{say('Ta bort nyckeln')}</button>
    </div>
  )
}
