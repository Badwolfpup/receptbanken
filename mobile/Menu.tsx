/** The phone's menu (2026-12-29, the user chose it from a sketch): a row of tabs at the bottom, always there. */

import { aiOn } from '../src/aiOn.ts'
import { say } from '../src/language.ts'

export type Tab = 'veckan' | 'recept' | 'handla' | 'frukost' | 'mer'

const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'veckan', name: say('Veckan'), icon: 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4' },
  { id: 'recept', name: say('Recept'), icon: 'M4 11h16a8 8 0 0 1-16 0ZM9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4' },
  { id: 'handla', name: say('Handla'), icon: 'M4 10h16l-2 10H6ZM8 10l3-6M16 10l-3-6' },
  { id: 'frukost', name: say('Frukost'), icon: 'M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5ZM16 10h2a2 2 0 0 1 0 5h-2M9 5V3M12 5V3' },
  { id: 'mer', name: say('Mer'), icon: 'M4 7h16M4 12h16M4 17h16' },
]

/** `toBuy` stands on Handla, and `news` marks Mer: something there wants an answer. */
export function Menu({ tab, onTab, toBuy, news }: { tab: Tab; onTab: (tab: Tab) => void; toBuy: number; news: boolean }) {
  return (
    <nav aria-label={say('Huvudmeny')} className="pb-safe shrink-0 border-t border-ink bg-raised">
      <div className="grid auto-cols-fr grid-flow-col">
        {TABS.filter(({ id }) => id !== 'frukost' || aiOn).map(({ id, name, icon }) => {
          const on = tab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTab(id)}
              aria-current={on ? 'page' : undefined}
              className={`relative flex h-[4.6rem] flex-col items-center justify-center gap-1 border-t-[3px] font-sans text-[0.88rem] ${
                on ? 'border-accent font-semibold text-accent' : 'border-transparent text-ink-soft'
              }`}
            >
              <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={icon} />
              </svg>
              {name}
              {id === 'handla' && toBuy > 0 && (
                <span className="numerals absolute top-1.5 left-1/2 ml-2 min-w-5 rounded-full bg-ink px-1 text-center text-[0.75rem] leading-5 font-semibold text-paper">
                  {toBuy}
                  <span className="sr-only">{say(' att köpa')}</span>
                </span>
              )}
              {id === 'mer' && news && (
                <span className="absolute top-2 left-1/2 ml-3 size-2.5 rounded-full bg-accent">
                  <span className="sr-only">{say('något nytt')}</span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
