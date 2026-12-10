// Nhãn chương, LO, cấp K và mức sẵn sàng ISTQB trên máy tính (PLAN 2.8)
import { describe, expect, it } from 'vitest'
import type { ReadinessResult } from '../../src/modules/istqb/shared/analysis'
import {
  chapterLabel,
  isGradedMode,
  kLabel,
  loLabel,
  outcomeLabel,
  plainText,
  READINESS,
  READINESS_SCALE,
  readinessView,
  recentStandardRange,
} from '../../src/modules/istqb/renderer/labels'

const base: ReadinessResult = {
  level: 'not_ready',
  confidence: 'insufficient',
  evidence: [],
  risks: [],
  criticalLos: [],
  standardAttempts: 0,
  coverage: { answered: 0, total: 64 },
  actions: [],
}

describe('ISTQB labels', () => {
  it('names chapters in Vietnamese with the number as the short form', () => {
    expect(chapterLabel(4)).toBe('Chương 4 · Phân tích và thiết kế kiểm thử')
    expect(chapterLabel('4', 'short')).toBe('Chương 4')
    expect(chapterLabel(1, 'name')).toBe('Cơ bản về kiểm thử')
    expect(chapterLabel(9)).toBe('Chương 9')
  })

  it('gives every K level its meaning', () => {
    expect(kLabel(2)).toBe('K2 · Hiểu')
    expect(kLabel('K3')).toBe('K3 · Áp dụng')
    expect(kLabel('1')).toBe('K1 · Nhớ')
    expect(kLabel('K7')).toBe('K7')
  })

  it('puts the Vietnamese LO title first and keeps the code', () => {
    expect(loLabel('FL-4.2.1', 'Phân vùng tương đương')).toBe('Phân vùng tương đương · FL-4.2.1')
    expect(loLabel('FL-4.2.1', null)).toBe('FL-4.2.1')
    expect(loLabel('FL-4.2.1', '  ')).toBe('FL-4.2.1')
  })

  it('uses the four-step scale', () => {
    expect(READINESS_SCALE.map((s) => READINESS[s].vi)).toEqual([
      'Chưa sẵn sàng',
      'Sát ngưỡng',
      'Gần đạt',
      'Có thể đạt',
    ])
  })

  it('shows a neutral "not enough data" state before the first standard exam', () => {
    const v = readinessView(base)
    expect(v).toEqual({ insufficient: true, need: 1, label: 'Chưa đủ dữ liệu – cần 1 đề chuẩn' })
  })

  it('keeps the level and its tone once there is data', () => {
    const v = readinessView(
      { ...base, level: 'borderline', confidence: 'low', standardAttempts: 1 },
      '3 đề gần nhất 62–68%',
    )
    expect(v).toEqual({
      insufficient: false,
      level: 'borderline',
      label: 'Sát ngưỡng',
      tone: 'warning',
      range: '3 đề gần nhất 62–68%',
    })
    expect(readinessView({ ...base, confidence: 'low', standardAttempts: 1 })).toMatchObject({ tone: 'danger' })
  })

  it('builds the recent score range from full standard exams, newest first', () => {
    const a = (mode: string, pct: number, max = 40) => ({ mode, pct, max })
    expect(
      recentStandardRange([
        a('standard', 68),
        a('adaptive', 90, 20),
        a('standard', 62),
        a('standard', 65),
        a('standard', 10),
      ]),
    ).toBe('3 đề gần nhất 62–68%')
    expect(recentStandardRange([a('standard', 70)])).toBe('đề chuẩn gần nhất 70%')
    expect(recentStandardRange([a('standard', 70), a('standard', 70)])).toBe('2 đề gần nhất 70%')
    expect(recentStandardRange([a('standard', 70, 20)])).toBeNull()
    expect(recentStandardRange([])).toBeNull()
  })
})

describe('ISTQB result labels (PLAN 2.6)', () => {
  it('gives Đạt / Chưa đạt only to standard and sample exams', () => {
    expect(isGradedMode('standard')).toBe(true)
    expect(isGradedMode('sample')).toBe(true)
    expect(outcomeLabel({ mode: 'standard', passed: false })).toEqual({ vi: 'Chưa đạt', tone: 'danger' })
    expect(outcomeLabel({ mode: 'sample', passed: true })).toEqual({ vi: 'Đạt', tone: 'success' })
    expect(outcomeLabel({ mode: 'adaptive', passed: false })).toBeNull()
    expect(outcomeLabel({ mode: 'diagnostic', passed: true })).toBeNull()
  })

  it('turns a Markdown stem into one plain line, a table into [bảng]', () => {
    expect(
      plainText(
        'Which rule applies, using this decision table:\n\n| | R1 | R2 |\n|---|---|---|\n| A | T | F |\n\nPick **one**.',
      ),
    ).toBe('Which rule applies, using this decision table: [bảng] Pick one.')
    expect(plainText('## Tình huống\n- Mã `SALE10` không được áp dụng\n> *ghi chú*')).toBe(
      'Tình huống Mã SALE10 không được áp dụng ghi chú',
    )
    expect(plainText('A test_case_id and a [link](https://x.y)')).toBe('A test_case_id and a link')
    expect(plainText('```\nint x = 1;\n```\nWhat is x?')).toBe('[mã] What is x?')
  })
})
