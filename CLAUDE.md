# Receptbanken

A local Swedish recipe bank with calories counted gram by gram. **The AI assistant (you) does the
looking-up and the writing; the app browses, plans and shops.** No cloud, no database, no deploy:
one Vite process serves the page and a small write API (`server/api.ts`) on 127.0.0.1:8273, and
everything is JSON files under `data/`.

Talk to the user in Swedish unless they write in another language. Everything user-facing —
titles, ingredient names, steps, tags, notes — is Swedish, with a decimal comma.

## First time: set the bank up with the user

**If `data/recipes/` is empty, this is a new bank.** Before anything else, offer to set it up, and
lead the conversation yourself — the user should not need to read this file or the README. Ask one
thing at a time, explain in a sentence why you ask, and write the answers down as you go:

1. **Install and start.** Check `node --version` (20 or later), run `npm install`, then
   `npm run dev`, and tell the user to open http://127.0.0.1:8273. On Windows, offer
   `autostart-install.ps1` (starts the server at logon) and `desktop-shortcut.ps1`.
2. **Calorie target (optional).** Ask whether they want a daily calorie target. If yes, ask sex,
   height, birth year and how active they are, and write `data/profile.json` (Mifflin–St Jeor:
   `activityFactor` 1.2 sedentary … 1.7 very active; `deficitKcal` 500 ≈ 0,5 kg a week, 0 to keep
   weight). Then ask for today's weight and add it in the app's Vikt tab or `data/weight.json`.
   The meal bands below follow from the target; agree them with the user and write them into
   "The user's choices" at the end of this file.
3. **How they eat.** How many meals a day, which ones to design for, portions per cooking, the
   kitchen (oven, air fryer, slow cooker…), dislikes and allergies, lactose-free or not, brands they
   always buy, anything they never want (e.g. imitation products, organic). Write each answer under
   "The user's choices".
4. **Their shop.** The product data comes from Willys (see Sources). Ask which Willys they use;
   its id is in the address of the store's page on willys.se. Shelves are built later, on demand.
5. **A first recipe.** Ask for a dish they cook often and add it (see Adding a recipe), so they see
   the whole loop: ingredients looked up once and saved, calories per portion, the recipe page.
6. **Optional keys.** `.env` (copy `.env.example`): `USDA_API_KEY` for spices and the few foods the
   Swedish table lacks (free at fdc.nal.usda.gov; without it those rows are left for the user to
   decide), `PEXELS_API_KEY` for recipe photos (without it recipes have no photo; the user can add
   their own on the recipe page).
7. **The phone app (optional).** See "Phone app" below; only if they want the shopping list in
   the shop.

Then commit (the bank is a git repo; commit when something is done, short Swedish messages).

## Calorie bands — design recipes to fit them

Main meals are designed to a band per portion, agreed with the user at setup (a common start:
lunch and middag 600–750 kcal, frukost and mellanmål 150–250 kcal). The front page shows the daily
target from the latest weigh-in; lean towards the low end of a band as it falls.

**Treat the band as a design constraint, not a report.** Choose portion sizes and ingredients so a
recipe lands inside it, and say so when it does not. When a recipe overshoots, adjust the lever,
not the label: fat and starch carry the calories (1 msk oil ≈ 110 kcal; cream → yoghurt; less rice,
more vegetables). Note the trade-off in the recipe's `notes`.

Calories are the number that matters. Protein, carbs and fat are stored — free from the same
lookup, and the sanity check on a calorie figure (4/4/9) — but not displayed or designed around
unless the user asks.

## Sources: Livsmedelsverket, Willys, USDA

- **Livsmedelsverket** (`scripts/slv.ts`, `scripts/lib/slv.ts`) — the Swedish Food Agency's open
  table, ~2 600 foods, no key, no quota. **First choice for raw food** (meat, vegetables, dairy,
  flour). Prefer *Analyserat* over *Beräknat* and the raw record over a cooked one. A draft uses
  `slvId`. It has no portion sizes and no plain spices.
- **Willys** (`scripts/willys.ts`, `scripts/lib/willys.ts`) — the label on a packaged product from
  willys.se's shop JSON, **unofficial, no key**. Use it for anything with a packet (sauces, sausage,
  bread, cheese), where tables miss by a lot. Ask the user which product they buy. Every request
  goes through `scripts/lib/willys.ts`, which spaces requests 2–3 s apart and stops at the first
  403/429/HTML answer; never run two Willys processes at once, never crawl the store. A draft uses
  `willysId: "100008803_ST"`.
- **USDA FoodData Central** (`scripts/usda.ts`) — fallback for spices and what the Swedish table
  lacks; needs `USDA_API_KEY`. Dataset order Foundation → SR Legacy → Survey → Branded. Prefer
  energy 2047 (Atwater General) over 2048. USDA misroutes many requests to its website: a 404 with
  an HTML body is not an answer and is retried; a 404 with JSON is. `scripts/lib/net.ts` widens
  Node's connect timeout and is load-bearing. A draft uses `fdcId`.

## Saved ingredients come first

`data/ingredients/` holds every ingredient already resolved: Swedish name, per-100 g values, units,
piece weight or density, picture, source and date. **Check it before any lookup**: a draft row
`{"pantryId": "gul-lok", "quantity": 1, "unit": "st"}` costs no request and no decision.
`add-recipe.ts` files anything newly resolved there (category `okategoriserad` — fix it). Saved
ingredients are a lookup for authoring, never a live dependency: recipe files keep their own copy
of the numbers, so a refresh never changes last month's meal silently.

Units are a judgement per ingredient (`units`, most natural first; meat in g, milk in dl, spices in
tsk, onions in st). Swedish `msk` 15 ml, `tsk` 5 ml, `krm` 1 ml, `dl` 100 ml; never take a US
tablespoon or cup portion for them — a portion only gives the food's density. Piece and volume
units on a table food need `pieceGrams` / `density` with a note saying where the number came from.
`src/units.ts` refuses to guess; `npm run validate` fails if a declared unit cannot resolve.

**Köttfärs is a blend** (`kottfars`, a `Blandning` entry made of a nötfärs and a fläskfärs entry,
`src/blend.ts`): a recipe row carries `beefPercent` (0–100) and the recipe page has a slider.
Create it with the user's own nötfärs and fläskfärs when the first mince recipe comes.

## Adding a recipe

1. Write `drafts/<slug>.json`: quantity, unit and a `pantryId` per ingredient (or `slvId` /
   `willysId` / `fdcId` + Swedish `name` for something new), steps, tags and an English
   `photoQuery`.
2. `npx tsx scripts/add-recipe.ts drafts/<slug>.json --dry-run` — read the gram weights.
3. Drop `--dry-run`, then `npm run validate`.

**Never do the arithmetic by hand**; the script multiplies, sums and re-derives totals on every
write. Check spice amounts against the amount of food on every recipe. Put what a dish is eaten
with (ris, pasta, potatis, bröd) last, under the part `Till servering`. Tag every recipe: the meal
(`middag`, `lunch`), the main ingredient (`kyckling`, `köttfärs`, `vegetariskt`…), the method where
it is the point (`ugn`, `airfryer`, `slow cooker`) and the kitchen (`husman`, `italienskt`…). Oven
steps: "X° varmluft (X+25° över-/undervärme)". Slugs are ASCII. Drafts are committed; the app keeps
them in sync when the user edits a recipe.

When looking a dish up on the web, search in its language of origin for how it is really made, and
in Swedish for how Swedes eat it.

**Hitta recept** (ReceptAPI, ~11 800 Swedish recipes, 50 requests a day without a key, attribution
required): the user presses "Vill ha" in the app, which queues the recipe in `data/receptko.json`.
When they ask you to import the queue: `npx tsx scripts/receptapi.ts importera <slug>` for each,
decide every unplaced line, apply their choices, fit the band, build, and remove it from the queue.

## Shelves (katalog)

`data/katalog/<hylla>.json`: every product that can fill the same place (all yoghurt, all pasta),
curated by you — read every hit, write the shelf's definition, reject with reasons, put the
borderline in `undecided` for the user, set labels for the filter chips. Build shelves on demand,
a category at a time (`scripts/katalog.ts sok …`, `bygg <hylla>`), never a crawl. Packshots are not
committed (gitignored, re-downloadable). `scripts/butik.ts --butik <id> "<namn>"` checks which
products the user's own Willys does not sell (several hundred paced requests, resumable) and the
app then hides them. The shelves `ris`, `pasta`, `potatis` and `matbrod` drive the "Till servering"
picker; build them early.

## Frukost

The Frukost tab is calculators over `data/frukost.json` (gröt, smörgås, overnight oats,
chiapudding, fil & yoghurt, ägg, smoothie): saved-ingredient ids with an amount per sandwich, jar or
bowl. A new bank has none; set it up with the user from what they eat, then `npm run validate`.

## Phone app (optional)

`mobile/` is a Capacitor Android app for the shop: the week, "har hemma" and the shopping list
aisle by aisle, synced with the PC over the home network (a second listener on port 8274; reads,
plus the plan and the extra items). Build with `npm run mobile:apk` (JDK 21 and the Android SDK);
the APK is signed with a key in `~/.receptbanken-nyckel/` created once — back it up, never put it
in the repo. A ready APK may be attached to the repo's Releases. The phone asks for the PC's
address the first time; the PC needs a firewall rule for port 8274 on the private network, which
the user creates themselves.

## Look and conventions

Colours are tokens in `src/index.css` with meaning: green is what you click, salvia is "inside the
band", rosa is over the band and errors. The calories sit in a bowl (`.bowl`, `src/bands.ts`). One
face, Bricolage Grotesque. No uppercase labels. Light and dark, switched in the nav.

`src/schema.ts` (Zod) is shared by app and scripts, so both write paths agree on what a valid
recipe is. Nulls propagate: an unknown nutrient makes the total unknown, never quietly low. Every
ingredient carries a `conversionNote` showing its working. `fdcDescription` is the source's own
wording, verbatim.

## Commands

```bash
npm run dev          # the app on 127.0.0.1:8273
npm run validate     # check every recipe and ingredient; run after any change to data/
npm run build        # typecheck + production build
npm run demo:build   # the static demo (made-up data) → dist-demo/
npm run mobile:apk   # the phone app → mobile/apk/Receptbanken.apk
npx tsx scripts/slv.ts search "<ord>" | show <nummer>
npx tsx scripts/willys.ts search "<ord>" | show <kod>
npx tsx scripts/usda.ts search "<query>" | show <fdcId>
npx tsx scripts/add-recipe.ts drafts/<id>.json [--dry-run]
npx tsx scripts/receptapi.ts sok "<fråga>" | visa <slug> | importera <slug>
npx tsx scripts/katalog.ts sok "<fråga>" | bygg <hylla> | visa <hylla>
npx tsx scripts/butik.ts --butik <id> "<namn>"
```

## The user's choices

*Filled in with the user at setup, and whenever they state a rule about how they eat or shop.
Rules about how to work go here, in this file, so every session sees them.*

- Calorie target and meal bands: —
- Meals designed for: —
- Kitchen: —
- Their Willys: —
- Brands and products they buy: —
- Never: —
