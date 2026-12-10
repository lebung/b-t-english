// Phân vai các trang tiến độ (PLAN UX 4.3), dùng chung cho máy tính và điện thoại.
// Thuần: không Electron, không DOM. Chỉ đổi cách hiển thị, không đổi dữ liệu lưu.
//   Hôm nay: việc hôm nay · Hành trình: kế hoạch dài hạn, giáo trình, lưới kỹ năng (nơi duy nhất)
//   Tiến độ › Thống kê: mọi con số và biểu đồ · Huấn luyện AI: nhận định, báo cáo, lịch nhắc
//   Phiêu lưu: bản đồ, nhiệm vụ, thành tích

/** Số ngày có học (mọi thời gian) tối thiểu trước khi Huấn luyện AI hiện "Điểm cần chú ý" và biểu đồ thói quen. */
export const COACH_MIN_ACTIVE_DAYS = 3

/** Đủ dữ liệu để nhận định thói quen chưa (người mới không thấy cảnh báo "0% kế hoạch"). */
export const coachHasEnoughData = (activeDaysAllTime: number): boolean => activeDaysAllTime >= COACH_MIN_ACTIVE_DAYS

/** Câu cho người mới: cần học thêm bao nhiêu ngày để AI có đủ dữ liệu. */
export function coachWarmupText(activeDaysAllTime: number, lang: 'vi' | 'en' = 'vi'): string {
  const left = Math.max(1, COACH_MIN_ACTIVE_DAYS - Math.max(0, Math.floor(activeDaysAllTime)))
  return lang === 'vi'
    ? `Học thêm ${left} ngày để AI có đủ dữ liệu nhận định thói quen của bạn.`
    : `Study ${left} more day${left === 1 ? '' : 's'} so the AI has enough data to read your habits.`
}

/** Mục không phải nơi học (trang tổng hợp, cài đặt): không đưa vào biểu đồ "Thời gian dành cho từng phần". */
export const NON_STUDY_MODULES: readonly string[] = [
  'dashboard',
  'journey',
  'settings',
  'coach',
  'game',
  'stats',
  'today',
  'onboarding',
]

/** Lọc mục học thật có phút học > 0 (bỏ trang tổng hợp và mục 0 phút), giữ thứ tự, tối đa `limit`. */
export function studyModuleMix<T extends { module: string; studyMinutes: number }>(mix: readonly T[], limit = 8): T[] {
  return mix.filter((m) => !NON_STUDY_MODULES.includes(m.module) && m.studyMinutes > 0).slice(0, limit)
}

/**
 * Thành tích có số liệu đếm bằng giây (stat speakingSeconds trong @core/game; src/shared không nhập @core,
 * test unit progress-roles giữ hai danh sách khớp nhau).
 */
export const SECOND_ACHIEVEMENTS: readonly string[] = ['first-words-aloud', 'arena-champion']

/** Đơn vị hiển thị của số liệu thành tích (lõi đếm giây cho phần nói). */
export function achievementUnit(key: string): 'seconds' | 'count' {
  return SECOND_ACHIEVEMENTS.includes(key) ? 'seconds' : 'count'
}

const fmtNum = (n: number, lang: 'vi' | 'en') => Math.round(n).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')

// Phút có một chữ số lẻ khi dưới 10 (0,5 phút), còn lại làm tròn
function fmtMinutes(seconds: number, lang: 'vi' | 'en'): string {
  const m = seconds / 60
  if (m > 0 && m < 10 && Math.round(m) !== m)
    return m.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 1 })
  return fmtNum(m, lang)
}

/**
 * Tiến độ một thành tích theo đúng đơn vị lời mô tả: "120/300" giây thành "2/5 phút", "0/7.200" thành "0 phút/2 giờ".
 * Thành tích đếm số lần giữ "x/y".
 */
export function achievementProgressText(
  a: { key: string; current: number; target: number },
  lang: 'vi' | 'en' = 'vi',
): string {
  const cur = Math.max(0, Math.min(a.current, a.target))
  if (achievementUnit(a.key) === 'count') return `${fmtNum(cur, lang)}/${fmtNum(a.target, lang)}`
  const min = lang === 'vi' ? 'phút' : 'min'
  const hour = lang === 'vi' ? 'giờ' : 'h'
  if (a.target >= 3600 && a.target % 3600 === 0)
    return `${fmtMinutes(cur, lang)} ${min}/${fmtNum(a.target / 3600, lang)} ${hour}`
  return `${fmtMinutes(cur, lang)}/${fmtMinutes(a.target, lang)} ${min}`
}

/** Thành tích "sắp đạt": chưa mở, có tiến độ, xếp theo % giảm dần. */
export function nearAchievements<T extends { unlockedAt: string | null; progress: number }>(
  list: readonly T[],
  limit = 3,
): T[] {
  return list
    .filter((a) => a.unlockedAt === null && a.progress > 0)
    .sort((x, y) => y.progress - x.progress)
    .slice(0, limit)
}

/**
 * Thành tích hiện mặc định trên trang Phiêu lưu: đã đạt (mới nhất trước) rồi sắp đạt, đủ `limit` thì dừng;
 * còn chỗ thì thêm các thành tích chưa mở có % cao nhất. Phần còn lại sau nút "Xem tất cả".
 */
export function featuredAchievements<T extends { unlockedAt: string | null; progress: number }>(
  list: readonly T[],
  limit = 6,
): T[] {
  const done = list
    .filter((a) => a.unlockedAt !== null)
    .sort((x, y) => (y.unlockedAt ?? '').localeCompare(x.unlockedAt ?? ''))
  const locked = list.filter((a) => a.unlockedAt === null).sort((x, y) => y.progress - x.progress)
  return [...done, ...locked].slice(0, limit)
}

/** Nhãn khoảng thời gian rõ ràng cho số liệu theo ngày (PLAN 4.3: "7 ngày qua", không ghi "tuần này"). */
export function lastDaysLabel(days: number, lang: 'vi' | 'en' = 'vi'): string {
  return lang === 'vi' ? `${days} ngày qua` : `Last ${days} days`
}

export const PROGRESS_ROLE_TEXT = {
  vi: {
    seeStats: 'Xem số liệu ở Tiến độ',
    seeAdventure: 'Nhiệm vụ và thành tích ở Phiêu lưu',
    seeSkills: 'Trình độ từng kỹ năng ở Hành trình',
    todayPlan: 'Kế hoạch hôm nay',
    openToday: 'Mở Hôm nay',
    createReport: 'Tạo báo cáo',
    createReportTitle: 'Tạo báo cáo cho kỳ nào?',
    reportsHave: 'Báo cáo đã có',
    reportUsesAi: 'Dùng 1 lượt AI.',
    reportOffline: 'Đang ngoại tuyến: báo cáo được tạo theo quy tắc trên máy này, không dùng AI.',
    reportsEmpty: 'Chưa có báo cáo. AI tổng kết tuần này: bạn học gì, lúc nào và nên làm gì tiếp.',
    reportThisWeek: 'Tạo báo cáo tuần này',
    seeAll: (n: number) => `Xem tất cả ${n}`,
    collapse: 'Thu gọn',
    nearTitle: 'Sắp đạt',
    showMap: 'Xem toàn bộ bản đồ',
    hideMap: 'Thu gọn bản đồ',
    shieldReady: 'Khiên ngày nghỉ: sẵn sàng',
    shieldCovering: 'Khiên ngày nghỉ: đang che hôm qua',
    shieldUsed: (date: string) => `Khiên ngày nghỉ: hồi lại ${date}`,
  },
  en: {
    seeStats: 'See the numbers in Progress',
    seeAdventure: 'Quests and achievements in Adventure',
    seeSkills: 'Per-skill levels in Journey',
    todayPlan: "Today's plan",
    openToday: 'Open Today',
    createReport: 'Create report',
    createReportTitle: 'Report for which period?',
    reportsHave: 'Your reports',
    reportUsesAi: 'Uses 1 AI credit.',
    reportOffline: 'Offline: the report is built by rules on this device, without AI.',
    reportsEmpty: 'No reports yet. The AI sums up this week: what you studied, when, and what to do next.',
    reportThisWeek: "Create this week's report",
    seeAll: (n: number) => `See all ${n}`,
    collapse: 'Collapse',
    nearTitle: 'Almost there',
    showMap: 'Show the whole map',
    hideMap: 'Collapse the map',
    shieldReady: 'Rest-day shield: ready',
    shieldCovering: 'Rest-day shield: covering yesterday',
    shieldUsed: (date: string) => `Rest-day shield: back on ${date}`,
  },
} as const
