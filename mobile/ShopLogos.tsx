import { useState } from 'react'
import { hasShops, SHOPS, type Shop } from './stores.ts'
import { say } from '../src/language.ts'

/**
 * A store's logo, or its name (short: its first letter) when there is none: the logos live in
 * data/ (their trademarks) and are neither in the public copy nor in a shared app.
 */
export function ShopLogo({ shop, image, short = false, className }: { shop: Shop; image: (file: string) => string; short?: boolean; className: string }) {
  const [missing, setMissing] = useState(false)
  const { name, logo } = SHOPS.find((s) => s.id === shop)!
  // What the phone's bank has not got is an empty picture, which is no error to an img.
  const src = image(logo)
  if (!missing && !src.startsWith('data:')) return <img src={src} alt="" onError={() => setMissing(true)} className={`${className} object-contain`} />
  return (
    <span className={`${className} flex items-center justify-center font-sans text-[0.6rem] font-semibold text-black`}>
      {short ? name[0] : name}
    </span>
  )
}

/** What to tap on a row in a bank where nothing has a picture (2027-01-01). */
export const TickBox = ({ ticked }: { ticked: boolean }) => (
  <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center border border-ink/50 font-sans text-[1rem] ${ticked ? 'bg-ink/55 text-paper' : ''}`}>{ticked && '✓'}</span>
)

/** The stores a line can be bought in, as their logos stacked on top of each other. */
export function ShopLogos({ shops, image }: { shops: readonly Shop[]; image: (file: string) => string }) {
  // Nobody else has the two stores: no empty column.
  if (!hasShops()) return null
  return (
    <span className="flex w-5 shrink-0 flex-col gap-0.5" aria-label={say('Finns på {0}', shops.map((s) => SHOPS.find((x) => x.id === s)!.name).join(say(' och ')))}>
      {SHOPS.filter((s) => shops.includes(s.id)).map((s) => (
        <ShopLogo key={s.id} shop={s.id} image={image} short className="size-5 rounded-[3px] bg-white" />
      ))}
    </span>
  )
}
