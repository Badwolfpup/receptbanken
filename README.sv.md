[English](README.md) · **Svenska** · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md)

# Receptbanken

**Fota ett recept, så gör din AI det till ditt.** En halv minut senare ligger det i din egen receptbank, med varor, steg och varenda kalori uträknad.

![Ett handskrivet receptkort fotas och blir ett färdigt recept med bild, kalorier och steg](docs/bilder/sv/foto-till-recept.webp)

*Det riktiga programmet och ett riktigt svar. Väntan är bortklippt.*

Ett kort med mormors handstil, en sida i en kokbok, en länk eller en text: allt fungerar. AI:n läser receptet, och programmet räknar, gram för gram, med siffror från Livsmedelsverket och förpackningarna.

## Be sedan om det du hellre vill ha

”Lättare. Och vi har ris hemma, inte potatis.” Du ser bara det som skulle ändras, och inget sparas förrän du säger till. Annat kött och slow cooker är en knapptryckning bort.

![Förslaget: kalorierna före och efter, och varorna som ändras med de gamla överstrukna](docs/bilder/sv/forslag.webp)

## Middag hela veckan

Lägg recepten på dagarna. Inköpslistan räknar ihop sig själv: löken till tre rätter står på en rad, med vilka rätter den är till.

![Veckan, med en rätt och dess kalorier för varje kväll](docs/bilder/sv/vecka.webp)

## Och allt följer med i telefonen

Laga ett steg i taget, med stor text och timer. Bocka av det du har hemma och sedan resten i butiken, gång för gång. AI:n finns i telefonen också.

![Telefonappen: veckan, ett steg med timer och inköpslistan](docs/bilder/sv/telefon.webp)

## Se hur man gör

När du lagar visar små tecknade klipp vad du ska göra: hacka löken, bryna köttet, lägga ner pastan. AI:n väljer dem när den gör receptet, och du kan byta dem själv.

![Ett steg i taget, med ett tecknat klipp som visar hur man gör](docs/bilder/sv/laga.webp)

## Din AI bygger det åt dig

Det finns inget att skaffa konto på. Du hämtar det här projektet, och **din egen AI bygger programmet och telefonappen**, med sig själv inkopplad. Ingen AI är vald i förväg, så du använder den tjänst du själv vill. Allt ligger i din egen dator och telefon: inget konto, inget moln.

Programmet finns på svenska, engelska, tyska, franska, spanska och italienska, och varorna, butikerna och måtten följer med.

## Så kommer du igång

Du behöver en dator med Windows. Din AI gör det mesta av jobbet, och du säger ja eller nej på vägen.

1. **Skaffa ett verktyg som kan bygga program.** Claude Code, Codex och Grok Build är tre exempel. Fråga din tjänst om det ingår i ditt abonnemang.
2. **Klistra in det här i verktyget:**

   > Hämta github.com/Badwolfpup/receptbanken, läs AGENTS.md och koppla in dig som AI i Receptbanken. Förklara varje steg för mig, och fråga innan något kostar pengar.

   Den hjälper dig att välja en modell och bygger sedan programmet och telefonappen.
3. **Skapa en nyckel** på tjänstens webbplats. Med den kan Receptbanken fråga AI:n på egen hand. Fråga din AI-tjänst hur betalningen fungerar när man använder en nyckel, och om något ingår i ditt abonnemang.
4. **Klistra in nyckeln i Receptbanken**, en gång på datorn och en gång i telefonen. Aldrig i chatten med AI:n.

Bra att veta innan du börjar:

- **Nyckeln är som ett betalkort.** Skicka den inte till någon och spara den inte bland projektets filer. Har den kommit i fel händer tar du bort den hos tjänsten och skapar en ny.
- **Du betalar för varje fråga.** När vi provade med Claude Sonnet kostade ett recept ungefär 1 till 2 kronor. Vi har bara provat med Claude. Din AI provar vad som passar hos din tjänst.
- **Sätt två tak**, ett i Receptbanken och ett hos tjänsten, och **stäng av automatisk påfyllning**.
- **En AI kan ha fel.** Läs receptet innan du lagar det.

## Färdig version utan AI

Vill du bara se hur det ser ut, eller klara dig utan AI? Här är det färdigt:

- [Ladda ner för Windows](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken-win-Setup.exe)
- [Ladda ner för Android](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken.apk)

Där gör du allt för hand:
söker recept, hämtar varor från Livsmedelsverket, Willys och Citygross, planerar veckan och får en inköpslista.

Programmet är inte signerat, så Windows kan varna första gången: välj "Mer information" och sedan "Kör ändå".

Byter du till AI-versionen senare behåller datorprogrammet det du har lagt in. Telefonappen måste däremot tas bort och ersättas med den din AI bygger, så synka den med datorn först.

## Var siffrorna kommer ifrån

| Källa | Till vad | Nyckel |
|---|---|---|
| [Livsmedelsverkets livsmedelsdatabas](https://www.livsmedelsverket.se/livsmedelsdatabasen) | Råvaror | Ingen |
| Willys och Citygross webbutiker | Etiketten på förpackade varor | Ingen (inofficiellt, används varsamt) |
| [USDA FoodData Central](https://fdc.nal.usda.gov) | Kryddor och det som saknas i Sverige | Valfri, gratis |
| [ReceptAPI](https://receptapi.se) | Svenska recept att söka bland | Ingen (50 frågor om dagen) |
| [Wikimedia Commons](https://commons.wikimedia.org) och [Pexels](https://www.pexels.com/api/) | Bilder till recepten | Pexels: valfri, gratis |

Näringsvärdena från Livsmedelsverket är öppna data med Livsmedelsverket som källa. På de andra språken kommer siffrorna från det landets egen livsmedelstabell
och butik: se README på det språket. Kaloriberäkningen är en uppskattning och ingen medicinsk rådgivning.

## Vad som lämnar din dator

Recepten, vikten och veckan ligger som filer i `Dokument\Receptbanken`. Telefonen och datorn synkar krypterat i ditt eget nätverk. Det som skickas ut är
sökningar hos källorna ovan och, med AI, det recept du ber den om och namnen på dina varor.

## Licens

[MIT](LICENSE): fritt att använda, ändra och dela, så länge licenstexten följer med. De livsmedelstabeller som följer med projektet har [egna licenser](server/livsmedel/LICENSE.md).
