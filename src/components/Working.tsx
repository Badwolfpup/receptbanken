import type { ReactNode } from 'react'

/** A ring that turns beside the words, so it is seen that the program is at work (2026-12-31, the user). */
export const Working = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center justify-center gap-2.5 text-left">
    <span aria-hidden="true" className="turning" />
    <span>{children}</span>
  </span>
)
