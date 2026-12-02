import { describe, expect, it } from 'vitest'
import {
  checkChoice,
  checkFill,
  checkOrder,
  fillParts,
  normalizeOutput,
  outputsMatch,
} from '../../src/modules/code/shared/check'
import {
  describeRun,
  explainCompileError,
  explainRuntimeError,
  readsInput,
} from '../../src/modules/code/shared/explain'
import {
  ancestorsOf,
  depths,
  descendantsOf,
  exerciseStatus,
  nextProbe,
  settle,
  teacherOf,
  type PlacementState,
  type TrackExercise,
} from '../../src/modules/code/shared/track'
import type { RunResult } from '../../src/modules/code/shared/types'
import { methodsOf, PRACTICE, PRACTICE_VI, probeFor, TRACK, TRACK_VI } from '../../src/modules/code/main/content'
import { parseJavacErrors, parseJunitXml, testIndex } from '../../src/modules/code/main/junit'
import { parseCompileErrors } from '../../src/modules/code/main/runner'
import { majorOf, parseJavaVersion } from '../../src/modules/code/main/runtime'

describe('code – answer checking', () => {
  it('compares console output like a learner would (CRLF, trailing spaces, final newline)', () => {
    expect(normalizeOutput('Hi  \r\nthere\t\r\n\r\n')).toBe('Hi\nthere')
    expect(outputsMatch('5\n10', '5\r\n10\r\n')).toBe(true)
    expect(outputsMatch('5\n10', '5 10')).toBe(false)
  })

  it('checks Parsons order by content, fills and choices', () => {
    const step = { lines: ['int a = 1;', '    a++;', 'return a;'] }
    expect(checkOrder(step, ['int a = 1;', 'a++;', 'return a;'])).toBe(true)
    expect(checkOrder(step, ['a++;', 'int a = 1;', 'return a;'])).toBe(false)
    expect(checkFill({ blanks: [{ answers: ['a + b'] }] }, ['a+b'])).toEqual([true])
    expect(checkChoice([0, 3], [3, 0])).toBe(true)
    expect(fillParts('x[[0]]y')).toEqual(['x', { gap: 0 }, 'y'])
  })
})

describe('code – the bundled Exercism Java track', () => {
  it('is imported with its license, a valid concept graph and runnable files', () => {
    expect(TRACK.source).toMatchObject({ license: 'MIT', repo: 'https://github.com/exercism/java' })
    expect(TRACK.exercises.length).toBeGreaterThanOrEqual(20)
    const taught = teacherOf(TRACK)
    for (const e of TRACK.exercises) {
      expect(e.tasks.length, e.slug).toBeGreaterThan(0)
      expect(e.files.solution.length, e.slug).toBeGreaterThan(0)
      expect(e.files.tests.length, e.slug).toBeGreaterThan(0)
      for (const p of e.prerequisites) expect(taught.has(p), `${e.slug} needs ${p}`).toBe(true)
      for (const t of e.files.tests) expect(t.content).not.toMatch(/@Disabled/)
    }
    // the first exercise needs nothing, and every exercise sits above what it needs
    const d = depths(TRACK)
    expect(d.get(TRACK.exercises[0]!.slug)).toBe(0)
    for (const e of TRACK.exercises)
      for (const p of e.prerequisites) expect(d.get(e.slug)!).toBeGreaterThan(d.get(taught.get(p)!)!)
  })

  it('every exercise is translated into Vietnamese with the same tasks and untouched code', () => {
    const fences = (s: string) => (s.match(/^\s*(```|~~~~)/gm) ?? []).length
    const inline = (s: string) => [...s.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).sort()
    for (const e of TRACK.exercises) {
      const vi = TRACK_VI.exercises[e.slug]
      expect(vi, e.slug).toBeDefined()
      if (!vi) continue
      expect(
        vi.tasks.map((t) => t.id),
        e.slug,
      ).toEqual(e.tasks.map((t) => t.id))
      expect(Object.keys(vi.hints.tasks).sort(), e.slug).toEqual(Object.keys(e.docs.hints.tasks).sort())
      expect(fences(vi.instructions), e.slug).toBe(fences(e.docs.instructions))
      expect(inline(vi.instructions), e.slug).toEqual(inline(e.docs.instructions))
      for (const t of e.tasks)
        expect(vi.instructions, `${e.slug} task ${t.id}`).toMatch(new RegExp(`^## ${t.id}\\. `, 'm'))
      expect(vi.introduction).toMatch(/[ăâđêôơư]/)
    }
    for (const c of TRACK.concepts) expect(TRACK_VI.concepts[c.slug]?.name, c.slug).toBeTruthy()
  })
})

/** Any Vietnamese letter with a diacritic. */
const VIET = /[ăâđêôơưĂÂĐÊÔƠƯẠ-ỹ]/

describe('code – practice exercises', () => {
  it('are imported with tests, a starter, a reference solution and concepts from the track', () => {
    expect(PRACTICE.length).toBeGreaterThanOrEqual(125)
    const concepts = new Set(TRACK.concepts.map((c) => c.slug))
    const slugs = new Set(TRACK.exercises.map((e) => e.slug))
    for (const p of PRACTICE) {
      expect(slugs.has(p.slug), `${p.slug} clashes with a concept exercise`).toBe(false)
      expect(p.difficulty, p.slug).toBeGreaterThanOrEqual(1)
      expect(p.difficulty, p.slug).toBeLessThanOrEqual(10)
      expect(p.files.solution.length, p.slug).toBeGreaterThan(0)
      expect(p.files.tests.length, p.slug).toBeGreaterThan(0)
      expect(p.files.exemplar.length, p.slug).toBeGreaterThan(0)
      expect(p.instructions.length, p.slug).toBeGreaterThan(50)
      for (const t of p.files.tests) expect(t.content, p.slug).not.toMatch(/@Disabled/)
      for (const c of [...p.prerequisites, ...p.practices]) expect(concepts.has(c), `${p.slug}: ${c}`).toBe(true)
    }
    for (let i = 1; i < PRACTICE.length; i++)
      expect(PRACTICE[i]!.difficulty).toBeGreaterThanOrEqual(PRACTICE[i - 1]!.difficulty)
  })

  it('every practice exercise is translated into Vietnamese with its code untouched', () => {
    const fences = (s: string) => (s.match(/^\s*(```|~~~~)/gm) ?? []).length
    // code blocks with their comments (which may be translated) removed
    const blocks = (s: string) =>
      [...s.matchAll(/```[\s\S]*?```/g)].map((m) => m[0].replace(/(\/\/|\s#\s).*$/gm, '').replace(/\s+/g, ' '))
    for (const p of PRACTICE) {
      const vi = PRACTICE_VI.exercises[p.slug]
      expect(vi, p.slug).toBeDefined()
      if (!vi) continue
      expect(vi.name.trim(), p.slug).not.toBe('')
      expect(vi.blurb, p.slug).toMatch(VIET)
      expect(vi.instructions, p.slug).toMatch(VIET)
      expect(fences(vi.instructions), p.slug).toBe(fences(p.instructions))
      // code samples stay as they are (only their comments may be translated)
      const viBlocks = new Set(blocks(vi.instructions))
      for (const b of blocks(p.instructions)) expect(viBlocks.has(b), `${p.slug}: ${b.slice(0, 60)}`).toBe(true)
    }
    expect(Object.keys(PRACTICE_VI.exercises).sort()).toEqual(PRACTICE.map((p) => p.slug).sort())
  })
})

describe('code – concept graph and placement', () => {
  const g = {
    exercises: [
      { slug: 'a', concepts: ['basics'], prerequisites: [] },
      { slug: 'b', concepts: ['strings'], prerequisites: ['basics'] },
      { slug: 'c', concepts: ['loops', 'arrays'], prerequisites: ['strings'] },
      { slug: 'd', concepts: ['classes'], prerequisites: ['strings'] },
    ] as unknown as TrackExercise[],
  }

  it('walks prerequisites both ways', () => {
    expect([...ancestorsOf(g, 'loops')].sort()).toEqual(['basics', 'strings'])
    expect([...descendantsOf(g, 'strings')].sort()).toEqual(['arrays', 'classes', 'loops'])
    expect(depths(g).get('c')).toBe(2)
  })

  it('opens an exercise when its prerequisites are mastered and marks fully known ones', () => {
    const [a, b, c] = g.exercises as [TrackExercise, TrackExercise, TrackExercise]
    expect(exerciseStatus(a, new Set(), new Set())).toBe('open')
    expect(exerciseStatus(b, new Set(), new Set())).toBe('locked')
    expect(exerciseStatus(b, new Set(['basics']), new Set())).toBe('open')
    expect(exerciseStatus(c, new Set(['basics', 'strings', 'loops', 'arrays']), new Set())).toBe('known')
    expect(exerciseStatus(c, new Set(), new Set(['c']))).toBe('done')
  })

  it('settles concepts in groups and asks the most informative question first', () => {
    let s: PlacementState = { known: [], unknown: [] }
    const probeable = ['basics', 'strings', 'loops', 'classes']
    expect(nextProbe(g, s, probeable)).toBe('strings') // splits the graph best
    s = settle(g, s, 'loops', true) // knowing loops ⇒ arrays (same exercise), strings and basics
    expect(s.known.sort()).toEqual(['arrays', 'basics', 'loops', 'strings'])
    s = settle(g, s, 'classes', false)
    expect(s.unknown).toEqual(['classes'])
    expect(nextProbe(g, s, probeable)).toBeNull()
  })

  it('the real track places beginners in a few questions and experts within the 12-question limit', () => {
    const probeable = TRACK.concepts.map((c) => c.slug).filter((c) => probeFor(c))
    expect(probeable.length).toBeGreaterThanOrEqual(20)
    const run = (knows: (c: string) => boolean, limit = 12) => {
      let s: PlacementState = { known: [], unknown: [] }
      let n = 0
      for (let c = nextProbe(TRACK, s, probeable); c && n < limit; c = nextProbe(TRACK, s, probeable)) {
        s = settle(TRACK, s, c, knows(c))
        n++
      }
      return { n, s }
    }
    const firstN = (k: number) => (c: string) => TRACK.exercises.slice(0, k).some((e) => e.concepts.includes(c))
    expect(run(() => false).n).toBeLessThanOrEqual(3) // a beginner is placed almost at once
    expect(run(firstN(8)).n).toBeLessThanOrEqual(5)
    // an expert reaches the limit but is already shown to know most of the track
    const expert = run(() => true)
    expect(expert.n).toBeLessThanOrEqual(12)
    expect(expert.s.known.length / TRACK.concepts.length).toBeGreaterThanOrEqual(0.6)
    expect(expert.s.unknown).toEqual([])
  })

  it('builds Parsons questions from reference-solution methods', () => {
    const m = methodsOf(
      'public class X {\n    public int f(int a) {\n        int b = a * 2;\n        if (b > 3) {\n            return b;\n        }\n        return 0;\n    }\n}',
    )
    expect(m).toEqual([
      {
        signature: 'public int f(int a)',
        body: ['int b = a * 2;', 'if (b > 3) {', '    return b;', '}', 'return 0;'],
      },
    ])
    const p = probeFor('basics')
    expect(p?.step.lines.length).toBeGreaterThanOrEqual(3)
    expect(p?.step.lines.length).toBeLessThanOrEqual(8)
  })
})

describe('code – grading output parsers', () => {
  it('maps JUnit tests to tasks and display names', () => {
    const src = `
    @Test
    @Tag("task:1")
    @DisplayName("Returns \\"forty\\"")
    public void expectedMinutes() {}

    @Test
    @Tag("task:2")
    void remaining() {}

    private void helper() {}`
    expect([...testIndex(src)]).toEqual([
      ['expectedMinutes', { task: 1, name: 'Returns "forty"' }],
      ['remaining', { task: 2, name: 'remaining' }],
    ])
  })

  it('reads the JUnit XML report', () => {
    const xml = `<testsuite><testcase name="ok()" classname="T"/>
      <testcase name="bad()" classname="T"><failure message="expected: 40 but was: 0" type="x">trace</failure></testcase>
      <testcase name="err()" classname="T"><error message="boom &amp; &lt;bang&gt;"/></testcase></testsuite>`
    expect(Object.fromEntries(parseJunitXml(xml))).toEqual({
      ok: { passed: true, message: null },
      bad: { passed: false, message: 'expected: 40 but was: 0' },
      err: { passed: false, message: 'boom & <bang>' },
    })
  })

  it('reads javac errors relative to the exercise', () => {
    const root = process.platform === 'win32' ? 'C:\\tmp\\g' : '/tmp/g'
    const err =
      process.platform === 'win32'
        ? "src\\main\\java\\Lasagna.java:3: error: ';' expected"
        : "src/main/java/Lasagna.java:3: error: ';' expected"
    expect(parseJavacErrors(err, root)).toEqual([
      { file: 'src/main/java/Lasagna.java', line: 3, message: "';' expected" },
    ])
  })
})

describe('code – error explanations', () => {
  it('parses compiler output from the source launcher', () => {
    const stderr = "Main.java:3: error: ';' expected\r\n1 error\r\nerror: compilation failed"
    expect(parseCompileErrors(stderr)).toEqual([{ line: 3, message: "';' expected" }])
    expect(parseCompileErrors('error: compilation failed')).toEqual([{ line: null, message: 'compilation failed' }])
  })

  it('explains common compiler and runtime messages in Vietnamese', () => {
    expect(explainCompileError({ line: 3, message: "';' expected" })).toMatch(/chấm phẩy/)
    expect(explainCompileError({ line: 1, message: 'cannot find symbol' })).toMatch(/chữ HOA/)
    expect(explainCompileError({ line: 2, message: 'something unusual' })).toBeNull()
    const st = 'Exception in thread "main" java.lang.ArithmeticException: / by zero\n\tat Main.main(Main.java:4)'
    expect(explainRuntimeError(st)).toMatchObject({ title: 'ArithmeticException: / by zero', line: 4 })
  })

  it('summarises a failed run and detects input', () => {
    const base: RunResult = {
      ok: false,
      compileErrors: [],
      stdout: '',
      stderr: '',
      exitCode: 1,
      timedOut: false,
      truncated: false,
      ms: 1,
    }
    expect(describeRun({ ...base, timedOut: true })).toMatch(/time limit/)
    expect(readsInput('Scanner sc = new Scanner(System.in);')).toBe(true)
  })

  it('reads the Java version from `java -version`', () => {
    expect(parseJavaVersion('java version "21.0.1" 2023-10-17 LTS')).toBe('21.0.1')
    expect(majorOf('1.8.0_391')).toBe(8)
    expect(majorOf(null)).toBe(0)
  })
})
