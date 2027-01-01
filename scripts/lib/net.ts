import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net'

/**
 * Widen Node's happy-eyeballs connect budget.
 *
 * Node tries each resolved address in turn and gives each one
 * `autoSelectFamilyAttemptTimeout` to complete its TCP handshake. The default is
 * 250 ms, which is simply too tight for api.nal.usda.gov on some connections:
 * measured here, its handshake takes 215–1000 ms, so it lands either side of the
 * cut-off depending on the moment. The failure surfaces as `ETIMEDOUT` on every
 * IPv4 address plus `ENETUNREACH` on the IPv6 ones, which reads like the host
 * being down — while curl, which has no equivalent limit, connects to the same
 * host in 0.2 s.
 *
 * That misdiagnosis cost real time during development: intermittent "fetch failed"
 * errors were blamed on USDA being unreliable when the request never left the
 * machine. Raising the budget to 5 s made it 3/3 where the default was 0/3.
 *
 * IPv6 here returns ENETUNREACH immediately, so this only ever delays a genuinely
 * unreachable host — it does not make real failures slow to report.
 */
setDefaultAutoSelectFamilyAttemptTimeout(5000)

/** Where a service is: `address`, or a trial's stand-in for it (scripts/desktop-prov.ts), so that no trial bothers the real ones. */
export const home = (name: string, address: string): string => (process.env.RECEPTBANKEN_PROVKALLOR ? `${process.env.RECEPTBANKEN_PROVKALLOR}/${name}` : address)
