**English** · [Svenska](README.sv.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md)

# Recipe Bank

**Take a photo of a recipe, and your AI makes it yours.** Half a minute later it is in your own recipe bank, with ingredients, steps and every calorie worked out.

![A handwritten recipe card is photographed, and becomes a finished recipe with a picture, calories and steps](docs/bilder/en/foto-till-recept.webp)

*The real program and a real answer. The waiting is cut out.*

A card in your gran's handwriting, a page in a cookbook, a link or some text: it all works. The AI reads the recipe, and the program does the arithmetic, gram by gram, with figures from food tables and packets.

## Then ask for what you want instead

“Lighter. And we have rice at home, not potatoes.” You see just what would change, and nothing is saved until you say so. Another meat and the slow cooker are one press away.

![The suggestion: 620 kcal becomes 538, with the ingredients that change, the old ones struck out](docs/bilder/en/forslag.webp)

## Dinner for the whole week

Put the recipes on the days. The shopping list adds itself up: four onions for three dishes, and three packs of chicken rather than 1,300 grams.

![The week, with a dish and its calories for every evening](docs/bilder/en/vecka.webp)

## And it all comes along on your phone

Cook one step at a time, in big letters and with timers. Tick off what you have at home, and then the rest in the shop, aisle by aisle. The AI is in the phone too.

![The phone app: the week, a step with a timer, and the shopping list](docs/bilder/en/telefon.webp)

## Your AI builds it for you

There is nothing to sign up for. You fetch this project, and **your own AI builds the program and the phone app**, with itself connected. No AI is chosen beforehand, so you use the service you like. Everything is kept on your own computer and phone: no account, no cloud.

It speaks English, Swedish, German, French, Spanish and Italian, and the groceries, the shop and the measures follow. English is British, in grams and millilitres. In Windows and on the phone it goes by its Swedish name, *Receptbanken*.

## How to get started

You need a computer with Windows. Your AI does most of the work, and you say yes or no along the way.

1. **Get a tool that can build programs.** Claude Code, Codex and Grok Build are three examples. Ask your service whether it is included in your subscription.
2. **Paste this into the tool:**

   > Fetch github.com/Badwolfpup/receptbanken, read AGENTS.md and connect yourself as the AI in Recipe Bank. Explain every step to me, and ask before anything costs money.

   It helps you choose a model and then builds the program and the phone app.
3. **Create a key** on the service's website. With it, Recipe Bank can ask the AI by itself. Ask your AI service how paying works when you use a key, and whether any of it is included in your subscription.
4. **Paste the key into Recipe Bank**, once on the computer and once on the phone. Never into the chat with the AI.

Good to know before you begin:

- **The key is like a bank card.** Do not send it to anyone, and do not save it among the project's files. If it ends up in the wrong hands, remove it at the service and create a new one.
- **You pay for every question.** When we tried it with Claude Sonnet, a recipe cost about 5 to 20 US cents. We have only tried Claude. Your AI tries out what suits at your service.
- **Set two limits**, one in Recipe Bank and one at the service, and **turn off automatic top-up**.
- **An AI can be wrong.** Read the recipe before you cook it.

## Finished version without AI

Do you only want to see what it looks like, or do without AI? Here it is, finished:

- [Download for Windows](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken-win-Setup.exe)
- [Download for Android](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken.apk)

There you do everything by hand:
fetch recipes from recipe sites or write your own, fetch groceries from the food table and the shop, plan the week and get a shopping list.

The program is not signed, so Windows may warn you the first time: choose "More info" and then "Run anyway".

If you change to the AI version later, the program on the computer keeps what you have added. The phone app has to be removed and replaced with the one your AI builds, so sync it with the computer first.

## Where the figures come from

| Source | For what | Key |
|---|---|---|
| [CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) (McCance and Widdowson) | Raw food and everyday groceries | None, it comes with the program |
| Morrisons' online shop | The label on what comes in a packet | None (unofficial, used with care) |
| [Open Food Facts](https://world.openfoodfacts.org) | The label, when the shop does not answer | None |
| [USDA FoodData Central](https://fdc.nal.usda.gov) | Spices and what the others lack | Optional, free |
| [Wikimedia Commons](https://commons.wikimedia.org) and [Pexels](https://www.pexels.com/api/) | Pictures for the recipes | Pexels: optional, free |

In the other languages the figures come from that country's own food table and shop: see the README in that language. The calories are an estimate and not medical advice.

## What leaves your computer

The recipes, your weight and the week are files in `Documents\Receptbanken`. The phone and the computer sync encrypted over your own network. What is sent out is
searches at the sources above and, with AI, the recipe you ask it about and the names of your groceries.

## Licence

[MIT](LICENSE): free to use, change and share, as long as the licence text comes along. The food tables that come with the project have [licences of their own](server/livsmedel/LICENSE.md).
