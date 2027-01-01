import { useRef, useState, type ReactNode } from 'react'
import { onPhone } from '../onPhone.ts'
import { useAi } from '../ai.ts'
import { aiOn } from '../aiOn.ts'
import { getStarted } from '../settings.ts'
import { useRoute } from '../routing.ts'
import { KeyGuide, NeedsKey, NoAi } from './ConnectAi.tsx'
import { AiSettings, Goals, LanguagePart, Part, readBackupIn } from './SettingsView.tsx'
import { say } from '../language.ts'
import { Working } from './Working.tsx'

/** The first page of a new bank (2026-12-29): what the program has to know. The bank itself begins empty. All of it is in Inställningar later. */
export function FirstRun({ before, onDone = () => window.location.reload() }: { before?: ReactNode; onDone?: () => unknown }) {
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const { ready } = useAi()
  const route = useRoute()

  const run = (work: () => Promise<boolean>) => {
    setError(null)
    setWorking(true)
    work()
      .then((done) => (done ? onDone() : setWorking(false)))
      .catch((e: Error) => {
        setError(e.message)
        setWorking(false)
      })
  }
  const button = 'inline-flex min-h-12 items-center rounded-[14px] px-6 font-sans text-[1.05rem] font-semibold disabled:opacity-60'

  if (route.name === 'connect' && aiOn) return <main className="mx-auto max-w-5xl px-6 pt-10 pb-20"><KeyGuide /></main>

  return (
    <main className="mx-auto max-w-5xl px-6 pt-10 pb-20">
      <h1 className="wonk font-display text-[clamp(2.2rem,5vw,3rem)] leading-[1.02] font-semibold text-ink">{say('Välkommen till Receptbanken')}</h1>
      <p className="mt-3 mb-8 max-w-[62ch] font-sans text-[1.05rem] leading-relaxed text-ink-soft">
        {say('Här samlar du recept, planerar veckan och får en inköpslista, med kalorierna uträknade. Banken är tom från början, så allt i den blir ditt eget.')}
      </p>
      <LanguagePart onError={setError} />
      {before}
      {!aiOn ? <NoAi /> : ready ? <AiSettings /> : <NeedsKey />}
      {!onPhone && (
        <Part title={say('Ta med Receptbanken i telefonen')} lead={say('Receptbanken finns också som app för Android. Där har du alla recept med dig, prickar av inköpslistan i butiken och följer stegen när du lagar.')}>
          <p className="max-w-[44ch] font-sans text-[1.05rem] leading-relaxed text-ink">{say('Koppla ihop telefonen med datorn under Inställningar, så får den samma recept, vecka och inköpslista. Sedan uppdaterar de varandra när båda är hemma på samma wifi.')}</p>
        </Part>
      )}
      <Goals first onError={setError} />
      <Part title={say('Har du använt Receptbanken förut?')} lead={say('Då kan du ta med dig allt från en säkerhetskopia.')}>
        <button type="button" disabled={working} onClick={() => file.current?.click()} className={`${button} border border-ink-soft text-ink hover:border-ink`}>
          {say('Läs in en säkerhetskopia')}
        </button>
        <input
          ref={file}
          type="file"
          accept=".receptbanken"
          hidden
          aria-label={say('Välj en säkerhetskopia')}
          onChange={(e) => {
            const chosen = e.target.files?.[0]
            e.target.value = ''
            if (chosen) run(() => readBackupIn(chosen))
          }}
        />
      </Part>
      <div className="border-t border-rule pt-8">
        {error && <p role="alert" className="mb-5 rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>}
        <button type="button" disabled={working} onClick={() => run(() => getStarted().then(() => true))} className={`${button} bg-accent text-paper hover:opacity-90`}>
          {working ? <Working>{say('Ett ögonblick…')}</Working> : say('Kom igång')}
        </button>
      </div>
    </main>
  )
}
