/**
 * How the program reads the lines of a recipe in another language than Swedish: no network, nothing is saved.
 *
 *   npx tsx scripts/rader-prov.ts [en] [file with lines]      default scripts/rader/en.txt
 *
 * One line per row: what it was read as, how much, and "?" for a good that is only like it, "FRÅGA" for one nobody knows.
 * `#` begins a recipe's name. It is read as in an empty bank, so that nothing saved here helps it.
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.RECEPTBANKEN_ROT = mkdtempSync(join(tmpdir(), 'rader-'))
const { isLanguage, setLanguage } = await import('../src/language.ts')
const { readLines } = await import('./lib/written.ts')
const { readLineAs } = await import('../server/propose.ts')
const which = process.argv[2] ?? 'en'
if (!isLanguage(which)) throw new Error(`Inget språk: ${which}`)
setLanguage(which)
const text = readFileSync(process.argv[3] ?? join(import.meta.dirname, 'rader', `${which}.txt`), 'utf8')
let [all, like, asked] = [0, 0, 0]
for (const recipe of text.split(/^#\s*/m).filter((r) => r.trim())) {
  const [title, ...lines] = recipe.split(/\r?\n/)
  console.log(`\n# ${title}`)
  for (const line of readLines(lines.join('\n'))) {
    all++
    const read = await readLineAs(line)
    if (!read) asked++
    else if (!read.sure) like++
    const amount = read?.amount ? `${Math.round(read.amount.quantity * 100) / 100} ${read.amount.unit}${read.amount.guessed ? ' (gissat)' : ''}` : '-'
    console.log(`${read ? (read.sure ? ' ' : '?') : 'FRÅGA'} ${line.raw_text.slice(0, 62).padEnd(63)}${line.group ? `[${line.group}] ` : ''}${read ? `${read.entry.name} · ${amount}` : ''}`)
  }
}
console.log(`\n${all} rader, ${asked} frågor, ${like} på ett ungefär`)
