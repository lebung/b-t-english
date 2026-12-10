// Luật game hóa: XP, cấp, streak, vùng bản đồ, nhiệm vụ, thành tích
import type { ActivityType, QuestMetric, RegionKey, RegionProgress, Skill, StreakInfo } from '@shared/types'
import { addDays, diffDays, hashString, seededRandom } from './dates'

// XP cơ bản cho từng loại hoạt động
export const XP_RULES: Record<ActivityType, number> = {
  word_saved: 2,
  review_done: 1,
  lesson_completed: 20,
  listening_done: 15,
  speaking_done: 10,
  reading_done: 15,
  writing_submitted: 25,
  grammar_done: 12,
  cinema_scene: 10,
  story_completed: 50,
  tutor_message: 2,
  assessment_done: 60,
}

// XP của một hoạt động: cộng thưởng chất lượng theo điểm 0..1, không bao giờ trừ XP gốc
export function xpForActivity(type: ActivityType, opts: { score?: number; minutes?: number } = {}): number {
  let xp = XP_RULES[type]
  if (type === 'speaking_done' && opts.minutes) xp += Math.round(Math.min(opts.minutes, 30) * 5)
  if (opts.score !== undefined && opts.score > 0) xp += Math.round(xp * 0.5 * Math.min(1, opts.score))
  return xp
}

// Trần XP mỗi ngày từ chat gia sư
export const TUTOR_DAILY_XP_CAP = 20

// XP cần để lên từ cấp `level` sang cấp kế; tăng nhẹ để các cấp đầu lên nhanh
export function xpToNextLevel(level: number): number {
  const l = Math.max(1, level) - 1
  return 100 + 40 * l + 5 * l * l
}

// Tổng XP -> cấp, XP trong cấp và XP cần cho cấp kế
export function levelFromXp(totalXp: number): { level: number; xpIntoLevel: number; xpForNextLevel: number } {
  let level = 1
  let remaining = Math.max(0, Math.floor(totalXp))
  while (remaining >= xpToNextLevel(level)) {
    remaining -= xpToNextLevel(level)
    level++
  }
  return { level, xpIntoLevel: remaining, xpForNextLevel: xpToNextLevel(level) }
}

// Danh hiệu theo cấp tối thiểu
const LEVEL_TITLES: [number, string][] = [
  [1, 'Wanderer'],
  [3, 'Explorer'],
  [6, 'Pathfinder'],
  [10, 'Adventurer'],
  [15, 'Voyager'],
  [20, 'Ranger'],
  [30, 'Sage'],
  [40, 'Legend'],
]
// Danh hiệu ứng với cấp
export function levelTitle(level: number): string {
  let title = 'Wanderer'
  for (const [min, t] of LEVEL_TITLES) if (level >= min) title = t
  return title
}

// Tên tiếng Việt của danh hiệu cấp (levelTitle giữ tiếng Anh vì được lưu và đồng bộ; dịch lúc hiển thị)
export const LEVEL_TITLE_VI: Readonly<Record<string, string>> = {
  Wanderer: 'Lữ khách',
  Explorer: 'Nhà thám hiểm',
  Pathfinder: 'Người mở lối',
  Adventurer: 'Nhà phiêu lưu',
  Voyager: 'Hành giả viễn du',
  Ranger: 'Kiểm lâm',
  Sage: 'Hiền giả',
  Legend: 'Huyền thoại',
}

// Danh hiệu cấp ở hai ngôn ngữ giao diện; danh hiệu lạ giữ nguyên
export function levelTitleBi(title: string): { en: string; vi: string } {
  return { en: title, vi: LEVEL_TITLE_VI[title] ?? title }
}

// Màu nhấn mở khóa theo cấp (phần thưởng nhìn thấy được)
export const ACCENT_UNLOCKS: { key: string; level: number }[] = [
  { key: 'aurora', level: 1 },
  { key: 'ember', level: 3 },
  { key: 'jade', level: 6 },
  { key: 'royal', level: 10 },
  { key: 'sunset', level: 15 },
]
export const unlockedAccents = (level: number) => ACCENT_UNLOCKS.filter((a) => level >= a.level).map((a) => a.key)

// Streak khoan dung: lỡ một ngày được nối nếu 7 ngày trước chưa nối; lỡ hai ngày liền thì đứt
export function computeStreak(activeDays: string[], today: string): StreakInfo {
  const set = new Set(activeDays)
  const activeToday = set.has(today)
  const rest: string[] = []
  // Đi ngược từ hôm nay (hoặc hôm qua nếu hôm nay chưa học: ngày chưa kết thúc)
  let cursor = activeToday ? today : addDays(today, -1)
  let current = 0
  let lastRest: string | null = null
  const earliest = activeDays.length ? activeDays.reduce((a, b) => (a < b ? a : b)) : today
  while (cursor >= earliest) {
    if (set.has(cursor)) {
      current++
      cursor = addDays(cursor, -1)
      continue
    }
    // Hôm qua được nối khi hôm nay còn chờ, để streak không bị mất trước khi người học kịp học
    const prev = addDays(cursor, -1)
    const pendingToday = !activeToday && cursor === addDays(today, -1)
    const canRest =
      set.has(prev) && (current > 0 || pendingToday) && (lastRest === null || diffDays(lastRest, cursor) >= 7)
    if (!canRest) break
    rest.push(cursor)
    lastRest = cursor
    cursor = prev
  }
  const longest = longestStreak(activeDays)
  const recentRest = rest.filter((d) => diffDays(today, d) < 7)
  return {
    current,
    longest: Math.max(longest, current),
    activeToday,
    restDayAvailable: recentRest.length === 0,
    restDaysUsedRecently: recentRest,
  }
}

// Chuỗi dài nhất, áp dụng cùng luật ngày nghỉ (cách tối đa một ngày, mỗi 7 ngày một lần)
function longestStreak(days: string[]): number {
  const sorted = [...new Set(days)].sort()
  let best = 0
  let run = 0
  let lastRest: string | null = null
  for (let i = 0; i < sorted.length; i++) {
    const day = sorted[i] as string
    const prev = sorted[i - 1]
    if (!prev) run = 1
    else {
      const gap = diffDays(day, prev)
      if (gap === 1) run++
      else if (gap === 2 && (lastRest === null || diffDays(day, lastRest) > 7)) {
        run++
        lastRest = addDays(prev, 1)
      } else {
        run = 1
        lastRest = null
      }
    }
    best = Math.max(best, run)
  }
  return best
}

// Vùng bản đồ ứng với kỹ năng nào ('all' cho thử thách tổng hợp)
export const REGION_SKILL: Record<RegionKey, Skill | 'all'> = {
  'vocabulary-forest': 'vocabulary',
  'grammar-kingdom': 'grammar',
  'listening-ocean': 'listening',
  'speaking-arena': 'speaking',
  'reading-library': 'reading',
  'writing-academy': 'writing',
  'mastery-challenge': 'all',
}

// XP tích lũy để vào từng chặng (0..5) của vùng
export const REGION_STAGE_XP = [0, 150, 400, 900, 1800, 3500] as const

// Tiến độ một vùng: chặng hiện tại và XP tới chặng kế
export function regionProgress(key: RegionKey, xp: number, unlocked: boolean): RegionProgress {
  let stage = 0
  for (let i = 0; i < REGION_STAGE_XP.length; i++) if (xp >= (REGION_STAGE_XP[i] as number)) stage = i
  const next = stage < REGION_STAGE_XP.length - 1 ? (REGION_STAGE_XP[stage + 1] as number) : null
  return {
    key,
    skill: REGION_SKILL[key],
    xp,
    stage,
    stageXp: xp - (REGION_STAGE_XP[stage] as number),
    nextStageXp: next === null ? null : next - (REGION_STAGE_XP[stage] as number),
    unlocked,
  }
}

// Tiến độ các vùng; Mastery Challenge mở khi mọi vùng kỹ năng đạt chặng 2
export function computeRegions(xpBySkill: Record<Skill, number>): RegionProgress[] {
  const skillRegions = (Object.keys(REGION_SKILL) as RegionKey[]).filter((k) => k !== 'mastery-challenge')
  const regions = skillRegions.map((k) => regionProgress(k, xpBySkill[REGION_SKILL[k] as Skill] ?? 0, true))
  const masteryUnlocked = regions.every((r) => r.stage >= 2)
  const totalXp = Object.values(xpBySkill).reduce((a, b) => a + b, 0)
  regions.push(regionProgress('mastery-challenge', masteryUnlocked ? Math.round(totalXp / 6) : 0, masteryUnlocked))
  return regions
}

// Mẫu nhiệm vụ; {n} là số lượng, {m} là số phút trong tiêu đề
export interface QuestTemplate {
  key: string
  metric: QuestMetric
  title: string
  titleVi: string
  /** Mục tiêu cho người học 20 phút/ngày; sẽ co giãn theo số phút học mỗi ngày. */
  base: number
  xp: number
  skill: Skill | null
  route: string
}

// Nhiệm vụ hằng ngày
export const DAILY_QUESTS: QuestTemplate[] = [
  {
    key: 'learn-words',
    metric: 'words_saved',
    title: 'Collect {n} new words',
    titleVi: 'Thu thập {n} từ mới',
    base: 10,
    xp: 30,
    skill: 'vocabulary',
    route: '/reading',
  },
  {
    key: 'review-words',
    metric: 'reviews_done',
    title: 'Review {n} flashcards',
    titleVi: 'Ôn {n} thẻ từ',
    base: 15,
    xp: 25,
    skill: 'vocabulary',
    route: '/vocabulary',
  },
  {
    key: 'listen',
    metric: 'listening_done',
    title: 'Finish {n} listening session',
    titleVi: 'Hoàn thành {n} bài nghe',
    base: 1,
    xp: 30,
    skill: 'listening',
    route: '/listening',
  },
  {
    key: 'speak',
    metric: 'speaking_seconds',
    title: 'Speak English for {m} minutes',
    titleVi: 'Nói tiếng Anh {m} phút',
    base: 300,
    xp: 35,
    skill: 'speaking',
    route: '/speaking',
  },
  {
    key: 'read',
    metric: 'reading_done',
    title: 'Read {n} story or article',
    titleVi: 'Đọc {n} truyện/bài báo',
    base: 1,
    xp: 30,
    skill: 'reading',
    route: '/reading',
  },
  {
    key: 'write',
    metric: 'writing_done',
    title: 'Write {n} paragraph',
    titleVi: 'Viết {n} đoạn văn',
    base: 1,
    xp: 35,
    skill: 'writing',
    route: '/writing',
  },
  {
    key: 'grammar',
    metric: 'grammar_done',
    title: 'Clear {n} Grammar Kingdom drill',
    titleVi: 'Vượt {n} thử thách ngữ pháp',
    base: 1,
    xp: 25,
    skill: 'grammar',
    route: '/grammar',
  },
  {
    key: 'cinema',
    metric: 'cinema_scenes',
    title: 'Play {n} Cinema scenes',
    titleVi: 'Chơi {n} cảnh truyện tương tác',
    base: 2,
    xp: 30,
    skill: 'listening',
    route: '/cinema',
  },
  {
    key: 'tutor',
    metric: 'tutor_messages',
    title: 'Send {n} messages to your tutor',
    titleVi: 'Gửi {n} tin nhắn cho gia sư AI',
    base: 5,
    xp: 20,
    skill: 'writing',
    route: '/tutor',
  },
]

// Nhiệm vụ hằng tuần
export const WEEKLY_QUESTS: QuestTemplate[] = [
  {
    key: 'week-active',
    metric: 'active_days',
    title: 'Learn on {n} different days',
    titleVi: 'Học trong {n} ngày khác nhau',
    base: 5,
    xp: 120,
    skill: null,
    route: '/',
  },
  {
    key: 'week-minutes',
    metric: 'minutes',
    title: 'Study {n} minutes this week',
    titleVi: 'Học {n} phút trong tuần',
    base: 100,
    xp: 120,
    skill: null,
    route: '/',
  },
  {
    key: 'week-speak',
    metric: 'speaking_seconds',
    title: 'Speak for {m} minutes this week',
    titleVi: 'Nói {m} phút trong tuần',
    base: 900,
    xp: 100,
    skill: 'speaking',
    route: '/speaking',
  },
  {
    key: 'week-story',
    metric: 'cinema_scenes',
    title: 'Play {n} Cinema scenes',
    titleVi: 'Chơi {n} cảnh truyện tương tác',
    base: 8,
    xp: 100,
    skill: 'listening',
    route: '/cinema',
  },
  {
    key: 'week-words',
    metric: 'words_saved',
    title: 'Collect {n} words',
    titleVi: 'Thu thập {n} từ',
    base: 40,
    xp: 100,
    skill: 'vocabulary',
    route: '/vocabulary',
  },
  {
    key: 'week-write',
    metric: 'writing_done',
    title: 'Submit {n} pieces of writing',
    titleVi: 'Nộp {n} bài viết',
    base: 3,
    xp: 100,
    skill: 'writing',
    route: '/writing',
  },
]

// Nhiệm vụ đã sinh, sẵn sàng lưu
export interface GeneratedQuest {
  key: string
  metric: QuestMetric
  title: string
  titleVi: string
  target: number
  xpReward: number
  route: string
}

// Co giãn mục tiêu theo phút học mỗi ngày (số buổi nhỏ thì giữ nguyên)
function scaleTarget(t: QuestTemplate, dailyMinutes: number): number {
  const factor = Math.max(0.5, Math.min(3, dailyMinutes / 20))
  if (t.base <= 2) return t.base
  const raw = t.base * factor
  return t.metric === 'speaking_seconds' ? Math.max(120, Math.round(raw / 60) * 60) : Math.max(1, Math.round(raw))
}

// Thay {n}/{m} trong tiêu đề bằng mục tiêu thật
function render(t: QuestTemplate, target: number): Pick<GeneratedQuest, 'title' | 'titleVi'> {
  const n = String(target)
  const m = String(Math.round(target / 60))
  return {
    title: t.title.replace('{n}', n).replace('{m}', m),
    titleVi: t.titleVi.replace('{n}', n).replace('{m}', m),
  }
}

// Ba nhiệm vụ ngày: từ vựng, kỹ năng yếu nhất, một nhiệm vụ ngẫu nhiên; ổn định theo ngày
export function generateDailyQuests(input: {
  dateKey: string
  dailyMinutes: number
  dueCards: number
  weakestSkills: Skill[]
}): GeneratedQuest[] {
  const rnd = seededRandom(hashString('daily:' + input.dateKey))
  const chosen: QuestTemplate[] = []
  const byKey = (k: string) => DAILY_QUESTS.find((q) => q.key === k) as QuestTemplate
  chosen.push(input.dueCards >= 5 ? byKey('review-words') : byKey('learn-words'))
  // Theo thứ tự yếu: kỹ năng yếu nhất có nhiệm vụ sẽ thắng
  const weakTemplate = input.weakestSkills
    .filter((s) => s !== 'vocabulary')
    .map((s) => DAILY_QUESTS.find((q) => q.skill === s && !chosen.includes(q)))
    .find((q): q is QuestTemplate => q !== undefined)
  if (weakTemplate) chosen.push(weakTemplate)
  const rest = DAILY_QUESTS.filter((q) => !chosen.includes(q) && q.key !== 'review-words' && q.key !== 'learn-words')
  while (chosen.length < 3 && rest.length)
    chosen.push(rest.splice(Math.floor(rnd() * rest.length), 1)[0] as QuestTemplate)
  return chosen.map((t) => {
    const target = scaleTarget(t, input.dailyMinutes)
    return { key: t.key, metric: t.metric, target, xpReward: t.xp, route: t.route, ...render(t, target) }
  })
}

// Ba nhiệm vụ tuần: luôn có nhiệm vụ số ngày học, hai cái còn lại bốc theo tuần
export function generateWeeklyQuests(input: { weekKey: string; dailyMinutes: number }): GeneratedQuest[] {
  const rnd = seededRandom(hashString('weekly:' + input.weekKey))
  const pool = WEEKLY_QUESTS.filter((q) => q.key !== 'week-active')
  const chosen: QuestTemplate[] = [WEEKLY_QUESTS[0] as QuestTemplate]
  while (chosen.length < 3) chosen.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0] as QuestTemplate)
  return chosen.map((t) => {
    const target =
      t.metric === 'minutes'
        ? Math.round((input.dailyMinutes * 5) / 10) * 10
        : t.metric === 'active_days'
          ? 5
          : scaleTarget(t, input.dailyMinutes)
    return { key: t.key, metric: t.metric, target, xpReward: t.xp, route: t.route, ...render(t, target) }
  })
}

// Số liệu đầu vào để đánh giá thành tích
export interface AchievementStats {
  words: number
  reviews: number
  listening: number
  reading: number
  writing: number
  speakingSeconds: number
  cinemaScenes: number
  storiesCompleted: number
  goodEndings: number
  longestStreak: number
  level: number
  assessments: number
  tutorMessages: number
  grammar: number
  activeDays: number
  perfectQuizzes: number
  questsCompleted: number
}

// Định nghĩa thành tích; stat là số liệu cần đạt target
export interface AchievementDef {
  key: string
  title: string
  titleVi: string
  description: string
  descriptionVi: string
  icon: string
  tier: 'bronze' | 'silver' | 'gold' | 'legend'
  stat: keyof AchievementStats
  target: number
}

// Danh sách thành tích
export const ACHIEVEMENTS: AchievementDef[] = [
  {
    key: 'first-steps',
    title: 'First Steps',
    titleVi: 'Những bước đầu tiên',
    description: 'Complete the placement assessment',
    descriptionVi: 'Hoàn thành bài đánh giá trình độ',
    icon: 'Compass',
    tier: 'bronze',
    stat: 'assessments',
    target: 1,
  },
  {
    key: 'word-collector',
    title: 'Word Collector',
    titleVi: 'Nhà sưu tầm từ',
    description: 'Save 25 words',
    descriptionVi: 'Lưu 25 từ',
    icon: 'Leaf',
    tier: 'bronze',
    stat: 'words',
    target: 25,
  },
  {
    key: 'lexicon-keeper',
    title: 'Lexicon Keeper',
    titleVi: 'Người giữ kho từ',
    description: 'Save 250 words',
    descriptionVi: 'Lưu 250 từ',
    icon: 'Trees',
    tier: 'gold',
    stat: 'words',
    target: 250,
  },
  {
    key: 'memory-spark',
    title: 'Memory Spark',
    titleVi: 'Tia sáng trí nhớ',
    description: 'Review 50 flashcards',
    descriptionVi: 'Ôn 50 thẻ từ',
    icon: 'Sparkles',
    tier: 'bronze',
    stat: 'reviews',
    target: 50,
  },
  {
    key: 'memory-palace',
    title: 'Memory Palace',
    titleVi: 'Cung điện trí nhớ',
    description: 'Review 1,000 flashcards',
    descriptionVi: 'Ôn 1.000 thẻ từ',
    icon: 'Castle',
    tier: 'gold',
    stat: 'reviews',
    target: 1000,
  },
  {
    key: 'tuned-in',
    title: 'Tuned In',
    titleVi: 'Bắt sóng',
    description: 'Finish 5 listening sessions',
    descriptionVi: 'Hoàn thành 5 bài nghe',
    icon: 'Headphones',
    tier: 'bronze',
    stat: 'listening',
    target: 5,
  },
  {
    key: 'deep-diver',
    title: 'Deep Diver',
    titleVi: 'Thợ lặn đại dương',
    description: 'Finish 40 listening sessions',
    descriptionVi: 'Hoàn thành 40 bài nghe',
    icon: 'Waves',
    tier: 'gold',
    stat: 'listening',
    target: 40,
  },
  {
    key: 'first-words-aloud',
    title: 'Voice Unlocked',
    titleVi: 'Mở khóa giọng nói',
    description: 'Speak English for 5 minutes in total',
    descriptionVi: 'Nói tiếng Anh tổng cộng 5 phút',
    icon: 'Mic',
    tier: 'bronze',
    stat: 'speakingSeconds',
    target: 300,
  },
  {
    key: 'arena-champion',
    title: 'Arena Champion',
    titleVi: 'Nhà vô địch đấu trường',
    description: 'Speak English for 2 hours in total',
    descriptionVi: 'Nói tiếng Anh tổng cộng 2 giờ',
    icon: 'Trophy',
    tier: 'gold',
    stat: 'speakingSeconds',
    target: 7200,
  },
  {
    key: 'bookworm',
    title: 'Bookworm',
    titleVi: 'Mọt sách',
    description: 'Read 5 stories or articles',
    descriptionVi: 'Đọc 5 truyện/bài báo',
    icon: 'BookOpen',
    tier: 'bronze',
    stat: 'reading',
    target: 5,
  },
  {
    key: 'librarian',
    title: 'Grand Librarian',
    titleVi: 'Đại thủ thư',
    description: 'Read 50 stories or articles',
    descriptionVi: 'Đọc 50 truyện/bài báo',
    icon: 'Library',
    tier: 'gold',
    stat: 'reading',
    target: 50,
  },
  {
    key: 'first-draft',
    title: 'First Draft',
    titleVi: 'Bản nháp đầu tiên',
    description: 'Submit your first piece of writing',
    descriptionVi: 'Nộp bài viết đầu tiên',
    icon: 'PenLine',
    tier: 'bronze',
    stat: 'writing',
    target: 1,
  },
  {
    key: 'wordsmith',
    title: 'Wordsmith',
    titleVi: 'Thợ rèn chữ',
    description: 'Submit 25 pieces of writing',
    descriptionVi: 'Nộp 25 bài viết',
    icon: 'Feather',
    tier: 'gold',
    stat: 'writing',
    target: 25,
  },
  {
    key: 'grammar-squire',
    title: 'Grammar Squire',
    titleVi: 'Hiệp sĩ tập sự ngữ pháp',
    description: 'Clear 5 grammar drills',
    descriptionVi: 'Vượt 5 thử thách ngữ pháp',
    icon: 'Shield',
    tier: 'bronze',
    stat: 'grammar',
    target: 5,
  },
  {
    key: 'grammar-knight',
    title: 'Grammar Knight',
    titleVi: 'Hiệp sĩ ngữ pháp',
    description: 'Clear 30 grammar drills',
    descriptionVi: 'Vượt 30 thử thách ngữ pháp',
    icon: 'Swords',
    tier: 'silver',
    stat: 'grammar',
    target: 30,
  },
  {
    key: 'opening-night',
    title: 'Opening Night',
    titleVi: 'Đêm công chiếu',
    description: 'Play 3 Cinema scenes',
    descriptionVi: 'Chơi 3 cảnh truyện tương tác',
    icon: 'Clapperboard',
    tier: 'bronze',
    stat: 'cinemaScenes',
    target: 3,
  },
  {
    key: 'the-end',
    title: 'The End',
    titleVi: 'Trọn một truyện',
    description: 'Finish a Cinema story',
    descriptionVi: 'Chơi hết một truyện tương tác',
    icon: 'Film',
    tier: 'silver',
    stat: 'storiesCompleted',
    target: 1,
  },
  {
    key: 'happy-ending',
    title: 'Happy Ending',
    titleVi: 'Kết thúc có hậu',
    description: 'Reach 3 good endings',
    descriptionVi: 'Đạt 3 kết thúc tốt',
    icon: 'Heart',
    tier: 'gold',
    stat: 'goodEndings',
    target: 3,
  },
  {
    key: 'streak-3',
    title: 'Warming Up',
    titleVi: 'Khởi động',
    description: 'Reach a 3-day streak',
    descriptionVi: 'Chuỗi học 3 ngày',
    icon: 'Flame',
    tier: 'bronze',
    stat: 'longestStreak',
    target: 3,
  },
  {
    key: 'streak-14',
    title: 'Habit Forged',
    titleVi: 'Thói quen thành hình',
    description: 'Reach a 14-day streak',
    descriptionVi: 'Chuỗi học 14 ngày',
    icon: 'Flame',
    tier: 'silver',
    stat: 'longestStreak',
    target: 14,
  },
  {
    key: 'streak-60',
    title: 'Unstoppable',
    titleVi: 'Không thể cản',
    description: 'Reach a 60-day streak',
    descriptionVi: 'Chuỗi học 60 ngày',
    icon: 'Zap',
    tier: 'legend',
    stat: 'longestStreak',
    target: 60,
  },
  {
    key: 'days-30',
    title: 'Thirty Sunrises',
    titleVi: 'Ba mươi bình minh',
    description: 'Learn on 30 different days',
    descriptionVi: 'Học trong 30 ngày khác nhau',
    icon: 'Sunrise',
    tier: 'silver',
    stat: 'activeDays',
    target: 30,
  },
  {
    key: 'level-5',
    title: 'Rising Star',
    titleVi: 'Ngôi sao đang lên',
    description: 'Reach level 5',
    descriptionVi: 'Đạt cấp 5',
    icon: 'Star',
    tier: 'bronze',
    stat: 'level',
    target: 5,
  },
  {
    key: 'level-15',
    title: 'Seasoned Voyager',
    titleVi: 'Lữ khách dày dạn',
    description: 'Reach level 15',
    descriptionVi: 'Đạt cấp 15',
    icon: 'Medal',
    tier: 'gold',
    stat: 'level',
    target: 15,
  },
  {
    key: 'tutor-friend',
    title: 'Good Conversation',
    titleVi: 'Trò chuyện vui vẻ',
    description: 'Send 30 messages to your tutor',
    descriptionVi: 'Gửi 30 tin nhắn cho gia sư',
    icon: 'MessagesSquare',
    tier: 'bronze',
    stat: 'tutorMessages',
    target: 30,
  },
  {
    key: 'sharp-mind',
    title: 'Sharp Mind',
    titleVi: 'Trí óc sắc bén',
    description: 'Get 5 perfect quiz scores',
    descriptionVi: 'Đạt điểm tuyệt đối 5 bài quiz',
    icon: 'Target',
    tier: 'silver',
    stat: 'perfectQuizzes',
    target: 5,
  },
  {
    key: 'quest-hunter',
    title: 'Quest Hunter',
    titleVi: 'Thợ săn nhiệm vụ',
    description: 'Complete 20 quests',
    descriptionVi: 'Hoàn thành 20 nhiệm vụ',
    icon: 'ScrollText',
    tier: 'silver',
    stat: 'questsCompleted',
    target: 20,
  },
]

// Đánh giá tiến độ thành tích và cái nào vừa mở khóa
export function evaluateAchievements(
  stats: AchievementStats,
  alreadyUnlocked: Set<string>,
): { key: string; current: number; target: number; progress: number; newlyUnlocked: boolean }[] {
  return ACHIEVEMENTS.map((a) => {
    const current = stats[a.stat]
    const done = current >= a.target
    return {
      key: a.key,
      current,
      target: a.target,
      progress: Math.min(1, current / a.target),
      newlyUnlocked: done && !alreadyUnlocked.has(a.key),
    }
  })
}
