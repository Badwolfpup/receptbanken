import { ARCHIVE_HREF, CALCULATOR_HREF, GOODS_HREF, SETTINGS_HREF, WEIGHT_HREF } from '../src/routing.ts'
import { say } from '../src/language.ts'

const ROWS: [href: string, name: string, text: string][] = [
  [GOODS_HREF, say('Varor'), say('Allt att laga av och att köpa, och dina egna')],
  [CALCULATOR_HREF, say('Kalkylator'), say('Räkna kalorier på en egen lista')],
  [WEIGHT_HREF, say('Vikt'), say('Vägningar och dagens budget')],
  [ARCHIVE_HREF, say('Arkivet'), say('Recept du har lagt undan')],
  [SETTINGS_HREF, say('Inställningar'), say('Mål, säkerhetskopia och utseende')],
]

/** The pages that are not used every day. */
export function More() {
  return (
    <ul className="mt-3 border-t border-ink">
      {ROWS.map(([href, name, text]) => (
        <li key={href}>
          <a href={href} className="flex min-h-[4.4rem] items-center justify-between gap-3 border-b border-rule py-2 font-sans">
            <span>
              <span className="block text-[1.15rem] font-semibold text-ink">{name}</span>
              <span className="block text-[0.95rem] text-ink-soft">{text}</span>
            </span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-ink-faint">
                <path d="M9 5l7 7-7 7" />
              </svg>
          </a>
        </li>
      ))}
    </ul>
  )
}
