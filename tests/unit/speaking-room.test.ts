// Phòng nói (PLAN UX 4.8): màn hoàn thành chung (số câu, điểm, câu cần luyện lại, bước tiếp theo), nhãn nút ghi âm
// ba trạng thái và một câu báo micro cho Phòng nói và IELTS Nói
import { describe, expect, it } from 'vitest'
import { NEXT_STEP_MAX_LINKS } from '../../src/shared/nextStep'
import {
  MIC_TEXT,
  recordActionLabel,
  recordStatusText,
  speakingNextStep,
  speakingSummary,
} from '../../src/shared/speakingRoom'

describe('speakingSummary', () => {
  it('đếm câu đã nói, trung bình chỉ trên câu có điểm, câu yếu thấp nhất trước', () => {
    const s = speakingSummary(
      [
        { label: 'a', score: 0.9 },
        { label: 'b', score: 0.5 },
        { label: 'c' },
        { label: 'd', score: null },
        { label: 'e', score: 0.7 },
      ],
      12.4,
    )
    expect(s).toMatchObject({ total: 5, done: 4, xp: 12 })
    expect(s.avg).toBeCloseTo((0.9 + 0.5 + 0.7) / 3)
    expect(s.weak.map((w) => w.label)).toEqual(['b', 'e'])
    expect(s.weak[0]?.index).toBe(1)
  })

  it('chưa câu nào có điểm: avg null, không có câu yếu', () => {
    const s = speakingSummary([{ label: 'a', score: null }, { label: 'b' }])
    expect(s).toMatchObject({ done: 1, avg: null, weak: [] })
  })
})

describe('speakingNextStep', () => {
  const sum = (items: { label: string; score?: number | null }[]) => speakingSummary(items)

  it('còn câu yếu: luyện lại câu yếu, liên kết bài tiếp theo và về Phòng nói', () => {
    const p = speakingNextStep(
      sum([
        { label: 'Hi there', score: 0.4 },
        { label: 'ok', score: 1 },
      ]),
      'Bài B',
    )
    expect(p).toMatchObject({ kind: 'retry-weak', action: 'Luyện lại câu yếu', title: 'Luyện lại 1 câu cần luyện' })
    expect(p.detail).toContain('Hi there')
    expect(p.detail).toContain('40%')
    expect(p.links.map((l) => l.kind)).toEqual(['next-prompt', 'home'])
  })

  it('không còn câu yếu: bài tiếp theo là nút chính', () => {
    const p = speakingNextStep(sum([{ label: 'a', score: 0.95 }]), 'Ordering coffee')
    expect(p).toMatchObject({ kind: 'next-prompt', title: 'Ordering coffee', action: 'Bài tiếp theo' })
    expect(p.links.map((l) => l.kind)).toEqual(['retry', 'home'])
  })

  it('hết bài gợi ý: về Phòng nói; chưa nói câu nào: luyện lại', () => {
    expect(speakingNextStep(sum([{ label: 'a', score: null }]), null).kind).toBe('home')
    expect(speakingNextStep(sum([{ label: 'a' }]), 'X').kind).toBe('retry')
  })

  it('tối đa hai liên kết phụ, cả hai ngôn ngữ', () => {
    for (const lang of ['vi', 'en'] as const)
      for (const items of [[{ label: 'a', score: 0.1 }], [{ label: 'a', score: 1 }], [{ label: 'a' }]])
        for (const next of ['N', null])
          expect(speakingNextStep(sum(items), next, lang).links.length).toBeLessThanOrEqual(NEXT_STEP_MAX_LINKS)
  })
})

describe('nút ghi âm và câu báo micro', () => {
  it('ba trạng thái của nút', () => {
    expect(recordActionLabel('idle')).toBe('Ghi âm')
    expect(recordActionLabel('idle', { again: true })).toBe('Ghi lại')
    expect(recordActionLabel('idle', { idleLabel: 'Trả lời' })).toBe('Trả lời')
    expect(recordActionLabel('recording', { elapsedSec: 65 })).toBe('Dừng · 1:05')
    expect(recordActionLabel('recording', { elapsedSec: 3, stopLabel: 'Dừng & lưu' })).toBe('Dừng & lưu · 0:03')
    expect(recordActionLabel('processing')).toBe('Đang xử lý…')
  })

  it('dòng trạng thái có đồng hồ khi đang ghi', () => {
    expect(recordStatusText('recording', { elapsedSec: 5, maxSec: 30 })).toBe('Đang ghi 0:05 / 0:30')
    expect(recordStatusText('idle', { maxSec: 30 })).toContain('tối đa 0:30')
  })

  it('một câu báo micro, viết đúng (không còn "chưa được dùng micro")', () => {
    expect(MIC_TEXT.vi.denied).toMatch(/^Ứng dụng chưa được phép dùng micro\./)
    expect(MIC_TEXT.en.denied).toMatch(/microphone/)
  })
})
