// Nhãn ISTQB dùng chung hai nền tảng (PLAN UX 2.8): chương, mục, LO, cấp K, mức sẵn sàng
import { describe, expect, it } from 'vitest'
import SYLLABUS from '../../src/modules/istqb/content/ctfl-syllabus.json'
import LESSONS from '../../src/modules/istqb/content/lessons.json'
import {
  chapterLabel,
  chapterTitleEn,
  kLabel,
  loLabel,
  loText,
  READINESS_ORDER,
  READINESS_SCALE,
  readinessLine,
  readinessStatus,
  sectionLabel,
} from '../../src/shared/istqbLabels'
import { ISTQB_CHAPTERS, ISTQB_SECTIONS } from '../../src/shared/names'

describe('chapterLabel', () => {
  it('viết tên chương tiếng Việt theo từng dạng', () => {
    expect(chapterLabel(4)).toBe('Chương 4 · Phân tích và thiết kế kiểm thử')
    expect(chapterLabel('4', 'short')).toBe('Chương 4')
    expect(chapterLabel(4, 'code')).toBe('C4')
    expect(chapterLabel(4, 'name')).toBe('Phân tích và thiết kế kiểm thử')
    expect(chapterTitleEn(4)).toBe('Test Analysis and Design')
  })

  it('chương lạ không vỡ', () => {
    expect(chapterLabel(9)).toBe('Chương 9')
    expect(chapterLabel(9, 'name')).toBe('')
  })

  it('đủ mọi chương và mục của giáo trình, tên tiếng Anh khớp giáo trình', () => {
    for (const c of SYLLABUS.chapters) {
      expect(ISTQB_CHAPTERS[c.n]?.en).toBe(c.title)
      for (const s of c.sections) {
        expect(ISTQB_SECTIONS[s.id]?.en).toBe(s.title)
        expect(sectionLabel(s.id)).toMatch(new RegExp(`^${s.id.replace('.', '\\.')} · \\S`))
      }
    }
    expect(Object.keys(ISTQB_SECTIONS)).toHaveLength(SYLLABUS.chapters.flatMap((c) => c.sections).length)
    expect(sectionLabel('9.9')).toBe('9.9')
  })
})

describe('loLabel và kLabel', () => {
  it('tên tiếng Việt là chính, mã LO và cấp K là phụ', () => {
    const lo = SYLLABUS.los.find((l) => l.id === 'FL-1.1.1')!
    const titleVi = (LESSONS as Record<string, { titleVi: string }>)[lo.id]!.titleVi
    const l = loLabel(lo, titleVi)
    expect(l).toEqual({ title: titleVi, code: 'FL-1.1.1', en: lo.text, k: 'K1 · Nhớ' })
    expect(loText(lo, titleVi)).toBe(`${titleVi} · FL-1.1.1`)
  })

  it('thiếu tên tiếng Việt thì dùng câu gốc, thiếu cả hai thì dùng mã', () => {
    expect(loLabel({ id: 'FL-9.9.9', text: 'Do things' }).title).toBe('Do things')
    expect(loLabel({ id: 'FL-9.9.9' }, '  ').title).toBe('FL-9.9.9')
    expect(loText({ id: 'FL-9.9.9' })).toBe('FL-9.9.9')
  })

  it('mọi LO của giáo trình có tên tiếng Việt', () => {
    for (const lo of SYLLABUS.los) {
      const vi = (LESSONS as Record<string, { titleVi?: string }>)[lo.id]?.titleVi
      expect(loLabel(lo, vi).title).not.toBe(lo.text)
    }
  })

  it('cấp K kèm nghĩa', () => {
    expect(kLabel(1)).toBe('K1 · Nhớ')
    expect(kLabel('K2')).toBe('K2 · Hiểu')
    expect(kLabel('3')).toBe('K3 · Áp dụng')
  })
})

describe('mức sẵn sàng', () => {
  it('thang bốn bậc theo PLAN', () => {
    expect(READINESS_ORDER.map((r) => READINESS_SCALE[r]).join(' · ')).toBe(
      'Chưa sẵn sàng · Sát ngưỡng · Gần đạt · Có thể đạt',
    )
  })

  it('chưa có đề chuẩn thì là "chưa đủ dữ liệu", không phải "Chưa sẵn sàng"', () => {
    const s = readinessStatus({ level: 'not_ready', standardAttempts: 0 })
    expect(s).toEqual({ insufficient: true, label: 'Chưa đủ dữ liệu – cần 1 đề chuẩn', need: 1 })
    expect(readinessLine({ level: 'not_ready', standardAttempts: 0 }, [])).toBe(
      'Sẵn sàng: Chưa đủ dữ liệu – cần 1 đề chuẩn',
    )
  })

  it('đủ dữ liệu thì giữ kết luận', () => {
    expect(readinessStatus({ level: 'not_ready', standardAttempts: 2 })).toEqual({
      insufficient: false,
      label: 'Chưa sẵn sàng',
      need: 0,
    })
    expect(readinessLine({ level: 'borderline', standardAttempts: 3 }, [68, 62, 65])).toBe(
      'Sẵn sàng: Sát ngưỡng · 3 đề gần nhất 62–68%',
    )
    expect(readinessLine({ level: 'approaching', standardAttempts: 1 }, [70])).toBe(
      'Sẵn sàng: Gần đạt · đề gần nhất 70%',
    )
  })
})
