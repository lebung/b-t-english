import { describe, it, expect } from 'vitest'
import { courseAnswer } from '@shared/evidence'
import { logEvidence } from '@shared/evidenceLogs'

const at = '2026-12-01T00:00:00Z'

describe('Nhật ký bằng chứng', () => {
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
      submitted_at: at,
      data: JSON.stringify({ items: [item] }),
    })
    expect(events[0]).toMatchObject({ novel: true, target: 'lo:FL-1', outcome: 'correct' })
    const review = logEvidence('review_logs', 'web:1', {
      rating: 1,
      reviewed_at: at,
      word_key: 'test',
      state_before: 'new',
    })
    expect(review[0]).toMatchObject({ basis: 'self', method: 'review', novel: true })
    const ielts = logEvidence('lesson_attempts', 'd:1', {
      module: 'ielts',
      content_ref: 'writing:a',
      created_at: at,
      details: { result: { skill: 'writing', writing: [{ task: 'task1', band: 6, text: 'private' }] } },
    })
    expect(ielts[0]).toMatchObject({ basis: 'ai', method: 'write', score: 6, novel: false })
    expect(JSON.stringify([...events, ...ielts])).not.toContain('private')
  })
})
