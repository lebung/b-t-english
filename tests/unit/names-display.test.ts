// Bảng tên gọi (PLAN 4.7) và các hàm dịch lúc hiển thị dùng chung hai nền tảng (việc 3.1):
// nguồn được lưu/so bằng regex giữ nguyên, chỉ chữ hiển thị đổi.
import { describe, expect, it } from 'vitest'
import { NAMES } from '../../src/shared/names'
import { LEVEL_TITLE_VI, levelTitle, levelTitleBi } from '../../src/core/game'
import {
  buildDailyPlan,
  buildOfflineRoadmap,
  displayPlanDescription,
  displayPlanTitle,
  displayRoadmapText,
} from '../../src/core/roadmap'
import { formatInterval, formatIntervalVi } from '../../src/core/srs'

const MIN = 60_000
const DAY = 24 * 60 * MIN

describe('bảng tên gọi', () => {
  it('mỗi tên có đủ vi và en, không rỗng, không dùng chính tả cũ', () => {
    for (const group of Object.values(NAMES))
      for (const name of Object.values(group)) {
        expect(name.vi.trim()).not.toBe('')
        expect(name.en.trim()).not.toBe('')
        expect(name.vi).not.toMatch(/(^|\s)(khoá|xoá|hoá|tuỳ|hoà)(\s|$)/i)
      }
  })

  it('trang đầu mọi chế độ là Hôm nay; tên theo bảng 4.7', () => {
    expect(NAMES.english.today.vi).toBe('Hôm nay')
    expect(NAMES.istqb.today.vi).toBe('Hôm nay')
    expect(NAMES.code.today.vi).toBe('Hôm nay')
    expect(NAMES.english.stories.vi).toBe('Truyện tương tác')
    expect(NAMES.english.coach.vi).toBe('Huấn luyện AI')
    expect(NAMES.english.coachHabits.vi).toBe('Thói quen học')
    expect(NAMES.code.course.vi).toBe('Khóa Java')
    expect(NAMES.code.lessons.vi).toBe('Bài OCP')
    expect(NAMES.common.brand.vi).toBe('B&T English')
  })
})

describe('levelTitleBi (src/core/game)', () => {
  it('mọi danh hiệu cấp có tên tiếng Việt; nguồn giữ tiếng Anh', () => {
    for (let lvl = 1; lvl <= 60; lvl++) {
      const t = levelTitle(lvl)
      expect(LEVEL_TITLE_VI[t]).toBeTruthy()
      expect(levelTitleBi(t)).toEqual({ en: t, vi: LEVEL_TITLE_VI[t] })
    }
    expect(levelTitle(1)).toBe('Wanderer')
    expect(levelTitleBi('Wanderer').vi).toBe('Lữ khách')
    expect(levelTitleBi('Unknown')).toEqual({ en: 'Unknown', vi: 'Unknown' })
  })
})

describe('formatIntervalVi (src/core/srs)', () => {
  it('đổi mã khoảng ôn ra chữ, mã nguồn không đổi', () => {
    expect(formatInterval(30_000)).toBe('1m')
    expect(formatIntervalVi('1m')).toBe('1 phút')
    expect(formatIntervalVi('6m')).toBe('6 phút')
    expect(formatIntervalVi('10m')).toBe('10 phút')
    expect(formatIntervalVi('2h')).toBe('2 giờ')
    expect(formatIntervalVi('8d')).toBe('8 ngày')
    expect(formatIntervalVi('3mo')).toBe('3 tháng')
    expect(formatIntervalVi('2.2y')).toBe('2,2 năm')
    expect(formatIntervalVi(formatInterval(3 * DAY))).toBe('3 ngày')
  })

  it('tiếng Anh: 1 min, 8 days; mã lạ giữ nguyên', () => {
    expect(formatIntervalVi('1m', 'en')).toBe('1 min')
    expect(formatIntervalVi('6m', 'en')).toBe('6 min')
    expect(formatIntervalVi('1d', 'en')).toBe('1 day')
    expect(formatIntervalVi('8d', 'en')).toBe('8 days')
    expect(formatIntervalVi('1.2y', 'en')).toBe('1.2 years')
    expect(formatIntervalVi('soon')).toBe('soon')
    expect(formatIntervalVi('')).toBe('')
  })
})

describe('displayPlanTitle / displayPlanDescription (src/core/roadmap)', () => {
  const base = {
    dateKey: '2026-12-07',
    dailyMinutes: 30,
    focusSkills: ['vocabulary' as const],
    levels: {},
    library: [],
    completedRefs: new Set<string>(),
  }

  it('nguồn kế hoạch giữ nguyên "Review N due words" (khóa chọn mục ôn thẻ)', () => {
    const plan = buildDailyPlan({ ...base, dueCards: 12 })
    expect(plan[0]?.title).toBe('Review 12 due words')
    expect(/review/i.test(plan[0]?.title ?? '')).toBe(true)
    expect(buildDailyPlan({ ...base, dueCards: 0 })).toEqual([])
  })

  it('dịch tiêu đề do code sinh, giữ tên bài', () => {
    expect(displayPlanTitle('Review 12 due words')).toBe('Ôn 12 thẻ cần ôn')
    expect(displayPlanTitle('Review 12 due words', 'en')).toBe('Review 12 cards due')
    expect(displayPlanTitle('Collect 10 new words')).toBe('Thu thập 10 từ mới')
    expect(displayPlanTitle('Review due flashcards')).toBe('Ôn các thẻ cần ôn')
    expect(displayPlanTitle('Conversation practice with the AI tutor')).toBe('Luyện hội thoại với Gia sư AI')
    expect(displayPlanTitle('listening')).toBe('Nghe')
    expect(displayPlanTitle('cinema')).toBe('Truyện tương tác')
    expect(displayPlanTitle('A day at the market')).toBe('A day at the market')
    expect(displayPlanTitle('VOA: Lesson 3')).toBe('VOA: Lesson 3')
  })

  it('mọi mô tả do code sinh đều có bản tiếng Việt', () => {
    const plan = [
      ...buildDailyPlan({ ...base, dueCards: 3 }),
      ...buildDailyPlan({ ...base, dueCards: 0, course: { id: 'a1', title: 'Hello', minutes: 10 } }),
    ]
    expect(plan.length).toBe(2)
    for (const p of plan) expect(displayPlanDescription(p.description)).not.toBe(p.description)
    expect(displayPlanDescription('Next lesson of your course path.')).toBe('Bài tiếp theo trong giáo trình.')
    expect(displayPlanDescription('Next lesson of your course path.', 'en')).toBe('Next lesson of your course path.')
    expect(displayPlanDescription('AI Coach · Nghe · Shadowing · Ghi âm')).toBe(
      'Huấn luyện AI · Nghe · Shadowing · Ghi âm',
    )
    expect(displayPlanDescription('AI Coach · Focus', 'en')).toBe('AI coach · Focus')
    expect(displayPlanDescription('Mô tả tự viết')).toBe('Mô tả tự viết')
  })
})

describe('lộ trình 12 tuần dịch lúc hiển thị (duyệt GĐ3)', () => {
  const r = buildOfflineRoadmap({
    displayName: 'Lan',
    dailyMinutes: 20,
    targetCefr: 'B2',
    interests: ['travel', 'movies'],
    purposes: ['ielts'],
    skills: [
      { skill: 'vocabulary', cefr: 'A2', score: 40 },
      { skill: 'speaking', cefr: 'A1', score: 10 },
      { skill: 'listening', cefr: 'A2', score: 50 },
    ],
    grammarTopics: [{ id: 'g', title: 'Present simple', cefr: 'A1' }],
  })
  const s = r.summary
  const all = [
    s.headline,
    `${s.headline} (personalised)`,
    s.projection.note,
    ...s.shortTermGoals,
    ...s.longTermGoals,
    ...s.milestones.map((m) => m.title),
    ...s.dailyRoutine.map((d) => d.activity),
    ...s.interestThemes,
    ...r.weeks.flatMap((w) => [w.theme, ...w.objectives]),
  ]

  it('mọi chuỗi do buildOfflineRoadmap sinh ra đều có bản tiếng Việt, không còn tên tính năng cũ', () => {
    for (const t of all) {
      const vi = displayRoadmapText(t)
      expect(vi, t).not.toBe(t)
      expect(vi).not.toMatch(
        /Grammar Kingdom|Listening Lab|Writing Workshop|Reading Adventure|Cinema|Reach |weeks|min\/day/,
      )
    }
    expect(displayRoadmapText(s.headline)).toMatch(/^Từ A\d lên B2: \d+ tuần, 20 phút mỗi ngày$/)
    expect(displayRoadmapText('Reach B1')).toBe('Đạt B1')
    expect(displayRoadmapText('Grammar Kingdom: Present simple')).toBe('Ngữ pháp: Present simple')
  })

  it('bản tiếng Anh và chuỗi lạ (AI viết) giữ nguyên', () => {
    expect(displayRoadmapText(s.headline, 'en')).toBe(s.headline)
    expect(displayRoadmapText('Watch two short films a week')).toBe('Watch two short films a week')
    expect(displayRoadmapText('')).toBe('')
    // Ghi chú song ngữ: chỉ phần đúng ngôn ngữ
    const bi = 'Estimate based on hours. / Ước tính theo số giờ học.'
    expect(displayRoadmapText(bi)).toBe('Ước tính theo số giờ học.')
    expect(displayRoadmapText(bi, 'en')).toBe('Estimate based on hours.')
  })
})
