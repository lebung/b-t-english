// Code module (learn Java): course progress and unlocking, XP, terms → vocabulary, the Java runtime install
// (fake Adoptium), and – when a JDK 17+ is installed on this machine – real program runs and every bundled
// program/solution of the course.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Kernel } from '../../src/main/kernel'
import { CodeService } from '../../src/modules/code/main/service'
import { runJava } from '../../src/modules/code/main/runner'
import { majorOf, parseJavaVersion } from '../../src/modules/code/main/runtime'
import { outputsMatch } from '../../src/modules/code/shared/check'
import { COURSE } from '../../src/modules/code/shared/course'
import type { CodeOverview, JavaRuntimeStatus } from '../../src/modules/code/shared/types'
import { makeApp, makeKernel } from '../helpers/kernel'

const first = COURSE[0]!.lessons[0]!
const second = COURSE[0]!.lessons[1]!

// A JDK 17+ on PATH enables the tests that really run programs. `java` on PATH may be Oracle's javapath
// launcher: the tests use the real java.exe from java.home, like the app does.
const JAVA = (() => {
  const r = spawnSync('java', ['-XshowSettings:properties', '-version'], { encoding: 'utf8' })
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
  if (majorOf(parseJavaVersion(out)) < 17) return null
  const home = /^\s*java\.home = (.+)$/m.exec(out)?.[1]?.trim()
  return home ? path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java'
})()
const HAS_JAVA = JAVA !== null
const java = JAVA ?? 'java'

describe('code module – course and progress', () => {
  it('opens lessons one after another, records attempts and awards XP once per new lesson', async () => {
    const { call, kernel } = await makeApp()
    const o1 = await call<CodeOverview>('code:overview')
    expect(o1.totals.done).toBe(0)
    expect(o1.next?.id).toBe(first.id)
    const lessons = o1.chapters[0]!.lessons
    expect(lessons[0]!.status).toBe('new')
    expect(lessons.slice(1).every((l) => l.status === 'locked')).toBe(true)
    expect(o1.runtime.state).not.toBe('ready') // tests never use the developer's JDK

    const practice = first.steps.filter((s) => s.kind !== 'explain')
    const res = await call<{ score: number; firstTime: boolean; reward: { xpGained: number }; next: { id: string } }>(
      'code:complete',
      {
        lessonId: first.id,
        durationSec: 300,
        steps: practice.map((s, i) => ({ stepId: s.id, solved: true, firstTry: i > 0 })),
      },
    )
    expect(res.firstTime).toBe(true)
    expect(res.score).toBeCloseTo((practice.length - 1) / practice.length, 2)
    expect(res.reward.xpGained).toBeGreaterThanOrEqual(20)
    expect(res.next.id).toBe(second.id)

    const o2 = await call<CodeOverview>('code:overview')
    expect(o2.totals.done).toBe(1)
    expect(o2.chapters[0]!.lessons[1]!.status).toBe('new')
    expect(o2.next?.id).toBe(second.id)

    // practising again is fine but earns a small fixed amount
    const again = await call<{ firstTime: boolean; reward: { xpGained: number }; best: number }>('code:complete', {
      lessonId: first.id,
      steps: practice.map((s) => ({ stepId: s.id, solved: true, firstTry: true })),
    })
    expect(again.firstTime).toBe(false)
    expect(again.reward.xpGained).toBe(5)
    expect(again.best).toBe(1)
    // attempts are ordinary lesson_attempts rows, so they sync to the learner's other PCs
    expect(kernel.db.value("SELECT COUNT(*) FROM lesson_attempts WHERE module = 'code'")).toBe(2)
    // steps that are not part of the lesson are ignored
    const fake = await call<{ score: number }>('code:complete', {
      lessonId: second.id,
      steps: [{ stepId: 'not-a-step', solved: true, firstTry: true }],
    })
    expect(fake.score).toBe(0)
  })

  it('saves the lesson terms to the vocabulary bank once', async () => {
    const { call, kernel } = await makeApp()
    const r1 = await call<{ saved: number; total: number }>('code:saveTerms', { lessonId: first.id })
    expect(r1.total).toBe(first.terms.length)
    expect(r1.saved).toBe(first.terms.length)
    const r2 = await call<{ saved: number }>('code:saveTerms', { lessonId: first.id })
    expect(r2.saved).toBe(0)
    const t = first.terms[0]!
    expect(kernel.db.value('SELECT meaning_vi FROM vocabulary WHERE word = ?', [t.en])).toBe(t.vi)
  })

  it('unknown lessons and steps are user errors; running without Java explains how to install it', async () => {
    const { router } = await makeApp()
    expect(await router.dispatch('code:lesson', { id: 'nope' })).toMatchObject({
      ok: false,
      error: { code: 'not_found' },
    })
    const run = await router.dispatch('code:run', { code: 'public class Main {}' })
    expect(run).toMatchObject({ ok: false, error: { code: 'java_missing' } })
    const explainStep = first.steps.find((s) => s.kind === 'explain')!
    const chk = await router.dispatch('code:check', { lessonId: first.id, stepId: explainStep.id, code: 'x' })
    expect(chk).toMatchObject({ ok: false, error: { code: 'invalid_input' } })
  })

  it('the AI tutor explains a failed program (mock provider)', async () => {
    const { call } = await makeApp({ mockAi: true })
    const res = await call<{ explanationVi: string; hint: string }>('code:explain', {
      lessonId: first.id,
      code: 'public class Main { public static void main(String[] a) { System.out.println("x") } }',
      problem: "Compile error at line 1: ';' expected",
    })
    expect(res.explanationVi).toMatch(/';' expected/)
    expect(res.hint.length).toBeGreaterThan(0)
  })
})

describe('code module – Java runtime install', () => {
  const meta = (checksum: string) =>
    JSON.stringify([
      {
        binary: { package: { link: 'https://example.test/jdk.zip', checksum, size: 3 } },
        version: { openjdk_version: '21.0.13' },
      },
    ])

  async function installWith(fetchImpl: typeof fetch): Promise<JavaRuntimeStatus> {
    const { kernel } = await makeKernel()
    const svc = new CodeService(kernel as Kernel, { fetchImpl, ignoreSystem: true })
    expect((await svc.runtimeStatus()).state).toBe('missing')
    const started = svc.installRuntime()
    expect(started.state).toBe('installing')
    await svc.runtime.install()
    return svc.runtime.status()
  }

  it('refuses a download whose SHA-256 does not match', async () => {
    const st = await installWith((async (url: string | URL | Request) => {
      if (String(url).includes('api.adoptium.net')) return new Response(meta('00'.repeat(32)))
      return new Response('abc')
    }) as typeof fetch)
    expect(st).toMatchObject({ state: 'error', source: null })
    expect(st.error).toMatch(/SHA-256 không khớp/)
  })

  it('reports a missing Internet connection in plain words', async () => {
    const st = await installWith((() => Promise.reject(new TypeError('fetch failed'))) as typeof fetch)
    expect(st).toMatchObject({ state: 'error' })
    expect(st.error).toMatch(/Internet/)
  })
})

describe.skipIf(!HAS_JAVA)('code module – running Java (JDK on this machine)', () => {
  it('runs, compiles with errors, reads input, stops endless loops and keeps UTF-8', async () => {
    const hello = await runJava(
      java,
      'public class Main { public static void main(String[] a) { System.out.println("Xin chào"); } }',
    )
    expect(hello).toMatchObject({ ok: true, exitCode: 0, compileErrors: [] })
    expect(hello.stdout.trim()).toBe('Xin chào')

    const broken = await runJava(
      java,
      'public class Main {\n  public static void main(String[] a) {\n    System.out.println("x")\n  }\n}',
    )
    expect(broken.ok).toBe(false)
    expect(broken.compileErrors).toEqual([{ line: 3, message: "';' expected" }])

    const echo = await runJava(
      java,
      'import java.util.Scanner;\npublic class Main { public static void main(String[] a) { Scanner s = new Scanner(System.in); int n = s.nextInt(); System.out.println(n * 2); } }',
      { stdin: '21\n' },
    )
    expect(echo.stdout.trim()).toBe('42')

    const crash = await runJava(
      java,
      'public class Main { public static void main(String[] a) { int z = 0; System.out.println(1 / z); } }',
    )
    expect(crash.ok).toBe(false)
    expect(crash.stderr).toMatch(/ArithmeticException/)

    const loop = await runJava(java, 'public class Main { public static void main(String[] a) { while (true) {} } }', {
      timeoutMs: 3000,
    })
    expect(loop).toMatchObject({ ok: false, timedOut: true })

    const flood = await runJava(
      java,
      'public class Main { public static void main(String[] a) { while (true) System.out.println("spam spam spam"); } }',
      { maxOutput: 4096 },
    )
    expect(flood.truncated).toBe(true)
    expect(flood.stdout.length).toBeLessThanOrEqual(4096)
  }, 60_000)

  it('every bundled program and solution behaves as the lesson says', async () => {
    const problems: string[] = []
    const run = (code: string, stdin?: string) => runJava(java, code, { stdin })
    for (const ch of COURSE)
      for (const l of ch.lessons)
        for (const s of l.steps) {
          const where = `${l.id}/${s.id}`
          if (s.kind === 'explain' && s.code && s.runnable) {
            const r = await run(s.code)
            if (!r.ok) problems.push(`${where}: example does not run (${r.stderr.slice(0, 200)})`)
          } else if (s.kind === 'predict') {
            const r = await run(s.code, s.stdin)
            if (!outputsMatch(s.options[s.answer] ?? '', r.stdout)) problems.push(`${where}: predicted output differs`)
            // no distractor may also be the real output
            if (s.options.some((o, i) => i !== s.answer && outputsMatch(o, r.stdout)))
              problems.push(`${where}: ambiguous`)
          } else if (s.kind === 'fix') {
            const good = await run(s.solution, s.stdin)
            if (!good.ok || !outputsMatch(s.expectedOutput, good.stdout)) problems.push(`${where}: solution fails`)
            const bad = await run(s.code, s.stdin)
            if (bad.ok && outputsMatch(s.expectedOutput, bad.stdout))
              problems.push(`${where}: buggy code already works`)
          } else if (s.kind === 'write') {
            const starter = await run(s.starter, s.tests[0]?.stdin)
            if (starter.compileErrors.length) problems.push(`${where}: starter does not compile`)
            for (const [i, t] of s.tests.entries()) {
              const r = await run(s.solution, t.stdin)
              if (!r.ok || !outputsMatch(t.output, r.stdout)) problems.push(`${where}: solution fails test ${i + 1}`)
            }
          }
        }
    expect(problems).toEqual([])
  }, 600_000)

  it('checks a write step through the service: the solution passes, the starter does not', async () => {
    const { kernel } = await makeKernel()
    const svc = new CodeService(kernel as Kernel, { ignoreSystem: false })
    expect((await svc.runtimeStatus()).state).toBe('ready')
    const lesson = COURSE.flatMap((c) => c.lessons).find((l) => l.steps.some((s) => s.kind === 'write'))!
    const step = lesson.steps.find((s) => s.kind === 'write')!
    if (step.kind !== 'write') throw new Error('unreachable')
    const ok = await svc.check(lesson.id, step.id, step.solution)
    expect(ok.passed).toBe(true)
    expect(ok.tests).toHaveLength(step.tests.length)
    const no = await svc.check(lesson.id, step.id, step.starter)
    expect(no.passed).toBe(false)
  }, 120_000)
})
