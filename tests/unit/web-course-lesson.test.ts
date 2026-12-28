// Bài giáo trình thành phiên học có bước (PLAN UX 4.1): dựng bước từ dữ liệu sẵn có, ổn định theo mã bài,
// lưu tiến độ trong kho key-value (đọc được giá trị hỏng/cũ), và đủ bước tương tác cho mọi bài của giáo trình.
import { describe, expect, it } from 'vitest'
import {
  buildCorrect,
  buildLessonSteps,
  buildTiles,
  courseProgressKey,
  gradedSteps,
  lessonRng,
  lessonStepInput,
  openLessonStep,
  LESSON_PROGRESS_MAX,
  parseLessonProgress,
  putLessonProgress,
  usableSentences,
  type LessonStepInput,
} from '../../src/shared/courseLesson'
import * as jcontent from '../../web/src/lib/en-path/journeyContent'

const basic: LessonStepInput = {
  lessonId: 'a1-basic-greetings',
  words: [
    { word: 'hello', ipa: '/həˈləʊ/', meaningVi: 'xin chào', example: 'Hello, how are you?' },
    { word: 'goodbye', meaningVi: 'tạm biệt' },
    { word: 'morning', meaningVi: 'buổi sáng' },
    { word: 'night', meaningVi: 'ban đêm' },
  ],
  grammar: ['Good morning!', 'My name is {name}.', 'Nice to meet you.'],
  pool: {
    words: [
      { word: 'cat', meaningVi: 'con mèo' },
      { word: 'dog', meaningVi: 'con chó' },
    ],
    sentences: [],
  },
  audio: true,
}

describe('buildLessonSteps', () => {
  it('đủ bốn bước theo thứ tự học từ → nghe → ghép câu → câu hỏi nhanh', () => {
    const steps = buildLessonSteps(basic)
    expect(steps.map((s) => s.kind)).toEqual(['learn', 'listen', 'build', 'quiz'])
    expect(steps.map((s) => s.title)).toEqual(['Học từ', 'Nghe và chọn', 'Ghép câu', 'Câu hỏi nhanh'])
    expect(gradedSteps(steps)).toBe(3)
    for (const s of steps)
      if (s.kind === 'listen' || s.kind === 'quiz')
        for (const it of s.items) expect(it.options[it.answerIndex]).toBeTruthy()
  })

  it('ổn định theo mã bài (vào lại giữa chừng vẫn đúng câu)', () => {
    expect(JSON.stringify(buildLessonSteps(basic))).toBe(JSON.stringify(buildLessonSteps(basic)))
  })

  it('bỏ câu mẫu có chỗ {…} và câu quá ngắn', () => {
    expect(usableSentences(['My name is {name}.', 'Hi!', 'Nice to meet you.', 'nice to meet you.'])).toEqual([
      'Nice to meet you.',
    ])
  })

  it('máy không có giọng đọc: bước 2 là Đọc và chọn (nghĩa → từ)', () => {
    const steps = buildLessonSteps({ ...basic, audio: false })
    const read = steps.find((s) => s.kind === 'listen')
    expect(read?.title).toBe('Đọc và chọn')
    if (read?.kind === 'listen') for (const it of read.items) expect(it.reveal).toContain(it.options[it.answerIndex]!)
  })

  it('bài chỉ có câu mẫu: học mẫu câu, nghe câu, ghép câu và chọn từ còn thiếu', () => {
    const steps = buildLessonSteps({
      ...basic,
      words: [],
      grammar: ['Is there any milk?', "There isn't any sugar.", 'There are some eggs.'],
      pool: { words: [], sentences: ['I like coffee.', 'Do you like tea?'] },
    })
    expect(steps.map((s) => s.kind)).toEqual(['learn', 'listen', 'build', 'quiz'])
    expect(steps[0]?.title).toBe('Học mẫu câu')
    const quiz = steps[3]
    if (quiz?.kind !== 'quiz') throw new Error('thiếu câu hỏi nhanh')
    for (const it of quiz.items) {
      expect(it.gap).toBeTruthy()
      expect(`${it.gap!.before} ${it.options[it.answerIndex]}${it.gap!.after}`.trim()).toBe(it.prompt)
    }
  })
})

describe('ghép câu', () => {
  it('mảnh xáo khác thứ tự gốc; ghép đúng thứ tự thì đúng', () => {
    const tiles = buildTiles('Nice to meet you.', lessonRng('x'))
    expect(tiles.join(' ')).not.toBe('Nice to meet you.')
    expect([...tiles].sort()).toEqual(['Nice', 'to', 'meet', 'you.'].sort())
    expect(buildCorrect('Nice to meet you.', ['Nice', 'to', 'meet', 'you.'])).toBe(true)
    expect(buildCorrect('Nice to meet you.', ['to', 'Nice', 'meet', 'you.'])).toBe(false)
  })
})

describe('tiến độ trong bài (kho key-value)', () => {
  it('khóa theo người dùng', () => {
    expect(courseProgressKey('u1')).toBe('lq.course.u1')
    expect(courseProgressKey(null)).toBe('lq.course.anon')
  })
  it('giá trị hỏng hay sai dạng thì bỏ qua', () => {
    expect(parseLessonProgress('{oops')).toEqual({})
    expect(parseLessonProgress('[1,2]')).toEqual({})
    expect(parseLessonProgress(JSON.stringify({ a: { step: 2, item: -1, done: ['learn', 'x'], at: 5 } }))).toEqual({
      a: { step: 2, item: 0, correct: 0, answered: 0, done: ['learn'], at: '' },
    })
  })
  it('giữ tối đa LESSON_PROGRESS_MAX bài mới nhất; null xóa bài', () => {
    let map = {}
    for (let i = 0; i < LESSON_PROGRESS_MAX + 3; i++)
      map = putLessonProgress(map, `l${i}`, {
        step: 0,
        item: 0,
        correct: 0,
        answered: 0,
        done: [],
        at: `2026-12-${String(10 + Math.floor(i / 24)).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00:00Z`,
      })
    expect(Object.keys(map)).toHaveLength(LESSON_PROGRESS_MAX)
    expect(map).not.toHaveProperty('l0')
    expect(putLessonProgress(map, 'l5', null)).not.toHaveProperty('l5')
  })
})

describe('giáo trình thật (dữ liệu đi kèm)', () => {
  it('tải câu theo bài, giữ thứ tự cũ và vị trí đang làm kể cả khi chưa có âm thanh', async () => {
    const { syllabus, checks } = await jcontent.loadSyllabus()
    const { lookup } = await jcontent.loadLibrary()
    for (const id of ['a1-basic-greetings', 'a2-some-any'])
      for (const audio of [true, false]) {
        const before = buildLessonSteps(lessonStepInput(syllabus, id, lookup, audio)!)
        const after = buildLessonSteps(lessonStepInput(syllabus, id, lookup, audio, checks)!)
        const quiz = after.at(-1)
        if (quiz?.kind !== 'quiz') throw new Error(id)
        expect([...after.slice(0, -1), { ...quiz, items: quiz.items.slice(0, -2) }]).toEqual(before)
        expect(quiz.items.slice(-2).map((q) => q.checkId)).toEqual(
          checks.filter((q) => q.lessonId === id).map((q) => q.id),
        )
        const saved = {
          step: before.length - 1,
          item: 1,
          done: before.slice(0, -1).map((s) => s.kind),
          correct: 1,
          answered: 2,
          at: '',
        }
        const progress = parseLessonProgress(JSON.stringify({ [id]: saved }))[id]!
        expect(openLessonStep(after, progress, saved.step)).toEqual(saved)
      }
  })

  it('mọi bài có ít nhất 3 bước, 2 bước chấm điểm; gần như mọi bài có 3 bước chấm điểm', async () => {
    const { syllabus } = await jcontent.loadSyllabus()
    const lib = await jcontent.loadLibrary()
    const ids = syllabus.flatMap((l) => l.units.flatMap((u) => u.lessons.map((x) => x.id)))
    for (const audio of [true, false]) {
      const all = ids.map((id) => buildLessonSteps(lessonStepInput(syllabus, id, lib.lookup, audio)!))
      // Tiêu chí GĐ4: từ Bắt đầu tới Xong có ít nhất 3 bước tương tác, trong đó ít nhất 2 bước chấm đúng/sai
      expect(Math.min(...all.map((s) => s.length))).toBeGreaterThanOrEqual(3)
      expect(Math.min(...all.map(gradedSteps))).toBeGreaterThanOrEqual(2)
      if (audio) expect(all.filter((s) => gradedSteps(s) >= 3).length / ids.length).toBeGreaterThan(0.95)
    }
    // Bài mẫu của bộ chụp ảnh và test e2e: đủ 4 bước
    const first = buildLessonSteps(lessonStepInput(syllabus, 'a1-basic-greetings', lib.lookup, true)!)
    expect(first.map((s) => s.kind)).toEqual(['learn', 'listen', 'build', 'quiz'])
  })
})
