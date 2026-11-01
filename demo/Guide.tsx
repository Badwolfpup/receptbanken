import { useState } from 'react'
import { useRoute, type Route } from '../src/routing.ts'

/**
 * A short note over each view of the demo: what you are looking at and what you can do.
 * Written for someone who has never seen the app; the details are in README.md.
 */
const TEXT: Record<Route['name'], { title: string; body: string }> = {
  list: {
    title: 'Förstasidan',
    body:
      'Överst ligger kvällens middag och resten av veckan, under dem alla recept. Kalorierna sitter i den lilla skålen: ' +
      'grön när en portion ryms i måltidsbandet 600–750 kcal, rosa när den går över. Sök på namn eller ingrediens. ' +
      'Recepten skriver din AI-assistent; appen räknar och visar.',
  },
  recipe: {
    title: 'Ett recept',
    body:
      'Varje rad är räknad gram för gram från Livsmedelsverket eller förpackningens etikett. Ändra en mängd, byt enhet, ' +
      'dra i köttfärsens reglage (nöt eller fläsk) eller tryck Byt för en annan produkt eller ett annat tillbehör — ' +
      'kalorierna följer med. Välj en dag under kaloriraden för att lägga rätten i veckan.',
  },
  plan: {
    title: 'Veckan',
    body:
      'Sju kvällar framåt. Välj en rätt per kväll, flytta dem med pilarna eller skjut hela veckan ett steg. ' +
      'Kryssa Handla, så samlas ingredienserna i inköpslistan längst ner, sorterade som i butiken. ' +
      'I den riktiga appen delas veckan och listan med telefonappen.',
  },
  breakfast: {
    title: 'Frukost',
    body:
      'Räknare i stället för recept: välj gryn, bröd, pålägg eller det som ska i burken, och kalorierna räknas medan du väljer. ' +
      'Reglaget skalar gröt och burkar efter hur mycket du vill äta.',
  },
  sortiment: {
    title: 'Sortiment',
    body:
      'Allt du kan lägga på inköpslistan: dina ingredienser på sina hyllor och hyllornas andra produkter, där märket är ett val. ' +
      'Hyllorna bygger AI:n ur butikens sortiment. I demon är produkterna påhittade.',
  },
  ingredients: {
    title: 'Ingredienser',
    body:
      'Varje ingrediens slås upp en gång och sparas med näringsvärden, mått och källa, så nästa recept får den gratis. ' +
      'Klicka på ett kort för uträkningen.',
  },
  find: {
    title: 'Hitta recept',
    body:
      'Sök bland svenska recept (ReceptAPI) och tryck Vill ha. Det lägger receptet i en kö; nästa gång du säger till din ' +
      'AI-assistent läggs det in med dina ingredienser och kalorier. I demon finns bara några påhittade träffar — sök t.ex. "kyckling".',
  },
  calculator: {
    title: 'Kalkylator',
    body: 'Sätt ihop en ingredienslista och se kalorierna direkt — byt grädde mot mjölk och se skillnaden innan du lagar.',
  },
  weight: {
    title: 'Vikt',
    body:
      'En vägning per dag räcker. Dagens kaloribudget räknas fram ur den senaste vikten (Mifflin–St Jeor) och syns på förstasidan.',
  },
  archive: {
    title: 'Arkivet',
    body: 'Recept du har lagt undan. De syns inte i listan eller i Veckan men finns kvar.',
  },
}

export function Guide() {
  const route = useRoute()
  const [open, setOpen] = useState(true)
  const text = TEXT[route.name]

  return (
    <aside className="border-b border-rule bg-ochre-soft">
      <div className="mx-auto flex max-w-6xl flex-wrap items-start gap-x-6 gap-y-2 px-6 py-3">
        <p className="font-sans text-[0.9rem] font-semibold text-ink">
          Demo med påhittad data
          <span className="font-normal text-ink-soft"> — ändringar sparas bara tills sidan laddas om.</span>
        </p>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="ml-auto rounded-full px-3 py-0.5 font-sans text-[0.85rem] text-ink-soft hover:bg-paper"
        >
          {open ? 'Dölj förklaringen' : 'Vad ser jag här?'}
        </button>
        {open && (
          <p className="w-full max-w-3xl pb-1 font-sans text-[0.95rem] leading-relaxed text-ink">
            <span className="font-semibold">{text.title}. </span>
            {text.body}
          </p>
        )}
      </div>
    </aside>
  )
}
