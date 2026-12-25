import { describe, expect, it } from 'vitest'
import { firstUnfinishedStep, lessonResult, lessonRetryText } from '@shared/lessonResult'
import { openLessonStep, parseLessonProgress, type LessonStep } from '@shared/courseLesson'
import { currentStepIndex, lessonScore, loadLessonSteps, saveLessonSteps } from '@modules/journey/renderer/lessonSteps'

describe('Tự hoàn thành bài giáo trình', () => {
  it.each([
    [0, 0, true],
    [0, 1, false],
    [3, 5, true],
    [59, 99, false],
    [4, 5, true],
  ] as const)('đúng %i/%i', (correct, total, passed) => {
    expect(lessonResult({ correct, total }, true, false)).toEqual({ passed, shouldComplete: passed })
    expect(lessonResult({ correct, total }, false, false).shouldComplete).toBe(false)
  })
  it('không ghi lại trạng thái hay thưởng lại cho bài đã xong kể cả khi làm lại dưới 60%', () => {
    for (const correct of [0, 3, 5])
      expect(lessonResult({ correct, total: 5 }, true, true)).toEqual({ passed: true, shouldComplete: false })
    expect(lessonRetryText({ correct: 2, total: 5 }).vi).toBe('Đúng 2/5 câu – cần từ 60% để tính là đã học xong')
  })
  it('nhảy tới bước cuối vẫn phải quay lại bước thiếu trên cả hai nền tảng', () => {
    const desktop = currentStepIndex(
      [
        { kind: 'words', cards: [], patterns: false },
        { kind: 'quiz', mode: 'order', items: [] },
      ],
      ['quiz'],
    )
    const phone = firstUnfinishedStep([{ kind: 'learn' }, { kind: 'quiz' }], ['quiz'])
    for (const index of [desktop, phone]) {
      expect(index).toBe(0)
      expect(lessonResult({ correct: 5, total: 5 }, index < 0, false).shouldComplete).toBe(false)
    }
  })
  it('đọc điểm quiz cũ, cộng theo số câu nghe và quiz khi có cả hai', () => {
    const quiz = { correct: 2, total: 2 }
    let raw = JSON.stringify({ v: 1, done: ['listen', 'quiz'], quiz })
    const store = {
      getItem: () => raw,
      setItem: (_key: string, value: string) => {
        raw = value
      },
      removeItem: () => {},
    }
    const legacy = loadLessonSteps('a', store)!
    expect(lessonScore(legacy)).toEqual(quiz)
    saveLessonSteps('a', { ...legacy, listen: { correct: 1, total: 4 } }, store)
    const score = lessonScore(loadLessonSteps('a', store))
    expect(score).toEqual({ correct: 3, total: 6 })
    expect(lessonResult(score, true, false).passed).toBe(false)
  })
  it('điện thoại làm lại một bước không cộng trùng câu cũ', () => {
    const steps: LessonStep[] = [
      { kind: 'quiz', title: 'Quiz', items: [] },
      { kind: 'learn', title: 'Learn', items: [] },
    ]
    const scores = { quiz: { correct: 2, answered: 3 } }
    const old = parseLessonProgress(
      JSON.stringify({ a: { step: 1, item: 0, done: ['quiz'], ...scores.quiz, scores } }),
    ).a!
    expect(openLessonStep(steps, old, 0)).toMatchObject({ correct: 0, answered: 0, done: [] })
  })
  const four = (['learn', 'listen', 'build', 'quiz'] as const).map(
    (kind) => ({ kind, title: kind, items: [] }) as unknown as LessonStep,
  )
  const parse = (p: object) => parseLessonProgress(JSON.stringify({ a: { at: '', ...p } })).a!
  it('tiến độ 1.47.0 (chỉ có tổng): học tiếp thì giữ, làm lại thì không mang điểm mồ côi', () => {
    const midStep = parse({ step: 1, item: 3, correct: 3, answered: 3, done: ['learn'] })
    expect(openLessonStep(four, midStep, 1)).toBe(midStep)
    // Trả lời thêm một câu ở bản mới: scores chỉ biết câu đó, 3 câu cũ không rõ bước
    const mixed = parse({
      ...midStep,
      step: 2,
      item: 0,
      answered: 4,
      done: ['learn', 'listen'],
      scores: { listen: { correct: 0, answered: 1 } },
    })
    expect(openLessonStep(four, mixed, 1)).toMatchObject({ correct: 0, answered: 0, scores: {}, done: ['learn'] })
    const afterListen = parse({ step: 2, item: 0, correct: 4, answered: 4, done: ['learn', 'listen'] })
    expect(openLessonStep(four, afterListen, 1)).toMatchObject({ correct: 0, answered: 0, done: ['learn'] })
  })
  it('làm lại một bước vẫn giữ điểm các bước khác; điểm hỏng không ra số âm', () => {
    const scores = { listen: { correct: 3, answered: 4 }, build: { correct: 1, answered: 2 } }
    const p = parse({ step: 3, item: 0, correct: 4, answered: 6, done: ['learn', 'listen', 'build'], scores })
    expect(openLessonStep(four, p, 2)).toMatchObject({ correct: 3, answered: 4, done: ['learn', 'listen'] })
    const broken = parse({
      step: 2,
      correct: 2,
      answered: 2,
      done: ['listen'],
      scores: { listen: { correct: 9, answered: 4 } },
    })
    expect(broken.scores).toEqual({ listen: { correct: 4, answered: 4 } })
    expect(openLessonStep(four, broken, 1)).toMatchObject({ correct: 0, answered: 0 })
  })
})
