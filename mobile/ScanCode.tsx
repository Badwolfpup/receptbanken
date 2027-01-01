import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { say } from '../src/language.ts'
import { Working } from '../src/components/Working.tsx'

/** The camera, looking for the program's QR code (2026-12-29). The picture never leaves the phone. */

const SIDE = 640

export function ScanCode({ onCode, onClose }: { onCode: (text: string) => Promise<void>; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const take = useRef(onCode)
  take.current = onCode

  useEffect(() => {
    let over = false
    let stream: MediaStream | null = null
    let timer = 0
    let refused = ''
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIDE
    const context = canvas.getContext('2d', { willReadFrequently: true })!

    const look = async () => {
      const v = video.current
      if (over) return
      if (v && v.videoWidth > 0) {
        const side = Math.min(v.videoWidth, v.videoHeight)
        context.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, SIDE, SIDE)
        const found = jsQR(context.getImageData(0, 0, SIDE, SIDE).data, SIDE, SIDE, { inversionAttempts: 'dontInvert' })
        // One that did not do is not tried again: the camera still points at it.
        if (found?.data && found.data !== refused) {
          setWorking(true)
          setError(null)
          try {
            await take.current(found.data)
            return
          } catch (e) {
            // Out of reach may pass; a wrong code stays wrong.
            if (!(e as { why?: string }).why) refused = found.data
            if (!over) setError((e as Error).message)
          }
          if (!over) setWorking(false)
        }
      }
      timer = window.setTimeout(() => void look(), 150)
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } } })
      .then((s) => {
        stream = s
        if (over || !video.current) return s.getTracks().forEach((t) => t.stop())
        video.current.srcObject = s
        void video.current.play()
        void look()
      })
      .catch(() => {
        if (!over) setError(say('Receptbanken får inte använda kameran. Tillåt den under telefonens Inställningar, Appar, Receptbanken, Behörigheter, och försök igen.'))
      })
    return () => {
      over = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="koppla" className="pt-safe pb-safe fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper">
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <h2 id="koppla" className="wonk font-display text-[1.6rem] leading-none font-semibold text-ink">{say('Koppla till datorn')}</h2>
        <button type="button" onClick={onClose} className="border border-ink px-3 py-2 font-sans text-[0.9rem] text-ink">{say('Avbryt')}</button>
      </div>
      <p className="px-4 pt-4 font-sans text-[1rem] leading-snug text-ink">
        {say('Öppna Receptbanken på datorn och gå till Inställningar. Tryck Koppla en telefon och rikta kameran mot koden.')}
      </p>
      <div className="relative mx-4 mt-4 aspect-square overflow-hidden bg-ink">
        <video ref={video} muted playsInline className="size-full object-cover" />
      </div>
      <p role="status" className={`px-4 py-4 font-sans text-[1rem] leading-snug ${error ? 'text-accent' : 'text-ink-soft'}`}>
        {working ? <Working>{say('Kopplar…')}</Working> : (error ?? say('Letar efter koden. Telefonen och datorn ska vara på samma wifi.'))}
      </p>
    </div>
  )
}
