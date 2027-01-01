/** node:net and node:dns for scripts/lib/page-recipe.ts, which keeps off addresses at home. */
export const isIP = (host: string): number => (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) ? 4 : host.includes(':') ? 6 : 0)

/**
 * A page in the phone cannot look a name up. Names that are only good at home are said not to exist; for
 * the rest an address set aside for examples stands for "somewhere out on the net".
 */
export const lookup = async (host: string): Promise<{ address: string }[]> =>
  /\.(local|lan|home|internal|localdomain|arpa)$/i.test(host) || !host.includes('.') || /^localhost$/i.test(host) ? [] : [{ address: '192.0.2.1' }]

export const setDefaultAutoSelectFamilyAttemptTimeout = () => undefined
