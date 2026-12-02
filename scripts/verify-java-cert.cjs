// Verifies the Java certification question bank by compiling and running every code question on a real JDK, so
// the answer key cannot be wrong.
//
//   node scripts/verify-java-cert.cjs [bank.json ...] [--java <path to java(.exe)>] [--only <id>]
//
// Default bank: src/modules/code/content/java-cert.json. JDK: --java, else JAVA_HOME, else `java` on PATH (needs 21+).
//
// A code question's options are outcomes:
//   { "text": "..." }                                  – the program prints exactly this (stdout, trailing spaces and
//                                                       final newline ignored, \r\n = \n)
//   { "text": "...", "compileError": true }           – the code does not compile
//   { "text": "...", "exception": "java.lang.X" }      – the program throws X (uncaught) at run time
// The verifier works out the real outcome and checks that exactly the options in `answers` match it – a distractor
// that also matches fails the check. Each program runs twice (the output must not change), with the locale en-US,
// UTC and UTF-8, and a time limit. `kind: "concept"` questions have no code and are checked for shape only.
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  if (i < 0) return null
  const v = args[i + 1]
  args.splice(i, 2)
  return v
}
const only = flag('--only')
let java = flag('--java')
const files = args.length ? args : [path.join(__dirname, '..', 'src', 'modules', 'code', 'content', 'java-cert.json')]

if (!java) {
  java = process.env.JAVA_HOME
    ? path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
    : 'java'
}
// Oracle's javapath launcher on Windows hides the real JDK: resolve java.home.
const props = spawnSync(java, ['-XshowSettings:properties', '-version'], { encoding: 'utf8' })
const home = /^\s*java\.home = (.+)$/m.exec(`${props.stdout}${props.stderr}`)?.[1]?.trim()
const version = Number(/^\s*java\.specification\.version = (\d+)/m.exec(`${props.stdout}${props.stderr}`)?.[1] ?? 0)
if (!home || version < 21) {
  console.error(`A JDK 21+ is needed (found ${version || 'none'}). Pass --java <path to java>.`)
  process.exit(2)
}
const exe = (n) => path.join(home, 'bin', process.platform === 'win32' ? `${n}.exe` : n)
const JAVAC = exe('javac')
const JAVA = exe('java')
const RUN_FLAGS = [
  '-Duser.language=en',
  '-Duser.country=US',
  '-Duser.timezone=UTC',
  '-Dfile.encoding=UTF-8',
  '-Dstdout.encoding=UTF-8',
  '-Xshare:auto',
  '-XX:TieredStopAtLevel=1',
]

const norm = (s) =>
  String(s)
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '')

/** The class to run: the public class, else the one with a main method. */
function mainClass(code) {
  const pub = /public\s+(?:final\s+|abstract\s+)*(?:class|record|enum|interface)\s+(\w+)/.exec(code)?.[1]
  if (pub) return pub
  const m = /(?:class|record|enum|interface)\s+(\w+)[^{]*\{(?:(?!\b(?:class|record|enum|interface)\b)[\s\S])*?static\s+void\s+main\s*\(/.exec(
    code,
  )
  return m?.[1] ?? 'Main'
}

function outcome(code) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jcert-'))
  try {
    const cls = mainClass(code)
    const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(code)?.[1]
    const srcDir = pkg ? path.join(dir, ...pkg.split('.')) : dir
    fs.mkdirSync(srcDir, { recursive: true })
    const file = path.join(srcDir, `${cls}.java`)
    fs.writeFileSync(file, code, 'utf8')
    const out = path.join(dir, 'out')
    const c = spawnSync(
      JAVAC,
      ['-J-Duser.language=en', '-encoding', 'UTF-8', '-nowarn', '-Xlint:none', '--release', '21', '-d', out, file],
      {
        encoding: 'utf8',
        timeout: 60_000,
      },
    )
    if (c.status !== 0) return { type: 'compileError', detail: `${c.stdout}${c.stderr}`.trim().slice(0, 600) }
    const run = () =>
      spawnSync(JAVA, [...RUN_FLAGS, '-cp', out, pkg ? `${pkg}.${cls}` : cls], {
        encoding: 'utf8',
        timeout: 15_000,
        input: '',
      })
    const results = [run(), run()]
    const r = results[0]
    if (r.error || r.signal) return { type: 'timeout', detail: String(r.error ?? r.signal) }
    if (norm(results[0].stdout) !== norm(results[1].stdout) || results[0].status !== results[1].status)
      return { type: 'flaky', detail: `${norm(results[0].stdout)}\n---\n${norm(results[1].stdout)}` }
    if (r.status !== 0) {
      const ex = /Exception in thread "[^"]*" ([\w.$]+)/.exec(r.stderr)?.[1]
      return ex
        ? { type: 'exception', name: ex, stdout: norm(r.stdout) }
        : { type: 'exit', detail: `exit ${r.status}: ${r.stderr.slice(0, 400)}` }
    }
    return { type: 'output', stdout: norm(r.stdout) }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

function matches(opt, o) {
  if (opt.compileError) return o.type === 'compileError'
  if (opt.exception) return o.type === 'exception' && (o.name === opt.exception || o.name.endsWith(`.${opt.exception}`))
  return o.type === 'output' && norm(opt.text) === o.stdout
}

const problems = []
let checked = 0
let concepts = 0
for (const f of files) {
  const bank = JSON.parse(fs.readFileSync(f, 'utf8'))
  const ids = new Set()
  for (const q of bank.questions) {
    if (only && q.id !== only) continue
    const where = `${path.basename(f)}:${q.id}`
    if (ids.has(q.id)) problems.push(`${where}: duplicate id`)
    ids.add(q.id)
    if (!Array.isArray(q.options) || q.options.length < 2) problems.push(`${where}: needs 2+ options`)
    if (!Array.isArray(q.answers) || !q.answers.length || q.answers.some((a) => !(a >= 0 && a < q.options.length)))
      problems.push(`${where}: bad answers`)
    if (!q.explanation || !/[ăâđêôơưĂÂĐÊÔƠƯẠ-ỹ]/.test(q.explanation)) problems.push(`${where}: explanation must be Vietnamese`)
    if (new Set(q.options.map((o) => o.text.trim())).size !== q.options.length) problems.push(`${where}: repeated option`)
    if (q.kind === 'concept') {
      concepts++
      continue
    }
    if (!q.code) {
      problems.push(`${where}: code question without code`)
      continue
    }
    const o = outcome(q.code)
    checked++
    if (o.type === 'timeout' || o.type === 'flaky' || o.type === 'exit') {
      problems.push(`${where}: ${o.type} – ${o.detail}`)
      continue
    }
    const hit = q.options.map((opt, i) => (matches(opt, o) ? i : -1)).filter((i) => i >= 0)
    const want = [...q.answers].sort()
    if (hit.length !== want.length || hit.some((h, i) => h !== want[i])) {
      const real =
        o.type === 'output'
          ? `prints ${JSON.stringify(o.stdout)}`
          : o.type === 'exception'
            ? `throws ${o.name}`
            : `does not compile: ${o.detail.split('\n')[0]}`
      problems.push(`${where}: answer key ${JSON.stringify(want)} but the program ${real} (matching options ${JSON.stringify(hit)})`)
    }
  }
}
console.log(`checked ${checked} code questions (+${concepts} concept questions) on JDK ${version}`)
if (problems.length) {
  console.log(problems.join('\n'))
  process.exit(1)
}
console.log('all answers verified')
