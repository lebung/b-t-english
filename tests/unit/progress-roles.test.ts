// Phân vai các trang tiến độ (PLAN UX 4.3): đơn vị thành tích, ngưỡng dữ liệu Huấn luyện AI, lọc mục học, thành tích nổi bật
import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS } from '../../src/core/game'
import {
  achievementProgressText,
  achievementUnit,
  coachHasEnoughData,
  coachWarmupText,
  featuredAchievements,
  lastDaysLabel,
  nearAchievements,
  SECOND_ACHIEVEMENTS,
  studyModuleMix,
} from '../../src/shared/progressRoles'

describe('achievementProgressText', () => {
  it('thành tích nói đếm giây hiển thị theo phút/giờ đúng lời mô tả', () => {
    expect(achievementUnit('first-words-aloud')).toBe('seconds')
    expect(achievementProgressText({ key: 'first-words-aloud', current: 0, target: 300 })).toBe('0/5 phút')
    expect(achievementProgressText({ key: 'first-words-aloud', current: 120, target: 300 })).toBe('2/5 phút')
    expect(achievementProgressText({ key: 'first-words-aloud', current: 90, target: 300 })).toBe('1,5/5 phút')
    expect(achievementProgressText({ key: 'arena-champion', current: 0, target: 7200 })).toBe('0 phút/2 giờ')
    expect(achievementProgressText({ key: 'arena-champion', current: 1800, target: 7200 }, 'en')).toBe('30 min/2 h')
  })
  it('thành tích đếm số lần giữ x/y, không vượt đích', () => {
    expect(achievementProgressText({ key: 'bookworm', current: 7, target: 5 })).toBe('5/5')
    expect(achievementProgressText({ key: 'khong-co', current: 1200, target: 2000 })).toBe('1.200/2.000')
  })
  it('danh sách thành tích đếm giây khớp stat speakingSeconds của lõi', () => {
    const secs = ACHIEVEMENTS.filter((a) => a.stat === 'speakingSeconds').map((a) => a.key)
    expect([...SECOND_ACHIEVEMENTS].sort()).toEqual(secs.sort())
  })
  it('mọi thành tích đếm giây có lời mô tả nói phút hoặc giờ', () => {
    for (const a of ACHIEVEMENTS.filter((x) => achievementUnit(x.key) === 'seconds'))
      expect(a.descriptionVi).toMatch(/phút|giờ/)
  })
})

describe('Huấn luyện AI', () => {
  it('dưới 3 ngày học chưa đủ dữ liệu, câu mời nói còn bao nhiêu ngày', () => {
    expect(coachHasEnoughData(0)).toBe(false)
    expect(coachHasEnoughData(2)).toBe(false)
    expect(coachHasEnoughData(3)).toBe(true)
    expect(coachWarmupText(1)).toBe('Học thêm 2 ngày để AI có đủ dữ liệu nhận định thói quen của bạn.')
    expect(coachWarmupText(2, 'en')).toBe('Study 1 more day so the AI has enough data to read your habits.')
  })
  it('biểu đồ theo phần bỏ trang tổng hợp và mục 0 phút', () => {
    const mix = [
      { module: 'dashboard', studyMinutes: 3 },
      { module: 'vocabulary', studyMinutes: 5 },
      { module: 'settings', studyMinutes: 0 },
      { module: 'writing', studyMinutes: 0 },
      { module: 'journey', studyMinutes: 2 },
      { module: 'listening', studyMinutes: 1 },
    ]
    expect(studyModuleMix(mix).map((m) => m.module)).toEqual(['vocabulary', 'listening'])
  })
})

describe('thành tích nổi bật', () => {
  const list = [
    { key: 'a', unlockedAt: null, progress: 0 },
    { key: 'b', unlockedAt: '2026-12-01', progress: 1 },
    { key: 'c', unlockedAt: null, progress: 0.48 },
    { key: 'd', unlockedAt: '2026-12-05', progress: 1 },
    { key: 'e', unlockedAt: null, progress: 0.9 },
  ]
  it('đã đạt (mới trước) rồi sắp đạt theo %', () => {
    expect(featuredAchievements(list, 4).map((a) => a.key)).toEqual(['d', 'b', 'e', 'c'])
    expect(nearAchievements(list).map((a) => a.key)).toEqual(['e', 'c'])
  })
  it('nhãn khoảng thời gian rõ ràng', () => {
    expect(lastDaysLabel(7)).toBe('7 ngày qua')
    expect(lastDaysLabel(30, 'en')).toBe('Last 30 days')
  })
})
