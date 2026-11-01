/**
 * Publish the shareable copy: a commit on the branch `publicerad`, which has a history of its own
 * and shares no commit with `main`. Only `publicerad` is ever pushed (to the public repo's main).
 *
 *   npx tsx scripts/publicera.ts -m "Veckan: flytta kvällar"          # build and commit
 *   npx tsx scripts/publicera.ts -m "…" --push                         # and push publicerad → origin main
 *   npx tsx scripts/publicera.ts --visa                                # list what would go out, write nothing
 *
 * The tree is HEAD's tracked files minus everything personal (data/, drafts/, this bank's
 * CLAUDE.md and the private notes listed in EXCLUDE), plus the overlay in publik/ (the public
 * CLAUDE.md and README.md, empty data templates, the Pages workflow), mapped onto the root.
 * Before anything is written, every text file going out is searched for the words in
 * data/publicera-sparr.txt — a private list (one word or phrase a line, # for comments) that
 * itself never leaves. A hit stops the run. Commit messages on `publicerad` are only the -m text.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { ROOT } from './lib/paths.ts'

const BRANCH = 'publicerad'
const OVERLAY = join(ROOT, 'publik')
const DENY_PATH = join(ROOT, 'data', 'publicera-sparr.txt')
/** Never published: personal data, this bank's own notes, the overlay's source. */
const EXCLUDE = [/^data\//, /^drafts\//, /^publik\//, /^CLAUDE\.md$/, /^docs\/mobilapp-plan\.html$/]

const args = process.argv.slice(2)
const show = args.includes('--visa')
const push = args.includes('--push')
const message = args[args.indexOf('-m') + 1]
if (!show && (!args.includes('-m') || !message)) {
  console.error('Ange ett meddelande: -m "Vad som ändrats" (det blir den publika commitens enda text).')
  process.exit(1)
}

const git = (gitArgs: string[], env: NodeJS.ProcessEnv = process.env, input?: string): string =>
  execFileSync('git', gitArgs, { cwd: ROOT, env, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim()

if (git(['status', '--porcelain', '--untracked-files=no'])) {
  console.error('Committa först: publiceringen tar det som är committat i HEAD, inte arbetskopian.')
  process.exit(1)
}

// --- what goes out ------------------------------------------------------------

type Item = { path: string; mode: string; sha: string }
const items = new Map<string, Item>()

for (const line of git(['ls-tree', '-r', 'HEAD']).split('\n')) {
  const [meta, path] = line.split('\t') as [string, string]
  const [mode, , sha] = meta.split(' ') as [string, string, string]
  if (EXCLUDE.some((re) => re.test(path))) continue
  items.set(path, { path, mode, sha })
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}
for (const full of walk(OVERLAY)) {
  const path = relative(OVERLAY, full).replace(/\\/g, '/')
  const sha = git(['hash-object', '-w', full])
  items.set(path, { path, mode: '100644', sha })
}

// --- the private word list ----------------------------------------------------

if (!existsSync(DENY_PATH)) {
  console.error(`${relative(ROOT, DENY_PATH)} saknas: skriv där de ord som aldrig får publiceras, ett per rad.`)
  process.exit(1)
}
const deny = readFileSync(DENY_PATH, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((w) => w.toLowerCase())

const hits: string[] = []
for (const item of items.values()) {
  const content = execFileSync('git', ['cat-file', 'blob', item.sha], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })
  if (content.includes(0)) continue // binary: pictures and the like
  const text = content.toString('utf8').toLowerCase()
  for (const word of deny) if (text.includes(word)) hits.push(`${item.path}: "${word}"`)
}
// The words only, never the line around them: the list itself is private.
if (hits.length > 0) {
  console.error(`Stoppat — ${hits.length} träffar på spärrlistan:\n  ${hits.join('\n  ')}`)
  process.exit(1)
}

if (show) {
  for (const path of [...items.keys()].sort()) console.log(path)
  console.log(`\n${items.size} filer, inga träffar på spärrlistan.`)
  process.exit(0)
}

// --- the commit on publik ------------------------------------------------------

/**
 * The public commits carry the GitHub account and its no-reply address, never the name and
 * e-mail in this machine's git config. Set in data/publicera-avsandare.txt: "Namn <adress>".
 */
const SENDER_PATH = join(ROOT, 'data', 'publicera-avsandare.txt')
const sender = existsSync(SENDER_PATH) ? /^(.+?)\s*<(.+)>\s*$/.exec(readFileSync(SENDER_PATH, 'utf8').trim()) : null
if (!show && !sender) {
  console.error(`${relative(ROOT, SENDER_PATH)} saknas: skriv "Namn <adress>" för de publika commitarna.`)
  process.exit(1)
}

const scratch = mkdtempSync(join(tmpdir(), 'publicera-'))
const env = {
  ...process.env,
  GIT_INDEX_FILE: join(scratch, 'index'),
  GIT_AUTHOR_NAME: sender?.[1],
  GIT_AUTHOR_EMAIL: sender?.[2],
  GIT_COMMITTER_NAME: sender?.[1],
  GIT_COMMITTER_EMAIL: sender?.[2],
}
try {
  git(['read-tree', '--empty'], env)
  git(['update-index', '--add', '--index-info'], env, [...items.values()].map((i) => `${i.mode} ${i.sha}\t${i.path}`).join('\n') + '\n')
  const tree = git(['write-tree'], env)
  const parent = (() => {
    try {
      return git(['rev-parse', '--verify', '--quiet', `refs/heads/${BRANCH}`])
    } catch {
      return null
    }
  })()
  if (parent && git(['rev-parse', `${parent}^{tree}`]) === tree) {
    console.log('Inget nytt att publicera.')
  } else {
    const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', message!], env)
    git(['update-ref', `refs/heads/${BRANCH}`, commit])
    console.log(`${BRANCH}: ${commit.slice(0, 7)} ${message} (${items.size} filer)`)
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}

if (push) {
  execFileSync('git', ['push', 'origin', `${BRANCH}:main`], { cwd: ROOT, stdio: 'inherit' })
}
