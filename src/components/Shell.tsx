import { useEffect, useState, type ReactNode } from 'react'
import { aiOn } from '../aiOn.ts'
import { setTheme, useTheme } from '../theme.ts'
import { desktop } from '../desktop.ts'
import {
  GOODS_HREF,
  CALCULATOR_HREF,
  WEIGHT_HREF,
  PLAN_HREF,
  BREAKFAST_HREF,
  FIND_HREF,
  SETTINGS_HREF,
  type Route,
} from '../routing.ts'
import logo from '../logga.svg'
import { say } from '../language.ts'
import { Working } from './Working.tsx'

type NavItem = { href: string; label: string; match: Route['name']; icon: string }

/** Three groups: what to eat, what to buy, and the tools. */
const NAV: NavItem[][] = [
  [
    { href: '#', label: say('Recept'), match: 'list', icon: 'M4 11h16a8 8 0 0 1-16 0ZM9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4' },
    { href: PLAN_HREF, label: say('Veckan'), match: 'plan', icon: 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4' },
    ...(aiOn ? [{ href: BREAKFAST_HREF, label: say('Frukost'), match: 'breakfast', icon: 'M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5ZM16 10h2a2 2 0 0 1 0 5h-2M9 5V3M12 5V3' } as const] : []),
  ],
  [
    { href: GOODS_HREF, label: say('Varor'), match: 'goods', icon: 'M4 9l2-5h12l2 5M4 9h16v11H4ZM9 20v-6h6v6' },
    { href: FIND_HREF, label: say('Hitta recept'), match: 'find', icon: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21' },
  ],
  [
    { href: CALCULATOR_HREF, label: say('Kalkylator'), match: 'calculator', icon: 'M6 3h12v18H6ZM9 7h6M9 12h1M14 12h1M9 16h1M14 16h1' },
    { href: WEIGHT_HREF, label: say('Vikt'), match: 'weight', icon: 'M4 5h16v15H4ZM8 9a5 5 0 0 1 8 0l-2 2h-4Z' },
    { href: SETTINGS_HREF, label: say('Inställningar'), match: 'settings', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM9 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z' },
  ],
]

const SUN = 'M12 7.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4ZM12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6'
const MOON = 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z'

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    <path d={d} />
  </svg>
)

// The label is hidden, not gone, where the menu is only icons: a narrow window.
const LABEL = 'sm:max-lg:sr-only'
const ITEM = 'flex min-h-11 items-center gap-3 rounded-[14px] px-3 font-sans text-[1rem] transition-colors sm:max-lg:justify-center lg:px-3.5'

/**
 * The frame round every view: the menu at the left and the view beside it. In the desktop
 * program (html[data-desktop], see index.css) there is a title bar over both, and only the
 * view scrolls; in a browser the page scrolls and the menu stays. Without `current` there is
 * nowhere to go yet, and no menu.
 */
export function Shell({ current, children }: { current: Route['name'] | null; children: ReactNode }) {
  return (
    <div className="shell">
      {desktop && (
        <div className="title-bar flex shrink-0 items-center gap-2 bg-sunk pl-3.5 font-sans text-[0.88rem] font-semibold text-ink">
          <img src={logo} alt="" width={22} height={22} />
          {desktop.name.replace('Receptbanken', say('Receptbanken')).replace(/ prov$/, ` ${say('prov')}`)}
        </div>
      )}
      <div className="shell-room">
        {current && <Menu current={current} />}
        <div data-scroller={desktop ? '' : undefined} className="shell-view">
          {children}
        </div>
      </div>
    </div>
  )
}

function Menu({ current }: { current: Route['name'] }) {
  const dark = useTheme() === 'dark'
  useEffect(() => desktop?.setTheme(dark), [dark])

  const themeLabel = dark ? say('Ljust läge') : say('Mörkt läge')

  return (
    <nav
      aria-label={say('Huvudmeny')}
      className="shell-menu flex flex-row flex-wrap gap-x-3 gap-y-1 border-rule p-3 max-sm:border-b sm:w-[4.5rem] sm:shrink-0 sm:flex-col sm:flex-nowrap sm:gap-5 sm:overflow-y-auto sm:border-r sm:py-5 lg:w-60 lg:px-3.5"
    >
      {!desktop && (
        <a href="#" title={say('Receptbanken')} className="wonk flex items-center gap-2.5 px-2 font-display text-[1.2rem] font-bold text-ink sm:max-lg:justify-center">
          <img src={logo} alt="" width={28} height={28} />
          <span className={LABEL}>{say('Receptbanken')}</span>
        </a>
      )}
      {NAV.map((group, i) => (
        <div key={i} className="flex flex-wrap gap-0.5 sm:flex-col">
          {group.map(({ href, label, match, icon }) => {
            const active = current === match || (match === 'list' && (current === 'recipe' || current === 'archive'))
            return (
              <a
                key={href}
                href={href}
                title={label}
                aria-current={active ? 'page' : undefined}
                className={`relative ${ITEM} ${active ? 'bg-accent-soft font-semibold text-ink' : 'text-ink-soft hover:bg-sunk hover:text-ink'}`}
              >
                <Icon d={icon} />
                <span className={LABEL}>{label}</span>
              </a>
            )
          })}
        </div>
      ))}
      <button type="button" onClick={() => setTheme(dark ? 'light' : 'dark')} title={themeLabel} className={`${ITEM} text-ink-soft hover:bg-sunk hover:text-ink sm:mt-auto`}>
        <Icon d={dark ? SUN : MOON} />
        <span className={LABEL}>{themeLabel}</span>
      </button>
      <UpdateCard />
    </nav>
  )
}

/** "Ny version klar": it is already downloaded, and comes with the next start whether pressed or not. */
function UpdateCard() {
  const [version, setVersion] = useState<string | null>(null)
  const [restarting, setRestarting] = useState(false)
  useEffect(() => desktop?.onUpdate(setVersion), [])
  if (!version) return null
  return (
    <div role="status" className="rounded-[18px] bg-ochre-soft p-2 lg:p-4">
      <p className="font-sans text-[0.95rem] leading-snug text-ink max-lg:sr-only">
        <strong>{say('Ny version klar.')}</strong>{say(' Spara det du håller på med. Programmet stängs och öppnas igen.')}
      </p>
      <button
        type="button"
        disabled={restarting}
        onClick={() => {
          setRestarting(true)
          desktop?.restart()
        }}
        title={say('Starta om med version {0}', version)}
        className="flex min-h-11 w-full items-center justify-center rounded-[14px] bg-accent px-2 font-sans text-[0.95rem] font-semibold text-paper hover:opacity-90 disabled:opacity-60 lg:mt-2.5"
      >
        <span className="max-lg:hidden">{restarting ? <Working>{say('Startar om…')}</Working> : say('Starta om')}</span>
        <span className="lg:hidden" aria-hidden="true">
          <Icon d="M20 12a8 8 0 1 1-2.5-5.8M20 3v4.5h-4.5" />
        </span>
      </button>
    </div>
  )
}
