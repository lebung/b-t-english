// Metadata và hàm thuần của Phiêu lưu trên điện thoại (chép từ desktop game/renderer/lib + charts)
// Bản đồ, tên giai đoạn, nhãn hoạt động, bản đồ nhiệt, toán biểu đồ nhỏ
import { addDays, weekStart } from '@core/dates'
import { ACCENT_UNLOCKS, REGION_SKILL, REGION_STAGE_XP } from '@core/game'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import {
  REGION_KEYS,
  type Achievement,
  type Quest,
  type RegionKey,
  type RegionProgress,
  type Skill,
} from '@shared/types'

export type Landmark = 'forest' | 'castle' | 'ocean' | 'arena' | 'library' | 'academy' | 'summit'

export interface Point {
  x: number
  y: number
}

// Đường desktop → đường trên điện thoại (các mảng học có tên khác)
export function phoneRoute(route: string): string {
  if (route === '/vocabulary/review') return '/review'
  if (route.startsWith('/vocabulary')) return '/vocab'
  if (route.startsWith('/cinema')) return '/stories'
  if (route.startsWith('/game')) return '/adventure'
  return route || '/'
}

export interface RegionMeta {
  key: RegionKey
  landmark: Landmark
  x: number
  y: number
  /** Đường mở mảng luyện trên điện thoại. */
  route: string
  name: string
  skill: string
  lore: string
}

/** Bản đồ dọc cho màn hình điện thoại (desktop là bản ngang 1000×640). */
export const MAP_SIZE = { width: 360, height: 760 } as const
export const REGION_RADIUS = 40
const TRAIL_TENSION = 0.6

// Thứ tự trên đường đi: sáu kỹ năng rồi lên đỉnh; toạ độ dích dắc từ dưới lên trên
export const REGION_LAYOUT: RegionMeta[] = [
  {
    key: 'vocabulary-forest',
    landmark: 'forest',
    x: 90,
    y: 680,
    route: '/vocab',
    name: 'Rừng Từ Vựng',
    skill: 'Từ vựng',
    lore: 'Mỗi từ bạn thu thập là một cái cây. Ôn tập đều đặn để khu rừng ngày càng xanh tốt.',
  },
  {
    key: 'grammar-kingdom',
    landmark: 'castle',
    x: 265,
    y: 590,
    route: '/grammar',
    name: 'Vương quốc Ngữ pháp',
    skill: 'Ngữ pháp',
    lore: 'Quy tắc là tường thành của vương quốc. Vượt thử thách để xây tháp và được phong hiệp sĩ.',
  },
  {
    key: 'listening-ocean',
    landmark: 'ocean',
    x: 95,
    y: 495,
    route: '/listening',
    name: 'Đại dương Nghe',
    skill: 'Nghe',
    lore: 'Vượt qua nhiều giọng đọc và tốc độ. Nghe càng nhiều, ngọn hải đăng càng sáng xa.',
  },
  {
    key: 'speaking-arena',
    landmark: 'arena',
    x: 265,
    y: 400,
    route: '/speaking',
    name: 'Đấu trường Nói',
    skill: 'Nói',
    lore: 'Bước vào đấu trường và cất tiếng nói. Mỗi phút luyện nói khiến khán đài reo hò lớn hơn.',
  },
  {
    key: 'reading-library',
    landmark: 'library',
    x: 95,
    y: 305,
    route: '/reading',
    name: 'Thư viện Đọc',
    skill: 'Đọc',
    lore: 'Truyện và bài báo xếp đầy kệ. Đọc thêm để mở những gian mới của thư viện lớn.',
  },
  {
    key: 'writing-academy',
    landmark: 'academy',
    x: 265,
    y: 210,
    route: '/writing',
    name: 'Học viện Viết',
    skill: 'Viết',
    lore: 'Nơi rèn luyện ngòi bút. Nộp bài viết để có chỗ đứng trong sảnh học giả.',
  },
  {
    key: 'mastery-challenge',
    landmark: 'summit',
    x: 150,
    y: 95,
    route: '/journey',
    name: 'Đỉnh Thông thạo',
    skill: 'Mọi kỹ năng',
    lore: 'Chặng leo cuối cùng tới B2 / IELTS 6.5. Chỉ ai đã dựng tiền đồn ở mọi vùng mới được leo lên.',
  },
]

export const STAGE_NAMES = ['Chưa khai phá', 'Trại dừng chân', 'Tiền đồn', 'Thành lũy', 'Thành trì', 'Huyền thoại']
export const MAX_STAGE = REGION_STAGE_XP.length - 1
export const MASTERY_REQUIRED_STAGE = 2

// Tên giai đoạn
export function stageName(stage: number): string {
  return STAGE_NAMES[Math.max(0, Math.min(STAGE_NAMES.length - 1, Math.floor(stage)))] as string
}

// Metadata của vùng theo khoá
export function regionMeta(key: RegionKey): RegionMeta {
  return (REGION_LAYOUT.find((r) => r.key === key) ?? REGION_LAYOUT[0]) as RegionMeta
}

// Tiến độ trong giai đoạn hiện tại 0..1
export function stageFraction(r: Pick<RegionProgress, 'stageXp' | 'nextStageXp'>): number {
  if (r.nextStageXp === null || r.nextStageXp <= 0) return 1
  return Math.max(0, Math.min(1, r.stageXp / r.nextStageXp))
}

// XP còn thiếu để lên giai đoạn kế
export function xpToNextStage(r: Pick<RegionProgress, 'stageXp' | 'nextStageXp'>): number {
  if (r.nextStageXp === null) return 0
  return Math.max(0, r.nextStageXp - r.stageXp)
}

// Màu tô địa danh theo giai đoạn (biến theme), giai đoạn 5 màu vàng, vùng khoá màu xám
export function stageColor(stage: number, unlocked = true): string {
  if (!unlocked) return 'var(--surface-3)'
  const s = Math.max(0, Math.min(MAX_STAGE, Math.floor(stage)))
  if (s === 0) return 'color-mix(in oklab, var(--muted) 45%, var(--surface-3))'
  if (s >= MAX_STAGE) return 'var(--warning)'
  return `color-mix(in oklab, var(--accent) ${35 + s * 15}%, var(--surface-3))`
}

// Bù vùng thiếu bằng giai đoạn 0 để bản đồ luôn đủ bảy
export function normalizeRegions(regions: RegionProgress[] | undefined): RegionProgress[] {
  return REGION_KEYS.map((key) => {
    const found = regions?.find((r) => r.key === key)
    if (found) return found
    return {
      key,
      skill: REGION_SKILL[key],
      xp: 0,
      stage: 0,
      stageXp: 0,
      nextStageXp: (REGION_STAGE_XP[1] as number) - (REGION_STAGE_XP[0] as number),
      unlocked: key !== 'mastery-challenge',
    }
  })
}

// Vùng gợi ý: kỹ năng đã mở có ít XP nhất; đỉnh khi mọi vùng đủ giai đoạn
export function recommendedRegion(regions: RegionProgress[]): RegionKey {
  const candidates = regions.filter((r) => r.unlocked && r.key !== 'mastery-challenge')
  const pick = [...candidates].sort((a, b) => a.xp - b.xp)[0]
  const mastery = regions.find((r) => r.key === 'mastery-challenge')
  if (mastery?.unlocked && mastery.stage < MAX_STAGE && (!pick || pick.stage >= MASTERY_REQUIRED_STAGE))
    return mastery.key
  return pick?.key ?? 'vocabulary-forest'
}

// Vùng còn chặn đỉnh (dưới giai đoạn yêu cầu)
export function regionsBlockingMastery(regions: RegionProgress[]): RegionProgress[] {
  return regions.filter((r) => r.key !== 'mastery-challenge' && r.stage < MASTERY_REQUIRED_STAGE)
}

// Lệnh Bézier cho đoạn points[i] → points[i + 1] (Catmull-Rom)
export function curveSegment(points: Point[], i: number, tension = 0.5): string {
  const t = tension / 3
  const p1 = points[i] as Point
  const p2 = (points[i + 1] ?? p1) as Point
  const p0 = points[i - 1] ?? p1
  const p3 = points[i + 2] ?? p2
  const c1 = { x: p1.x + (p2.x - p0.x) * t, y: p1.y + (p2.y - p0.y) * t }
  const c2 = { x: p2.x - (p3.x - p1.x) * t, y: p2.y - (p3.y - p1.y) * t }
  return `C${r2(c1.x)} ${r2(c1.y)} ${r2(c2.x)} ${r2(c2.y)} ${r2(p2.x)} ${r2(p2.y)}`
}

// Đoạn đường giữa các vùng; active khi đã bắt đầu cả hai đầu
export function trailSegments(
  regions: RegionProgress[],
): { from: RegionKey; to: RegionKey; d: string; active: boolean }[] {
  const byKey = new Map(regions.map((r) => [r.key, r]))
  const points = REGION_LAYOUT.map((r): Point => ({ x: r.x, y: r.y }))
  const out: { from: RegionKey; to: RegionKey; d: string; active: boolean }[] = []
  for (let i = 0; i < REGION_LAYOUT.length - 1; i++) {
    const a = REGION_LAYOUT[i] as RegionMeta
    const b = REGION_LAYOUT[i + 1] as RegionMeta
    const ra = byKey.get(a.key)
    const rb = byKey.get(b.key)
    out.push({
      from: a.key,
      to: b.key,
      d: `M${a.x} ${a.y} ${curveSegment(points, i, TRAIL_TENSION)}`,
      active: !!ra && !!rb && ra.stage > 0 && rb.stage > 0 && rb.unlocked,
    })
  }
  return out
}

// Path cung SVG cho vòng tiến độ, bắt đầu ở 12 giờ
export function arcPath(cx: number, cy: number, r: number, fraction: number): string {
  const f = Math.max(0, Math.min(0.9999, fraction))
  if (f <= 0) return ''
  const angle = -Math.PI / 2 + 2 * Math.PI * f
  const end = { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) }
  return `M${r2(cx)} ${r2(cy - r)} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${r2(end.x)} ${r2(end.y)}`
}

// Điểm trên đường tròn cho radar, chỉ số 0 hướng lên, theo chiều kim đồng hồ
export function polarPoint(cx: number, cy: number, r: number, index: number, total: number): Point {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(1, total)
  return { x: r2(cx + r * Math.cos(angle)), y: r2(cy + r * Math.sin(angle)) }
}

// Thuộc tính points của đa giác radar cho giá trị 0..1
export function radarPolygon(values: number[], cx: number, cy: number, r: number): string {
  return values
    .map((v, i) => {
      const p = polarPoint(cx, cy, r * Math.max(0, Math.min(1, v)), i, values.length)
      return `${p.x},${p.y}`
    })
    .join(' ')
}

// Đường gấp khúc thẳng
export function linePath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${r2(p.x)} ${r2(p.y)}`).join(' ')
}

// Giá trị 0..1 thành phần trăm, giá trị 0..100 giữ nguyên
export function toPercentSeries(values: number[]): number[] {
  const max = values.reduce((m, v) => Math.max(m, v), 0)
  return max <= 1 ? values.map((v) => Math.round(v * 1000) / 10) : values
}

const r2 = (n: number) => Math.round(n * 100) / 100

// Nhiệm vụ: phần tiến độ 0..1
export function questFraction(q: Pick<Quest, 'progress' | 'target' | 'completedAt'>): number {
  if (q.completedAt) return 1
  if (q.target <= 0) return 0
  return Math.max(0, Math.min(1, q.progress / q.target))
}

// Nhiệm vụ nói tính bằng giây, hiển thị thành phút
export function questDisplay(q: Pick<Quest, 'metric' | 'progress' | 'target'>): {
  value: number
  target: number
  unit: string | null
} {
  if (q.metric === 'speaking_seconds')
    return { value: Math.floor(q.progress / 60), target: Math.round(q.target / 60), unit: 'phút' }
  if (q.metric === 'minutes') return { value: Math.floor(q.progress), target: q.target, unit: 'phút' }
  return { value: Math.min(q.progress, q.target), target: q.target, unit: null }
}

export type AchievementFilter = 'all' | 'unlocked' | 'locked'

// Đã mở trước (mới nhất trước), rồi chưa mở theo độ gần
export function sortAchievements(list: Achievement[]): Achievement[] {
  return [...list].sort((a, b) => {
    if (!!a.unlockedAt !== !!b.unlockedAt) return a.unlockedAt ? -1 : 1
    if (a.unlockedAt && b.unlockedAt) return b.unlockedAt.localeCompare(a.unlockedAt)
    return b.progress - a.progress
  })
}

// Lọc thành tựu
export function filterAchievements(list: Achievement[], filter: AchievementFilter): Achievement[] {
  if (filter === 'unlocked') return list.filter((a) => !!a.unlockedAt)
  if (filter === 'locked') return list.filter((a) => !a.unlockedAt)
  return list
}

export const TIER_LABEL: Record<Achievement['tier'], string> = {
  bronze: 'Đồng',
  silver: 'Bạc',
  gold: 'Vàng',
  legend: 'Huyền thoại',
}

// Danh hiệu cấp độ tiếng Việt
export const LEVEL_TITLE_VI: Record<string, string> = {
  Wanderer: 'Lữ khách',
  Explorer: 'Nhà thám hiểm',
  Pathfinder: 'Người mở lối',
  Adventurer: 'Nhà phiêu lưu',
  Voyager: 'Hành giả viễn du',
  Ranger: 'Kiểm lâm',
  Sage: 'Hiền giả',
  Legend: 'Huyền thoại',
}

// Màu nhấn mở khoá theo cấp (phần thưởng), tên tiếng Việt
const ACCENT_NAME: Record<string, string> = {
  aurora: 'Xanh Windows',
  ember: 'Than hồng',
  jade: 'Ngọc bích',
  royal: 'Hoàng gia',
  sunset: 'Hoàng hôn',
}
// Màu mẫu theo màu theme gần nhất (không dùng màu thô)
const ACCENT_TOKEN: Record<string, string> = {
  aurora: 'var(--accent)',
  ember: 'var(--warning)',
  jade: 'var(--success)',
  royal: 'var(--info)',
  sunset: 'var(--danger)',
}

export interface AccentTheme {
  key: string
  level: number
  name: string
  swatch: string
}

// Danh sách màu nhấn kèm nhãn
export function accentThemes(): AccentTheme[] {
  return ACCENT_UNLOCKS.map((a) => ({
    key: a.key,
    level: a.level,
    name: ACCENT_NAME[a.key] ?? a.key,
    swatch: ACCENT_TOKEN[a.key] ?? 'var(--accent)',
  }))
}

// Màu kế tiếp sẽ mở, null nếu đã mở hết
export function nextAccentUnlock(level: number): AccentTheme | null {
  return accentThemes().find((a) => a.level > level) ?? null
}

// Ngày khiên ngày nghỉ hồi lại (7 ngày sau lần bắc cầu gần nhất)
export function restDayRechargeDate(restDaysUsedRecently: string[]): string | null {
  if (!restDaysUsedRecently.length) return null
  return addDays(
    restDaysUsedRecently.reduce((a, b) => (a > b ? a : b)),
    7,
  )
}

export const SKILL_LABELS: Record<Skill, string> = {
  vocabulary: 'Từ vựng',
  grammar: 'Ngữ pháp',
  reading: 'Đọc',
  listening: 'Nghe',
  writing: 'Viết',
  speaking: 'Nói',
}

export const ACTION_LABELS: Record<string, string> = {
  word_saved: 'Lưu từ mới',
  review_done: 'Ôn thẻ từ',
  lesson_completed: 'Hoàn thành bài học',
  listening_done: 'Luyện nghe',
  speaking_done: 'Luyện nói',
  reading_done: 'Luyện đọc',
  writing_submitted: 'Nộp bài viết',
  grammar_done: 'Thử thách ngữ pháp',
  cinema_scene: 'Cảnh phim',
  story_completed: 'Xem hết phim',
  tutor_message: 'Trò chuyện gia sư',
  assessment_done: 'Bài đánh giá',
}

// Nhãn của hành động; hành động lạ dùng khoá gốc
export const actionLabel = (action: string): string =>
  Object.hasOwn(ACTION_LABELS, action) ? (ACTION_LABELS[action] as string) : action

export const GOAL_METRIC_LABELS: Record<string, string> = {
  minutes: 'phút',
  words: 'từ',
  lessons: 'bài học',
  xp: 'XP',
  none: '',
}

// Nhóm mục theo ngày, giữ thứ tự
export function groupByDay<T extends { createdAt: string }>(
  items: T[],
  dayOf: (iso: string) => string,
): { day: string; items: T[] }[] {
  const out: { day: string; items: T[] }[] = []
  for (const it of items) {
    const day = dayOf(it.createdAt)
    const last = out[out.length - 1]
    if (last && last.day === day) last.items.push(it)
    else out.push({ day, items: [it] })
  }
  return out
}

// Bán kính (0..1) vòng đầu cấp CEFR thứ index
export const cefrRingFraction = (index: number) => (index + 1) / (CEFR_LEVELS.length + 1)

// Vị trí kỹ năng trên radar: đầu vòng CEFR cộng tiến độ trong cấp
export function cefrFraction(cefr: Cefr, score: number): number {
  const idx = Math.max(0, CEFR_LEVELS.indexOf(cefr))
  const inLevel = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0)) / 100
  return Math.min(1, (idx + 1 + inLevel) / (CEFR_LEVELS.length + 1))
}

// ===== Bản đồ nhiệt =====
export interface HeatDay {
  date: string
  minutes: number
  xp: number
}

export interface HeatCell extends HeatDay {
  level: number
  future: boolean
  weekday: number
}

// Khoảng ngày trọn các tuần, kết thúc ở tuần chứa today
export function heatmapRange(today: string, weeks: number): { from: string; to: string } {
  return { from: addDays(weekStart(today), -7 * (Math.max(1, Math.floor(weeks)) - 1)), to: today }
}

// Mức 0..4 theo mục tiêu ngày; có hoạt động thì tối thiểu mức 1
export function intensityLevel(minutes: number, goalMinutes = 20): number {
  if (!(minutes > 0)) return 0
  const goal = Math.max(5, goalMinutes)
  if (minutes >= goal * 1.5) return 4
  if (minutes >= goal) return 3
  if (minutes >= goal * 0.5) return 2
  return 1
}

// Chia giá trị theo ngày thành cột 7 ngày (thứ Hai trước); ngày thiếu tính 0
export function buildHeatmapWeeks(today: string, weeks: number, data: HeatDay[], goalMinutes = 20): HeatCell[][] {
  const byDate = new Map<string, HeatDay>()
  for (const d of data) {
    const prev = byDate.get(d.date)
    byDate.set(d.date, prev ? { date: d.date, minutes: prev.minutes + d.minutes, xp: prev.xp + d.xp } : d)
  }
  const { from } = heatmapRange(today, weeks)
  const cols: HeatCell[][] = []
  for (let w = 0; w < Math.max(1, Math.floor(weeks)); w++) {
    const col: HeatCell[] = []
    for (let d = 0; d < 7; d++) {
      const date = addDays(from, w * 7 + d)
      const hit = byDate.get(date)
      const future = date > today
      const minutes = future ? 0 : (hit?.minutes ?? 0)
      col.push({
        date,
        minutes,
        xp: future ? 0 : (hit?.xp ?? 0),
        level: future ? 0 : Math.max(intensityLevel(minutes, goalMinutes), hit && hit.xp > 0 ? 1 : 0),
        future,
        weekday: d,
      })
    }
    cols.push(col)
  }
  return cols
}

// Tóm tắt bản đồ nhiệt
export function heatmapSummary(cols: HeatCell[][]): { activeDays: number; minutes: number; bestDay: HeatCell | null } {
  let activeDays = 0
  let minutes = 0
  let bestDay: HeatCell | null = null
  for (const col of cols)
    for (const c of col) {
      if (c.future) continue
      if (c.minutes > 0 || c.xp > 0) activeDays++
      minutes += c.minutes
      if (c.minutes > 0 && (!bestDay || c.minutes > bestDay.minutes)) bestDay = c
    }
  return { activeDays, minutes: Math.round(minutes), bestDay }
}
