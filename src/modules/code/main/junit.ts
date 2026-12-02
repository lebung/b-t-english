// Grades an Exercism-style exercise: the learner's solution files + the track's JUnit 5 / AssertJ tests are
// compiled with javac and run with the JUnit Platform console launcher (bundled in resources/java-lib). Results
// come back per test, grouped by the `@Tag("task:n")` the tests carry, with the test's @DisplayName.
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { CompileError } from '../shared/types'

export const JUNIT_JAR = 'junit-platform-console-standalone-1.10.0.jar'
export const TEST_LIBS = ['assertj-core-3.25.1.jar', 'byte-buddy-1.14.11.jar']
export const GRADE_TIMEOUT_MS = 30_000

export interface SourceFile {
  /** Path relative to the exercise root, e.g. src/main/java/Lasagna.java */
  path: string
  content: string
}

export interface TestResult {
  method: string
  name: string
  task: number | null
  passed: boolean
  message: string | null
}

export interface GradeResult {
  compiled: boolean
  /** Errors in the learner's files (line numbers are in those files). */
  compileErrors: (CompileError & { file: string })[]
  tests: TestResult[]
  timedOut: boolean
  /** Text the learner's code printed while the tests ran. */
  output: string
  ms: number
}

/** `@Tag("task:2") @DisplayName("…") public void name()` → method → { task, name }. */
export function testIndex(testSource: string): Map<string, { task: number | null; name: string }> {
  const out = new Map<string, { task: number | null; name: string }>()
  const re = /((?:\s*@[A-Za-z.]+(?:\([^)]*\))?\s*)+)\s*(?:public\s+)?void\s+(\w+)\s*\(/g
  for (let m = re.exec(testSource); m; m = re.exec(testSource)) {
    const ann = m[1] ?? ''
    if (!/@(?:Test|ParameterizedTest)\b/.test(ann)) continue
    const task = /@Tag\("task:(\d+)"\)/.exec(ann)?.[1]
    const name = /@DisplayName\("((?:\\.|[^"\\])*)"\)/.exec(ann)?.[1]?.replace(/\\"/g, '"')
    out.set(m[2] ?? '', { task: task ? Number(task) : null, name: name ?? m[2] ?? '' })
  }
  return out
}

const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&')

/** Parses JUnit's legacy XML report into method → passed / failure message. */
export function parseJunitXml(xml: string): Map<string, { passed: boolean; message: string | null }> {
  const out = new Map<string, { passed: boolean; message: string | null }>()
  const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const attrs = m[1] ?? ''
    const name = /\bname="([^"]*)"/.exec(attrs)?.[1] ?? ''
    const method = unescapeXml(name).replace(/\(.*\)$/, '')
    const body = m[3] ?? ''
    const fail = /<(failure|error)\b([^>]*)>([\s\S]*?)<\/\1>|<(failure|error)\b([^>]*)\/>/.exec(body)
    const skipped = /<skipped\b/.test(body)
    if (!fail) {
      const prev = out.get(method)
      out.set(method, {
        passed: !skipped && (prev?.passed ?? true),
        message: skipped ? 'skipped' : (prev?.message ?? null),
      })
      continue
    }
    const msgAttr = /\bmessage="([^"]*)"/.exec(fail[2] ?? fail[5] ?? '')?.[1]
    const text = unescapeXml(msgAttr ?? (fail[3] ?? '').split('\n')[0] ?? '').trim()
    out.set(method, { passed: false, message: text || 'Test failed' })
  }
  return out
}

/** `src/main/java/Lasagna.java:12: error: ';' expected` with the temp folder prefix removed. */
export function parseJavacErrors(stderr: string, root: string): (CompileError & { file: string })[] {
  const out: (CompileError & { file: string })[] = []
  const norm = (p: string) => path.relative(root, path.resolve(root, p)).split(path.sep).join('/')
  for (const line of stderr.replace(/\r\n?/g, '\n').split('\n')) {
    const m = /^(.+?\.java):(\d+): error: (.*)$/.exec(line)
    if (m) out.push({ file: norm(m[1] ?? ''), line: Number(m[2]), message: m[3]?.trim() ?? '' })
  }
  return out
}

function run(
  file: string,
  args: string[],
  opts: { cwd: string; timeoutMs: number },
): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    const env: NodeJS.ProcessEnv = {}
    for (const k of ['SystemRoot', 'SYSTEMROOT', 'windir', 'TEMP', 'TMP', 'PATH', 'Path', 'PATHEXT']) {
      if (process.env[k] !== undefined) env[k] = process.env[k]
    }
    const child = spawn(file, args, { cwd: opts.cwd, env, windowsHide: true })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let done = false
    const cap = (s: string, c: Buffer) => (s.length > 256 * 1024 ? s : s + c.toString('utf8'))
    child.stdout.on('data', (c: Buffer) => (stdout = cap(stdout, c)))
    child.stderr.on('data', (c: Buffer) => (stderr = cap(stderr, c)))
    const finish = (code: number | null) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve({ code, stdout, stderr, timedOut })
    }
    const timer = setTimeout(() => {
      timedOut = true
      if (process.platform === 'win32' && child.pid) {
        execFile(
          path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'),
          ['/PID', String(child.pid), '/T', '/F'],
          { windowsHide: true },
          () => undefined,
        )
      }
      child.kill('SIGKILL')
    }, opts.timeoutMs)
    child.on('error', (err) => {
      stderr += String(err)
      finish(null)
    })
    child.on('close', finish)
    child.on('exit', (code) => setTimeout(() => finish(code), 2000).unref())
  })
}

const JVM_FLAGS = [
  '-Xmx384m',
  '-XX:+UseSerialGC',
  '-XX:TieredStopAtLevel=1',
  '-Dfile.encoding=UTF-8',
  '-Dstdout.encoding=UTF-8',
  '-Duser.language=en',
  '-Duser.country=US',
  '-Duser.language.format=en',
  '-Duser.country.format=US',
]

/**
 * Compiles `files` (solution + tests + helpers) and runs every test class. `javaPath` is the JDK's java
 * executable; javac sits next to it.
 */
export async function grade(
  javaPath: string,
  libDir: string,
  files: SourceFile[],
  testClasses: string[],
  opts: { workRoot?: string; timeoutMs?: number } = {},
): Promise<GradeResult> {
  const started = Date.now()
  const root = opts.workRoot ?? os.tmpdir()
  fs.mkdirSync(root, { recursive: true })
  const dir = fs.mkdtempSync(path.join(root, 'bt-grade-'))
  const javac = path.join(path.dirname(javaPath), process.platform === 'win32' ? 'javac.exe' : 'javac')
  const sep = process.platform === 'win32' ? ';' : ':'
  const libs = [JUNIT_JAR, ...TEST_LIBS].map((j) => path.join(libDir, j))
  try {
    for (const lib of libs) if (!fs.existsSync(lib)) throw new Error(`missing test library ${path.basename(lib)}`)
    const sources: string[] = []
    for (const f of files) {
      if (f.path.includes('..') || path.isAbsolute(f.path)) throw new Error(`bad file path ${f.path}`)
      const p = path.join(dir, f.path)
      fs.mkdirSync(path.dirname(p), { recursive: true })
      fs.writeFileSync(p, f.content, 'utf8')
      sources.push(f.path)
    }
    const out = path.join(dir, 'out')
    fs.mkdirSync(out)
    const argFile = path.join(dir, 'sources.txt')
    fs.writeFileSync(argFile, sources.map((s) => `"${s.replace(/\\/g, '/')}"`).join('\n'), 'utf8')
    const timeoutMs = opts.timeoutMs ?? GRADE_TIMEOUT_MS
    const compile = await run(
      javac,
      ['-J-Duser.language=en', '-encoding', 'UTF-8', '-nowarn', '-cp', libs.join(sep), '-d', out, `@${argFile}`],
      { cwd: dir, timeoutMs },
    )
    if (compile.code !== 0 || compile.timedOut) {
      const errors = parseJavacErrors(`${compile.stdout}\n${compile.stderr}`, dir)
      return {
        compiled: false,
        compileErrors: errors.length
          ? errors
          : [
              {
                file: '',
                line: null,
                message: (compile.stderr || compile.stdout || 'compilation failed').slice(0, 400),
              },
            ],
        tests: [],
        timedOut: compile.timedOut,
        output: '',
        ms: Date.now() - started,
      }
    }
    const reports = path.join(dir, 'reports')
    const exec = await run(
      javaPath,
      [
        ...JVM_FLAGS,
        '-jar',
        libs[0] as string,
        'execute',
        '--disable-banner',
        '--disable-ansi-colors',
        '--details=none',
        '--class-path',
        [out, ...libs.slice(1)].join(sep),
        ...testClasses.map((c) => `--select-class=${c}`),
        `--reports-dir=${reports}`,
      ],
      { cwd: dir, timeoutMs },
    )
    const results = new Map<string, { passed: boolean; message: string | null }>()
    if (fs.existsSync(reports)) {
      for (const f of fs.readdirSync(reports).filter((x) => x.endsWith('.xml'))) {
        for (const [k, v] of parseJunitXml(fs.readFileSync(path.join(reports, f), 'utf8'))) results.set(k, v)
      }
    }
    const index = new Map<string, { task: number | null; name: string }>()
    for (const f of files) if (/Test\.java$/.test(f.path)) for (const [k, v] of testIndex(f.content)) index.set(k, v)
    const tests: TestResult[] = [...index.entries()].map(([method, meta]) => {
      const r = results.get(method)
      return {
        method,
        name: meta.name,
        task: meta.task,
        passed: !!r?.passed && !exec.timedOut,
        message: r ? r.message : exec.timedOut ? 'timeout' : 'not run',
      }
    })
    return {
      compiled: true,
      compileErrors: [],
      tests,
      timedOut: exec.timedOut,
      output: exec.stdout.slice(0, 16 * 1024),
      ms: Date.now() - started,
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
