import { sourcesNamed } from '../shops.ts'
import { useState, type ReactNode } from 'react'
import { onPhone } from '../onPhone.ts'
import { CONNECT_HREF } from '../routing.ts'
import { isSwedish, language, say } from '../language.ts'
import { AiKey } from './AiPart.tsx'

/** The whole project, which an AI can build the program out of. */
const HOME = 'https://github.com/Badwolfpup/receptbanken'
/** Its page in the language spoken here; GitHub shows the English one by itself. */
const homeHere = () => (language() === 'en' ? HOME : `${HOME}/blob/main/README.${language()}.md`)
const MAIN = 'inline-flex min-h-12 items-center rounded-[14px] bg-accent px-6 font-sans text-[1.05rem] font-semibold text-paper hover:opacity-90'

/** Words to paste into the AI's own tool, and the button that copies them. */
export function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () =>
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      },
      () => undefined,
    )
  return (
    <div>
      <p className="max-w-2xl rounded-[14px] border border-rule bg-raised px-4 py-3.5 font-sans text-[1.05rem] leading-relaxed text-ink [overflow-wrap:anywhere] select-text">{text}</p>
      <button type="button" onClick={copy} className="mt-3 inline-flex min-h-12 items-center rounded-[14px] border border-ink-soft px-5 font-sans text-[1rem] font-semibold text-ink hover:border-ink">
        <span role="status">{copied ? say('Kopierat') : say('Kopiera texten')}</span>
      </button>
    </div>
  )
}

const LIST = 'mt-1.5 list-disc space-y-1.5 pl-5 marker:text-ink-soft'
const Box = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={`mb-9 rounded-[20px] ${onPhone ? 'bg-sunk' : 'bg-accent-soft'} px-5 py-6 font-sans text-[1.05rem] leading-relaxed text-ink sm:px-8 sm:py-7`}>
    <h2 className="wonk font-display text-[1.6rem] leading-tight font-semibold">{title}</h2>
    {children}
  </section>
)

/** The way to the version with an AI, which is the whole project. */
export const ToProject = () => <a href={homeHere()} target="_blank" rel="noreferrer" className={MAIN}>{say('Öppna projektet på GitHub')}</a>

/** On the first page of the version without an AI (2026-12-31, the user): what it is for, and where the other one is. */
export function NoAi() {
  return (
    <Box title={say('Det här är versionen utan AI')}>
      <p className="mt-2 max-w-[62ch]">{say('Receptbanken är egentligen gjord för att användas med en AI, som lägger in recept och varor åt dig. I den här versionen gör du det för hand.')}</p>
      <div className="mt-5 grid gap-x-11 gap-y-6 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">{say('Det här kan du göra')}</h3>
          <ul className={LIST}>
            <li>{isSwedish() ? say('Söka bland svenska recept och hämta från en del receptsidor. Det programmet inte kan läsa rättar du själv.') : say('Hämta recept från receptsidor. Det programmet inte kan läsa rättar du själv.')}</li>
            <li>{say('Skriva egna recept.')}</li>
            <li>{say('Hämta varor från {0}.', sourcesNamed())}</li>
            <li>{say('Planera veckan och få en inköpslista.')}</li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">{say('Vill du använda AI?')}</h3>
          <p className="mt-1.5 mb-4">{say('Hämta hela projektet från GitHub och låt din egen AI bygga programmet åt dig. Hur du gör står på sidan.')}{onPhone && ` ${say('Det görs på en dator.')}`}</p>
          <ToProject />
        </div>
      </div>
    </Box>
  )
}

/** On the first page of the version an AI has built, until the key is there: the program is meant to be used with it. */
export function NeedsKey() {
  return (
    <Box title={say('Receptbanken behöver din AI')}>
      <p className="mt-2 max-w-[62ch]">{say('Den här versionen är byggd för att användas med AI. Klistra in nyckeln från din AI-tjänst, så kan programmet börja använda den.')}</p>
      <div className="mt-5 grid gap-x-11 gap-y-6 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">{say('Det här gör AI:n')}</h3>
          <ul className={LIST}>
            <li>{isSwedish() ? say('Du ger den ett recept, och den gör klart det med varor, kalorier och steg. Sök fram receptet bland svenska recept i ReceptAPI, ge en länk, klistra in texten eller fota det.') : say('Du ger den ett recept, och den gör klart det med varor, kalorier och steg. Ge en länk, klistra in texten eller fota det.')}</li>
            <li>{say('Du väljer en bild till receptet bland förslag som programmet letar fram.')}</li>
            <li>{say('Du ber om en ändring: lättare, annat kött eller något du skriver själv.')}</li>
            <li>{say('Den lägger in varor du saknar.')}</li>
          </ul>
          <a href={CONNECT_HREF} className="mt-3 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">{say('Vad är en nyckel?')}</a>
        </div>
        <AiKey />
      </div>
      <p className="mt-4 text-[1rem] text-ink-soft">{say('Du kan göra det senare under Inställningar. Tills dess lägger du in allt för hand.')}</p>
    </Box>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 border-t border-rule py-6">
      <span aria-hidden="true" className="numerals flex size-10 items-center justify-center rounded-full bg-accent font-sans text-[1.05rem] font-bold text-paper">{n}</span>
      <div className="space-y-3 pt-1.5">
        <h2 className="text-[1.15rem] leading-snug font-semibold">{title}</h2>
        {children}
      </div>
    </li>
  )
}

const Fact = ({ title, children }: { title: string; children: string }) => (
  <div>
    <h3 className="font-semibold">{title}</h3>
    <p className="mt-1">{children}</p>
  </div>
)

/** What a key is, for somebody who never had one: from the first page and Inställningar. How the AI is connected stands in the project itself (publik/README.md). */
export function KeyGuide() {
  return (
    <div className="max-w-5xl font-sans text-[1.05rem] leading-relaxed text-ink">
      <h1 className="wonk font-display text-[clamp(2.2rem,5vw,3rem)] leading-[1.02] font-semibold">{say('Nyckeln till din AI')}</h1>
      <p className="mt-3 mb-7 max-w-[62ch] text-ink-soft">{say('Med en nyckel kan Receptbanken fråga AI:n på egen hand, utan att du öppnar AI-verktyget.')}</p>
      <ol className="[&_p]:max-w-[62ch]">
        <Step n={1} title={say('Skapa en nyckel')}>
          <p>{say('Du skapar den på AI-tjänstens webbplats, och din AI kan visa dig var. Fråga din AI-tjänst hur betalningen fungerar när man använder en nyckel, och om något ingår i ditt abonnemang.')}</p>
        </Step>
        <Step n={2} title={say('Klistra in nyckeln i Receptbanken')}>
          <p>{say('Det gör du under Inställningar, en gång på datorn och en gång i telefonen. Klistra aldrig in den i chatten med AI:n.')}</p>
        </Step>
      </ol>
      <section className="border-t border-rule pt-7">
        <h2 className="wonk font-display text-[1.6rem] leading-tight font-semibold">{say('Bra att veta innan du börjar')}</h2>
        <div className="mt-5 grid gap-x-11 gap-y-6 md:grid-cols-2">
          <Fact title={say('Nyckeln är som ett betalkort')}>{say('Den som har nyckeln kan handla på din räkning. Skicka den inte till någon och spara den inte bland projektets filer. Har den kommit i fel händer tar du bort den hos tjänsten och skapar en ny.')}</Fact>
          <Fact title={say('Du betalar för varje fråga')}>{say('Priset beror på modellen och på hur mycket text som skickas fram och tillbaka. När vi provade med Claude Sonnet kostade ett recept ungefär 1 till 2 kronor. Receptbanken visar vad varje recept har kostat.')}</Fact>
          <Fact title={say('Sätt två tak')}>{say('Ett tak sätter du här i Receptbanken och ett hos tjänsten. När taket här är nått ställer programmet inga fler frågor den månaden.')}</Fact>
          <Fact title={say('Stäng av automatisk påfyllning')}>{say('En del tjänster köper mer kredit av sig själva när den tar slut, och hos vissa är det påslaget från början. Titta efter innan du börjar.')}</Fact>
          <Fact title={say('AI:n kan ha fel')}>{say('Den väljer varor och skriver steg. Kalorierna räknar programmet. Läs igenom ett nytt recept innan du lagar det, och var extra noga med tiderna för kött.')}</Fact>
          <Fact title={say('Det här skickas till tjänsten')}>{say('Receptet, bilderna du väljer, ditt önskemål, ditt kalorimål och namnen på dina varor. Din vikt och din veckoplan skickas inte.')}</Fact>
        </div>
      </section>
      <button type="button" onClick={() => window.history.back()} className="mt-8 min-h-11 font-semibold text-accent underline underline-offset-4">{say('Tillbaka')}</button>
    </div>
  )
}
