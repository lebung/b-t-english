// Tiến độ từng mảng cho tab Học (PLAN UX 3.6): một dòng ngắn dưới mô tả mỗi mảng, đọc từ dữ liệu đã đồng bộ.
// Chỉ đọc cache; không ghi gì.
import { localDateKey } from '@core/dates'
import { levelFromXp, levelTitle, levelTitleBi } from '@core/game'
import { liveRows, roadmapBrief } from './en-path/journey'
import type { SyncCache } from './sync'

/** Tiến độ một mảng: câu ngắn (null = chưa bắt đầu) và số lần học hôm nay. */
export interface AreaProgress {
  text: string | null
  today: number
}

const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN')

/** Mảng của tab Học → module trong activity_log (tên theo máy tính). */
export const HUB_MODULES: Readonly<Record<string, readonly string[]>> = {
  '/journey': ['journey', 'assessment', 'course'],
  '/vocab': ['vocabulary'],
  '/grammar': ['grammar'],
  '/reading': ['reading'],
  '/listening': ['listening'],
  '/speaking': ['speaking'],
  '/writing': ['writing'],
  '/voa': ['voa'],
  '/stories': ['cinema'],
  '/ielts': ['ielts'],
  '/coach': ['coach'],
}

// Số lượt và số phút đã học trong các module
function sessions(acts: { module: string; minutes: number; date: string }[], modules: readonly string[]) {
  let count = 0
  let minutes = 0
  for (const a of acts) {
    if (!modules.includes(a.module)) continue
    count++
    minutes += a.minutes
  }
  return { count, minutes }
}

/** Tiến độ của mọi mảng trong tab Học, khóa là đường dẫn của mảng. */
export function hubProgress(cache: SyncCache | null, now: Date): Record<string, AreaProgress> {
  const today = localDateKey(now)
  const acts = liveRows(cache, 'activity_log').map((r) => ({
    module: String(r.data.module ?? ''),
    minutes: Math.max(0, Number(r.data.minutes) || 0),
    date: String(r.data.date ?? ''),
  }))
  const todayOf = (modules: readonly string[]) => acts.filter((a) => a.date === today && modules.includes(a.module)).length
  const out: Record<string, AreaProgress> = {}
  for (const [to, modules] of Object.entries(HUB_MODULES)) {
    const s = sessions(acts, modules)
    out[to] = {
      text: s.count ? `${fmt(s.count)} lượt${s.minutes >= 1 ? ` · ${fmt(s.minutes)} phút` : ''}` : null,
      today: todayOf(modules),
    }
  }
  // Mảng có số đo riêng rõ hơn số lượt
  const words = liveRows(cache, 'vocabulary').length
  if (words) out['/vocab'] = { ...out['/vocab']!, text: `${fmt(words)} từ trong kho` }
  const plan = roadmapBrief(cache, today)
  if (plan?.totalWeeks)
    out['/journey/roadmap'] = { text: `Tuần ${Math.min(plan.currentWeek, plan.totalWeeks)}/${plan.totalWeeks}`, today: 0 }
  // Hành trình chưa ghi hoạt động riêng: bài giáo trình đã làm, hoặc đã có kế hoạch thì không ghi "Chưa bắt đầu"
  if (!out['/journey']!.text) {
    const lessons = liveRows(cache, 'lesson_attempts').length
    out['/journey'] = {
      ...out['/journey']!,
      text: lessons ? `${fmt(lessons)} lượt làm bài giáo trình` : plan ? 'Đang theo kế hoạch 12 tuần' : null,
    }
  }
  const xp = liveRows(cache, 'xp_events').reduce((a, r) => a + (Number(r.data.amount) || 0), 0)
  if (xp > 0) {
    const level = levelFromXp(xp).level
    out['/adventure'] = { text: `Cấp ${level} · ${levelTitleBi(levelTitle(level)).vi} · ${fmt(xp)} XP`, today: 0 }
  }
  const reports = liveRows(cache, 'coach_reports').length
  if (reports) {
    const c = out['/coach']!
    out['/coach'] = { ...c, text: [c.text, `${fmt(reports)} báo cáo`].filter(Boolean).join(' · ') }
  }
  return out
}
