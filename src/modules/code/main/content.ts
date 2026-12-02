// The bundled track: Exercism Java (MIT) imported by scripts/import-exercism.cjs, with the Vietnamese translation
// next to it. Placement questions are generated from the track's own reference solutions (see probesFor).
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

/** Top-level methods of a Java source file with their body lines (dedented), via brace matching. */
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

/**
 * One Parsons question per concept, from the reference solution of the exercise that teaches it:
 * - preferably the body of one method with 3–8 lines (at least three distinct ones – a one-liner would be a
 *   give-away), shown under its signature;
 * - otherwise two short methods one after the other, signatures included (beginner exercises are often made of
 *   one-line methods), shown inside their class.
 * Concepts with neither are settled by the questions about the concepts around them.
 */
export function probeFor(concept: string, track: Track = TRACK): { step: OrderStep; signature: string } | null {
  const exercise = track.exercises.find((e) => e.concepts.includes(concept))
  if (!exercise) return null
  const step = (lines: string[], prompt: string): OrderStep => ({
    kind: 'order',
    id: `probe-${concept}`,
    prompt,
    lines,
    explanation: 'Đây là cách lời giải mẫu của Exercism viết đoạn code này.',
  })
  const distinct = (lines: string[]) => new Set(lines.map((l) => l.trim())).size
  for (const f of exercise.files.exemplar) {
    const methods = methodsOf(f.content)
    const single = methods
      .filter((m) => m.body.length >= 3 && m.body.length <= 8 && distinct(m.body) >= 3)
      // Prefer about five lines: long enough to show the concept, short enough for a quick check.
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
