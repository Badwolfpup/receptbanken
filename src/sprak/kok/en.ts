import type { Kitchen } from '../../kitchen.ts'
import { cutsIn, span } from './styck.ts'

const minutes = (t: readonly [number, number]) => `${span(t)} minutes`
const WORDS: Record<string, string> = { salted: 'salt', peppered: 'pepper', buttered: 'butter', prawns: 'prawn', shrimps: 'shrimp', leaves: 'leaf', loaves: 'loaf', halves: 'half' }

export const EN: Kitchen = {
  cuts: cutsIn(
    'en',
    {
      minutes,
      hours: (t) => `${span(t)} hours`,
      air: (degrees, time) => `${degrees}°C for ${time}`,
      pieces: (the) => `Cut ${the} into bite-size pieces.`,
      strips: (the) => `Cut ${the} into thin strips.`,
      dice: (the) => `Cut ${the} into 3 cm pieces.`,
    },
    [
      ['thighBoneless', 'Chicken thighs, boneless', /^chicken thighs?(?!.*bone-in)(?!.*with bone)/i, 'the chicken thighs', { many: true }],
      ['thigh', 'Chicken thighs, bone-in', /^chicken thighs?/i, 'the chicken thighs', { many: true }],
      ['breast', 'Chicken breast', /^chicken breast/i, 'the chicken breast'],
      ['drumstick', 'Chicken drumsticks', /^chicken drumsticks?/i, 'the drumsticks', { many: true }],
      ['wing', 'Chicken wings', /^chicken wings?/i, 'the chicken wings', { many: true }],
      ['leg', 'Chicken legs', /^chicken legs?/i, 'the chicken legs', { many: true }],
      ['turkey', 'Turkey breast', /^turkey breast/i, 'the turkey breast'],
      ['tenderloin', 'Pork tenderloin', /^pork (tenderloin|fillet)/i, 'the pork tenderloin'],
      ['chop', 'Pork chops', /^(boneless )?pork (chops?|loin steaks?)/i, 'the pork'],
      ['steak', 'Sirloin steak', /^(sirloin|rump|ribeye|rib-eye|fillet|flank|minute|new york strip|top sirloin|top round|frying)\b.*steak|^beef tenderloin/i, 'the steak'],
      ['beefStrips', 'Beef stir-fry strips', /^beef stir-fry/i, 'the beef'],
      ['dicedBeef', 'Diced stewing beef', /^(diced (stewing )?beef|beef stew meat)/i, 'the beef'],
      ['dicedPork', 'Diced pork', /^(diced pork|pork stew meat)/i, 'the pork'],
      ['dicedLamb', 'Diced lamb', /^(diced lamb|lamb stew meat)/i, 'the lamb'],
      ['braising', 'Braising steak', /^(braising steak|stewing beef|stewing steak|beef chuck|chuck roast|beef shin|shin of beef|beef shank)/i, 'the beef'],
      ['brisket', 'Beef brisket', /^(beef )?brisket/i, 'the brisket'],
      ['porkShoulder', 'Pork shoulder', /^pork (shoulder|butt|collar)/i, 'the pork'],
      ['lambShoulder', 'Lamb shoulder', /^(lamb shoulder|shoulder of lamb)/i, 'the lamb'],
    ],
  ),
  degrees: '°C',
  meat: { the: 'the meat', it: 'it', them: 'them' },
  heads: { Kyckling: 'chicken', 'Kyckling med ben': 'chicken', Fläsk: 'pork', Nöt: 'beef', Lamm: 'lamb' },
  side: {
    kinds: [
      [/noodle/i, 'nudlar'],
      [/potato/i, 'potatis'],
      [/\brice\b/i, 'ris'],
      [/bread|\broll|ciabatta|baguette|tortilla|focaccia|naan|pitt?a/i, 'matbrod'],
    ],
    sweet: /sweet potato/i,
    eaten: (kind, name) => {
      const bread = /tortilla|ciabatta|baguette|naan|pitt?a|roll|bun|focaccia/i.exec(name)?.[0].toLowerCase()
      const the =
        kind === 'pasta' ? 'the pasta'
        : kind === 'nudlar' ? 'the noodles'
        : kind === 'ris' ? 'the rice'
        : kind === 'potatis' ? (/sweet potato/i.test(name) ? 'the sweet potatoes' : 'the potatoes')
        : !bread ? 'the bread'
        : `the ${/naan|ciabatta|baguette|focaccia/.test(bread) ? bread : `${bread}s`}`
      return { the, with: `with ${the}`, on: `on ${the}` }
    },
    none: 'the side',
    water: 'water',
    pastaWater: 'of the pasta water',
    savesWater: /(pasta|cooking) water/i,
  },
  steps: {
    pasta: (t) => (t ? `Bring the pasta water to the boil and cook the pasta for ${minutes(t)}.` : 'Bring the pasta water to the boil and cook the pasta as the packet says.'),
    saveWater: 'Save a little of the water.',
    noodles: (t) => `Cook the noodles ${t ? `for ${minutes(t)}` : 'as the packet says'} and drain them.`,
    rice: (t) => (t ? `Put the rice on and cook it covered over a low heat for ${minutes(t)}.` : 'Put the rice on and cook it as the packet says.'),
    potatoes: (the, n) => `Peel ${the}, cut them into even pieces and boil them in salted water until tender, about ${n} minutes.`,
    tortillas: 'Warm the tortillas in a dry pan or in the microwave.',
    bread: (the, t) => `Warm ${the} in the oven as the packet says, ${minutes(t)}.`,
    topping: (text) => ` and scatter over ${text}`,
    plateUp: (dish, topping) => `Plate up ${dish}${topping}.`,
    servedWith: (eaten) => `Serve ${eaten.with}.`,
    divide: (topping) => `Divide between plates${topping}.`,
    layUp: (the) => `Plate up ${the}.`,
    spoonOver: (dish, topping) => `Spoon over ${dish}${topping}.`,
    meanwhile: 'Meanwhile',
    withLeft: (n) => `With about ${n} minutes to go`,
  },
  needs: {
    describing: new Set(['fresh', 'dried', 'ground', 'large', 'small', 'medium', 'red', 'white', 'black', 'green', 'yellow', 'brown', 'dark', 'light', 'whole', 'plain', 'tinned', 'canned', 'chopped', 'boneless', 'skinless', 'frozen', 'sweet', 'hot', 'mild', 'low', 'fat', 'half', 'extra', 'virgin', 'long', 'grain', 'and', 'with', 'the', 'bone']),
    // "tomatoes" → tomato, "berries" → berry, "onions" → onion.
    single: (word) => WORDS[word] ?? word.replace(/ies$/, 'y').replace(/(ch|sh|x|s|o)es$/, '$1').replace(/([^s])s$/, '$1'),
    water: /\b(pasta|cooking|boiling|salted) water\b/gi,
    season: /\bseason(ed)?\b(?! with)/i,
    seasoning: ['salt', 'pepper'],
    meat: ['meat'],
  },
  counted: /(?<![\d,.])(\d+(?:[.,/]\d+)?|\d*[½¼¾⅓⅔]|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(?:(?:-|–|to)\s*\d+\s*)?(?:(?!minute|hour|second|cm|mm|inch|degree)[a-z]+\s+)?(cups?|tbsp|tablespoons?|tsp|teaspoons?|g|grams|kg|ml|cl|litres?|liters?|pints?|quarts?|oz|ounces?|lbs?|pounds?|eggs?|patties|meatballs|balls|burgers|pancakes|portions|servings|plates|bowls|fillets|drumsticks|thighs|breasts|wings|skewers|rolls|wraps|tortillas|buns|cloves)(?![a-z])/i,
  lighter: [
    ['Double cream', 'Single cream'], ['Whipping cream', 'Single cream'], ['Crème fraîche', 'Half-fat crème fraîche'], ['Soured cream', 'Half-fat soured cream'], ['Cream cheese', 'Light cream cheese'], ['Mayonnaise', 'Light mayonnaise'], ['Coconut milk', 'Light coconut milk'],
  ],
  milk: 'Semi-skimmed milk',
  creams: ['Double cream', 'Whipping cream', 'Single cream'],
  thickens: /flour|corn ?starch/i,
  sour: /lemon|vinegar|wine|tomat|lime/i,
  change: {
    MINCE: ['Beef mince, 12% fat', 'Pork mince', 'Chicken mince', 'Turkey mince', 'Lamb mince'],
    QUICK: ['Chicken breast', 'Chicken thighs, boneless', 'Pork tenderloin', 'Sirloin steak'],
    SLOW: ['Braising steak', 'Diced pork', 'Diced lamb', 'Chicken thighs, boneless'],
  },
  stew: /stew|casserole|soup|bolognese|goulash|tagine|daube|curry|(^|\s)chili($|\s)|chilli|ragu/i,
  isItsBase: /gratin|lasagne|risotto|paella|soup|carbonara|salad|pizza|sandwich|ramen|wok|stir fry|bolognese|pasta|noodles|fried rice|pilaf|gnocchi|jacket potato|cottage pie|shepherd/,
  dinner: /chicken|beef|pork|\bfish|sausage|lamb|turkey|meatball|stew|casserole/,
  baking: null,
}
