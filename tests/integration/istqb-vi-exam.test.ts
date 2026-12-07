// Đề thi thử tiếng Việt trên máy tính: 60 phút, đề toàn câu có bản dịch, kết quả tách riêng
import fs from 'node:fs'
import path from 'node:path'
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

describe('ISTQB – gói đề mẫu đặt trong thư mục dữ liệu', () => {
  it('nhập một lần với đáp án chính thức, LO theo bảng đề mẫu, dùng được ở chế độ đề mẫu', async () => {
    const svc = await setup()
    const kernel = (svc as unknown as { k: { paths: { userData: string } } }).k
    const dir = path.join(kernel.paths.userData, 'istqb-packs')
    fs.mkdirSync(dir, { recursive: true })
    const pack = {
      kind: 'istqb-sample-pack',
      sampleSet: 'A',
      lang: 'vi',
      title: 'Bộ Đề thi Mẫu A',
      source: 'thử',
      questions: [
        {
          number: 1,
          stem: 'Câu một?',
          options: ['a', 'b', 'c', 'd'].map((key) => ({ key, text: `Phương án ${key}` })),
          answer: ['c'],
          select: 1,
        },
        {
          number: 6,
          stem: 'Câu sáu?',
          options: ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key, text: `Phương án ${key}` })),
          answer: ['e', 'a'],
          select: 2,
        },
      ],
    }
    fs.writeFileSync(path.join(dir, 'a-vi.json'), JSON.stringify(pack))
    fs.writeFileSync(path.join(dir, 'broken.json'), '{"kind":"x"}')
    const r = svc.importPacks()
    expect(r).toMatchObject({ added: 2, skipped: 0 })
    expect(r.failed).toHaveLength(1)
    expect(fs.existsSync(path.join(dir, 'a-vi.json.imported'))).toBe(true)
    expect(fs.existsSync(path.join(dir, 'broken.json.failed'))).toBe(true)

    // Đặt lại gói thì không nhập trùng
    fs.writeFileSync(path.join(dir, 'again.json'), JSON.stringify(pack))
    expect(svc.importPacks()).toMatchObject({ added: 0, skipped: 2 })

    const ov = svc.overview()
    expect(ov.sampleSets).toEqual([{ set: 'A', questions: 2 }])
    const v = svc.start({ mode: 'sample', nonNative: true, sampleSet: 'A' })
    expect(v.examLang).toBe('vi')
    expect(v.title).toContain('tiếng Việt')
    expect(v.questions.map((q) => [q.lo, q.select])).toEqual([
      ['FL-1.1.1', 1],
      ['FL-1.4.5', 2],
    ])
  })
})
