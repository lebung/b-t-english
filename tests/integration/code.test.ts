// Programming mode (Exercism Java track): map statuses and unlocking, placement, drafts, the Java runtime install
// (fake Adoptium), and – when a JDK 17+ is installed on this machine – real program runs and JUnit grading,
// including every exercise's reference solution passing its tests and the starter failing them.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Kernel } from '../../src/main/kernel'
import { TRACK } from '../../src/modules/code/main/content'
import { runJava } from '../../src/modules/code/main/runner'
import { majorOf, parseJavaVersion } from '../../src/modules/code/main/runtime'
import { CodeService, XP_BONUS, XP_PER_TASK } from '../../src/modules/code/main/service'
import type { ExerciseView, PlacementView, TrackFile, TrackOverview } from '../../src/modules/code/shared/track'
import type { JavaRuntimeStatus } from '../../src/modules/code/shared/types'
import { makeApp, makeKernel } from '../helpers/kernel'

// A JDK 17+ on PATH enables the tests that really run programs. `java` on PATH may be Oracle's javapath
// launcher: the tests use the real java.exe from java.home, like the app does.
const JAVA = (() => {
  const r = spawnSync('java', ['-XshowSettings:properties', '-version'], { encoding: 'utf8' })
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
  if (majorOf(parseJavaVersion(out)) < 17) return null
  const home = /^\s*java\.home = (.+)$/m.exec(out)?.[1]?.trim()
  return home ? path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java'
})()
const java = JAVA ?? 'java'

const first = TRACK.exercises[0]!
/** The reference solution in the place of the learner's files. */
const solutionOf = (slug: string): TrackFile[] => {
  const e = TRACK.exercises.find((x) => x.slug === slug)!
  return e.files.solution.map((f) => {
    const name = f.path.split('/').pop()
    return { path: f.path, content: e.files.exemplar.find((x) => x.path.endsWith(`/${name}`))?.content ?? f.content }
  })
}

describe('programming mode – map, placement and drafts', () => {
  it('starts with only the first exercise open and the placement offered', async () => {
    const { call } = await makeApp()
    const o = await call<TrackOverview>('code:overview')
    expect(o.placementDone).toBe(false)
    expect(o.next?.slug).toBe(first.slug)
    expect(o.exercises.filter((e) => e.status === 'open').map((e) => e.slug)).toEqual([first.slug])
    expect(o.progress).toMatchObject({ xp: 0, level: 1, done: 0, total: TRACK.exercises.length })
    expect(o.runtime.state).not.toBe('ready') // tests never use the developer's JDK
    expect(o.source.license).toBe('MIT')
  })

  it('the placement marks known exercises so the learner skips them', async () => {
    const { call } = await makeApp()
    const p = await call<PlacementView>('code:placement')
    expect(p.probes.length).toBeGreaterThanOrEqual(15)
    expect(p.probes.every((x) => x.step.lines.length >= 3)).toBe(true)
    const known = ['basics', 'booleans', 'if-else-statements', 'numbers', 'strings']
    const res = await call<{ known: string[]; skippedExercises: number }>('code:finishPlacement', {
      known: [...known, 'not-a-concept'],
    })
    expect(res.known).toEqual(known)
    expect(res.skippedExercises).toBeGreaterThanOrEqual(3)
    const o = await call<TrackOverview>('code:overview')
    expect(o.placementDone).toBe(true)
    expect(o.exercises.find((e) => e.slug === 'lasagna')?.status).toBe('known')
    expect(o.exercises.find((e) => e.slug === 'log-levels')?.status).toBe('known')
    expect(o.next?.slug).not.toBe('lasagna')
    expect(o.progress.known).toBe(res.skippedExercises)
    // "I'm new to Java" afterwards resets what is known
    await call('code:finishPlacement', { known: [] })
    expect((await call<TrackOverview>('code:overview')).progress.known).toBe(0)
  })

  it("keeps the learner's code as a draft and can reset to the starter", async () => {
    const { call } = await makeApp()
    const view = await call<ExerciseView>('code:exercise', { slug: first.slug })
    expect(view.translated).toBe(true)
    expect(view.tasks.length).toBe(first.tasks.length)
    expect(view.docs.instructions).not.toBe(view.docsEn.instructions)
    const edited = view.files.map((f) => ({ ...f, content: `${f.content}\n// my work` }))
    await call('code:saveDraft', { slug: first.slug, files: [...edited, { path: '../evil.java', content: 'x' }] })
    const again = await call<ExerciseView>('code:exercise', { slug: first.slug })
    expect(again.files.map((f) => f.content)).toEqual(edited.map((f) => f.content))
    expect(again.files.map((f) => f.path)).toEqual(first.files.solution.map((f) => f.path))
    const reset = await call<TrackFile[]>('code:resetDraft', { slug: first.slug })
    expect(reset).toEqual(first.files.solution)
    expect((await call<ExerciseView>('code:exercise', { slug: first.slug })).files).toEqual(first.files.solution)
  })

  it('unknown exercises are user errors; grading without Java explains how to install it', async () => {
    const { router } = await makeApp()
    expect(await router.dispatch('code:exercise', { slug: 'nope' })).toMatchObject({
      ok: false,
      error: { code: 'not_found' },
    })
    const g = await router.dispatch('code:grade', { slug: first.slug, files: [] })
    expect(g).toMatchObject({ ok: false, error: { code: 'java_missing' } })
  })

  it('the AI tutor explains a failure (mock provider)', async () => {
    const { call } = await makeApp({ mockAi: true })
    const res = await call<{ explanationVi: string; hint: string }>('code:explain', {
      slug: first.slug,
      code: 'public class Lasagna {}',
      problem: 'Task 1 – Implemented the expectedMinutesInOven method: Method expectedMinutesInOven must be created',
    })
    expect(res.explanationVi.length).toBeGreaterThan(10)
    expect(res.hint.length).toBeGreaterThan(0)
  })
})

describe('programming mode – Java runtime install', () => {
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
    expect(svc.installRuntime().state).toBe('installing')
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

describe.skipIf(!JAVA)('programming mode – running and grading Java (JDK on this machine)', () => {
  it('runs single-file programs: input, compile errors, endless loops, output flood, UTF-8', async () => {
    const hello = await runJava(
      java,
      'public class Main { public static void main(String[] a) { System.out.println("Xin chào"); } }',
    )
    expect(hello).toMatchObject({ ok: true, exitCode: 0 })
    expect(hello.stdout.trim()).toBe('Xin chào')
    const broken = await runJava(
      java,
      'public class Main {\n  public static void main(String[] a) {\n    System.out.println("x")\n  }\n}',
    )
    expect(broken.compileErrors).toEqual([{ line: 3, message: "';' expected" }])
    const echo = await runJava(
      java,
      'import java.util.Scanner;\npublic class Main { public static void main(String[] a) { Scanner s = new Scanner(System.in); double d = s.nextDouble(); System.out.println(d * 2); } }',
      { stdin: '1.5\n' },
    )
    expect(echo.stdout.trim()).toBe('3.0') // en-US number format even on a Vietnamese Windows
    const loop = await runJava(java, 'public class Main { public static void main(String[] a) { while (true) {} } }', {
      timeoutMs: 3000,
    })
    expect(loop).toMatchObject({ ok: false, timedOut: true })
    const flood = await runJava(
      java,
      'public class Main { public static void main(String[] a) { while (true) System.out.println("spam"); } }',
      { maxOutput: 4096 },
    )
    expect(flood.truncated).toBe(true)
  }, 60_000)

  it('grades per task, completes once with programming XP, and the next exercise opens', async () => {
    const { kernel } = await makeKernel()
    const svc = new CodeService(kernel as Kernel, { ignoreSystem: false })
    expect((await svc.runtimeStatus()).state).toBe('ready')

    const starter = await svc.grade(first.slug, first.files.solution)
    expect(starter.compiled).toBe(true)
    expect(starter.allPassed).toBe(false)
    expect(starter.tasks.map((t) => t.passed)).toEqual(first.tasks.map(() => false))
    expect(starter.completed).toBeNull()

    const broken = await svc.grade(first.slug, [
      { path: first.files.solution[0]!.path, content: 'public class Lasagna {' },
    ])
    expect(broken.compiled).toBe(false)
    expect(broken.compileErrors[0]).toMatchObject({ file: first.files.solution[0]!.path })

    const xpBefore = Number(kernel.db.value('SELECT COALESCE(SUM(amount), 0) FROM xp_events'))
    const ok = await svc.grade(first.slug, solutionOf(first.slug), 300)
    expect(ok.allPassed).toBe(true)
    expect(ok.tasks.every((t) => t.passed)).toBe(true)
    expect(ok.completed?.xp).toBe(XP_PER_TASK * first.tasks.length + XP_BONUS)
    expect(ok.completed?.next).not.toBeNull()
    // programming XP is its own; English XP is untouched, and the day counts for the shared streak
    expect(Number(kernel.db.value('SELECT COALESCE(SUM(amount), 0) FROM xp_events'))).toBe(xpBefore)
    expect(kernel.db.value("SELECT COUNT(*) FROM activity_log WHERE module = 'code'")).toBe(1)
    expect(svc.progress()).toMatchObject({ done: 1, xp: ok.completed?.xp })

    const again = await svc.grade(first.slug, solutionOf(first.slug))
    expect(again.completed).toBeNull()
    expect(svc.progress().xp).toBe(ok.completed?.xp)
    const o = svc.overview()
    expect(o.exercises.find((e) => e.slug === first.slug)?.status).toBe('done')
    expect(o.exercises.filter((e) => e.status === 'open').length).toBeGreaterThan(0)
  }, 120_000)

  it('every exercise: the reference solution passes all tests and the starter does not', async () => {
    const { kernel } = await makeKernel()
    const svc = new CodeService(kernel as Kernel, { ignoreSystem: false })
    const problems: string[] = []
    for (const e of TRACK.exercises) {
      const ok = await svc.grade(e.slug, solutionOf(e.slug))
      if (!ok.allPassed)
        problems.push(
          `${e.slug}: reference fails (${ok.compileErrors[0]?.message ?? ok.tasks.find((t) => !t.passed)?.title})`,
        )
      const no = await svc.grade(e.slug, e.files.solution)
      if (no.allPassed) problems.push(`${e.slug}: starter already passes`)
    }
    expect(problems).toEqual([])
  }, 600_000)
})
