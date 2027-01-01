import { useState } from 'react'
import { saveProfile } from '../api.ts'
import type { Profile } from '../schema.ts'
import { Choice } from './SettingsView.tsx'
import { cmOf, feetOf, inFeet, paceText } from '../body.ts'
import { say } from '../language.ts'

/** What the day's budget is worked out from (Mifflin–St Jeor): asked in Vikt, by whoever wants one. */

const ACTIVITY: [number, string, string][] = [
  [1.2, say('Mest stillasittande'), say('Kontor, bil och soffa')],
  [1.375, say('Lite rörelse'), say('Promenader eller lätt träning någon gång i veckan')],
  [1.55, say('Ganska mycket'), say('Träning flera gånger i veckan eller ett rörligt arbete')],
  [1.725, say('Mycket'), say('Hård träning nästan varje dag eller tungt arbete')],
]
const pace = (): [number, string][] => [[0, say('Hålla vikten')], [250, paceText(1)], [500, paceText(2)]]

export function ProfileForm({ profile, onSaved, onCancel }: { profile: Profile | null; onSaved: (profile: Profile) => void; onCancel?: () => void }) {
  const [sex, setSex] = useState(profile?.sex ?? null)
  const [height, setHeight] = useState(profile ? String(profile.heightCm) : '')
  // The height is left alone when it was not touched: 180 cm is no whole number of inches.
  const feet = inFeet()
  const [[ft, inches], setFeet] = useState<[string, string]>(profile ? feetOf(profile.heightCm) : ['', ''])
  const [born, setBorn] = useState(profile ? String(profile.birthYear) : '')
  const [activity, setActivity] = useState(profile?.activityFactor ?? 1.2)
  const [deficit, setDeficit] = useState(profile?.deficitKcal ?? 0)
  const [error, setError] = useState<string | null>(null)
  const field = 'numerals mt-1 block w-32 rounded-[12px] border border-ink-soft bg-raised px-3 py-2 text-[1.1rem] text-ink focus:border-accent focus:outline-none'

  const save = () => {
    const [heightCm, birthYear] = [feet ? (profile && feetOf(profile.heightCm).join() === `${ft},${inches}` ? profile.heightCm : cmOf(ft, inches)) : Number(height), Number(born)]
    const year = new Date().getFullYear()
    if (!sex) return setError(say('Välj man eller kvinna: kroppen förbrukar olika mycket.'))
    if (!(heightCm >= 120 && heightCm <= 230)) return setError(feet ? say('Skriv längden i fot och tum, till exempel 5 och 8.') : say('Skriv längden i centimeter, till exempel 172.'))
    // The formula is for grown-ups.
    if (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > year) return setError(say('Skriv födelseåret med fyra siffror.'))
    if (year - birthYear < 18) return setError(say('Uträkningen gäller bara för den som har fyllt 18.'))
    setError(null)
    saveProfile({ schemaVersion: 1, sex, heightCm, birthYear, activityFactor: activity, deficitKcal: deficit }).then(onSaved, (e: Error) => setError(e.message))
  }

  return (
    <section className="mb-12 rounded-[20px] bg-raised p-6">
      <h2 className="wonk font-display text-[1.6rem] font-semibold text-ink">{say('Dagsbudget')}</h2>
      <p className="mt-2 max-w-[60ch] font-sans text-[1rem] leading-relaxed text-ink-soft">
        {say('Vill du se ungefär hur mycket du kan äta på en dag? Budgeten räknas ut från det här och din senaste vägning. Det är en uppskattning, inte ett medicinskt råd. Uppgifterna stannar i din receptbank.')}
      </p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-4 font-sans text-[1rem] text-ink">
          <div role="radiogroup" aria-label={say('Kön')} className="flex gap-7">
            <Choice group="kon" name={say('Man')} checked={sex === 'man'} onChoose={() => setSex('man')} />
            <Choice group="kon" name={say('Kvinna')} checked={sex === 'kvinna'} onChoose={() => setSex('kvinna')} />
          </div>
          <div className="flex flex-wrap gap-5">
            {feet ? (
              <div className="flex gap-3">
                <label>{say('Längd, fot')}<input inputMode="numeric" value={ft} onChange={(e) => setFeet([e.target.value.trim(), inches])} className={field.replace('w-32', 'w-24')} /></label>
                <label>{say('Tum')}<input inputMode="numeric" value={inches} onChange={(e) => setFeet([ft, e.target.value.trim()])} className={field.replace('w-32', 'w-24')} /></label>
              </div>
            ) : (
              <label>{say('Längd i cm')}<input inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value.trim())} className={field} /></label>
            )}
            <label>{say('Födelseår')}<input inputMode="numeric" value={born} onChange={(e) => setBorn(e.target.value.trim())} className={field} /></label>
          </div>
          <div role="radiogroup" aria-label={say('Mål')} className="flex flex-col gap-2">
            {pace().map(([kcal, name]) => <Choice key={kcal} group="takt" name={name} checked={deficit === kcal} onChoose={() => setDeficit(kcal)} />)}
          </div>
        </div>
        <div role="radiogroup" aria-label={say('Hur mycket rör du dig?')} className="flex flex-col gap-3">
          {ACTIVITY.map(([factor, name, text]) => <Choice key={factor} group="rorelse" name={name} text={text} checked={activity === factor} onChoose={() => setActivity(factor)} />)}
        </div>
      </div>
      {error && <p role="alert" className="mt-4 rounded-[14px] bg-over-soft px-4 py-2.5 font-sans text-[1rem] text-ink">{error}</p>}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={save} className="min-h-12 rounded-[14px] bg-accent px-6 font-sans text-[1rem] font-semibold text-paper hover:opacity-90">{say('Spara')}</button>
        {onCancel && <button type="button" onClick={onCancel} className="min-h-12 rounded-[14px] border border-ink-soft px-5 font-sans text-[1rem] font-semibold text-ink hover:border-ink">{say('Avbryt')}</button>}
      </div>
    </section>
  )
}
