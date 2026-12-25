import { describe, it, expect } from 'vitest'
import { answer, courseAnswer, evidenceState, openMistakes, type Evidence } from '@shared/evidence'
import { logEvidence } from '@shared/evidenceLogs'

const now = new Date('2026-12-04T00:00:00Z')
const first: Evidence = {
  ...answer('grammar', 'grammar', 'type', 'one', 'tense', 0),
  at: '2026-12-01T00:00:00Z',
  id: 'a',
  novel: true,
}
const later: Evidence = { ...first, id: 'b', at: '2026-12-02T00:00:00Z', ref: 'two', outcome: 'correct', score: 1 }

describe('Bằng chứng theo điểm kiến thức', () => {
  it('cần câu mới, đúng khách quan sau đủ 24 giờ', () => {
    for (const basis of ['junit', 'measurement', 'answer'] as const) {
      const pass = { ...later, basis }
      expect(evidenceState([pass, first, pass], now).get('tense')).toBe('verified')
      expect(openMistakes([pass, first])).toEqual([])
    }
    for (const patch of [
      { basis: 'ai' },
      { basis: 'self' },
      { outcome: 'partial' },
      { novel: false },
      { at: '2026-12-01T23:59:59Z' },
      { at: '2027-01-01T00:00:00Z' },
    ] as const) {
      expect(evidenceState([first, { ...later, ...patch }], now).get('tense')).not.toBe('verified')
    }
  })
  it('câu cũ, tự chấm và câu đồng thời không gỡ lỗi', () => {
    for (const fix of [
      { ...later, ref: first.ref, novel: false },
      { ...later, basis: 'self' as const },
      { ...later, at: first.at },
    ]) {
      expect(openMistakes([first, fix])).toEqual([first])
    }
    expect(evidenceState([first, first], now).get('tense')).toBe('reinforce')
    expect(evidenceState([first, { ...later, outcome: 'wrong' }], now).get('tense')).toBe('stuck')
    expect(evidenceState([{ ...later, basis: 'ai' }], now).get('tense')).toBe('practiced')
  })
  it('hai máy cùng ghi mới một câu chỉ tính lần gặp đầu tiên', () => {
    const same = { ...later, ref: first.ref }
    expect(evidenceState([{ ...first, outcome: 'correct' }, same], now).get('tense')).toBe('reinforce')
    expect(openMistakes([first, later, { ...same, at: '2026-12-03T00:00:00Z', id: 'c' }])).toEqual([])
  })
  it('bước nghe dự phòng dùng chữ', () => {
    expect(courseAnswer('a', 'listen', 1, false, true)).toMatchObject({ method: 'read', skill: 'reading' })
    expect(courseAnswer('a', 'listen', 1, true, true)).toMatchObject({ method: 'listen', skill: 'listening' })
  })
  it('không mang đề riêng, câu trả lời hay đoạn viết vào sự kiện', () => {
    const item = {
      qid: 'q1',
      lo: 'FL-1',
      correct: ['A'],
      given: ['A'],
      seenBefore: 0,
      stem: 'private',
      options: ['private'],
    }
    const events = logEvidence('istqb_attempts', 'exam', {
      status: 'submitted',
      submitted_at: first.at,
      data: JSON.stringify({ items: [item] }),
    })
    expect(events[0]).toMatchObject({ novel: true, target: 'lo:FL-1', outcome: 'correct' })
    const review = logEvidence('review_logs', 'web:1', {
      rating: 1,
      reviewed_at: first.at,
      word_key: 'test',
      state_before: 'new',
    })
    expect(review[0]).toMatchObject({ basis: 'self', method: 'review', novel: true })
    const ielts = logEvidence('lesson_attempts', 'd:1', {
      module: 'ielts',
      content_ref: 'writing:a',
      created_at: first.at,
      details: { result: { skill: 'writing', writing: [{ task: 'task1', band: 6, text: 'private' }] } },
    })
    expect(ielts[0]).toMatchObject({ basis: 'ai', method: 'write', score: 6, novel: false })
    expect(JSON.stringify([...events, ...ielts])).not.toContain('private')
  })
})
