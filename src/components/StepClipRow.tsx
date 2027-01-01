import { clipName, type StepClipState } from '../stepClips.ts'
import { ClipStill } from './ClipView.tsx'
import { say } from '../language.ts'

const LINK = 'min-h-10 rounded-[10px] px-2 font-sans text-[0.9rem] text-accent hover:bg-accent-soft disabled:opacity-50'

/** How many of a step's clips are shown before one opens them. */
const SHOWN = 4

/** Under a step: what Laga-läget shows to it, and the way to change that. */
export function StepClipRow({ index, state: { clips, state }, side, busy, onOpen, onApprove }: { index: number; state: StepClipState; side: string | null; busy: boolean; onOpen: () => void; onApprove: () => void }) {
  if (state === 'side') return null
  if (clips.length === 0) {
    return (
      <button type="button" onClick={onOpen} className={`${LINK} -ml-2 mt-1`}>
        {state === 'chosen' ? say('Inget klipp, ändra') : say('Lägg till klipp')}
      </button>
    )
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" onClick={onOpen} aria-label={say('Visa klippen till steg {0}', index + 1)} className="flex max-w-full gap-1.5 rounded-[12px]">
        {clips.slice(0, SHOWN).map((clip, i) => (
          <ClipStill key={i} specs={[clips.slice(0, i), clip]} side={side} wait={120 + index * 40 + i * 15} className="w-14 min-w-0 shrink" />
        ))}
      </button>
      <p className="min-w-0 font-sans text-[0.9rem] leading-snug text-ink-soft">
        {clips.slice(0, SHOWN).map(clipName).join(' · ')}
        {clips.length > SHOWN && say(' och {0} till', clips.length - SHOWN)}
        {state === 'suggested' && <span className="block text-ink-faint">{say('Förslag')}</span>}
      </p>
      <span className="-ml-2 flex">
        {state === 'suggested' && (
          <button type="button" disabled={busy} onClick={onApprove} className={LINK}>
            {say('Stämmer')}
          </button>
        )}
        <button type="button" onClick={onOpen} className={LINK}>
          {say('Ändra')}
        </button>
      </span>
    </div>
  )
}

/** Over the steps: what the clips are for, and the way to say yes to them all. */
export function ClipsLine({ states, asked, busy, onAsk, onApproveAll }: { states: readonly StepClipState[]; asked: boolean; busy: boolean; onAsk: () => void; onApproveAll: () => void }) {
  const open = states.filter((s) => s.state === 'suggested').length
  const done = states.filter((s) => s.state === 'chosen' && s.clips.length > 0).length
  const button = 'min-h-11 rounded-[12px] border border-accent px-4 font-sans text-[0.95rem] text-accent hover:bg-accent-soft disabled:opacity-50'
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[16px] bg-raised px-4 py-3 shadow-[0_0_0_1px_var(--rule)]">
      <p className="min-w-[14rem] flex-1 font-sans text-[0.9rem] leading-snug text-ink-soft">
        {open > 0
          ? say('Laga-läget visar klipp till stegen. Programmet har läst stegen och föreslår klipp till {0} av {1}.', open, states.length)
          : done > 0
            ? say('Laga-läget visar klipp till {0} av {1} steg.', done, states.length)
            : asked
              ? say('Programmet hittade inget säkert klipp till stegen. Du kan välja själv.')
              : say('Laga-läget kan visa ett klipp till varje steg.')}
      </p>
      {open > 1 && (
        <button type="button" disabled={busy} onClick={onApproveAll} className={button}>
          {say('Alla stämmer')}
        </button>
      )}
      {!asked && (
        <button type="button" onClick={onAsk} className={button}>
          {say('Föreslå klipp')}
        </button>
      )}
    </div>
  )
}
