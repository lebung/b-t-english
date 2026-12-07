// Đề thi thử tiếng Việt: chỉ tiếng Việt, 60 phút, kết quả tách riêng
import { describe, expect, it } from 'vitest'
import { SYLLABUS } from '../../src/modules/istqb/main/content'
import { langSplit, langSplitText, summarize } from '../../src/modules/istqb/shared/analysis'
import { translationOf, VI_EXAM_TITLE } from '../../src/modules/istqb/shared/lang'
import type { AttemptRecord } from '../../src/modules/istqb/shared/types'
import { modeLabel, questionsFromCache, startAttempt, submitAttempt } from '../../web/src/lib/istqb'

let n = 0
const uuid = () => `id-${++n}`

async function exam(examLang?: 'vi', nonNative = true) {
  return startAttempt({
    mode: 'standard',
    nonNative,
    attempts: [],
    questions: questionsFromCache(null),
    now: new Date('2026-12-07T08:00:00Z'),
    uuid,
    rng: () => 0.42,
    lang: 'en',
    examLang,
  })
}

describe('Đề thi thử tiếng Việt', () => {
  it('40 câu, đúng 60 phút dù bật thêm giờ, luôn hiện tiếng Việt', async () => {
    const a = await exam('vi')
    expect(a.items).toHaveLength(40)
    expect(a.mode).toBe('standard')
    expect(a.config.examLang).toBe('vi')
    expect(a.config.minutes).toBe(SYLLABUS.exam.minutes)
    expect(a.config.nonNative).toBe(false)
    expect(a.config.title).toBe(VI_EXAM_TITLE)
    expect(a.lang).toBe('vi')
    expect(a.instant).toBe(false)
  })

  it('mọi câu trong đề đều có bản dịch tiếng Việt', async () => {
    const a = await exam('vi')
    const missing = a.items.filter((it) => !translationOf(it))
    expect(missing.map((it) => it.qid)).toEqual([])
  })

  it('đề chuẩn thường không bị ảnh hưởng', async () => {
    const a = await exam(undefined)
    expect(a.config.examLang).toBeUndefined()
    expect(a.config.minutes).toBe(SYLLABUS.exam.minutesNonNative)
    expect(a.lang).toBe('en')
    expect(modeLabel(a)).toBe('Đề chuẩn')
  })

  it('kết quả tách riêng theo ngôn ngữ thi', async () => {
    const submit = (a: AttemptRecord, right: number) => {
      const items = a.items.map((it, i) => ({ ...it, given: i < right ? it.correct : [] }))
      return submitAttempt({ ...a, items }, 1800, new Date('2026-12-07T08:40:00Z'), uuid).record
    }
    const vi = submit(await exam('vi'), 30)
    const en = submit(await exam(undefined), 20)
    expect(summarize(vi).examLang).toBe('vi')
    expect(summarize(en).examLang).toBeUndefined()
    expect(modeLabel(summarize(vi))).toBe('Đề tiếng Việt')
    const split = langSplit([vi, en])
    expect(split.vi).toMatchObject({ attempts: 1, avgPct: 75, passed: 1 })
    expect(split.en).toMatchObject({ attempts: 1, avgPct: 50, passed: 0 })
    expect(langSplitText(split)).toContain('Thi tiếng Việt: trung bình 75%')
    expect(langSplitText(langSplit([en]))).toBeNull()
  })
})

describe('Ngôn ngữ thi chọn trước cho mọi loại bài', () => {
  it('luyện thích ứng bằng tiếng Việt không cộng giờ, không đổi tên loại bài', async () => {
    const a = await startAttempt({
      mode: 'adaptive',
      size: 10,
      nonNative: true,
      attempts: [],
      questions: questionsFromCache(null),
      now: new Date('2026-12-07T08:00:00Z'),
      uuid,
      rng: () => 0.42,
      examLang: 'vi',
    })
    expect(a.config.examLang).toBe('vi')
    expect(a.config.nonNative).toBe(false)
    expect(a.lang).toBe('vi')
    expect(modeLabel(a)).toBe('Luyện thích ứng')
  })
})

describe('Đề mẫu chính thức đồng bộ sang điện thoại', () => {
  it('câu đề mẫu trên tài khoản dựng được đề mẫu, không lọt vào đề luyện', async () => {
    const official = (n: number) => ({
      ...questionsFromCache(null)[0]!,
      id: `sample-A-${n}-vi`,
      version: 1,
      source: 'sample-import',
      official: true,
      private: true,
      status: 'approved' as const,
      provenance: { sampleSet: 'A', number: n, lang: 'vi' },
      stem: `Câu mẫu ${n}`,
    })
    const cache = {
      rows: {
        istqb_questions: Object.fromEntries(
          [2, 1].map((n) => [`k${n}`, { deleted: false, data: { data: JSON.stringify(official(n)) } }]),
        ),
      },
    } as unknown as Parameters<typeof questionsFromCache>[0]
    const questions = questionsFromCache(cache)
    const a = await startAttempt({
      mode: 'sample',
      sampleSet: 'A',
      nonNative: true,
      attempts: [],
      questions,
      now: new Date('2026-12-07T08:00:00Z'),
      uuid,
    })
    expect(a.items.map((it) => it.stem)).toEqual(['Câu mẫu 1', 'Câu mẫu 2'])
    expect(a.config.examLang).toBe('vi')
    expect(a.config.title).toContain('tiếng Việt')
    const std = await exam('vi')
    expect(std.items.some((it) => it.official)).toBe(false)
  })
})
