// Runs one learner program with a JDK's single-file source launcher (`java Main.java`): compiled in memory,
// no build step. Each run gets its own temp folder, a small heap, a time limit and an output cap, and runs one
// at a time. The program is the learner's own code running with their own rights, as in any IDE; the limits
// only keep a mistake (an endless loop, a huge print) from freezing the app.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { CompileError, RunResult } from '../shared/types'

export const RUN_TIMEOUT_MS = 10_000
export const MAX_OUTPUT = 64 * 1024

export interface RunOptions {
  stdin?: string
  timeoutMs?: number
  maxOutput?: number
  /** Parent folder for the per-run temp folders (default: the OS temp folder). */
  workRoot?: string
}

/** JVM flags: small heap and fast start-up (C1 only); UTF-8 everywhere so Vietnamese text survives. */
export const JVM_ARGS = [
  '-Xmx256m',
  '-Xss4m',
  '-XX:+UseSerialGC',
  '-XX:TieredStopAtLevel=1',
  '-Xshare:auto',
  '-Dfile.encoding=UTF-8',
  '-Dstdout.encoding=UTF-8',
  '-Dstderr.encoding=UTF-8',
  '-Dsun.stdout.encoding=UTF-8',
  '-Dsun.stderr.encoding=UTF-8',
  '-Duser.language=en',
  '-Duser.country=US',
  // On a Vietnamese Windows the *format* locale is vi-VN, where Scanner.nextDouble() rejects "1.6" (it expects
  // "1,6"); lessons use the standard dot.
  '-Duser.language.format=en',
  '-Duser.country.format=US',
]

/** `Main.java:3: error: ';' expected` lines from the source launcher's compiler output. */
export function parseCompileErrors(stderr: string): CompileError[] {
  const out: CompileError[] = []
  for (const line of stderr.replace(/\r\n?/g, '\n').split('\n')) {
    const m = /^\S*?\.java:(\d+): error: (.*)$/.exec(line)
    if (m) out.push({ line: Number(m[1]), message: m[2]?.trim() ?? '' })
  }
  if (!out.length && /error: compilation failed/.test(stderr)) {
    const first = stderr.split(/\r?\n/).find((l) => /error/i.test(l) && !/compilation failed/.test(l))
    out.push({ line: null, message: (first ?? 'compilation failed').replace(/^error:\s*/, '') })
  }
  return out
}

/** Minimal environment: no inherited secrets (GH_TOKEN, API keys) reach the learner's program. */
function childEnv(): NodeJS.ProcessEnv {
  const keep = ['SystemRoot', 'SYSTEMROOT', 'windir', 'TEMP', 'TMP', 'PATH', 'Path', 'PATHEXT', 'COMSPEC', 'HOME']
  const env: NodeJS.ProcessEnv = {}
  for (const k of keep) if (process.env[k] !== undefined) env[k] = process.env[k]
  return env
}

/**
 * Stops the program and everything it started. On Windows `java` on PATH may be Oracle's javapath launcher,
 * which starts the real java.exe as a child: killing only the launcher would leave an endless loop running.
 */
function killTree(child: ChildProcess) {
  if (process.platform === 'win32' && child.pid) {
    const taskkill = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe')
    execFile(taskkill, ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => undefined)
  }
  child.kill('SIGKILL')
}

let queue: Promise<unknown> = Promise.resolve()

/** Runs `code` with the `java` executable at `javaPath`. Runs are queued (one JVM at a time). */
export function runJava(javaPath: string, code: string, opts: RunOptions = {}): Promise<RunResult> {
  const job = queue.then(
    () => runNow(javaPath, code, opts),
    () => runNow(javaPath, code, opts),
  )
  queue = job.catch(() => undefined)
  return job
}

async function runNow(javaPath: string, code: string, opts: RunOptions): Promise<RunResult> {
  const started = Date.now()
  const root = opts.workRoot ?? os.tmpdir()
  fs.mkdirSync(root, { recursive: true })
  const dir = fs.mkdtempSync(path.join(root, 'bt-java-'))
  const maxOutput = opts.maxOutput ?? MAX_OUTPUT
  try {
    fs.writeFileSync(path.join(dir, 'Main.java'), code, 'utf8')
    return await new Promise<RunResult>((resolve) => {
      let stdout = ''
      let stderr = ''
      let truncated = false
      let timedOut = false
      let settled = false
      const child = spawn(javaPath, [...JVM_ARGS, 'Main.java'], {
        cwd: dir,
        env: childEnv(),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      const take = (cur: string, chunk: Buffer): string => {
        if (cur.length >= maxOutput) {
          truncated = true
          return cur
        }
        const next = cur + chunk.toString('utf8')
        if (next.length > maxOutput) {
          truncated = true
          killTree(child)
          return next.slice(0, maxOutput)
        }
        return next
      }
      child.stdout.on('data', (c: Buffer) => (stdout = take(stdout, c)))
      child.stderr.on('data', (c: Buffer) => (stderr = take(stderr, c)))
      const timer = setTimeout(() => {
        timedOut = true
        killTree(child)
      }, opts.timeoutMs ?? RUN_TIMEOUT_MS)
      const finish = (exitCode: number | null, spawnError?: Error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        const compileErrors = spawnError ? [] : parseCompileErrors(stderr)
        resolve({
          ok: !spawnError && !timedOut && !truncated && exitCode === 0 && !compileErrors.length,
          compileErrors,
          stdout,
          stderr: spawnError ? `Không chạy được Java: ${spawnError.message}` : stderr,
          exitCode,
          timedOut,
          truncated,
          ms: Date.now() - started,
        })
      }
      child.on('error', (err) => finish(null, err))
      child.on('close', (code) => finish(code))
      // A grandchild that survived could keep the pipes (and so 'close') open: never wait more than 2 s after exit.
      child.on('exit', (code) => setTimeout(() => finish(code), 2000).unref())
      child.stdin.on('error', () => undefined) // the program may exit without reading its input
      child.stdin.end(opts.stdin ?? '')
    })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
