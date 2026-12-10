// Khối "Việc tiếp theo" (PLAN 2.2): thứ tự ưu tiên chung và luật ISTQB máy tính (cùng lời với điện thoại);
// kế hoạch ôn (ngày thi, mục tiêu ngày) đọc đúng hai khóa cũ.
import { describe, expect, it } from 'vitest'
import { NEXT_STEP_ORDER, pickNextStep } from '../../src/renderer/src/components/learning/nextStep'
import {
  inProgressName,
  istqbNextStep,
  paceHint,
  paceNote,
  weakestLo,
  type IstqbNextInput,
} from '../../src/modules/istqb/renderer/nextStep'
import { DAILY_GOAL_KEY, EXAM_DATE_KEY, readPlan } from '../../src/modules/istqb/renderer/plan'

describe('pickNextStep', () => {
  it('bài dở → kế hoạch hôm nay → thiết lập', () => {
    expect(NEXT_STEP_ORDER).toEqual(['resume', 'plan', 'setup'])
    expect(pickNextStep({ setup: 's', plan: 'p', resume: 'r' })).toEqual({ kind: 'resume', step: 'r' })
    expect(pickNextStep({ setup: 's', plan: 'p', resume: null })).toEqual({ kind: 'plan', step: 'p' })
    expect(pickNextStep({ setup: 's' })).toEqual({ kind: 'setup', step: 's' })
    expect(pickNextStep({})).toBeNull()
  })
})

const base: IstqbNextInput = {
  inProgress: null,
  standardAttempts: 2,
  los: [],
  passPct: 65,
  standardMinutes: 60,
  daysLeft: null,
}

describe('istqbNextStep', () => {
  it('có bài dở thì Làm tiếp, ghi tiến độ thay cho tên dài', () => {
    const s = istqbNextStep({
      ...base,
      standardAttempts: 0,
      inProgress: { attemptId: 'a1', mode: 'adaptive', title: 'Bài luyện thích ứng (20 câu, ưu tiên điểm yếu …)' },
      progress: { answered: 4, total: 20, secondsLeft: 52 * 60 - 10 },
    })
    expect(s.kind).toBe('resume')
    expect(s.title).toBe('Luyện thích ứng · đã làm 4/20 · còn 52 phút')
    expect(s.actionLabel).toBe('Làm tiếp')
    expect(s.action).toEqual({ type: 'resume', attemptId: 'a1' })
    expect(s.links).toEqual([])
  })
  it('bài dở chưa đọc được tiến độ thì chỉ ghi tên loại bài; hết giờ không ra số âm', () => {
    expect(istqbNextStep({ ...base, inProgress: { attemptId: 'a', mode: 'standard', title: 'x' } }).title).toBe(
      'Đề thi thử chuẩn',
    )
    const late = istqbNextStep({
      ...base,
      inProgress: { attemptId: 'a', mode: 'standard', title: 'x', examLang: 'vi' },
      progress: { answered: 40, total: 40, secondsLeft: -30 },
    })
    expect(late.title).toBe('Đề thi thử tiếng Việt · đã làm 40/40 · còn 0 phút')
  })
  it('chưa có đề chuẩn nào → đề thi thử chuẩn đầu tiên, không phải bài chẩn đoán', () => {
    const s = istqbNextStep({
      ...base,
      standardAttempts: 0,
      los: [{ lo: 'FL-1.1.1', pct: 0, answered: 3, correct: 0 }],
    })
    expect(s.kind).toBe('plan')
    expect(s.title).toBe('Làm đề thi thử chuẩn đầu tiên (60 phút)')
    expect(s.action).toEqual({ type: 'standard' })
    expect(s.links).toEqual([{ label: 'Luyện thích ứng 10 câu', action: { type: 'adaptive', size: 10 } }])
  })
  it('có LO yếu → luyện LO yếu nhất, kèm tên tiếng Việt và bài học', () => {
    const s = istqbNextStep({
      ...base,
      los: [
        { lo: 'FL-1.1.1', pct: 80, answered: 5, correct: 4 },
        { lo: 'FL-4.2.1', pct: 25, answered: 4, correct: 1 },
        { lo: 'FL-3.1.1', pct: 25, answered: 8, correct: 2 },
        { lo: 'FL-2.1.1', pct: 0, answered: 0, correct: 0 },
      ],
      loTitle: (lo) => (lo === 'FL-3.1.1' ? 'Kiểm thử tĩnh' : undefined),
    })
    // Bằng tỉ lệ thì LO nhiều câu hơn đứng trước; LO chưa làm không tính
    expect(s.title).toBe('Luyện LO yếu nhất: Kiểm thử tĩnh')
    expect(s.why).toBe('FL-3.1.1 · đang đúng 2/8')
    expect(s.action).toEqual({ type: 'adaptive', size: 10, lo: 'FL-3.1.1' })
    expect(s.links.map((l) => l.action.type)).toEqual(['lesson', 'standard'])
  })
  it('không còn LO dưới ngưỡng → luyện thích ứng hôm nay', () => {
    const s = istqbNextStep({ ...base, los: [{ lo: 'FL-1.1.1', pct: 70, answered: 10, correct: 7 }] })
    expect(s.title).toBe('Luyện thích ứng hôm nay')
    expect(s.action).toEqual({ type: 'adaptive', size: 20 })
  })
  it('tối đa hai gợi ý phụ', () => {
    for (const s of [
      istqbNextStep(base),
      istqbNextStep({ ...base, standardAttempts: 0 }),
      istqbNextStep({ ...base, los: [{ lo: 'FL-1.1.1', pct: 0, answered: 1, correct: 0 }] }),
    ])
      expect(s.links.length).toBeLessThanOrEqual(2)
  })
  it('dòng phụ là nhịp học theo ngày thi', () => {
    expect(istqbNextStep({ ...base, daysLeft: 12 }).note).toBe(
      'Còn 12 ngày · Hai tuần cuối: xen kẽ đề chuẩn 40 câu và luyện LO yếu.',
    )
    expect(istqbNextStep(base).note).toBeNull()
  })
})

describe('paceHint / paceNote / weakestLo / inProgressName', () => {
  it('cùng lời với điện thoại', () => {
    expect(paceHint(null)).toBeNull()
    expect(paceHint(-1)).toBeNull()
    expect(paceHint(3)).toMatch(/^Sát ngày thi/)
    expect(paceHint(14)).toMatch(/^Hai tuần cuối/)
    expect(paceHint(15)).toMatch(/^Còn nhiều thời gian/)
    expect(paceNote(0)).toMatch(/^Thi hôm nay · Sát ngày thi/)
  })
  it('LO yếu nhất phải dưới ngưỡng đạt', () => {
    expect(weakestLo([{ lo: 'a', pct: 65, answered: 3 }], 65)).toBeNull()
    expect(weakestLo([{ lo: 'a', pct: 64, answered: 3 }], 65)?.lo).toBe('a')
  })
  it('tên bài dở', () => {
    expect(inProgressName({ mode: 'diagnostic' })).toBe('Bài chẩn đoán')
    expect(inProgressName({ mode: 'sample' })).toBe('Đề mẫu chính thức')
  })
})

describe('readPlan', () => {
  it('giữ hai khóa cũ', () => {
    expect(EXAM_DATE_KEY).toBe('lq.istqb.examDate')
    expect(DAILY_GOAL_KEY).toBe('lq.istqb.dailyGoal')
  })
  it('ngày sai dạng coi như chưa đặt; mục tiêu lạ về 10', () => {
    expect(readPlan('2027-01-15', '20')).toEqual({ examDate: '2027-01-15', dailyGoal: 20 })
    expect(readPlan(null, null)).toEqual({ examDate: '', dailyGoal: 10 })
    expect(readPlan('15/01/2027', '7')).toEqual({ examDate: '', dailyGoal: 10 })
  })
})
