import { METHODS, type Method } from '../method.ts'
import { say } from '../language.ts'

/** Ugn | Airfryer over a recipe's steps (only for a recipe that has both). */
export function MethodTabs({ method, onChange }: { method: Method; onChange: (method: Method) => void }) {
  return (
    <div className="mt-4 flex gap-1" role="tablist" aria-label={say('Tillagning')}>
      {METHODS.map((m) => (
        <button
          key={m.id}
          type="button"
          role="tab"
          aria-selected={method === m.id}
          onClick={() => onChange(m.id)}
          className={`rounded-full px-4 py-1.5 font-sans text-[0.95rem] transition-colors ${
            method === m.id ? 'bg-accent font-semibold text-paper' : 'text-ink-soft hover:bg-sunk hover:text-ink'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}
