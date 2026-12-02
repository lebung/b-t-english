import { describe, expect, it } from 'vitest'
import {
  checkChoice,
  checkFill,
  checkOrder,
  fillParts,
  lessonScore,
  normalizeOutput,
  outputsMatch,
  validateChapter,
} from '../../src/modules/code/shared/check'
import {
  describeRun,
  explainCompileError,
  explainRuntimeError,
  readsInput,
} from '../../src/modules/code/shared/explain'
import { COURSE } from '../../src/modules/code/shared/course'
import type { CodeLesson, RunResult } from '../../src/modules/code/shared/types'
import { parseCompileErrors } from '../../src/modules/code/main/runner'
import { majorOf, parseJavaVersion } from '../../src/modules/code/main/runtime'

describe('code – answer checking', () => {
  it('compares console output like a learner would (CRLF, trailing spaces, final newline)', () => {
    expect(normalizeOutput('Hi  \r\nthere\t\r\n\r\n')).toBe('Hi\nthere')
    expect(outputsMatch('5\n10', '5\r\n10\r\n')).toBe(true)
    expect(outputsMatch('5\n10', '5 10')).toBe(false)
    expect(outputsMatch('  indented', 'indented')).toBe(false) // leading spaces matter
  })

  it('checks line order by content, ignoring indentation', () => {
    const step = { lines: ['int a = 1;', '    a++;', 'System.out.println(a);'] }
    expect(checkOrder(step, ['int a = 1;', 'a++;', 'System.out.println(a);'])).toBe(true)
    expect(checkOrder(step, ['a++;', 'int a = 1;', 'System.out.println(a);'])).toBe(false)
    expect(checkOrder(step, ['int a = 1;'])).toBe(false)
  })

  it('checks each gap, accepting alternatives and ignoring spaces', () => {
    const step = { blanks: [{ answers: ['println'] }, { answers: ['a + b', 'b + a'] }] }
    expect(checkFill(step, ['println', 'b+a'])).toEqual([true, true])
    expect(checkFill(step, ['print', ''])).toEqual([false, false])
  })

  it('checks single and "choose two" answers regardless of order', () => {
    expect(checkChoice([2], [2])).toBe(true)
    expect(checkChoice([0, 3], [3, 0])).toBe(true)
    expect(checkChoice([0, 3], [0])).toBe(false)
    expect(checkChoice([0, 3], [0, 1])).toBe(false)
  })

  it('splits fill code into text and gaps', () => {
    expect(fillParts('System.out.[[0]]("Hi")[[1]]')).toEqual(['System.out.', { gap: 0 }, '("Hi")', { gap: 1 }])
  })

  it('scores a lesson by practice steps solved on the first try', () => {
    const lesson = {
      steps: [
        { kind: 'explain', id: 'a' },
        { kind: 'quiz', id: 'b' },
        { kind: 'predict', id: 'c' },
      ],
    } as unknown as CodeLesson
    expect(lessonScore(lesson, new Set(['b']))).toBe(0.5)
    expect(lessonScore({ ...lesson, steps: [lesson.steps[0]!] }, new Set())).toBe(1)
  })
})

describe('code – bundled course', () => {
  it('every chapter is valid and lessons are original-format complete', () => {
    expect(COURSE.length).toBeGreaterThan(0)
    for (const ch of COURSE) {
      expect(validateChapter(ch)).toEqual([])
      expect(ch.lessons.length).toBeGreaterThanOrEqual(8)
      for (const l of ch.lessons) {
        const practice = l.steps.filter((s) => s.kind !== 'explain')
        expect(practice.length, l.id).toBeGreaterThanOrEqual(4)
        expect(
          l.steps.some((s) => s.kind === 'quiz'),
          l.id,
        ).toBe(true)
        // never more than two explanation screens in a row
        let run = 0
        for (const s of l.steps) {
          run = s.kind === 'explain' ? run + 1 : 0
          expect(run, `${l.id}/${s.id}`).toBeLessThanOrEqual(2)
        }
      }
    }
    const ids = COURSE.flatMap((c) => c.lessons.map((l) => l.id))
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('code – error explanations', () => {
  it('parses compiler output from the source launcher', () => {
    const stderr = [
      "Main.java:3: error: ';' expected",
      '        System.out.println("Hi")',
      '                                ^',
      'Main.java:5: error: cannot find symbol',
      '1 error',
      'error: compilation failed',
    ].join('\r\n')
    expect(parseCompileErrors(stderr)).toEqual([
      { line: 3, message: "';' expected" },
      { line: 5, message: 'cannot find symbol' },
    ])
    expect(parseCompileErrors('error: compilation failed')).toEqual([{ line: null, message: 'compilation failed' }])
    expect(parseCompileErrors('')).toEqual([])
  })

  it('explains common compiler messages in Vietnamese', () => {
    expect(explainCompileError({ line: 3, message: "';' expected" })).toMatch(/chấm phẩy/)
    expect(explainCompileError({ line: 1, message: 'cannot find symbol' })).toMatch(/chữ HOA/)
    expect(
      explainCompileError({ line: 4, message: 'incompatible types: possible lossy conversion from double to int' }),
    ).toMatch(/double.*int/)
    expect(explainCompileError({ line: 2, message: 'variable x might not have been initialized' })).toMatch(/Biến x/)
    expect(explainCompileError({ line: 2, message: 'something unusual' })).toBeNull()
  })

  it('explains runtime exceptions and points at the line', () => {
    const st = 'Exception in thread "main" java.lang.ArithmeticException: / by zero\n\tat Main.main(Main.java:4)'
    expect(explainRuntimeError(st)).toEqual({
      title: 'ArithmeticException: / by zero',
      line: 4,
      vi: expect.stringMatching(/Chia cho 0/),
    })
    expect(explainRuntimeError('Exception in thread "main" java.util.NoSuchElementException')?.vi).toMatch(/nhập/)
    expect(explainRuntimeError('')).toBeNull()
  })

  it('summarises a failed run for the AI tutor', () => {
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
    expect(describeRun({ ...base, compileErrors: [{ line: 2, message: "';' expected" }] })).toBe(
      "Compile error at line 2: ';' expected",
    )
    expect(describeRun({ ...base, timedOut: true })).toMatch(/time limit/)
    expect(describeRun({ ...base, ok: true, exitCode: 0 })).toBe('')
    expect(readsInput('Scanner sc = new Scanner(System.in);')).toBe(true)
    expect(readsInput('System.out.println(1);')).toBe(false)
  })

  it('reads the Java version from `java -version`', () => {
    expect(parseJavaVersion('java version "21.0.1" 2023-10-17 LTS')).toBe('21.0.1')
    expect(parseJavaVersion('openjdk version "17.0.9" 2023-10-17')).toBe('17.0.9')
    expect(parseJavaVersion('java version "1.8.0_391"')).toBe('1.8.0_391')
    expect(majorOf('1.8.0_391')).toBe(8)
    expect(majorOf('21.0.1')).toBe(21)
    expect(majorOf(null)).toBe(0)
  })
})
