/**
 * A swappable part's own steps (src/parts.ts): the marinade's above a recipe's steps, the
 * sauce's after them. The recipe's steps never mention either, so they hold for any.
 */
export function PartSteps({ title, part }: { title: string; part: { name: string; steps: readonly string[] } }) {
  if (part.steps.length === 0) return null
  return (
    <div className="mt-5 rounded-[16px] bg-accent-soft px-4 py-3">
      <h3 className="font-sans text-[0.85rem] font-semibold text-ink">
        {title}: {part.name}
      </h3>
      <ul className="mt-2 space-y-2">
        {part.steps.map((step, index) => (
          <li key={index} className="flex gap-2.5 font-sans text-[0.9rem] leading-relaxed text-ink">
            <span aria-hidden="true" className="text-accent">
              •
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
