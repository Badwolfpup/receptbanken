import { SHOPS, type Shop } from './stores.ts'

/** The stores a line can be bought in, as their logos stacked on top of each other. */
export function ShopLogos({ shops, image }: { shops: readonly Shop[]; image: (file: string) => string }) {
  return (
    <span className="flex w-5 shrink-0 flex-col gap-0.5" aria-label={shops.length ? `Finns på ${shops.map((s) => SHOPS.find((x) => x.id === s)!.name).join(' och ')}` : undefined}>
      {SHOPS.filter((s) => shops.includes(s.id)).map((s) => (
        <img
          key={s.id}
          src={image(s.logo)}
          alt=""
          // The logos live in data/ (their trademarks, not in the public copy): no logo, no square.
          onError={(e) => (e.currentTarget.style.display = "none")}
          className="size-5 rounded-[3px] bg-white object-contain"
        />
      ))}
    </span>
  )
}
