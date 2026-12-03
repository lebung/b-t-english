// Chấm đáp án thuần cho mode Code, dùng chung main (chấm) và renderer (phản hồi tức thì)
import type { CodeStep, FillStep, OrderStep, PracticeStep } from './types'

// Đầu ra console như người học thấy: CRLF → LF, bỏ khoảng trắng cuối dòng và dòng cuối
export function normalizeOutput(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n+$/, '')
}

// Đầu ra thực tế có khớp đầu ra mong đợi không
export const outputsMatch = (expected: string, actual: string): boolean =>
  normalizeOutput(expected) === normalizeOutput(actual)

// So từng dòng theo nội dung: không chấm thụt lề (người học không đổi được)
export function checkOrder(step: Pick<OrderStep, 'lines'>, given: string[]): boolean {
  if (given.length !== step.lines.length) return false
  return step.lines.every((l, i) => l.trim() === (given[i] ?? '').trim())
}

// Mỗi chỗ trống một giá trị đúng/sai; bỏ khoảng trắng quanh và trong đáp án
export function checkFill(step: Pick<FillStep, 'blanks'>, given: string[]): boolean[] {
  const squash = (s: string) => s.replace(/\s+/g, '').trim()
  return step.blanks.map((b, i) => {
    const g = squash(given[i] ?? '')
    return !!g && b.answers.some((a) => squash(a) === g)
  })
}

// Chọn đúng khi tập đáp án trùng khớp
export function checkChoice(answer: number[], given: number[]): boolean {
  if (answer.length !== given.length) return false
  const a = [...answer].sort()
  const g = [...given].sort()
  return a.every((v, i) => v === g[i])
}

// Tách mã điền chỗ trống thành văn bản và dấu chỗ trống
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
