// Imports the Exercism Java track (MIT, https://github.com/exercism/java) into the Code module's content.
//
//   git clone --depth 1 https://github.com/exercism/java.git <dir>
//   node scripts/import-exercism.cjs <dir>
//
// Writes src/modules/code/content/exercism-java.json: the concept graph, every active concept exercise (English
// docs, task list, starter/solution files, tests and test helpers, exemplar) and the source commit, plus the
// track's LICENSE next to it. Vietnamese translations live in exercism-java.vi.json (see docs/CODE_CONTENT.md)
// and are matched by exercise slug, so re-importing a newer commit keeps them.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const src = process.argv[2]
if (!src || !fs.existsSync(path.join(src, 'config.json'))) {
  console.error('Usage: node scripts/import-exercism.cjs <path to a clone of exercism/java>')
  process.exit(1)
}
const root = path.join(__dirname, '..')
const outDir = path.join(root, 'src', 'modules', 'code', 'content')
const read = (...p) => fs.readFileSync(path.join(src, ...p), 'utf8').replace(/\r\n/g, '\n')
const exists = (...p) => fs.existsSync(path.join(src, ...p))

const config = JSON.parse(read('config.json'))
let commit = 'unknown'
try {
  commit = execFileSync('git', ['-C', src, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
} catch {
  /* not a git checkout */
}

/** "## 1. Define the expected oven time" sections → [{ id: 1, title }]. */
function tasksOf(md) {
  const out = []
  for (const m of md.matchAll(/^## (\d+)\.\s+(.+)$/gm)) out.push({ id: Number(m[1]), title: m[2].trim() })
  return out
}

/** Hints split by task: { general, tasks: { [n]: md } }. */
function hintsOf(md) {
  const res = { general: '', tasks: {} }
  const parts = md.split(/^## /m)
  for (const part of parts.slice(1)) {
    const nl = part.indexOf('\n')
    const head = part.slice(0, nl).trim()
    const body = part.slice(nl + 1).trim()
    const n = /^(\d+)\./.exec(head)
    if (n) res.tasks[n[1]] = body
    else res.general = [res.general, body].filter(Boolean).join('\n\n')
  }
  return res
}

const javaFiles = (dir) => {
  const out = []
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.name.endsWith('.java')) out.push(p)
    }
  }
  if (fs.existsSync(dir)) walk(dir)
  return out
}

/** Test file with @Disabled removed (Exercism disables all but the first test for the CLI workflow). */
const cleanTest = (code) =>
  code.replace(/^[ \t]*@Disabled(\(.*?\))?[ \t]*\n/gm, '').replace(/^import org\.junit\.jupiter\.api\.Disabled;\n/m, '')

/**
 * Practice exercises left out, with the reason: they cannot be graded fairly in the app.
 */
const PRACTICE_SKIP = {
  // refactoring exercises: the starter code already passes every test
  ledger: 'refactoring',
  markdown: 'refactoring',
  'tree-building': 'refactoring',
  // need libraries the app does not ship
  'rest-api': 'needs org.json',
  hangman: 'needs RxJava',
  // the reference solution needs a second class / runs past the time limit on large puzzles
  forth: 'reference needs extra classes',
  alphametics: 'reference too slow for the grading time limit',
}

const concepts = config.concepts.map((c) => ({
  slug: c.slug,
  name: c.name,
  blurb: exists('concepts', c.slug, '.meta', 'config.json')
    ? (JSON.parse(read('concepts', c.slug, '.meta', 'config.json')).blurb ?? '')
    : '',
}))

const exercises = []
for (const e of config.exercises.concept) {
  if (e.status === 'deprecated') continue
  const dir = path.join(src, 'exercises', 'concept', e.slug)
  const meta = JSON.parse(read('exercises', 'concept', e.slug, '.meta', 'config.json'))
  const rel = (p) => path.relative(dir, p).split(path.sep).join('/')
  const file = (p) => ({ path: rel(p), content: fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') })
  const solution = meta.files.solution.map((p) => file(path.join(dir, p)))
  const tests = meta.files.test.map((p) => {
    const f = file(path.join(dir, p))
    return { ...f, content: cleanTest(f.content) }
  })
  const testPaths = new Set(tests.map((t) => t.path))
  const helpers = javaFiles(path.join(dir, 'src', 'test', 'java'))
    .map(file)
    .filter((f) => !testPaths.has(f.path))
  const exemplar = meta.files.exemplar.map((p) => file(path.join(dir, p)))
  // Read-only files the learner gets with the exercise (e.g. an exception class they must use).
  const editor = (meta.files.editor ?? []).map((p) => file(path.join(dir, p)))
  const instructions = read('exercises', 'concept', e.slug, '.docs', 'instructions.md')
  exercises.push({
    slug: e.slug,
    name: e.name,
    uuid: e.uuid,
    blurb: meta.blurb ?? '',
    concepts: e.concepts,
    prerequisites: e.prerequisites,
    tasks: tasksOf(instructions),
    docs: {
      introduction: read('exercises', 'concept', e.slug, '.docs', 'introduction.md'),
      instructions,
      hints: hintsOf(
        exists('exercises', 'concept', e.slug, '.docs', 'hints.md')
          ? read('exercises', 'concept', e.slug, '.docs', 'hints.md')
          : '',
      ),
    },
    files: { solution, editor, tests, helpers, exemplar },
    authors: meta.authors ?? [],
    forkedFrom: meta.forked_from ?? [],
  })
}

// Practice exercises: one task each (pass every test), difficulty 1-10, linked to concepts through `practices`
// and `prerequisites`. Written to a separate file so the concept course stays small.
const practice = []
for (const e of config.exercises.practice) {
  if (e.status === 'deprecated' || PRACTICE_SKIP[e.slug]) continue
  const dir = path.join(src, 'exercises', 'practice', e.slug)
  if (!fs.existsSync(dir)) continue
  const meta = JSON.parse(read('exercises', 'practice', e.slug, '.meta', 'config.json'))
  const rel = (p) => path.relative(dir, p).split(path.sep).join('/')
  const file = (p) => ({ path: rel(p), content: fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') })
  const solution = meta.files.solution.map((p) => file(path.join(dir, p)))
  const tests = meta.files.test.map((p) => {
    const f = file(path.join(dir, p))
    return { ...f, content: cleanTest(f.content) }
  })
  const testPaths = new Set(tests.map((t) => t.path))
  // extra test classes (e.g. tests for a provided class) are not part of the learner's goal
  const helpers = javaFiles(path.join(dir, 'src', 'test', 'java'))
    .map(file)
    .filter((f) => !testPaths.has(f.path) && !/@Test\b/.test(f.content))
  const editor = (meta.files.editor ?? []).map((p) => file(path.join(dir, p)))
  const exemplar = (meta.files.example ?? meta.files.exemplar ?? []).map((p) => file(path.join(dir, p)))
  const docs = ['instructions.md', 'introduction.md', 'instructions.append.md']
    .filter((f) => exists('exercises', 'practice', e.slug, '.docs', f))
    .map((f) => read('exercises', 'practice', e.slug, '.docs', f).trim())
  practice.push({
    slug: e.slug,
    name: e.name,
    uuid: e.uuid,
    difficulty: e.difficulty ?? 1,
    practices: e.practices ?? [],
    prerequisites: e.prerequisites ?? [],
    blurb: meta.blurb ?? '',
    instructions: docs.join('\n\n'),
    files: { solution, editor, tests, helpers, exemplar },
  })
}

const out = {
  source: {
    name: 'Exercism Java track',
    repo: 'https://github.com/exercism/java',
    commit,
    license: 'MIT',
    copyright: (/^Copyright.*$/m.exec(read('LICENSE')) ?? ['Copyright (c) Exercism'])[0],
  },
  concepts,
  exercises,
}
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, 'exercism-java.json'), `${JSON.stringify(out, null, 1)}\n`)
fs.writeFileSync(path.join(outDir, 'EXERCISM-LICENSE.txt'), read('LICENSE'))
fs.writeFileSync(
  path.join(outDir, 'exercism-java-practice.json'),
  `${JSON.stringify({ commit, exercises: practice }, null, 1)}\n`,
)
console.log(`Imported ${practice.length} practice exercises`)
console.log(
  `Imported ${exercises.length} concept exercises, ${concepts.length} concepts from ${commit.slice(0, 12)} → ` +
    path.relative(root, path.join(outDir, 'exercism-java.json')),
)
