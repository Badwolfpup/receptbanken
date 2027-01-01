[English](README.md) · [Svenska](README.sv.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · **Italiano**

# Ricettario

**Fotografa una ricetta e la tua IA la fa diventare tua.** Mezzo minuto dopo è nel tuo ricettario, con i prodotti, i passaggi e ogni caloria calcolata.

![Una ricetta scritta a mano viene fotografata e diventa una ricetta completa con immagine, calorie e passaggi](docs/bilder/it/foto-till-recept.webp)

*Il programma vero e una risposta vera. L’attesa è tagliata.*

Un foglio con la scrittura della nonna, una pagina di un libro di cucina, un link o un testo: va bene tutto. L’IA legge la ricetta e il programma fa i conti, grammo per grammo, con i valori delle tabelle degli alimenti e delle confezioni.

## Poi chiedi quello che preferisci

«Più leggera. E abbiamo riso in casa, non patate.» Vedi solo che cosa cambierebbe, e non si salva niente finché non lo dici tu. Un’altra carne o la slow cooker sono a un clic.

![La proposta: le calorie prima e dopo, e i prodotti che cambiano, con i vecchi barrati](docs/bilder/it/forslag.webp)

## La cena per tutta la settimana

Distribuisci le ricette sui giorni. La lista della spesa si somma da sola: le cipolle di tre piatti in una riga sola, e confezioni invece di grammi.

![La settimana, con un piatto e le sue calorie per ogni sera](docs/bilder/it/vecka.webp)

## E tutto ti segue sul telefono

Cucina un passaggio alla volta, con lettere grandi e timer. Spunta quello che hai in casa e poi il resto in negozio, corsia per corsia. L’IA c’è anche sul telefono.

![L’app per il telefono: la settimana, un passaggio con timer e la lista della spesa](docs/bilder/it/telefon.webp)

## La tua IA lo costruisce per te

Non c’è nulla a cui iscriversi. Scarichi questo progetto e **la tua IA costruisce il programma e l’app per il telefono**, collegandosi da sola. Nessuna IA è scelta in partenza, quindi usi il servizio che preferisci. Tutto resta sul tuo computer e sul tuo telefono: nessun account, nessun cloud.

Il programma è in italiano, inglese, svedese, tedesco, francese e spagnolo, e i prodotti, il negozio e le misure si adeguano. In Windows e sul telefono porta il suo nome svedese, *Receptbanken*.

## Come iniziare

Ti serve un computer con Windows. La tua IA fa la maggior parte del lavoro, e tu dici sì o no lungo il percorso.

1. **Procurati uno strumento in grado di costruire programmi.** Claude Code, Codex e Grok Build sono tre esempi. Chiedi al tuo servizio se è compreso nel tuo abbonamento.
2. **Incolla questo nello strumento:**

   > Scarica github.com/Badwolfpup/receptbanken, leggi AGENTS.md e collegati come IA in Ricettario. Spiegami ogni passaggio e chiedimi prima che qualcosa costi denaro.

   Ti aiuta a scegliere un modello e poi costruisce il programma e l’app per il telefono.
3. **Crea una chiave** sul sito del servizio. Con quella Ricettario può interrogare l’IA da solo. Chiedi al tuo servizio di IA come si paga quando si usa una chiave e se qualcosa è compreso nel tuo abbonamento.
4. **Incolla la chiave in Ricettario**, una volta sul computer e una sul telefono. Mai nella chat con l’IA.

Buono a sapersi prima di iniziare:

- **La chiave è come una carta di pagamento.** Non mandarla a nessuno e non salvarla tra i file del progetto. Se è finita nelle mani sbagliate, eliminala dal servizio e creane una nuova.
- **Paghi ogni domanda.** Nelle nostre prove con Claude Sonnet una ricetta costava circa 5-20 centesimi di dollaro. Abbiamo provato solo Claude. La tua IA prova che cosa va bene con il tuo servizio.
- **Metti due limiti**, uno in Ricettario e uno presso il servizio, e **disattiva la ricarica automatica**.
- **Un’IA può sbagliare.** Leggi la ricetta prima di cucinarla.

## Versione pronta senza IA

Vuoi solo vedere com’è, o farne a meno dell’IA? Eccolo, già pronto:

- [Scarica per Windows](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken-win-Setup.exe)
- [Scarica per Android](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken.apk)

Lì fai tutto a mano:
prendere ricette dai siti di cucina o scrivere le tue, cercare prodotti nella tabella degli alimenti e nel negozio, pianificare la settimana e avere una lista della spesa.

Il programma non è firmato, quindi la prima volta Windows può avvisarti: scegli «Ulteriori informazioni» e poi «Esegui comunque».

Se più avanti passi alla versione con IA, il programma sul computer conserva quello che hai inserito. L’app del telefono invece va eliminata e sostituita con quella costruita dalla tua IA: prima sincronizzala con il computer.

## Da dove vengono i valori

| Fonte | Per che cosa | Chiave |
|---|---|---|
| [CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) e [USDA FoodData Central](https://fdc.nal.usda.gov) | I prodotti di tutti i giorni | USDA: facoltativa, gratuita |
| [BDA](https://bda.ieo.it), Banca Dati di Composizione degli Alimenti, IEO | Gli alimenti che cerchi | Nessuna |
| Negozio online di Tigros | I nomi dei prodotti confezionati | Nessuna (non ufficiale, usato con riguardo) |
| [Open Food Facts](https://world.openfoodfacts.org) | L’etichetta di quei prodotti | Nessuna |
| [Wikimedia Commons](https://commons.wikimedia.org) e [Pexels](https://www.pexels.com/api/) | Le immagini delle ricette | Pexels: facoltativa, gratuita |

I valori della BDA li chiede il tuo programma direttamente al loro sito e non fanno parte del progetto. Le calorie sono una stima e non un consiglio medico.

## Che cosa esce dal tuo computer

Le ricette, il tuo peso e la settimana sono file in `Documenti\Receptbanken`. Il telefono e il computer si sincronizzano in modo cifrato nella tua rete. All’esterno vanno
le ricerche presso le fonti qui sopra e, con l’IA, la ricetta su cui la interroghi e i nomi dei tuoi prodotti.

## Licenza

[MIT](LICENSE): libero da usare, modificare e condividere, purché il testo della licenza lo accompagni. Le tabelle degli alimenti incluse nel progetto hanno [licenze proprie](server/livsmedel/LICENSE.md).
