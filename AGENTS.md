# Recipe Bank (Receptbanken): instructions for the AI that opened this project

A recipe bank for one household, in six languages (Swedish, English, German, French, Spanish, Italian), with calories counted gram by gram: a Windows program (Electron) and an Android app that share
the same page (`src/`) and the same API (`server/api.ts`). No account, no cloud of ours. The bank is JSON files and pictures on the user's own computer.

**It is made to work with an AI, and none is built in.** The program and the phone app have buttons that ask an AI (add a recipe from a photo, a text or an
address, change a recipe, find an ingredient that is missing), but which AI is asked is empty here. The person who sent you here most likely
wants you to connect *your* service. That is what the next part is about.

There are two versions of the same code. The one under Releases is finished, has no AI and is used by hand: it says so on its first page and has no AI buttons, no
key and no breakfast page. The one you build from here (`npm run desktop:egen`, with `MODEL` set) takes for granted that the AI is used. `src/aiOn.ts` is what tells them apart.

**Speak the language the user writes in.** The program is made in Swedish: the code's texts, units and file names are Swedish, and what the scripts print is too, so tell the user what it says in
their own words. Names of buttons and pages are given here in English as the program says them; what they are called in another language is in `src/sprak/<language>.ts`, by the Swedish text. **Take for granted that they are no programmer**: say what you are about to do and why in
a sentence or two, decide technical matters yourself, and ask only about what is theirs: money, taste, what the program should be for them.

If `MINA-VAL.md` exists, read it: it is what this user has decided. Write such things there (how they eat, their shop, the model they chose, rules they
give you), never here, so that a newer version of the project can be fetched without a conflict.

## Rules that hold all the time

- **Ask before anything costs money**, and say about how much. One yes covers what you described, not the next thing.
- **The API key never passes through the chat.** Not typed, not pasted, not printed, not in a command, a file in the project, a log or a commit. The user
  pastes it in the program's own field, or on the page described below. If they paste it to you anyway: do not use it, tell them to remove it at the
  service and make a new one.
- The user installs programs and approves what Windows and Android ask. Never change their firewall or security settings.
- Nothing of theirs is sent anywhere or put online unless they ask for that very thing.
- Never say that something works before you have run it.

## Connecting an AI

### 1. Tell the user what will happen

In your own words: you choose a model together, they make a key at the service, you try a few models on five recipes, then you build the program and, if they
want it, the phone app. Say also:

- A key is like a payment card: whoever has it can spend their money.
- Calls through a key are usually **paid for apart from the subscription** they have with you. Find out what holds for your service, from its own pages and not
  from memory, and whether any credit comes with their plan.
- Every question costs, by how much text goes in and out. What our trials gave is below.
- **Set a spending limit at the service, and turn automatic top-up off.** Some services have it on from the start. The program has a ceiling of its own besides.

### 2. What is needed on the computer

Windows 10 or 11, [Node.js](https://nodejs.org) 22 or later, and for the installer the [.NET SDK](https://dotnet.microsoft.com/download) 8 or later (`dotnet tool restore` fetches
Velopack's `vpk`, named in `.config/`). Only for the phone app: JDK 21 and the Android SDK with platform 36 and build-tools 36.0.0; their places are said
with `JAVA_HOME`, `ANDROID_HOME` and `AAPT2` (the path of `aapt2.exe`). Check what is there and ask before installing the rest. Then `npm install` and `npx tsc -b --noEmit`, which must
be clean before you change anything.

Put the project where it can stay: the program looks for its updates in this folder.

### 3. Choose candidates

Look up which models your service has now, their exact ids and prices, on its own pages. The work is: read a recipe (text or a photo), choose
among 50 to 1,000 listed ingredients, answer in a fixed JSON format in the user's language, written as in a good cookbook. Our instructions to the model are in Swedish whatever the language is, and say
which one to answer in; the models we tried had no trouble with that. It needs a model that sees pictures and can be held to a JSON schema. Take two
or three: the cheap one, the middle one, and a careful one for comparison.

Fill in `src/aiModels.ts`: `AI_MODELS` (with prices, and what the cache costs), `KEY_PAGE` (where keys are made), and `MODEL` and `EFFORT` when chosen.
`MODEL` empty means that no AI is connected, and what is built is then the version without one.

### 4. Make the client speak your service's language

All that is sent goes through `server/ai/client.ts`, which speaks Anthropic's Messages API. For Anthropic, nothing is to be done. For another service, rewrite the inside of
`ask`, `once`, `explain` and `tryKey`, and keep what the rest of the program relies on:

- `ask(purse, question)` returns `{ json, content, usage, dollars, seconds }`. `content` is the service's own answer: it comes back in `messages` as the
  assistant's turn when faults are to be mended, so whatever the service needs to go on from there must be in it.
- A user's message is a text or a list of blocks, `{ type: 'text', text }` and `{ type: 'image', source: { type: 'base64', media_type, data } }`. Turn them into your format here.
- `question.schema` is a JSON Schema and must be **enforced** by the service, not only asked for.
- `question.fixed` is the same every time and long (the rules and all ingredients). Send it first, and use the service's cache if it has one: it is half the cost.
- `effort` is low, medium or high; leave it out where there is no such thing.
- `usage` is Anthropic's: `input_tokens` is **without** what was written to or read from the cache. Convert, or the cost shown is wrong. `costOf` does the sum.
- `purse.before` is called before every call and `purse.spent` after, also when a paid answer could not be used. That is the user's ceiling: never go round it.
- Ask again by itself only on "too many requests" and server errors, never when no answer came: it may have been paid for.
- `AiError` holds words for the user, through `say()` (see "Texts and languages"). Tell apart: wrong key, no credit left, too much to do, refused, cut off.
- `tryKey` must ask something that is free, such as the list of models.
- Plain `fetch` and no library: the same code runs in the phone.

It is asked from `server/ai/recipe.ts` (a recipe), `clips.ts` (the small steps with drawn clips, which the cooking mode shows when the program is in Swedish), `change.ts` (a changed one), `goods.ts` (which hit is the right one). Their
instructions were tuned on Claude. Change them if your model misunderstands something, one thing at a time, and run the trial again.

### 5. The key

```bash
npx tsx scripts/ai/sida.ts
```

opens nothing by itself: ask the user to go to http://127.0.0.1:8275 and paste the key there. Only this computer reaches the page. Windows encrypts the key for their
account, outside the project (`~/.receptbanken-ai/`). Stop the page when it says that the key works. It is for the trials; the program and the phone ask for the key once each.

### 6. Try the models

```bash
npx tsx scripts/ai/modellprov.ts <model,model> <effort,effort> --sprak <sv|en|de|fr|es|it> --tak 2
```

**Try it in the user's own language.** Five recipes, written as they are in that country, are made the way the program makes them, and compared with answers in `scripts/ai/modellprov/`: an ordinary one, one in the oven with steps for the air fryer
beside, one too heavy that must be made lighter with the lighter cream left to the user, one with something the bank lacks, and a cake. No shop is asked. `--tak` is the most it may cost in dollars, over all runs. **Say what you
expect it to cost and wait for a yes.** After that, do it all without asking: run it, mend what is wrong in the client, run again.

Weigh, in this order:

1. **Is the recipe right?** The program checks amounts, calories and what must be there. **Then read every recipe yourself** in the `.md` files the trial names. Look for what no check
   finds: a step nobody would say, a word wrong in the language, water poured in twice, something cooked that is not in the list, a swap that is not told of.
2. **Right the first time?** Faults are sent back at most twice, and each time costs and takes as long again.
3. **What it costs** a month for somebody who adds a few recipes a week. A dear model may be ten cents more a recipe; say it in the user's own currency.
4. **The wait.** Half a minute is fine. Three minutes is not.

**Our own experience, and no more than that** (December 2026, tried with Claude only): Claude Sonnet 5.6 at `medium` gave most for the money, about 10 to 20 US cents for a recipe asked alone, and 3 to 6 for one in a row, when the
service's cache is warm. It got the five right in all six languages. The rest we tried in Swedish only. Haiku 5.5 cost a tenth and got these five
right, but on harder recipes it made mistakes one must read to find. Opus 5.6 at `low` was the most careful, about 30 cents, and the task was too easy to get much out of it. More effort than `medium` took twice as long and was no better.
Your service's models are others: begin there, and trust your own trial.

Tell the user what you found in a few lines, with one proposal, and let them choose. Write `MODEL` and `EFFORT` in `src/aiModels.ts`.

### 7. Build the program

```bash
npm run desktop:egen
```

It comes out in `egenversion/`. The user runs the file there that ends in `-Setup.exe` themselves (Windows may warn: it is not signed; "More info", "Run anyway"). It takes the place of
the ordinary Receptbanken if that is installed, and **the bank in Documents\Receptbanken is kept**. After that, every new `npm run desktop:egen` is found by the program itself, which shows "Restart".

The language is chosen on the first page. Then the user pastes the key under Settings, AI, and sets the ceiling. Suggest a low one to begin with. Ask them to add a first recipe with "Add with AI", and look at it together. In a new
bank the first recipes take longer, since every ingredient is looked up: more than a minute is normal.

### 8. The phone app, if they want it

The app can do everything on its own, but it is built on the computer.

1. `npm run mobile:nyckel`, once ever. It makes the key the app is signed with in `~/.receptbanken-nyckel/`. **Ask the user to copy that folder somewhere safe**: without it the app can never be
   updated, only removed and installed anew, and what only the phone has is lost.
2. Set `RECEPTBANKEN_ROT` to the full path of Documents\Receptbanken (ask Windows where Documents is; it may lie in OneDrive), and run `npm run mobile:apk`. The app is then left in the bank, where the program offers it to the phone.
3. The first time the app is moved to the phone by hand (cable, or a link only they have). Android asks whether to allow it. An app signed with another key must be removed first: connect and sync it before that.
4. In the program: Settings, Phone, "Connect a phone", and scan the code in the app. Windows may ask about the network: private networks only, and it is the user who answers.
5. The key is pasted in the phone too, under More, Settings.

`RECEPTBANKEN_ROT` must **not** be set when you build the program.

### 9. Keep it so that it can be updated

Commit what you changed on a branch of its own (`git switch -c egen`). To fetch a newer version: `git fetch`, then merge `origin/main` into it. Conflicts come in `src/aiModels.ts` and `server/ai/client.ts`, where theirs win. Then the check, the
trial if the instructions in `server/ai/` changed, and build again.

## Afterwards: what else you can help with

The program does recipes, groceries, the week and the shopping list by itself. You are for what it cannot do. Work on the bank by setting `RECEPTBANKEN_ROT` to Documents\Receptbanken for the
commands below. Ask the user to close the program while you change files, and copy `data/` first. `npm run validate` after every change.

- **Goals**: Settings and the weight page do it. Do not give advice on health or weight.
- **Breakfast** (`Frukost`) is empty in a new bank, and only you can set it up: `data/frukost.json`, in the format of `BreakfastConfigSchema` in `src/schema.ts` (gröt, smörgås, overnight oats, chiapudding, fil & yoghurt, ägg,
  smoothie). Every line is a saved ingredient's id with an amount for one sandwich, jar or bowl. Ask what they eat, save those ingredients first, then write the file.
- **Groceries**: `data/ingredients/<id>.json`, each in one category (`shelf`, from `data/katalog/`, which a new bank gets by itself: `server/categories.ts`). **Sorts, not brands**, unless the user wants a brand. A name must say what the thing is by itself.
- **The order of the aisles** in their shop: `data/gangar.json` (`AislesSchema`), so that the shopping list follows the way they walk. A new bank has an ordinary shop's.
- **Changes in the program**: see "The code".

```bash
npm run validate                                      # check the whole bank
npx tsx scripts/slv.ts search "<ord>" | show <nummer>          # Livsmedelsverket: raw food first, no key
npx tsx scripts/willys.ts search "<ord>" | show <kod>          # labels on what comes in a packet
npx tsx scripts/citygross.ts search "<ord>" | show <kod>       # the same, for what Willys lacks
npx tsx scripts/usda.ts search "<query>" | show <fdcId>        # spices; needs USDA_API_KEY in .env beside data/ (free)
npx tsx scripts/add-recipe.ts drafts/<id>.json [--dry-run]
npx tsx scripts/receptapi.ts sok "<fråga>" | visa <slug> | importera <slug>
```

These are the Swedish sources. In another language the everyday goods of that country (`src/sprak/varor/<language>.json`) can be named in a draft as they are, by `pantryId`: the name in small letters with hyphens, `Chicken breast` → `chicken-breast`.
What is not among them the user fetches in the program ("Search Morrisons" and so on), or you write as a file with the figures of a source you name.

| Language | Food table | Shop |
|---|---|---|
| Swedish | Livsmedelsverket | Willys, Citygross |
| English (British) | CoFID | Morrisons |
| German | BLS | Knuspr |
| French | Ciqual | Auchan |
| Spanish | BEDCA | Consum, with the label from Open Food Facts |
| Italian | BDA | Tigros, with the label from Open Food Facts |

**The shops' addresses are not official.** Every request goes through its client in `scripts/lib/`, which waits between them and stops at the first no. Never two at once, never
a whole shop, and never round a shop that says no. BEDCA and BDA may be used but not given on: what is fetched from them stays in the user's bank. ReceptAPI allows 50 requests a day and wants to be named.

### Recipes you write yourself

`drafts/<id>.json` (the format is `DraftSchema` in `scripts/add-recipe.ts`), then `add-recipe.ts --dry-run`, read the grams, and run it for real. The rules the program's own AI follows are in
`server/ai/recipe.ts` and hold for you too. The ones that matter most:

- **Never do the arithmetic yourself.** The script multiplies and sums. Units without a weight fail on purpose: give the ingredient `pieceGrams` or `density`, with a note of where the number is from.
- **Steps never state a count or an amount that depends on the portions**: the program scales the list, not the text. "Forma 2 biffar per portion", "hälften av smöret".
- What is saved is the same in every language: units (`st`, `msk`, `tsk`, `klyfta`, and `ml` outside Swedish), tags (`middag`, `lunch`, `bakning`) and the parts `Marinad`, `Sås`, `Tillbehör` and `Till servering`. The program puts them into words. Everything else is in the user's language.
- What it is eaten with stands last under `Till servering`, and is not written into the steps: the program puts in how it is cooked, and changes that when the user swaps rice for pasta. `{bas}`, `{på bas}`, `{med bas}` in a step become its name.
- `{kött}`, `{ugnstid}`, `{airtid}` and the like (`src/meat.ts`) let the user swap the cut and have the times follow.
- Oven: both ways, with and without the fan, as that country writes it: "220°C (200°C fan, gas 7)", "200 °C Umluft (220 °C Ober-/Unterhitze)". A dish that also works in an air fryer has `airfryerSteps`, a whole list of its own.
- Baking and desserts have `makes` and keep the original's amounts.
- Nothing is swapped in silence, and what there is no ingredient for is still in the list.

## The code

- `src/schema.ts` (Zod) is the format of everything saved, shared by the page, the server, the phone and the scripts. `src/units.ts` turns measures into grams and refuses to guess. `src/stepPlan.ts` puts the steps together:
  never show a recipe's `steps` directly.
- `server/api.ts` is the API. On the computer it answers over a named pipe (`desktop/`), in the phone it runs inside the app (`mobile/bank/`, with small stand-ins for node's modules in `mobile/bank/node/`). Write a route once.
- `server/ai/`: `client.ts` the way out, `recipe.ts`, `change.ts`, `goods.ts`, `clips.ts` the questions, `jobs.ts` the queue, `host.ts` the key and the ceiling. The AI judges; the program does the arithmetic and checks (`server/stepCheck.ts`).
- The key is kept by Windows (`desktop/ai.ts`) and by Android (`SecretPlugin.java`). It is in no backup, sync or log. Keep it so.
- The phone and the computer sync over the home network, encrypted (`src/sealed.ts`, `src/bankSync.ts`). A new file of the user's in `data/` must be added in `src/bankFiles.ts`, or it is in no backup and never reaches the phone.
- Colours are tokens in `src/index.css` with a meaning each: green is what you press, rosa is a warning.
- The drawn clips for the steps are shown when the program is in Swedish (`src/clipsOn.ts`), since that is the language the steps are read in.
- Check with `npx tsc -b --noEmit`: without `-b` it checks nothing and says that all is well.

### Texts and languages

- Every text goes through `say('Svensk text {0}', x)` with the text written out on the spot, and what is shown from something saved through `word()`. The Swedish text is the key; what it is in the others is in `src/sprak/<language>.ts`.
  A new text needs a line in each: `npx tsx scripts/sprak.ts allt` says what is missing, and nothing is packed while anything is. Keep the language the user has good, and do the others as well as you can.
- A country's goods are in `src/sprak/varor/`, its food table in `server/livsmedel/` (`server/foodTable.ts`, and `server/liveTables.ts` for the two that are asked for), its shop in `src/shops.ts` and `server/shops.ts`.
- Its kitchen is `src/sprak/kok/<language>.ts`: the cuts of meat with their times, what a dish is eaten with, how a step is said. How its ingredient lines are read is `server/lineWords/<language>.ts`;
  `npx tsx scripts/rader-prov.ts <language>` shows it on recipes in `scripts/rader/`.
- What the AI is told in each language is `server/ai/tongue.ts` and `tongues.ts`. The rules are written once, in Swedish, in `server/ai/recipe.ts`, and these exchange what is another in the language, word for word: **change a rule in both places**, or it stops with an error.
- Swedish, English, German, French, Spanish and Italian were all written by an AI and tried by making recipes. Only the Swedish texts have been gone through by somebody who grew up with the language. If the user finds something that sounds wrong, they are right.
