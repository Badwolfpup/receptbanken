import { useEffect, useMemo, useState } from 'react'
import qrcode from 'qrcode-generator'
import { askConfirm } from '../ask.ts'
import { locale, say } from '../language.ts'

/** Settings' "Telefon": the code that connects one, and the ones that are (server/phones.ts). */

type Phone = { id: string; name: string; added: string; seen: string }
type State = { listening: 'off' | 'open' | 'busy'; phones: Phone[] }
type Shown = { code: string; id: string; until: number }

async function call<T>(path = '', method = 'GET'): Promise<T> {
  const response = await fetch(`/api/telefoner${path}`, { method })
  const body = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(body.error ?? say('Fel {0}', response.status))
  return body
}

const BUTTON = 'inline-flex min-h-12 items-center rounded-[14px] px-5 font-sans text-[1rem] font-semibold'
const when = (iso: string) => new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Dark on white whatever the theme: that is what cameras read. */
function Code({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
    return { path: d, size: n + 8 }
  }, [text])
  return (
    <svg role="img" aria-label={say('Kod att skanna med telefonen')} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="w-72 rounded-[16px]">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#000" d={path} />
    </svg>
  )
}

export function PhonePart({ onError }: { onError: (message: string | null) => void }) {
  const [state, setState] = useState<State | null>(null)
  const [shown, setShown] = useState<Shown | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    let over = false
    const read = () =>
      call<State>().then(
        (next) => {
          if (over) return
          setState(next)
          const phone = shown && next.phones.find((p) => p.id === shown.id)
          if (phone) setDone(true)
          if (phone || (shown && Date.now() > shown.until)) setShown(null)
        },
        () => undefined, // asked again in a moment
      )
    void read()
    const timer = setInterval(read, shown ? 1500 : 15_000)
    return () => {
      over = true
      clearInterval(timer)
    }
  }, [shown])

  const show = () => {
    onError(null)
    setDone(false)
    call<Shown>('', 'POST').then(setShown, (e: Error) => onError(e.message))
  }
  const remove = async (phone: Phone) => {
    if (!(await askConfirm(say('Sluta synka med telefonen?'), say('{0} kan inte synka längre. Det som finns på den ligger kvar där, och den kan kopplas igen med en ny kod.', phone.name), say('Koppla från')))) return
    onError(null)
    setDone(false)
    call<State>(`/${phone.id}`, 'DELETE').then(setState, (e: Error) => onError(e.message))
  }

  return (
    <>
      {done && <p role="status" className="font-sans text-[1.05rem] font-semibold text-ink">{say('Telefonen är kopplad.')}</p>}
      {state && state.phones.length > 0 && (
        <ul className="w-full divide-y divide-rule border-y border-rule">
          {state.phones.map((phone) => (
            <li key={phone.id} className="flex min-h-12 items-center justify-between gap-4 py-2 font-sans text-[1.05rem] text-ink">
              <span>
                <span className="font-semibold">{phone.name}</span>
                <span className="numerals block text-[0.95rem] text-ink-soft">{say('Synkade senast {0}', when(phone.seen))}</span>
              </span>
              <button type="button" onClick={() => void remove(phone)} className="min-h-11 shrink-0 text-[1rem] font-semibold text-accent underline underline-offset-4">
                {say('Koppla från')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {shown ? (
        <>
          <Code text={shown.code} />
          <p className="max-w-[44ch] font-sans text-[1rem] leading-relaxed text-ink">
            {say('Öppna appen på telefonen, tryck Koppla till datorn och rikta kameran mot koden. Den gäller i tio minuter och för en telefon.')}
          </p>
          <button type="button" onClick={() => setShown(null)} className={`${BUTTON} border border-ink-soft text-ink hover:border-ink`}>{say('Dölj koden')}</button>
        </>
      ) : (
        <button type="button" onClick={show} className={`${BUTTON} bg-accent text-paper hover:opacity-90`}>
          {state && state.phones.length > 0 ? say('Koppla en telefon till') : say('Koppla en telefon')}
        </button>
      )}
      {state?.listening === 'busy' && (
        <p className="max-w-[44ch] font-sans text-[0.95rem] leading-relaxed text-over">
          {say('Telefonen kommer inte fram just nu: ett annat program på datorn använder samma ingång. Starta om datorn om det inte går över.')}
        </p>
      )}
    </>
  )
}
