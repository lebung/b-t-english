// Pure answer checking for the Code module, shared by main (grading) and renderer (instant feedback).
import type { CodeChapter, CodeLesson, CodeStep, FillStep, OrderStep, PracticeStep } from './types'

/** Console output as the learner sees it: CRLF → LF, trailing spaces per line and the final newline ignored. */
export function normalizeOutput(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n+$/, '')
}

export const outputsMatch = (expected: string, actual: string): boolean =>
  normalizeOutput(expected) === normalizeOutput(actual)

/** Lines compared by content: indentation is not graded (the learner cannot change it). */
export function checkOrder(step: Pick<OrderStep, 'lines'>, given: string[]): boolean {
  if (given.length !== step.lines.length) return false
  return step.lines.every((l, i) => l.trim() === (given[i] ?? '').trim())
}

/** One boolean per gap. Whitespace around the answer and inside it is not significant. */
export function checkFill(step: Pick<FillStep, 'blanks'>, given: string[]): boolean[] {
  const squash = (s: string) => s.replace(/\s+/g, '').trim()
  return step.blanks.map((b, i) => {
    const g = squash(given[i] ?? '')
    return !!g && b.answers.some((a) => squash(a) === g)
  })
}

export function checkChoice(answer: number[], given: number[]): boolean {
  if (answer.length !== given.length) return false
  const a = [...answer].sort()
  const g = [...given].sort()
  return a.every((v, i) => v === g[i])
}

/** Splits fill-step code into text and gap markers. */
export function fillParts(code: string): (string | { gap: number })[] {
  const out: (string | { gap: number })[] = []
  const re = /\[\[(\d+)\]\]/g
  let last = 0
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m.index > last) out.push(code.slice(last, m.index))
    out.push({ gap: Number(m[1]) })
    last = m.index + m[0].length
  }
  if (last < code.length) out.push(code.slice(last))
  return out
}

export const isPractice = (s: CodeStep): s is PracticeStep => s.kind !== 'explain'

/**
 * Lesson score: share of practice steps solved on the first try. Steps the learner skipped or revealed count
 * as not first-try; a lesson without practice steps scores 1.
 */
export function lessonScore(lesson: CodeLesson, firstTry: Set<string>): number {
  const practice = lesson.steps.filter(isPractice)
  if (!practice.length) return 1
  return practice.filter((s) => firstTry.has(s.id)).length / practice.length
}

/** Problems in bundled course content (asserted by tests, logged at start-up). */
export function validateChapter(ch: CodeChapter): string[] {
  const issues: string[] = []
  const lessonIds = new Set<string>()
  for (const l of ch.lessons) {
    if (!/^[a-z0-9-]+$/.test(l.id)) issues.push(`${l.id}: bad lesson id`)
    if (lessonIds.has(l.id)) issues.push(`${l.id}: duplicate lesson id`)
    lessonIds.add(l.id)
    const stepIds = new Set<string>()
    for (const s of l.steps) {
      const where = `${l.id}/${s.id}`
      if (!/^[a-z0-9-]+$/.test(s.id)) issues.push(`${where}: bad step id`)
      if (stepIds.has(s.id)) issues.push(`${where}: duplicate step id`)
      stepIds.add(s.id)
      switch (s.kind) {
        case 'predict':
          if (!(s.answer >= 0 && s.answer < s.options.length)) issues.push(`${where}: answer out of range`)
          break
        case 'quiz':
          if (!s.answer.length || s.answer.some((a) => !(a >= 0 && a < s.options.length)))
            issues.push(`${where}: answer out of range`)
          break
        case 'order':
          // Lines that only differ in indentation (two `}`) are fine: grading compares trimmed text, so they are
          // interchangeable.
          if (s.lines.length < 2) issues.push(`${where}: too few lines`)
          break
        case 'fill': {
          const gaps = fillParts(s.code).filter((p) => typeof p !== 'string').length
          if (gaps !== s.blanks.length) issues.push(`${where}: ${gaps} gaps but ${s.blanks.length} blanks`)
          if (s.blanks.some((b) => !b.answers.length || b.answers.some((a) => !a.trim())))
            issues.push(`${where}: empty answer`)
          break
        }
        case 'write':
          if (!s.tests.length) issues.push(`${where}: no tests`)
          if (!s.tests.some((t) => !t.hidden)) issues.push(`${where}: no visible test`)
          break
        default:
          break
      }
    }
  }
  return issues
}
