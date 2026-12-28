import { expect, it } from 'vitest'
import checks from '@content/lesson-checks.json'
import assessment from '@content/assessment.json'
import cinema from '@content/cinema.json'
import grammar from '@content/grammar.json'
import listening from '@content/listening.json'
import reading from '@content/reading.json'
import speaking from '@content/speaking-prompts.json'
import writing from '@content/writing-prompts.json'
import syllabus from '@content/packs/sprigo-en-syllabus/syllabus.json'
import ieltsRead from '@content/packs/ielts-bandready/reading.json'
import ieltsListen from '@content/packs/ielts-bandready/listening.json'
import ieltsSpeak from '@content/packs/ielts-bandready/speaking.json'
import ieltsWrite from '@content/packs/ielts-bandready/writing.json'

function unique(values: string[]) {
  const normalized = values.map((s) => s.trim().normalize().toLowerCase().replace(/\s+/g, ' '))
  expect(normalized).not.toContain('')
  expect(new Set(normalized).size).toBe(values.length)
}

interface Choice {
  options: string[]
  answerIndex: number
}

function validate(q: Choice) {
  unique(q.options)
  expect(q.options.length).toBeGreaterThanOrEqual(2)
  expect(Number.isInteger(q.answerIndex) && !!q.options[q.answerIndex]).toBe(true)
}

// So riêng theo số lựa chọn. Chỉ kiểm độ lệch khi đủ mẫu.
function balance(questions: Choice[], tolerance = 0.2) {
  const groups = new Map<number, number[]>()
  for (const { options, answerIndex } of questions) {
    const counts = groups.get(options.length) ?? Array<number>(options.length).fill(0)
    counts[answerIndex] = counts[answerIndex]! + 1
    groups.set(options.length, counts)
  }
  for (const [size, counts] of groups) {
    const n = counts.reduce((a, b) => a + b, 0)
    if (n >= size * 3)
      for (const count of counts)
        expect(Math.abs(count / n - 1 / size), counts.join('/')).toBeLessThanOrEqual(tolerance)
  }
}

it('mỗi bài A1–A2 có hai tình huống, đáp án và giải thích song ngữ', () => {
  const lessons = syllabus.flatMap((l) => l.units.flatMap((u) => u.lessons))
  unique(lessons.map((l) => l.id))
  unique(checks.map((q) => q.id))
  unique(checks.map((q) => q.prompt))
  const ids = new Set(lessons.filter((l) => ['A1', 'A2'].includes(l.cefr)).map((l) => l.id))
  for (const q of checks) {
    expect(ids.has(q.lessonId), q.id).toBe(true)
    expect(q.id).toMatch(/^[a-z0-9][a-z0-9-]{0,119}$/)
    expect(q.prompt).not.toMatch(/^what does .* mean\?/i)
    expect([3, 4]).toContain(q.options.length)
    validate(q)
    expect(q.explanationVi.trim()).toBeTruthy()
    expect(q.explanationEn.trim()).toBeTruthy()
  }
  for (const id of ids)
    expect(
      checks.filter((q) => q.lessonId === id),
      id,
    ).toHaveLength(2)
  for (const level of ['a1-', 'a2-'])
    balance(
      checks.filter((q) => q.lessonId.startsWith(level)),
      0.08,
    )
})

it('mã bài và mã câu không trùng giữa các kho tiếng Anh', () => {
  unique([...reading, ...listening, ...grammar, ...cinema, ...speaking, ...writing].map((l) => l.id))
  unique(
    [
      ...checks,
      ...assessment,
      ...reading.flatMap((l) => l.questions),
      ...listening.flatMap((l) => l.questions),
      ...grammar.flatMap((l) => l.exercises),
      ...cinema.flatMap((l) => l.scenes.flatMap((s) => s.quiz ?? [])),
    ].map((q) => q.id),
  )
})

// Kho cũ lệch vị trí. Giới hạn theo độ lệch đã đo, kiểm riêng phần nối thêm.
function bank(qs: (Choice & { prompt: string; explanation: string })[], oldCount: number, tolerance: number) {
  for (const q of qs) {
    expect(q.prompt.trim()).toBeTruthy()
    validate(q)
    expect(q.explanation.trim()).toBeTruthy()
  }
  balance(qs.slice(0, oldCount), tolerance)
  balance(qs.slice(oldCount))
}

it('câu đọc, nghe và bài tập ngữ pháp', () => {
  for (const l of [...reading, ...listening]) expect(l.questions.length, l.id).toBeGreaterThan(0)
  bank(
    reading.flatMap((l) => l.questions),
    90,
    0.445,
  )
  bank(
    listening.flatMap((l) => l.questions),
    55,
    0.334,
  )
  const exercises = grammar.flatMap((l) => l.exercises)
  for (const q of exercises) {
    expect(q.prompt.trim() && q.answer.trim() && q.explanation.trim()).toBeTruthy()
    if (q.type === 'gap') expect(q.options).toEqual([])
  }
  bank(
    exercises.filter((q) => q.type === 'mcq').map((q) => ({ ...q, answerIndex: q.options.indexOf(q.answer) })),
    78,
    0.321,
  )
})

it('câu xếp lớp và các nhánh truyện', () => {
  // 192 câu xếp lớp cũ không có trường giải thích.
  for (const [i, q] of assessment.entries()) {
    validate(q)
    expect(q.prompt.trim()).toBeTruthy()
    if (i >= 192) expect('explanation' in q && typeof q.explanation === 'string' && q.explanation.trim()).toBeTruthy()
  }
  balance(assessment, 0.08)
  balance(assessment.slice(192))
  bank(
    cinema.flatMap((l) => l.scenes.flatMap((s) => s.quiz ?? [])),
    31,
    0.621,
  )
  const branches: Choice[] = []
  for (const story of cinema) {
    const ids = story.scenes.map((s) => s.id)
    unique(ids)
    for (const { choice } of story.scenes) {
      if (!choice) continue
      expect(choice.prompt.trim()).toBeTruthy()
      for (const o of choice.options) {
        expect(ids).toContain(o.nextSceneId)
        expect(o.feedbackVi.trim()).toBeTruthy()
      }
      expect(choice.options.filter((o) => o.quality === 'great')).toHaveLength(1)
      const q = {
        options: choice.options.map((o) => o.text),
        answerIndex: choice.options.findIndex((o) => o.quality === 'great'),
      }
      validate(q)
      branches.push(q)
    }
  }
  // 24 nhánh cũ đều đặt lựa chọn tốt nhất đầu tiên.
  balance(branches.slice(24))
})

it('IELTS dùng số câu trong từng đề và lựa chọn riêng hoặc chung của nhóm', () => {
  unique([...ieltsSpeak.sets, ...ieltsWrite.prompts, ...ieltsRead.tests, ...ieltsListen.tests].map((t) => t.id))
  for (const set of ieltsSpeak.sets) for (const part of [...set.part1, ...set.part3]) unique(part.questions)
  for (const tests of [ieltsRead.tests, ieltsListen.tests]) {
    const choices: Choice[] = []
    const groupIds: string[] = []
    for (const test of tests) {
      const parts = 'parts' in test ? test.parts : test.passages
      unique(parts.map((p) => p.id))
      const numbers: string[] = []
      for (const part of parts)
        for (const group of part.groups) {
          groupIds.push(group.id)
          for (const q of group.questions) {
            numbers.push(String(q.n))
            expect(q.prompt.trim() && q.explanation.trim()).toBeTruthy()
            expect(q.answers.length).toBeGreaterThan(0)
            expect(q.answers.every((s) => s.trim())).toBe(true)
            const options = q.options ?? group.options
            if (!options) {
              expect(group.type).not.toBe('multiple_choice')
              continue
            }
            const keys = options.map((o) => o.key)
            unique(keys)
            for (const a of q.answers) expect(keys).toContain(a)
            const choice = { options: options.map((o) => o.text), answerIndex: keys.indexOf(q.answers[0]!) }
            validate(choice)
            choices.push(choice)
          }
        }
      unique(numbers)
    }
    unique(groupIds)
    balance(choices)
  }
})
