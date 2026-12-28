// Phiên học có bước của bài giáo trình (PLAN UX 4.1): dựng bước từ dữ liệu sẵn có, lưu tiến độ trên máy
import syllabus from '../../src/content/packs/sprigo-en-syllabus/syllabus.json'
import checks from '../../src/content/lesson-checks.json'
import { describe, expect, it } from 'vitest'
import {
  buildLessonSteps,
  clearLessonSteps,
  currentStepIndex,
  LESSON_STEPS_KEY_PREFIX,
  loadLessonSteps,
  saveLessonSteps,
  sentenceTokens,
  shortMeaning,
  type LessonStepSource,
} from '@modules/journey/renderer/lessonSteps'

const greet: LessonStepSource = {
  id: 'a1-basic-greetings',
  grammar: ['Good morning!'],
  vocabulary: [
    { word: 'hello', ipa: '/həˈloʊ/', meaningVi: 'xin chào; a lô' },
    { word: 'hi', ipa: null, meaningVi: 'chào' },
    { word: 'goodbye', ipa: null, meaningVi: 'tạm biệt' },
    { word: 'morning', ipa: null, meaningVi: null },
  ],
}

// Kho giả cùng hình localStorage
function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  }
}

describe('buildLessonSteps', () => {
  it('giữ một bước quiz, cả câu ghép và điểm đã lưu khi thêm tình huống', () => {
    for (const src of [greet, { id: 'a2-some-any', grammar: ['Is there any milk?'], vocabulary: [] }]) {
      const before = buildLessonSteps(src)
      const after = buildLessonSteps({ ...src, checks })
      expect(after.map((s) => s.kind)).toEqual(before.map((s) => s.kind))
      const old = before.at(-1)
      const quiz = after.at(-1)
      if (old?.kind !== 'quiz' || quiz?.kind !== 'quiz') throw new Error(src.id)
      expect(quiz.mode).toBe(old.mode)
      expect(quiz.items.slice(0, old.items.length)).toEqual(old.items)
      const extra = quiz.mode === 'order' ? quiz.checks : quiz.items.slice(old.items.length)
      expect(extra?.map((q) => q.check)).toEqual(checks.filter((q) => q.lessonId === src.id))
      const store = memStore()
      const saved = saveLessonSteps(src.id, { done: ['quiz'], quiz: { correct: 1, total: old.items.length } }, store)
      expect(loadLessonSteps(src.id, store)).toEqual(saved)
      expect(currentStepIndex(after, saved.done)).toBe(currentStepIndex(before, saved.done))
    }
  })

  it('bài có từ: học từ → nghe và chọn → nói theo mẫu → chọn nghĩa', () => {
    const steps = buildLessonSteps(greet)
    expect(steps.map((s) => s.kind)).toEqual(['words', 'listen', 'speak', 'quiz'])
    const [words, listen, speak, quiz] = steps
    expect(words).toMatchObject({ kind: 'words', patterns: false })
    if (words?.kind === 'words') expect(words.cards.map((c) => c.text)).toEqual(['hello', 'hi', 'goodbye', 'morning'])
    if (listen?.kind === 'listen')
      for (const it of listen.items) {
        expect(it.options[it.answer]).toBe(it.prompt)
        expect(new Set(it.options).size).toBe(it.options.length)
        expect(it.options.length).toBeLessThanOrEqual(4)
      }
    // Câu mẫu đọc được được ưu tiên cho bước nói
    expect(speak).toEqual({ kind: 'speak', lines: ['Good morning!'] })
    expect(quiz).toMatchObject({ kind: 'quiz', mode: 'meaning' })
    if (quiz?.kind === 'quiz' && quiz.mode === 'meaning') {
      // Chỉ hỏi từ có nghĩa; nghĩa rút gọn trước dấu ";"
      expect(quiz.items.map((i) => i.prompt).sort()).toEqual(['goodbye', 'hello', 'hi'])
      const hello = quiz.items.find((i) => i.prompt === 'hello')
      expect(hello && hello.options[hello.answer]).toBe('xin chào')
    }
  })

  it('cùng bài luôn ra cùng câu và cùng thứ tự phương án', () => {
    expect(buildLessonSteps(greet)).toEqual(buildLessonSteps(greet))
  })

  it('bài chỉ có câu mẫu: học mẫu câu, nghe chọn câu, nói, ghép câu', () => {
    const steps = buildLessonSteps({
      id: 'b1-x',
      grammar: ['I have visited Paris three times.', 'I visited Paris in 2019.', 'My name is {name}.'],
      vocabulary: [],
    })
    expect(steps.map((s) => s.kind)).toEqual(['words', 'listen', 'speak', 'quiz'])
    expect(steps[0]).toMatchObject({ kind: 'words', patterns: true })
    const speak = steps[2]
    // Mẫu có chỗ trống {…} không đưa vào bước nói hay ghép câu
    expect(speak).toEqual({ kind: 'speak', lines: ['I have visited Paris three times.', 'I visited Paris in 2019.'] })
    const quiz = steps[3]
    expect(quiz).toMatchObject({ kind: 'quiz', mode: 'order' })
    if (quiz?.kind === 'quiz' && quiz.mode === 'order')
      for (const it of quiz.items) {
        expect([...it.tokens].sort()).toEqual([...sentenceTokens(it.sentence)].sort())
        expect(it.tokens.join(' ')).not.toBe(it.sentence)
      }
  })

  it('bỏ bước thiếu dữ liệu: một từ, không có câu mẫu', () => {
    const steps = buildLessonSteps({ id: 'x', grammar: [], vocabulary: [{ word: 'hi', ipa: null, meaningVi: 'chào' }] })
    expect(steps.map((s) => s.kind)).toEqual(['words', 'speak'])
  })

  it('mọi bài của giáo trình có ít nhất ba bước, luôn có học và nói', () => {
    const lessons = (
      syllabus as { units: { lessons: { id: string; grammar: string[]; vocabulary: string[] }[] }[] }[]
    ).flatMap((lv) => lv.units.flatMap((u) => u.lessons))
    expect(lessons.length).toBeGreaterThan(200)
    for (const l of lessons) {
      const steps = buildLessonSteps({
        id: l.id,
        grammar: l.grammar,
        // Nghĩa lấy từ từ điển lúc chạy; ở đây giả mỗi từ có một nghĩa riêng
        vocabulary: l.vocabulary.map((w) => ({ word: w, ipa: null, meaningVi: `nghĩa ${w}` })),
      })
      const kinds = steps.map((s) => s.kind)
      expect(kinds[0], l.id).toBe('words')
      expect(kinds, l.id).toContain('speak')
      expect(steps.length, l.id).toBeGreaterThanOrEqual(3)
    }
  })

  it('shortMeaning lấy phần trước dấu ";"', () => {
    expect(shortMeaning(' chào; a lô ')).toBe('chào')
    expect(shortMeaning('tạm biệt')).toBe('tạm biệt')
  })
})

describe('tiến độ bước trên máy', () => {
  it('ghi rồi đọc lại; khóa theo id bài', () => {
    const s = memStore()
    saveLessonSteps('a1-x', { done: ['words', 'listen', 'words'] }, s, new Date('2026-12-10T08:00:00Z'))
    expect(s.m.get(`${LESSON_STEPS_KEY_PREFIX}a1-x`)).toBe(
      JSON.stringify({ v: 1, done: ['words', 'listen'], at: '2026-12-10T08:00:00.000Z' }),
    )
    expect(loadLessonSteps('a1-x', s)).toEqual({ v: 1, done: ['words', 'listen'], at: '2026-12-10T08:00:00.000Z' })
    saveLessonSteps('a1-x', { done: ['words', 'listen', 'speak', 'quiz'], quiz: { correct: 4, total: 5 } }, s)
    expect(loadLessonSteps('a1-x', s)?.quiz).toEqual({ correct: 4, total: 5 })
    clearLessonSteps('a1-x', s)
    expect(loadLessonSteps('a1-x', s)).toBeNull()
  })

  it('giá trị hỏng hay lạ: như chưa làm bước nào, bỏ loại bước không biết', () => {
    const k = `${LESSON_STEPS_KEY_PREFIX}a1-x`
    expect(loadLessonSteps('a1-x', memStore({ [k]: '{oops' }))).toBeNull()
    expect(loadLessonSteps('a1-x', memStore({ [k]: '"words"' }))).toBeNull()
    expect(loadLessonSteps('a1-x', memStore({ [k]: JSON.stringify({ done: ['words', 'dance', 3] }) }))?.done).toEqual([
      'words',
    ])
    expect(
      loadLessonSteps('a1-x', memStore({ [k]: JSON.stringify({ done: [], quiz: { correct: 9, total: 5 } }) }))?.quiz,
    ).toEqual({ correct: 5, total: 5 })
    expect(loadLessonSteps('a1-x', undefined)).toBeNull()
  })

  it('bộ nhớ lỗi khi ghi: không ném lỗi', () => {
    const bad = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => undefined,
    }
    expect(() => saveLessonSteps('a1-x', { done: ['words'] }, bad)).not.toThrow()
  })

  it('bước đang làm là bước đầu tiên chưa xong; xong hết thì -1', () => {
    const steps = buildLessonSteps(greet)
    expect(currentStepIndex(steps, [])).toBe(0)
    expect(currentStepIndex(steps, ['words', 'speak'])).toBe(1)
    expect(currentStepIndex(steps, ['words', 'listen', 'speak', 'quiz'])).toBe(-1)
  })
})
