// Phase 5 (programming): the Exercism Java practice exercises – listed easiest first, unlocked by the concepts they
// need, opened in the same editor with one goal (pass every test), and – when a JDK 17+ is installed – graded with
// difficulty-based XP. Set LQ_TEST_PRACTICE_ALL=1 to also check every reference solution (takes several minutes).
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Kernel } from '../../src/main/kernel'
import { PRACTICE, TRACK } from '../../src/modules/code/main/content'
import { grade } from '../../src/modules/code/main/junit'
import { majorOf, parseJavaVersion } from '../../src/modules/code/main/runtime'
import { CodeService, practiceXp } from '../../src/modules/code/main/service'
import type { ExerciseView, TrackFile, TrackOverview } from '../../src/modules/code/shared/track'
import { makeApp, makeKernel } from '../helpers/kernel'

const JAVA = (() => {
  const r = spawnSync('java', ['-XshowSettings:properties', '-version'], { encoding: 'utf8' })
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
  return majorOf(parseJavaVersion(out)) >= 17 && /^\s*java\.home = /m.test(out)
})()

/** The reference solution in the place of the learner's files (matched by file name). */
const referenceOf = (slug: string): TrackFile[] => {
  const p = PRACTICE.find((x) => x.slug === slug)!
  return p.files.solution.map((f) => {
    const name = f.path.split('/').pop()
    return { path: f.path, content: p.files.exemplar.find((x) => x.path.endsWith(`/${name}`))?.content ?? f.content }
  })
}

/**
 * Reference-solution classes beyond the learner's files (e.g. bowling's Frame). The learner can write such helpers
 * inside their own file; the reference keeps them separate, so it is graded with them added.
 */
const extrasOf = (slug: string): TrackFile[] => {
  const p = PRACTICE.find((x) => x.slug === slug)!
  const names = new Set([...p.files.solution, ...p.files.editor].map((f) => f.path.split('/').pop()))
  return p.files.exemplar
    .filter((x) => !names.has(x.path.split('/').pop()))
    .map((x) => ({ path: `src/main/java/${x.path.split('/').pop()}`, content: x.content }))
}

describe('programming mode – practice exercises', () => {
  it('lists every practice exercise easiest first; only those whose concepts are known are open', async () => {
    const { call } = await makeApp()
    const o = await call<TrackOverview>('code:overview')
    expect(o.practice.length).toBe(PRACTICE.length)
    expect(o.practice.map((p) => p.difficulty)).toEqual([...o.practice.map((p) => p.difficulty)].sort((a, b) => a - b))
    expect(o.practice[0]?.slug).toBe('hello-world')
    const open = o.practice.filter((p) => p.status === 'open').map((p) => p.slug)
    expect(open).toContain('hello-world')
    expect(o.practice.find((p) => p.slug === 'leap')?.status).toBe('locked')
    expect(o.progress).toMatchObject({ practiceDone: 0, practiceTotal: PRACTICE.length })
    // practice exercises never count as "already known" and never change the concept-course numbers
    expect(o.progress.total).toBe(TRACK.exercises.length)

    // knowing the concepts (placement) opens the practice exercises that need them
    await call('code:finishPlacement', { known: ['basics', 'booleans', 'numbers'] })
    const after = await call<TrackOverview>('code:overview')
    expect(after.practice.find((p) => p.slug === 'leap')?.status).toBe('open')
    expect(after.practice.find((p) => p.slug === 'two-fer')?.status).toBe('locked')
  })

  it('opens a practice exercise as one goal, in Vietnamese, with its difficulty', async () => {
    const { call } = await makeApp()
    const v = await call<ExerciseView>('code:exercise', { slug: 'leap' })
    expect(v).toMatchObject({ kind: 'practice', difficulty: 1, translated: true })
    expect(v.tasks).toHaveLength(1)
    expect(v.docs.instructions).toMatch(/[ăâđêôơư]/)
    expect(v.docsEn.instructions).toMatch(/leap year/i)
    expect(v.files.map((f) => f.path)).toEqual(
      PRACTICE.find((p) => p.slug === 'leap')!.files.solution.map((f) => f.path),
    )
    const concept = await call<ExerciseView>('code:exercise', { slug: TRACK.exercises[0]!.slug })
    expect(concept).toMatchObject({ kind: 'concept', difficulty: null })
    // drafts work the same way
    await call('code:saveDraft', { slug: 'leap', files: [{ path: v.files[0]!.path, content: 'class Leap {}' }] })
    expect((await call<ExerciseView>('code:exercise', { slug: 'leap' })).files[0]?.content).toBe('class Leap {}')
  })
})

describe.skipIf(!JAVA)('programming mode – grading practice exercises (JDK on this machine)', () => {
  it('passes every test once for difficulty-based XP, then points to the next practice exercise', async () => {
    const { kernel } = await makeKernel()
    const svc = new CodeService(kernel as Kernel, { ignoreSystem: false })
    expect((await svc.runtimeStatus()).state).toBe('ready')
    const leap = PRACTICE.find((p) => p.slug === 'leap')!

    const starter = await svc.grade('leap', leap.files.solution)
    expect(starter.allPassed).toBe(false)
    expect(starter.tasks).toHaveLength(1)
    expect(starter.tasks[0]?.tests.length).toBeGreaterThan(5) // untagged tests all belong to the single goal
    expect(starter.other).toEqual([])

    const ok = await svc.grade('leap', referenceOf('leap'), 120)
    expect(ok.allPassed).toBe(true)
    expect(ok.tasks[0]?.passed).toBe(true)
    expect(ok.completed?.xp).toBe(practiceXp(leap.difficulty))
    expect(ok.completed?.next?.slug).toBeTruthy()
    expect(PRACTICE.some((p) => p.slug === ok.completed?.next?.slug)).toBe(true)
    expect(svc.progress()).toMatchObject({ done: 0, practiceDone: 1, xp: practiceXp(leap.difficulty) })
    expect((await svc.grade('leap', referenceOf('leap'))).completed).toBeNull()
    expect(svc.overview().practice.find((p) => p.slug === 'leap')?.status).toBe('done')
  }, 120_000)

  it.runIf(process.env.LQ_TEST_PRACTICE_ALL)(
    'every practice exercise: the reference solution passes and the starter does not',
    async () => {
      const { kernel } = await makeKernel()
      const svc = new CodeService(kernel as Kernel, { ignoreSystem: false })
      const problems: string[] = []
      await svc.runtimeStatus()
      const java = svc.runtime.javaPath()!
      const lib = path.resolve(__dirname, '../../resources/java-lib')
      for (const p of PRACTICE) {
        const extras = extrasOf(p.slug)
        if (extras.length) {
          const r = await grade(
            java,
            lib,
            [...referenceOf(p.slug), ...extras, ...p.files.editor, ...p.files.tests, ...p.files.helpers],
            p.files.tests.map((t) => path.basename(t.path, '.java')),
          )
          if (!r.compiled || !r.tests.length || r.tests.some((t) => !t.passed))
            problems.push(`${p.slug}: reference with its helper classes fails (${r.compileErrors[0]?.message ?? ''})`)
        } else {
          const ok = await svc.grade(p.slug, referenceOf(p.slug))
          if (!ok.allPassed)
            problems.push(
              `${p.slug}: reference fails (${ok.compileErrors[0]?.message ?? ok.tasks[0]?.tests.find((t) => !t.passed)?.name})`,
            )
        }
        const no = await svc.grade(p.slug, p.files.solution)
        if (no.allPassed) problems.push(`${p.slug}: starter already passes`)
      }
      expect(problems).toEqual([])
    },
    3_600_000,
  )
})
