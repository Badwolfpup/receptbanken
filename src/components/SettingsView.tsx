import { useRef, useState, type ReactNode } from 'react'
import { askConfirm } from '../ask.ts'
import { desktop } from '../desktop.ts'
import { onPhone, saveFile } from '../onPhone.ts'
import { changeLanguage, isFirstTime, saveSettings, useSettings } from '../settings.ts'
import { Stepper } from './ImportView.tsx'
import { useAi } from '../ai.ts'
import { aiOn } from '../aiOn.ts'
import { CONNECT_HREF } from '../routing.ts'
import { AiPart, OtherKeys } from './AiPart.tsx'
import { ToProject } from './ConnectAi.tsx'
import { PhonePart } from './PhonePart.tsx'
import type { PantryIngredient } from '../schema.ts'
import { setTheme, useThemeChoice, type ThemeChoice } from '../theme.ts'
import { languagesOn } from '../languagesOn.ts'
import { LANGUAGE_NAMES, LANGUAGES, language, isoDay, locale, say } from '../language.ts'
import { Working } from './Working.tsx'

const THEMES: [ThemeChoice, string][] = [['system', onPhone ? say('Som telefonen') : say('Som datorn')], ['light', say('Ljust')], ['dark', say('Mörkt')]]

const BUTTON = 'inline-flex min-h-12 items-center rounded-[14px] px-5 font-sans text-[1rem] font-semibold disabled:opacity-60'

type BackupInfo = { saved: string; recipes: number }

async function sendBackup(file: File, look: boolean): Promise<BackupInfo> {
  const response = await fetch(`/api/kopia${look ? '?titta=1' : ''}`, { method: 'POST', body: file })
  const body = (await response.json()) as BackupInfo & { error?: string }
  if (!response.ok) throw new Error(body.error ?? say('Fel {0}', response.status))
  return body
}

/** Asks first, saying what is in it; false when the answer was no. */
export async function readBackupIn(chosen: File): Promise<boolean> {
  const { saved, recipes } = await sendBackup(chosen, true)
  const when = new Date(saved).toLocaleString(locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const yes = await askConfirm(
    say('Läsa in kopian?'),
    say('Den sparades {0} och har {1} recept. Den ersätter det du har nu: recept, vecka, vikt och inköpslista. {2}', when, recipes, onPhone ? say('Det du har nu försvinner, så spara en kopia av det först om du vill ha det kvar.') : say('Det du har nu sparas först i mappen kopior.')),
    say('Läs in'),
  )
  if (yes) await sendBackup(chosen, false)
  return yes
}

export function SettingsView({ pantry }: { pantry: readonly PantryIngredient[] }) {
  const { words } = useSettings()
  const theme = useThemeChoice()
  const file = useRef<HTMLInputElement>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const readIn = async (chosen: File) => {
    setError(null)
    setWorking(true)
    try {
      // Everything on the page came from the old bank.
      if (await readBackupIn(chosen)) window.location.reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setWorking(false)
      if (file.current) file.current.value = ''
    }
  }

  const [savedAs, setSavedAs] = useState<string | null>(null)
  const saveCopy = async () => {
    setError(null)
    setSavedAs(null)
    setWorking(true)
    try {
      const response = await fetch('/api/kopia')
      if (!response.ok) throw new Error(((await response.json()) as { error?: string }).error ?? say('Fel {0}', response.status))
      setSavedAs(await saveFile(say('Receptbanken {0}.receptbanken', isoDay(new Date())), await response.blob()))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="max-w-5xl">
      {error && (
        <p role="alert" className="mb-6 rounded-[16px] bg-over-soft px-4 py-3 font-sans text-[1rem] text-ink">{error}</p>
      )}

      <LanguagePart onError={setError} />
      <Goals onError={setError} />
      <AiSettings />
      {aiOn && (
        <Part title={say('Bilder och kryddor')} lead={say('Två gratistjänster som programmet kan använda om du har en nyckel till dem. Det fungerar utan också.')}>
          <OtherKeys />
        </Part>
      )}
      {desktop && (
        <Part title={say('Telefon')} lead={say('Datorn och telefonen har samma recept, vecka och inköpslista. De uppdaterar varandra när du öppnar appen hemma och Receptbanken är igång på datorn.')}
          more={<p className="mt-3 max-w-[44ch] font-sans text-[1rem] leading-relaxed text-ink-soft">{aiOn ? say('Har du inte appen än? Den finns för Android, och din AI bygger den åt dig.') : say('Har du inte appen än? Den finns för Android och hämtas på samma sida som programmet.')}</p>}
        >
          <PhonePart onError={setError} />
        </Part>
      )}

      {Object.keys(words).length > 0 && (
        <Part title={say('Varor du alltid byter')} lead={say('Står ordet i ett recept du lägger till väljs varan av sig själv.')}>
          <ul className="w-full divide-y divide-rule border-y border-rule">
            {Object.entries(words).map(([key, { text, id }]) => (
              <li key={key} className="flex min-h-12 items-center justify-between gap-4 py-1.5 font-sans text-[1rem] text-ink">
                <span>
                  {text} <span className="text-ink-soft">{say('blir')}</span> {pantry.find((p) => p.id === id)?.name ?? say('en vara som inte finns kvar')}
                </span>
                <button
                  type="button"
                  onClick={() => void saveSettings({ words: Object.fromEntries(Object.entries(words).filter(([k]) => k !== key)) }).catch((e: Error) => setError(e.message))}
                  className="min-h-11 shrink-0 font-semibold text-accent underline underline-offset-4"
                >
                  {say('Ta bort')}
                </button>
              </li>
            ))}
          </ul>
        </Part>
      )}

      <Part title={say('Säkerhetskopia')} lead={`${onPhone ? say('Allt ditt i en enda fil: recept, varor, vecka, vikt och inköpslista. Spara den någon annanstans än på telefonen.') : say('Allt ditt i en enda fil: recept, varor, vecka, vikt och inköpslista. Spara den någon annanstans än på datorn.')}${aiOn ? ` ${say('Nyckeln till AI:n följer inte med.')}` : ''}`}>
        <div className="flex flex-wrap gap-2.5">
          {onPhone ? (
            <button type="button" disabled={working} onClick={() => void saveCopy()} className={`${BUTTON} bg-accent text-paper`}>
              {say('Spara en kopia')}
            </button>
          ) : (
            <a href="/api/kopia" download className={`${BUTTON} bg-accent text-paper hover:opacity-90`}>
              {say('Spara en kopia')}
            </a>
          )}
          <button type="button" disabled={working} onClick={() => file.current?.click()} className={`${BUTTON} border border-ink-soft text-ink hover:border-ink`}>
            {working ? <Working>{say('Läser in…')}</Working> : say('Läs in en kopia')}
          </button>
          <input
            ref={file}
            type="file"
            accept={onPhone ? undefined : '.receptbanken'}
            hidden
            aria-label={say('Välj en säkerhetskopia')}
            onChange={(e) => {
              const chosen = e.target.files?.[0]
              if (chosen) void readIn(chosen)
            }}
          />
        </div>
        {savedAs && <p role="status" className="font-sans text-[1rem] font-semibold text-ink">{savedAs}</p>}
        {desktop && (
          <p className="max-w-[52ch] font-sans text-[0.95rem] leading-relaxed text-ink-soft">
            {say('Programmet sparar också en egen kopia av recepten och listorna före varje ny version.')}
          </p>
        )}
      </Part>

      {!onPhone && <Queue onError={setError} />}
      <Part title={say('Utseende')}>
        <div role="radiogroup" aria-label={say('Utseende')} className="flex flex-wrap gap-x-7 gap-y-2">
          {THEMES.map(([value, name]) => (
            <Choice key={value} group="tema" name={name} checked={theme === value} onChoose={() => setTheme(value)} />
          ))}
        </div>
        {desktop && (
          <p className="numerals font-sans text-[0.95rem] text-ink-soft">
            {desktop.name} {desktop.version}
          </p>
        )}
      </Part>
    </div>
  )
}

export function LanguagePart({ onError }: { onError: (message: string | null) => void }) {
  if (!languagesOn) return null
  return (
    <Part title={say('Språk')} lead={isFirstTime() ? say('Mått, varor och butiker följer språket.') : say('Menyer, datum och tal byts. Recepten och varorna du har står kvar på det språk de är skrivna på.')}>
      <div role="radiogroup" aria-label={say('Språk')} className="flex flex-wrap gap-x-7 gap-y-2">
        {LANGUAGES.map((one) => (
          <Choice key={one} group="sprak" name={LANGUAGE_NAMES[one]} checked={language() === one} onChoose={() => void changeLanguage(one).catch((e: Error) => onError(e.message))} />
        ))}
      </div>
    </Part>
  )
}

/** What a recipe from elsewhere is made to: the portions they cook, and calories in each. */
export function Goals({ first = false, onError }: { first?: boolean; onError: (message: string | null) => void }) {
  const { portions, band } = useSettings()
  const [min, setMin] = useState(String(band?.min ?? 600))
  const [max, setMax] = useState(String(band?.max ?? 750))
  const save = (change: Parameters<typeof saveSettings>[0]) => {
    onError(null)
    void saveSettings(change).catch((e: Error) => onError(e.message))
  }
  const [low, high] = [Number(min), Number(max)]
  const right = Number.isInteger(low) && Number.isInteger(high) && low >= 100 && high <= 3000 && low < high
  const saveBand = () => right && (low !== band?.min || high !== band.max) && save({ band: { min: low, max: high } })
  const field = 'numerals w-24 rounded-[12px] border border-ink-soft bg-raised px-3 py-2 text-[1.1rem] text-ink focus:border-accent focus:outline-none'
  return (
    <Part title={say('Mina mål')} lead={say('Recepten visas för så många portioner som du brukar laga. Sätter du ett kalorimål anpassas nya recept så att en portion hamnar inom det.') + (first ? say(' Du kan ändra allt senare under Inställningar.') : '')}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-sans text-[1.05rem] font-semibold text-ink">
        {say('Portioner ')}<Stepper value={portions} min={1} max={12} onChange={(n) => save({ portions: n })} />
      </div>
      <div role="radiogroup" aria-label={say('Kalorimål')} className="flex flex-col gap-3">
        <Choice group="mal" name={say('Kalorimål för lunch och middag')} text={say('Kaloririka varor byts mot lättare när det behövs, och mängden ris, pasta eller potatis ändras.')} checked={band !== null} onChoose={() => save({ band: right ? { min: low, max: high } : { min: 600, max: 750 } })} />
        {band && <span className="ml-9 flex items-center gap-2.5 font-sans text-[1.05rem] text-ink">
          <input inputMode="numeric" aria-label={say('Från')} value={min} onChange={(e) => setMin(e.target.value.trim())} onBlur={saveBand} onKeyDown={(e) => e.key === 'Enter' && saveBand()} className={field} />
          {say('till')}
          <input inputMode="numeric" aria-label={say('Till')} value={max} onChange={(e) => setMax(e.target.value.trim())} onBlur={saveBand} onKeyDown={(e) => e.key === 'Enter' && saveBand()} className={field} />
          {say('kcal')}
        </span>}
        <Choice group="mal" name={say('Inget kalorimål')} text={say('Bara antalet portioner räknas om.')} checked={band === null} onChoose={() => save({ band: null })} />
      </div>
      {band && !right && <p className="font-sans text-[0.95rem] text-over">{say('Skriv två tal mellan 100 och 3000, det lägre först.')}</p>}
    </Part>
  )
}

/** For whoever builds on with the AI's own tool: the button that puts a recipe in the queue for it (2026-12-31, the user: one box, no names). */
function Queue({ onError }: { onError: (message: string | null) => void }) {
  const { ai } = useSettings()
  const save = (on: boolean) => {
    onError(null)
    void saveSettings({ ai: on ? 'AI' : null }).catch((e: Error) => onError(e.message))
  }
  return (
    <Part title={say('Bygger du själv vidare med din AI?')} lead={say('Då kan du spara recept i en kö och be den göra klart dem i ditt verktyg i stället för med nyckeln.')}>
      <label className="flex min-h-11 cursor-pointer items-center gap-3.5 font-sans text-[1.05rem] font-semibold text-ink">
        <input type="checkbox" checked={ai !== null} onChange={(e) => save(e.target.checked)} className="size-[22px] shrink-0 accent-[var(--accent)]" />
        {say('Visa knappen ”Spara till min AI”')}
      </label>
    </Part>
  )
}

/** The three it can be in: the version without an AI, one that waits for its key, and at work. */
export function AiSettings() {
  const ai = useAi()
  if (!aiOn) {
    return (
      <Part title={say('AI')} lead={say('Det här är versionen utan AI. Vill du ha en AI som lägger in recept och varor åt dig hämtar du hela projektet från GitHub och låter din egen AI bygga programmet.')}>
        <ToProject />
      </Part>
    )
  }
  return (
    <Part
      title={say('AI')}
      lead={ai.ready ? say('Receptbanken slutar fråga när taket är nått. För att höja det låser du upp datorn eller telefonen, så att ingen annan kan göra det.') : say('Nästan klart. Klistra in nyckeln från din AI-tjänst, så kan Receptbanken börja använda AI:n. Har du ingen än skapar du den på tjänstens webbplats.')}
      more={ai.ready ? undefined : <a href={CONNECT_HREF} className="inline-flex min-h-11 items-center font-sans text-[1rem] font-semibold text-accent underline underline-offset-4">{say('Vad är en nyckel?')}</a>}
    >
      <AiPart />
    </Part>
  )
}

export function Part({ title, lead, more, children }: { title: string; lead?: string; more?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-11 gap-y-4 border-t border-rule py-7 md:grid-cols-2">
      <div>
        <h2 className="wonk font-display text-[1.6rem] leading-tight font-semibold text-ink">{title}</h2>
        {lead && <p className="mt-2 max-w-[44ch] font-sans text-[1rem] leading-relaxed text-ink-soft">{lead}</p>}
        {more}
      </div>
      <div className="flex flex-col items-start gap-4">{children}</div>
    </section>
  )
}

export function Choice({ group, name, text, checked, onChoose }: { group: string; name: string; text?: string; checked: boolean; onChoose: () => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3.5 font-sans text-ink">
      <input type="radio" name={group} checked={checked} onChange={onChoose} className="mt-0.5 size-[22px] shrink-0 accent-[var(--accent)]" />
      <span>
        <span className="block text-[1.05rem] leading-snug font-semibold">{name}</span>
        {text && <span className="mt-0.5 block text-[0.95rem] leading-snug text-ink-soft">{text}</span>}
      </span>
    </label>
  )
}
