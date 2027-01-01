import type { ReactNode } from 'react'

/** What a page shows while its list is empty: what belongs there, and the way to the first one. */
export const EmptyBox = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-6 max-w-3xl rounded-[18px] border border-rule bg-raised px-6 py-7 font-sans text-[1.05rem] leading-relaxed text-ink sm:px-8">
    <h2 className="wonk font-display text-[1.6rem] leading-tight font-semibold">{title}</h2>
    <div className="mt-2 space-y-3">{children}</div>
  </section>
)
export const EMPTY_BUTTON = 'mt-2 inline-flex min-h-12 items-center rounded-[14px] bg-accent px-6 font-sans text-[1.05rem] font-semibold text-paper hover:opacity-90'
