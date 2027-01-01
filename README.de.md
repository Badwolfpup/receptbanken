[English](README.md) · [Svenska](README.sv.md) · **Deutsch** · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md)

# Rezeptbank

**Fotografiere ein Rezept, und deine KI macht es zu deinem.** Eine halbe Minute später liegt es in deiner eigenen Rezeptbank, mit Zutaten, Schritten und jeder ausgerechneten Kalorie.

![Eine handgeschriebene Rezeptkarte wird fotografiert und wird zum fertigen Rezept mit Bild, Kalorien und Schritten](docs/bilder/de/foto-till-recept.webp)

*Das echte Programm und eine echte Antwort. Das Warten ist herausgeschnitten.*

Eine Karte in Omas Handschrift, eine Seite aus dem Kochbuch, ein Link oder ein Text: Alles geht. Die KI liest das Rezept, und das Programm rechnet, Gramm für Gramm, mit Werten aus Nährwerttabellen und von Packungen.

## Dann sag, was du lieber hättest

„Leichter. Und wir haben Reis da, keine Kartoffeln.“ Du siehst nur, was sich ändern würde, und nichts wird gespeichert, bevor du es sagst. Anderes Fleisch und der Slow Cooker sind einen Klick entfernt.

![Der Vorschlag: die Kalorien vorher und nachher und die Zutaten, die sich ändern, die alten durchgestrichen](docs/bilder/de/forslag.webp)

## Abendessen für die ganze Woche

Verteil die Rezepte auf die Tage. Die Einkaufsliste rechnet sich selbst zusammen: die Zwiebeln für drei Gerichte in einer Zeile, und Packungen statt krummer Grammzahlen.

![Die Woche, mit einem Gericht und seinen Kalorien für jeden Abend](docs/bilder/de/vecka.webp)

## Und alles kommt auf dem Handy mit

Koch einen Schritt nach dem anderen, in großer Schrift und mit Timer. Hak ab, was du zu Hause hast, und dann den Rest im Laden, Gang für Gang. Die KI ist auch auf dem Handy dabei.

![Die Handy-App: die Woche, ein Schritt mit Timer und die Einkaufsliste](docs/bilder/de/telefon.webp)

## Deine KI baut es für dich

Du musst dich nirgends anmelden. Du holst dir dieses Projekt, und **deine eigene KI baut das Programm und die Handy-App** und verbindet sich gleich selbst damit. Keine KI ist vorausgewählt, du nimmst also den Dienst, den du möchtest. Alles bleibt auf deinem eigenen Computer und Handy: kein Konto, keine Cloud.

Das Programm gibt es auf Deutsch, Englisch, Schwedisch, Französisch, Spanisch und Italienisch, und Lebensmittel, Supermarkt und Maße richten sich danach. In Windows und auf dem Handy heißt es mit seinem schwedischen Namen *Receptbanken*.

## So fängst du an

Du brauchst einen Computer mit Windows. Deine KI macht den größten Teil der Arbeit, und du sagst unterwegs ja oder nein.

1. **Besorg dir ein Werkzeug, das Programme bauen kann.** Claude Code, Codex und Grok Build sind drei Beispiele. Frag deinen Dienst, ob es in deinem Abo enthalten ist.
2. **Füge das hier in das Werkzeug ein:**

   > Hol github.com/Badwolfpup/receptbanken, lies AGENTS.md und verbinde dich als KI mit der Rezeptbank. Erkläre mir jeden Schritt und frag, bevor etwas Geld kostet.

   Sie hilft dir, ein Modell auszuwählen, und baut danach das Programm und die Handy-App.
3. **Erstelle einen Schlüssel** auf der Website des Dienstes. Mit ihm kann die Rezeptbank die KI selbst fragen. Frag deinen KI-Dienst, wie die Bezahlung funktioniert, wenn man einen Schlüssel nutzt, und ob etwas davon in deinem Abo enthalten ist.
4. **Füge den Schlüssel in die Rezeptbank ein**, einmal am Computer und einmal auf dem Handy. Nie in den Chat mit der KI.

Gut zu wissen, bevor du anfängst:

- **Der Schlüssel ist wie eine Bankkarte.** Schick ihn niemandem und speichere ihn nicht bei den Dateien des Projekts. Ist er in falsche Hände geraten, lösch ihn beim Dienst und erstelle einen neuen.
- **Du zahlst für jede Frage.** Als wir es mit Claude Sonnet probiert haben, kostete ein Rezept etwa 5 bis 20 US-Cent. Wir haben nur Claude ausprobiert. Deine KI testet, was bei deinem Dienst passt.
- **Setz zwei Limits**, eines in der Rezeptbank und eines beim Dienst, und **schalte automatisches Aufladen aus**.
- **Eine KI kann sich irren.** Lies das Rezept durch, bevor du kochst.

## Fertige Version ohne KI

Möchtest du nur sehen, wie es aussieht, oder ohne KI auskommen? Hier ist es fertig:

- [Für Windows herunterladen](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken-win-Setup.exe)
- [Für Android herunterladen](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken.apk)

Dort machst du alles von Hand:
Rezepte von Rezeptseiten holen oder selbst schreiben, Lebensmittel aus der Nährwerttabelle und dem Supermarkt holen, die Woche planen und eine Einkaufsliste bekommen.

Das Programm ist nicht signiert, deshalb kann Windows beim ersten Mal warnen: Wähle „Weitere Informationen“ und dann „Trotzdem ausführen“.

Wechselst du später zur KI-Version, behält das Programm am Computer alles, was du eingetragen hast. Die Handy-App musst du dagegen löschen und durch die ersetzen, die deine KI baut. Synchronisiere sie deshalb vorher mit dem Computer.

## Woher die Zahlen kommen

| Quelle | Wofür | Schlüssel |
|---|---|---|
| [Bundeslebensmittelschlüssel (BLS) 4.0](https://blsdb.de), Max Rubner-Institut | Unverarbeitete Lebensmittel und Alltägliches | Keiner, kommt mit dem Programm |
| Onlineshop von Knuspr | Das Etikett bei verpackten Waren | Keiner (inoffiziell, mit Rücksicht genutzt) |
| [Open Food Facts](https://world.openfoodfacts.org) | Das Etikett, wenn der Shop nicht antwortet | Keiner |
| [CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) und [USDA FoodData Central](https://fdc.nal.usda.gov) | Gewürze und was in den anderen fehlt | USDA: freiwillig, kostenlos |
| [Wikimedia Commons](https://commons.wikimedia.org) und [Pexels](https://www.pexels.com/api/) | Bilder zu den Rezepten | Pexels: freiwillig, kostenlos |

Die Kalorien sind eine Schätzung und keine medizinische Beratung.

## Was deinen Computer verlässt

Die Rezepte, dein Gewicht und die Woche liegen als Dateien in `Dokumente\Receptbanken`. Handy und Computer synchronisieren sich verschlüsselt in deinem eigenen Netzwerk. Nach außen gehen nur
Suchanfragen an die Quellen oben und, mit KI, das Rezept, zu dem du sie etwas fragst, und die Namen deiner Lebensmittel.

## Lizenz

[MIT](LICENSE): frei zu nutzen, zu ändern und weiterzugeben, solange der Lizenztext dabei ist. Die Nährwerttabellen im Projekt haben [eigene Lizenzen](server/livsmedel/LICENSE.md).
