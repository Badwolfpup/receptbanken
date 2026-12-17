import { useState } from 'react'
import { SHOPS, type Shop } from './stores.ts'

/**
 * A store's logo, or its name (short: its first letter) when there is none: the logos live in
 * data/ (their trademarks) and are neither in the public copy nor in a shared app.
 */
export function ShopLogo({ shop, image, short = false, className }: { shop: Shop; image: (file: string) => string; short?: boolean; className: string }) {
  const [missing, setMissing] = useState(false)
  const { name, logo } = SHOPS.find((s) => s.id === shop)!
  if (!missing) return <img src={image(logo)} alt="" onError={() => setMissing(true)} className={`${className} object-contain`} />
  return (
    <span className={`${className} flex items-center justify-center font-sans text-[0.6rem] font-semibold text-black`}>
      {short ? name[0] : name}
    </span>
  )
}

/** The stores a line can be bought in, as their logos stacked on top of each other. */
export function ShopLogos({ shops, image }: { shops: readonly Shop[]; image: (file: string) => string }) {
  return (
    <span className="flex w-5 shrink-0 flex-col gap-0.5" aria-label={shops.length ? `Finns på ${shops.map((s) => SHOPS.find((x) => x.id === s)!.name).join(' och ')}` : undefined}>
      {SHOPS.filter((s) => shops.includes(s.id)).map((s) => (
        <ShopLogo key={s.id} shop={s.id} image={image} short className="size-5 rounded-[3px] bg-white" />
      ))}
    </span>
  )
}
