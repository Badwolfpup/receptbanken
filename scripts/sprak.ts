/**
 * The languages of the program (src/language.ts). Reads every say('…') in the code and tells what lacks a text in any of them,
 * what is in src/sprak/ that nothing says any more, and what has other places for the values than the Swedish.
 * The public build stops on any of it (`allt`). The others go on: while the program is being built new texts are not
 * translated, and only what would make them hard to translate later is a fault.
 *
 *   npx tsx scripts/sprak.ts            check that every text can be translated, and count what is not
 *   npx tsx scripts/sprak.ts allt       everything must be translated
 *   npx tsx scripts/sprak.ts saknas [de]   the texts without English (or another language), file by file
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { SPOKEN } from '../src/language.ts'
import { WORDS } from '../src/sprak/ord.ts'
import { ROOT } from './lib/paths.ts'

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return ['node_modules', 'android', 'typsnitt'].includes(name) ? [] : files(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })

/** Each text and where it is said first. */
export function saidTexts(): { texts: Map<string, string>; computed: string[] } {
  const texts = new Map<string, string>()
  const computed: string[] = []
  for (const file of ['src', 'mobile', 'server', 'desktop', 'scripts/lib'].flatMap((d) => files(join(ROOT, d)))) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'say') {
        const [first] = node.arguments
        const where = `${relative(ROOT, file).replaceAll('\\', '/')}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`
        if (first && ts.isStringLiteral(first)) {
          if (!texts.has(first.text)) texts.set(first.text, where)
        } else computed.push(where)
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return { texts, computed }
}

const slots = (text: string) => [...new Set([...text.matchAll(/\{(\d)/g)].map((m) => m[1]))].sort().join('')

const notLiteral = (computed: string[]) => computed.map((where) => `${where}: say() ska ha texten utskriven; för något sparat, använd word()`)

export function checkLanguages(said = saidTexts()): string[] {
  const { texts, computed } = said
  const known = new Set([...texts.keys(), ...WORDS])
  return [
    ...notLiteral(computed),
    ...Object.entries(SPOKEN).flatMap(([language, spoken]) => [
      ...[...texts].filter(([text]) => spoken[text] === undefined).map(([text, where]) => `${where}: saknas på ${language}: ${text}`),
      ...WORDS.filter((w) => spoken[w] === undefined).map((w) => `src/sprak/ord.ts: saknas på ${language}: ${w}`),
      ...Object.keys(spoken).filter((k) => !known.has(k)).map((k) => `src/sprak/${language}.ts: sägs inte längre: ${k}`),
      ...Object.entries(spoken).filter(([sv, text]) => !WORDS.includes(sv) && slots(sv) !== slots(text)).map(([sv]) => `${language}: andra platser än på svenska: ${sv}`),
    ]),
  ]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'saknas') {
    const spoken = SPOKEN[(process.argv[3] ?? 'en') as keyof typeof SPOKEN]
    let last = ''
    for (const [text, where] of saidTexts().texts) {
      if (spoken[text] !== undefined) continue
      const file = where.replace(/:\d+$/, '')
      if (file !== last) console.log(`## ${(last = file)}`)
      console.log(text)
    }
  } else {
    const all = process.argv[2] === 'allt'
    const said = saidTexts()
    const faults = all ? checkLanguages(said) : notLiteral(said.computed)
    faults.slice(0, 60).forEach((f) => console.error(f))
    console.log(faults.length ? `${faults.length} fel i språken.` : all ? `OK: ${said.texts.size} texter på alla språk.` : `OK: ${said.texts.size} texter, ${[...said.texts.keys()].filter((t) => SPOKEN.en[t] === undefined).length} utan engelska än.`)
    process.exit(faults.length ? 1 : 0)
  }
}
