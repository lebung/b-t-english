// Đề thi thử tiếng Việt trên máy tính: 60 phút, đề toàn câu có bản dịch, kết quả tách riêng
import { describe, expect, it } from 'vitest'
import { SYLLABUS } from '../../src/modules/istqb/main/content'
import { IstqbService } from '../../src/modules/istqb/main/service'
import { translationOf, VI_EXAM_TITLE } from '../../src/modules/istqb/shared/lang'
import { makeKernel } from '../helpers/kernel'

async function setup() {
  const t = new Date('2026-12-07T08:00:00Z').getTime()
  const { kernel } = await makeKernel({ mockAi: false, now: () => new Date(t) })
  let seed = 0
  return new IstqbService(kernel, () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280))
}

describe('ISTQB – đề thi thử tiếng Việt', () => {
  it('khoá 60 phút, chỉ câu có bản dịch, đánh dấu và tách điểm', async () => {
    const svc = await setup()
    const view = svc.start({ mode: 'standard', nonNative: true, examLang: 'vi' })
    expect(view.examLang).toBe('vi')
    expect(view.title).toBe(VI_EXAM_TITLE)
    expect(view.minutes).toBe(SYLLABUS.exam.minutes)
    expect(view.questions).toHaveLength(40)
    expect(view.questions.filter((q) => !translationOf(q))).toEqual([])

    view.questions.forEach((_, i) =>
      svc.answer({
        attemptId: view.attemptId,
        index: i,
        given: ['a'],
        marked: false,
        timeSec: 30,
        elapsedSec: 30 * (i + 1),
      }),
    )
    const res = svc.submit({ attemptId: view.attemptId, elapsedSec: 1200 })
    expect(res.summary.examLang).toBe('vi')
    expect(res.nonNative).toBe(false)

    const ov = svc.overview()
    expect(ov.langSplit.vi.attempts).toBe(1)
    expect(ov.langSplit.en.attempts).toBe(0)
    expect(ov.recent[0]!.examLang).toBe('vi')

    const plain = svc.start({ mode: 'standard', nonNative: true })
    expect(plain.examLang).toBeUndefined()
    expect(plain.minutes).toBe(SYLLABUS.exam.minutesNonNative)
  })
})

describe('ISTQB – ngôn ngữ thi chọn trước', () => {
  it('luyện thích ứng cũng làm bằng tiếng Việt đã chọn', async () => {
    const svc = await setup()
    const v = svc.start({ mode: 'adaptive', nonNative: true, size: 10, examLang: 'vi' })
    expect(v.examLang).toBe('vi')
  })
})
