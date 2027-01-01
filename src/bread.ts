/** Two things bread is told apart by, read off its name and never off its picture. */

type Bread = { name?: string | undefined }

/** Baked in the shop: taken one by one, not in packs. */
export const isShopBaked = ({ name = '' }: Bread): boolean => /^butiksbakat/i.test(name)

/** Sliced bread out of a bag, and crispbread: not what one has beside a dish (2026-12-29, the user). */
export const isSandwichBread = ({ name = '' }: Bread): boolean => /påsbröd|rostbröd|hårdbröd|knäcke|polarråg|fruktkusar|, sliced|crispbread|toastbrot|, geschnitten|knäckebrot|zwieback|pain de mie|en tranches|biscottes?\b|pan de molde|en rebanadas|biscotes?\b|pan tostado|pancarr[eè]|in cassetta|a fette|fette biscottate/i.test(name)
