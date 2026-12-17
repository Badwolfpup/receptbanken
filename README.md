# Receptbanken

En egen receptbank där varje kalorisiffra är uträknad gram för gram, med en veckoplanering och en
inköpslista som delas med telefonen. Allt ligger lokalt på din dator: inget konto, inget moln.

**[Prova demon](https://badwolfpup.github.io/receptbanken/)** med påhittade recept och varor, utan
att installera något.

## Den bygger på samarbete med en AI-assistent

Receptbanken är gjord för att användas tillsammans med en AI-kodassistent i din egen dator, till
exempel [Claude Code](https://claude.com/claude-code) eller Codex. Uppdelningen är:

- **Assistenten** skriver och importerar recept, slår upp näringsvärden (Livsmedelsverket,
  butikens förpackningar), sparar ingredienserna, bygger hyllorna med varor och anpassar portioner
  så att en måltid ryms i din kaloribudget.
- **Appen** visar recepten, räknar om när du ändrar mängder eller byter produkt, planerar veckan,
  gör inköpslistan och följer vikten.

Utan en assistent går det att bläddra, planera och handla, men nya recept och ingredienser kommer
inte in. Instruktionerna till assistenten står i `CLAUDE.md` — du behöver inte läsa dem själv.

## Kom igång

Du behöver [Node.js](https://nodejs.org) 20 eller senare och git.

```bash
git clone https://github.com/Badwolfpup/receptbanken.git
cd receptbanken
```

Öppna mappen i din AI-assistent och skriv till exempel **"Sätt upp receptbanken åt mig"**. Den ser
att banken är tom och leder dig genom resten: installation, ett eventuellt kalorimål, hur du äter,
vilken butik du handlar i och ett första recept.

Har du fått ett datapaket (`Receptbanken-data.zip`) av någon? Packa upp det i mappen `receptbanken`
innan du börjar, så finns den personens recept, varor och bilder där från start. Utan paket börjar du
med en tom bank. Assistenten frågar vilket du vill.

Vill du bara starta appen själv:

```bash
npm install
npm run dev
```

och öppna http://127.0.0.1:8273. På Windows startar `start.cmd` appen, och `autostart-install.ps1`
gör att den startar när du loggar in.

## Var siffrorna kommer ifrån

| Källa | Till vad | Nyckel |
|---|---|---|
| [Livsmedelsverkets livsmedelsdatabas](https://www.livsmedelsverket.se/livsmedelsdatabasen) | Råvaror: kött, grönsaker, mejeri, mjöl | Ingen |
| Willys webbutik | Etiketten på förpackade varor: såser, bröd, ost, korv | Ingen (inofficiellt gränssnitt, används varsamt) |
| [USDA FoodData Central](https://fdc.nal.usda.gov) | Kryddor och det den svenska tabellen saknar | Valfri, gratis |
| [Pexels](https://www.pexels.com/api/) | Bilder till recepten | Valfri, gratis |
| [ReceptAPI](https://receptapi.se) | "Hitta recept": svenska recept att importera | Ingen (50 sökningar per dag) |

Nycklarna läggs i en fil `.env` (kopiera `.env.example`). Utan USDA-nyckel saknas siffror för de
varor bara USDA har, och assistenten frågar dig om dem. Utan Pexels-nyckel får recepten ingen bild;
du kan lägga in egna på receptsidan.

Näringsvärdena från Livsmedelsverket är öppna data med Livsmedelsverket som källa.

## Telefonappen (Android, valfri)

En följeslagare för affären: veckan, vad du har hemma och inköpslistan gång för gång. Den hämtar
allt från datorn över hemnätverket, så webbappen måste vara igång.

- **Färdig app:** hämta `Receptbanken.apk` under [Releases](https://github.com/Badwolfpup/receptbanken/releases)
  och installera den (Android frågar om appar från okända källor).
- **Bygg själv:** `npm run mobile:apk` (kräver JDK 21 och Android SDK). En app du byggt själv
  signeras med en egen nyckel och kan inte installeras ovanpå den färdiga — avinstallera den först.
- Första gången frågar appen efter datorns adress i hemnätverket, till exempel `192.168.0.10:8274`.
  Datorn behöver tillåta port 8274 på det privata nätverket i brandväggen.

## Demon

`npm run demo:build` bygger demon i `dist-demo/`: den riktiga appen med påhittad data
(`scripts/demo-data.ts`), där anropen besvaras i webbläsaren. Den publiceras på GitHub Pages vid
varje push.

## Integritet

Allt du lägger in — recept, vikt, veckoplan — ligger som filer i `data/` på din dator. Webbappen
lyssnar bara på den egna datorn; telefonen når den bara i ditt eget nätverk.

## Licens

[MIT](LICENSE): fritt att använda, ändra och dela, så länge licenstexten följer med.
