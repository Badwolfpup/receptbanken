/** server/in-phone.ts under a name of its own (vite.mobile.config.ts): it is written for node, and checked there. */
declare module 'virtual:bank' {
  // An import line with a relative path is not read in here, and everything would silently be any.
  type CatalogShelf = import('../../src/schema.ts').CatalogShelf
  type Plan = import('../../src/schema.ts').Plan
  type PantryIngredient = import('../../src/schema.ts').PantryIngredient
  type Recipe = import('../../src/schema.ts').Recipe
  type ShoppingExtra = import('../../src/schema.ts').ShoppingExtra
  type Aisles = import('../../src/schema.ts').Aisles
  type Goods = import('../../src/schema.ts').Goods

  export function answer(asked: { method: string; url: string; type?: string; body?: Uint8Array }): Promise<{
    status: number
    headers: Record<string, string>
    body: string | Uint8Array
  }>
  /** AiHost in server/ai/host.ts. */
  export function setAiHost(host: {
    read: (name: 'nyckel' | 'kassa' | 'pexels' | 'usda') => Promise<string | null>
    write: (name: 'nyckel' | 'kassa' | 'pexels' | 'usda', text: string | null) => Promise<void>
    unlock: (why: string) => Promise<boolean>
  }): void
  export function readPlan(): Plan
  export function readExtras(): ShoppingExtra[]
  export function mobilePackage(plan: Plan, extras: ShoppingExtra[]): {
    createdAt: string
    recipes: Recipe[]
    ingredients: PantryIngredient[]
    shelves: CatalogShelf[]
    goods: Goods['goods']
    extras: ShoppingExtra[]
    aisles: Aisles | null
    citygrossAisles: Aisles | null
    notAtWillys: string[]
    plan: Plan
    images: { file: string; version: string }[]
  }
}
/** Only these few of node's words are used outside the server's own files. */
declare const Buffer: { from(data: ArrayBuffer | Uint8Array | string): Uint8Array<ArrayBuffer> }
