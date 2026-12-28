import { expect, it } from 'vitest'
import { mastery } from '@core/mastery'
import { checkEvent, checkForDay, checkHistory } from '@core/sessionCheck'
import {
  answer,
  courseAnswer,
  grammarAnswer,
  mistakeReset,
  patternId,
  production,
  unitAnswers,
  type Draft,
  type Evidence,
} from '@shared/evidence'
import { logEvidence } from '@shared/evidenceLogs'
import reading from '../../src/content/reading.json'

const readingPrompts = new Set(reading.flatMap((r) => r.questions.map((q) => q.prompt)))

const start = new Date(2026, 11, 1, 23, 59, 59)
const now = new Date(2026, 11, 4)
const at = (s: number) => new Date(+start + s * 1000).toISOString()
const event = (d: Draft, s: number, id = String(s)): Evidence => ({ ...d, at: at(s), id, novel: true })
const q = (n: number, ok = true, s = n) =>
  event(grammarAnswer('gr-to-be', { id: 'gr-to-be-e' + n, type: 'mcq' }, ok), s)
const topic = (...ev: Evidence[]) => mastery(ev, now).topics[0]
const first = q(1, true, 0)

it('qua nửa đêm đủ điều kiện kể cả chưa đủ 24 giờ, một câu đúng chưa đủ', () => {
  expect(mastery([first], start).topics[0]?.need).toEqual({ kind: 'wait', date: '2026-12-02' })
  expect(topic(first, q(2))).toMatchObject({ state: 'reinforce', need: { kind: 'fresh', count: 2 } })
  expect(topic(first, q(2), q(3), q(4, true, 86400))).toMatchObject({ state: 'verified', need: null })
  expect(topic(first, q(2), q(3), q(4, true, 4))).toMatchObject({ state: 'verified' })
  expect(topic(first, q(2), q(3), { ...q(4), novel: false })).toMatchObject({ need: { kind: 'fresh', count: 1 } })
})

it('hai máy ngoại tuyến gặp cùng câu chỉ tính mới một lần, gộp không phụ thuộc thứ tự', () => {
  const a = [first, q(2), q(3)]
  const b = [{ ...q(2), id: 'phone' }, q(3, true, 5)]
  const view = mastery([...a, ...b, ...a], now)
  expect(view.overview()).toEqual(mastery([...b, ...a], now).overview())
  expect(view.topics[0]).toMatchObject({ answered: 5, state: 'reinforce', need: { kind: 'fresh', count: 1 } })
  expect(view.detail('grammar:gr-to-be')?.attempts.filter((a) => a.fresh)).toHaveLength(3)
  expect(topic(...a, ...b, q(4, true, 6))?.state).toBe('verified')
})

it('cửa sổ trượt 3–5 câu mới, 80% đạt, tụt khi sai nhiều, 60% chưa vướng', () => {
  const good = [first, q(2), q(3), q(4)]
  expect(topic(...good, q(5, false))?.state).toBe('reinforce')
  expect(topic(...good, q(5, false), q(6))?.state).toBe('verified')
  expect(topic(...good, q(5, false), q(6, false))?.state).toBe('reinforce')
  expect(topic(...good, q(5, false), q(6, false), q(7, false))?.state).toBe('stuck')
  expect(topic(...good, q(5, false), q(6, false), q(7, false), q(8))?.need).toEqual({ kind: 'fresh', count: 3 })
})

it('chỉ đúng câu khác, khách quan, sau lần sai mới gỡ. Gộp lỗi theo câu', () => {
  const list = [q(3, false), q(3, false, 4), q(3, true, 5), { ...q(5, true, 6), basis: 'self' as const }]
  expect(topic(q(3, false), { ...q(4, true, 3), id: 'other' })?.openMistakes).toBe(1)
  const open = mastery(list, now).overview()
  expect(open.mistakes).toMatchObject([{ id: 'err-1mo0xk6-4xi3i6', times: 2, source: 'answer', retry: true }])
  expect(open.topics[0]).toMatchObject({ openMistakes: 1, need: { kind: 'fix', count: 1 } })
  expect(mastery([...list, q(6, true, 7)], now).overview()).toMatchObject({ mistakes: [], fixedThisWeek: 1 })
  expect(mastery([...list, q(6, true, 7)], new Date(2026, 11, 12)).overview().fixedThisWeek).toBe(0)
})

it('lỗi AI tính theo bài có nhận xét, không đếm sự kiện lỗi, lặp lại từ đầu, xóa được', () => {
  const key = 'grammar:private sentence'
  const id = patternId(key)
  const error = (s: number) =>
    event({ ...answer('writing-error', 'writing', 'write', 'free', id, 0, 'ai'), mistake: id }, s, 'issue' + s)
  const clean = (s: number) => event(production(s % 2 ? 'speaking' : 'writing', 'free', 'ai', 0.7), s)
  const notes = [
    { pattern_key: key, pattern: 'private sentence', example: 'a', correction: 'b', count: 4, last_seen_at: at(0) },
  ]
  const list = [error(0), clean(0), clean(1), clean(2), event(production('writing', 'free', 'self', null), 3)]
  const view = (...extra: Evidence[]) => mastery([...list, ...extra], now, notes).overview()
  expect(view().mistakes).toMatchObject([{ id, times: 4, cleanSince: 2, cleanNeeded: 3 }])
  expect(id).not.toContain('private')
  expect(view(clean(4))).toMatchObject({ mistakes: [], fixedThisWeek: 1 })
  expect(view(clean(4), error(4), clean(5)).mistakes[0]?.cleanSince).toBe(1)
  expect(view(event(mistakeReset(key), 4)).mistakes).toEqual([])
  expect(view(event(mistakeReset(key), 4), error(5)).mistakes[0]?.times).toBe(1)
  expect(mastery([], now, notes).overview().mistakes[0]?.times).toBe(4)
  expect(view().topics.every((t) => t.state === 'practiced')).toBe(true)
})

it('nói đuổi tính từ 0,8, không sửa sự kiện cũ, không áp cho IELTS hay điểm trôi chảy', () => {
  const shadow = (score: number) =>
    event(
      answer('listening', 'speaking', 'speak', 'ls-a1-coffee-order:shadow:1', 'listening:shadow', score, 'measurement'),
      0,
    )
  const ok = shadow(0.8)
  expect(topic(ok)).toMatchObject({ id: 'speaking:shadowing:A1', correct: 1, openMistakes: 0 })
  expect(ok.outcome).toBe('partial')
  expect(topic(shadow(0.799))).toMatchObject({ answered: 1, openMistakes: 1 })
  expect(topic(shadow(NaN))?.state).toBe('practiced')
  expect(topic(event(production('speaking', 'free', 'measurement', 0.95), 0))?.state).toBe('practiced')
  const band = logEvidence('lesson_attempts', 'a', {
    created_at: at(1),
    module: 'ielts',
    content_ref: 'speaking:x',
    details: { result: { skill: 'speaking', band: 7 } },
  })
  expect(topic(...band)).toMatchObject({ id: 'speaking:ielts', state: 'practiced', openMistakes: 0 })
})

it('quên thẻ từ, đề IELTS và lệch một hai chữ chính tả không thành lỗi cần sửa', () => {
  const dictation = (score: number) =>
    event(answer('listening', 'listening', 'listen', 'ls-a1-coffee-order:dictation:1', 'listening:dictation', score), 0)
  expect(topic(dictation(0.85))).toMatchObject({ correct: 1, openMistakes: 0 })
  expect(topic(dictation(0.7))).toMatchObject({ correct: 0, openMistakes: 0 })
  expect(topic(dictation(0.3))).toMatchObject({ correct: 0, openMistakes: 1 })
  const forgot = event(answer('review', 'vocabulary', 'review', 'cat', 'word:cat', 0, 'self'), 1)
  const ielts = event(answer('ielts', 'reading', 'read', 'x:1', 'ielts:reading', 0), 2)
  expect(mastery([forgot, ielts], now).overview().mistakes).toEqual([])
})

it('lỗi trả lời đứng trước nhưng vẫn chừa chỗ cho nhận xét AI', () => {
  const notes = Array.from({ length: 9 }, (_, i) => ({
    pattern_key: 'p' + i,
    pattern: 'p' + i,
    example: '',
    correction: '',
    count: 9,
    last_seen_at: at(0),
  }))
  const list = mastery(
    Array.from({ length: 30 }, (_, i) => q(i + 1, false)),
    now,
    notes,
  ).overview().mistakes
  expect(list.map((m) => m.source)).toEqual([...Array(15).fill('answer'), ...Array(5).fill('ai')])
})

it('bỏ nhóm không rõ, hồ sơ trống, ngoài tiếng Anh, mốc sai, câu bị gỡ và nhật ký thiếu novel', () => {
  const legacy = logEvidence('listening_history', 'x', {
    created_at: at(0),
    track_id: 'ls-a1-coffee-order',
    mode: 'gist',
    accuracy: NaN,
  })
  expect(topic(...legacy)).toMatchObject({ state: 'practiced', openMistakes: 0 })
  expect(
    mastery(
      [
        { ...first, mode: 'istqb' },
        { ...q(2), at: 'invalid' },
        q(3, true, 900000),
        { ...q(4), target: 'reading:removed' },
      ],
      now,
    ).overview(),
  ).toEqual({ topics: [], mistakes: [], fixedThisWeek: 0 })
  const missing = mastery([{ ...q(2, false), target: 'grammar:gr-removed' }], now)
  expect(missing.overview().mistakes).toMatchObject([{ to: null, prompt: null, retry: false }])
  expect(missing.detail('unknown')).toBeNull()
  expect(missing.retry('unknown')).toBeNull()
})

it('ghép chủ điểm rõ, chương, CEFR và dạng bài. Không lấy đề thi để sửa', () => {
  const group = (d: Draft) => topic(event(d, 0))?.id
  expect(group(courseAnswer('a1-present-simple', 'build', 0, true, false))).toBe('grammar:gr-present-simple')
  expect(group(courseAnswer('a1-basic-greetings', 'build', 0, true, false))).toBe('grammar:unit:a1-greetings')
  expect(group(courseAnswer('a1-basic-greetings', 'quiz', 0, true, false))).toBe('vocabulary:unit:a1-greetings')
  expect(group(unitAnswers('checkpoint-a2', [{ id: 'g-abc', correct: true }])[0]!)).toBe('grammar:A2')
  expect(group(production('writing', 'wp-sentence-about-me', 'self', null))).toBe('writing:sentence:A1')
  const exam = event(answer('placement', 'reading', 'read', 'test', 'placement:reading:A1', 0), 0)
  expect(mastery([exam], now).overview()).toMatchObject({ topics: [], mistakes: [] })
  const wrong = event(courseAnswer('a1-basic-greetings', 'quiz', 'night-door', true, false), 1)
  const view = mastery([exam, wrong], now)
  const error = view.overview().mistakes[0]!
  expect(error).toMatchObject({ topicId: 'reading:A1', prompt: expect.stringContaining("It's nine at night") })
  expect(view.topics[0]).toMatchObject({ answered: 2, openMistakes: 1 })
  const retry = view.retry(error.id)!
  expect(retry.items).toHaveLength(3)
  const item = retry.items[0]!
  const fixed = view.retryAnswer(error.id, retry.run, item.id, item.answer)!
  // Câu đọc hiểu cần bài đọc đi kèm nên không vào phần Sửa lại
  expect(retry.items.every((q) => !readingPrompts.has(q.prompt))).toBe(true)
  const other = { ...fixed.draft, source: 'reading', target: 'course:a1-pets:reading' }
  expect(topic(wrong, event(other, 2))?.openMistakes).toBe(1)
  expect(topic(wrong, event(fixed.draft, 2, fixed.id))?.openMistakes).toBe(0)
})

it('ưu tiên kiểm lại nhóm đã học, giữ nguyên trong ngày và không ghi nội dung câu', () => {
  const date = '2026-12-03'
  const leg = {
    kind: 'input',
    module: 'journey',
    key: 'x',
    contentRef: 'a1-basic-greetings',
    route: '',
    minutes: 5,
    status: 'todo',
    title: '',
  } as const
  const check = (events: Evidence[]) => checkForDay(date, [leg], checkHistory(date, events), true)
  const a = check([first])
  expect(a.items.slice(0, 3).every((q) => q.target === first.target)).toBe(true)
  expect(check([first, q(2, true, 90000)])).toEqual(a)
  const item = a.items[0]!
  const saved = checkEvent(a, checkHistory(date, [first]), item.id, item.answer)!
  expect(JSON.stringify(saved)).not.toContain(item.prompt)
  // Mở lại vẫn thấy đúng lựa chọn sai đã bấm
  const pick = (item.answer + 1) % item.options.length
  const bad = checkEvent(a, checkHistory(date, [first]), item.id, pick)!
  const reopened = check([first, { ...bad.draft, id: bad.id, at: new Date(2026, 11, 3, 9).toISOString(), novel: true }])
  expect(reopened.answers[item.id]).toBe(pick)
})

it('giới hạn 20 lỗi và 30 lượt, ưu tiên lặp nhiều rồi mới nhất', () => {
  const view = mastery([...Array.from({ length: 40 }, (_, i) => q(i + 1, false)), q(1, false, 0)], now)
  const list = view.overview().mistakes
  expect(list).toHaveLength(20)
  expect(list[0]?.times).toBe(2)
  expect(list[1]?.lastAt).toBe(at(40))
  const detail = view.detail(first.target)!
  expect(detail.attempts).toHaveLength(30)
  expect(detail.attempts[0]?.at).toBe(at(40))
  expect(detail.topic.openMistakes).toBe(40)
})

it('cùng lượt sửa ngoại tuyến có hai kết quả khác nhau vẫn hội tụ, chỉ tính mới một lần', () => {
  const a = q(3, false)
  const view = mastery([a], now)
  const id = view.overview().mistakes[0]!.id
  const { run, items } = view.retry(id)!
  const item = items[0]!
  const submitted = (choice: number) => {
    const e = view.retryAnswer(id, run, item.id, choice)!
    return event(e.draft, 5, e.id)
  }
  const good = submitted(item.answer),
    bad = submitted((item.answer + 1) % item.options.length)
  expect(good.id).not.toBe(bad.id)
  const result = mastery([a, good, bad], now)
  expect(result.overview()).toEqual(mastery([bad, good, a], now).overview())
  expect(result.detail(a.target)?.attempts.filter((q) => q.fresh)).toHaveLength(2)
  expect(result.retryAnswer(id, run, item.id, item.answer)).toBeNull()
})
