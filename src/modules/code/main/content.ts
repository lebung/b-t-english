// Nội dung đóng gói: track Exercism Java (MIT) kèm bản dịch tiếng Việt; câu xếp mã sinh từ lời giải mẫu
import trackJson from '../content/exercism-java.json'
import viJson from '../content/exercism-java.vi.json'
import practiceJson from '../content/exercism-java-practice.json'
import practiceViJson from '../content/exercism-java-practice.vi.json'
import type { PracticeExercise, PracticeVi, Track, TrackVi } from '../shared/track'
import type { OrderStep } from '../shared/types'

export const TRACK = trackJson as Track
export const TRACK_VI = viJson as TrackVi
export const PRACTICE = (practiceJson as { exercises: PracticeExercise[] }).exercises
  .slice()
  .sort((a, b) => a.difficulty - b.difficulty || a.slug.localeCompare(b.slug))
export const PRACTICE_VI = practiceViJson as PracticeVi

export interface Method {
  signature: string
  body: string[]
}

// Các phương thức cấp cao nhất của file Java kèm các dòng thân (bỏ thụt lề), bằng đối sánh ngoặc
export function methodsOf(source: string): Method[] {
  const out: Method[] = []
  const code = source.replace(/\r\n/g, '\n')
  const re =
    /^[ \t]*((?:public|private|protected|static|final|abstract|default|synchronized)\s+)*(?:<[^>]+>\s+)?[\w<>[\],.? ]+\s+(\w+)\s*\(([^)]*)\)\s*(?:throws\s+[\w., ]+)?\s*\{/gm
  for (let m = re.exec(code); m; m = re.exec(code)) {
    const name = m[2] ?? ''
    if (['if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'else'].includes(name)) continue
    let depth = 1
    let i = m.index + m[0].length
    for (; i < code.length && depth > 0; i++) {
      const ch = code[i]
      if (ch === '{') depth++
      else if (ch === '}') depth--
    }
    const inner = code.slice(m.index + m[0].length, i - 1)
    const lines = inner.split('\n').filter((l) => l.trim() && !/^\s*\/\//.test(l))
    const indent = Math.min(...lines.map((l) => /^\s*/.exec(l)?.[0].length ?? 0))
    out.push({
      signature: m[0].replace(/\s*\{$/, '').trim(),
      body: lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0).replace(/\s+$/, '')),
    })
  }
  return out
}

// Mỗi khái niệm một câu Parsons từ lời giải mẫu của bài dạy khái niệm đó
export function probeFor(concept: string, track: Track = TRACK): { step: OrderStep; signature: string } | null {
  const exercise = track.exercises.find((e) => e.concepts.includes(concept))
  if (!exercise) return null
  // Một bước xếp dòng mã với đề bài
  const step = (lines: string[], prompt: string): OrderStep => ({
    kind: 'order',
    id: `probe-${concept}`,
    prompt,
    lines,
    explanation: 'Đây là cách lời giải mẫu của Exercism viết đoạn code này.',
  })
  // Số dòng mã khác nhau (sau khi bỏ khoảng trắng)
  const distinct = (lines: string[]) => new Set(lines.map((l) => l.trim())).size
  for (const f of exercise.files.exemplar) {
    const methods = methodsOf(f.content)
    const single = methods
      .filter((m) => m.body.length >= 3 && m.body.length <= 8 && distinct(m.body) >= 3)
      // Ưu tiên khoảng năm dòng: đủ minh họa khái niệm, đủ ngắn để kiểm tra nhanh
      .sort((a, b) => Math.abs(a.body.length - 5) - Math.abs(b.body.length - 5))[0]
    if (single)
      return { signature: single.signature, step: step(single.body, 'Sắp xếp các dòng thành thân phương thức đúng.') }
  }
  for (const f of exercise.files.exemplar) {
    const methods = methodsOf(f.content).filter((m) => m.body.length >= 1 && m.body.length <= 3)
    for (let i = 0; i + 1 < methods.length; i++) {
      const pair = [methods[i] as Method, methods[i + 1] as Method]
      const lines = pair.flatMap((m) => [`${m.signature} {`, ...m.body.map((l) => `    ${l}`), '}'])
      if (lines.length <= 10 && distinct(lines) >= 4) {
        const cls = /^\s*(?:public\s+)?(?:final\s+)?(?:class|record|enum)\s+\w+[^{]*/m.exec(f.content)?.[0]?.trim()
        return {
          signature: cls ?? 'class',
          step: step(lines, 'Sắp xếp các dòng thành hai phương thức đúng (kể cả dòng khai báo).'),
        }
      }
    }
  }
  return null
}
