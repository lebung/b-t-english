// Pure answer checking for the Code module, shared by main (grading) and renderer (instant feedback).
import type { CodeStep, FillStep, OrderStep, PracticeStep } from './types'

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
