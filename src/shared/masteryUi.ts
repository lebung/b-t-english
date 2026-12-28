// Chuỗi chữ và hàm thuần dùng chung cho Tiến độ năng lực & "Lỗi cần sửa lại" (GĐ7).
// Chỉ phụ thuộc kiểu và bảng tên gọn, không kéo nội dung nặng vào gói mở đầu điện thoại.
import type { MasteryNeed, MasteryOverview, MasterySkill, MasteryState, MasteryTopic, Mistake } from './mastery'
import { NAMES, type Lang } from './names'
import type { Bi } from './session'

/** Câu hỏi trắc nghiệm dùng chung cho chặng Kiểm tra nhanh và màn Sửa lại lỗi. */
export interface CheckQuestionItem {
  id: string
  prompt: string
  options: string[]
  answer: number
  explain: Bi
}

/** Thứ tự trạng thái hiển thị trong mỗi kỹ năng (đề bài GĐ7). */
export const MASTERY_STATE_ORDER: readonly MasteryState[] = ['stuck', 'reinforce', 'verified', 'practiced']

/** Thứ tự kỹ năng trên trang /progress. */
export const MASTERY_SKILL_ORDER: readonly MasterySkill[] = [
  'grammar',
  'reading',
  'listening',
  'vocabulary',
  'speaking',
  'writing',
]

/** Số chủ đề hiển thị mặc định mỗi kỹ năng để không đổ hàng trăm dòng cùng lúc. */
export const MASTERY_TOPICS_COLLAPSE_AT = 6

/** Sắc thái token cho từng trạng thái năng lực. */
export type MasteryTone = 'danger' | 'warning' | 'success' | 'neutral'

export const MASTERY_STATE_TONE: Record<MasteryState, MasteryTone> = {
  stuck: 'danger',
  reinforce: 'warning',
  verified: 'success',
  practiced: 'neutral',
}

export const MASTERY_STATE_LABEL: Record<MasteryState, Bi> = {
  stuck: { vi: 'Đang vướng', en: 'Stuck' },
  reinforce: { vi: 'Cần củng cố', en: 'Needs work' },
  verified: { vi: 'Đã kiểm chứng', en: 'Verified' },
  practiced: { vi: 'Đã luyện', en: 'Practised' },
}

export const masteryStateLabel = (state: MasteryState, lang: Lang): string => MASTERY_STATE_LABEL[state][lang]
export const masterySkillLabel = (skill: MasterySkill, lang: Lang): string => NAMES.english[skill][lang]

/** Tính ngày tiếp theo theo YYYY-MM-DD (dùng UTC để tránh lệch múi giờ). */
function nextDayKey(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1))
  return d.toISOString().slice(0, 10)
}

/** Định dạng YYYY-MM-DD hoặc ISO thành ngày ngắn gọn cho giao diện. */
export function formatShortDate(value: string, today: string, lang: Lang): string {
  const day = value.slice(0, 10)
  if (day === today) return lang === 'vi' ? 'Hôm nay' : 'Today'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return value
  if (day.slice(0, 4) === today.slice(0, 4)) return formatDayMonth(day, lang)
  const [, y, mo, d] = m
  return lang === 'vi' ? `${d}/${mo}/${y}` : `${y}-${mo}-${d}`
}

/** Định dạng ngày ngắn bỏ năm khi chỉ nói mốc gần. */
function formatDayMonth(day: string, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.slice(0, 10))
  if (!m) return day
  const [, , mo, d] = m
  return lang === 'vi' ? `${Number(d)}/${Number(mo)}` : `${Number(mo)}/${Number(d)}`
}

/** Diễn giải lý do chưa "Đã kiểm chứng" và bước tiếp theo cho người học. */
export function masteryNeedText(need: MasteryNeed, today: string, lang: Lang): string {
  if (!need) {
    return lang === 'vi' ? 'Đã đủ bằng chứng ở câu mới' : 'Confirmed with new questions'
  }
  switch (need.kind) {
    case 'fix':
      return lang === 'vi'
        ? `Còn ${need.count} lỗi đang mở cần sửa`
        : `${need.count} open ${need.count === 1 ? 'mistake' : 'mistakes'} to fix`
    case 'wait': {
      const tomorrow = nextDayKey(today)
      if (tomorrow && need.date === tomorrow) {
        return lang === 'vi' ? 'Kiểm lại được từ ngày mai' : 'Recheck available tomorrow'
      }
      if (need.date <= today) {
        return lang === 'vi' ? 'Kiểm lại được ngay hôm nay' : 'Ready to recheck today'
      }
      return lang === 'vi'
        ? `Kiểm lại được từ ${formatDayMonth(need.date, lang)}`
        : `Recheck available from ${formatDayMonth(need.date, lang)}`
    }
    case 'fresh':
      return lang === 'vi'
        ? `Đúng thêm ${need.count} câu mới`
        : `Get ${need.count} more new ${need.count === 1 ? 'question' : 'questions'} right`
    case 'objective':
      return lang === 'vi' ? 'Cần câu hỏi có đáp án để kiểm chứng' : 'Needs graded questions to verify'
  }
}

/** Nhãn tiến độ cho lỗi do AI chỉ ra (không bao giờ gọi là "Đã kiểm chứng"). */
export function mistakeCleanLabel(m: Pick<Mistake, 'cleanSince' | 'cleanNeeded'>, lang: Lang): string {
  return lang === 'vi'
    ? `Không lặp lại ${m.cleanSince}/${m.cleanNeeded} bài`
    : `Not repeated in ${m.cleanSince}/${m.cleanNeeded} submissions`
}

/** Rút gọn câu đã sai cho dòng nhỏ ở màn Hôm nay. */
export function truncateMistakePrompt(prompt: string | null, max = 96): string | null {
  if (!prompt) return null
  const clean = prompt.replace(/\s+/g, ' ').trim()
  if (!clean) return null
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

/** Đếm số lượng chủ đề theo từng trạng thái. */
export function masteryCounts(topics: readonly MasteryTopic[]): Record<MasteryState, number> {
  const counts: Record<MasteryState, number> = { stuck: 0, reinforce: 0, verified: 0, practiced: 0 }
  for (const t of topics) counts[t.state] += 1
  return counts
}

/** Một câu tóm tắt đọc được ngay ở đầu trang /progress và thẻ tóm tắt Tiến độ điện thoại. */
export function masterySummaryLine(overview: MasteryOverview, lang: Lang): string {
  if (overview.topics.length === 0 && overview.mistakes.length === 0) {
    return lang === 'vi'
      ? 'Chưa có đủ dữ liệu. Làm một vài bài học có câu hỏi để xem từng chủ đề.'
      : 'Not enough data yet. Finish a few lessons with questions to see each topic.'
  }
  const c = masteryCounts(overview.topics)
  const parts: string[] = []
  if (lang === 'vi') {
    if (c.verified > 0) parts.push(`${c.verified} chủ đề đã kiểm chứng`)
    if (c.stuck > 0) parts.push(`${c.stuck} đang vướng`)
    if (c.reinforce > 0) parts.push(`${c.reinforce} cần củng cố`)
    if (c.verified === 0 && c.stuck === 0 && c.reinforce === 0 && c.practiced > 0) {
      parts.push(`${c.practiced} chủ đề đã luyện`)
    }
    if (overview.mistakes.length > 0) parts.push(`${overview.mistakes.length} lỗi cần sửa lại`)
    if (overview.fixedThisWeek > 0) parts.push(`đã gỡ ${overview.fixedThisWeek} lỗi tuần này`)
    return parts.length > 0 ? `${parts.join(' · ')}.` : 'Chưa có chủ đề nào được ghi nhận.'
  }
  if (c.verified > 0) parts.push(`${c.verified} verified`)
  if (c.stuck > 0) parts.push(`${c.stuck} stuck`)
  if (c.reinforce > 0) parts.push(`${c.reinforce} ${c.reinforce === 1 ? 'needs' : 'need'} work`)
  if (c.verified === 0 && c.stuck === 0 && c.reinforce === 0 && c.practiced > 0) {
    parts.push(`${c.practiced} practised`)
  }
  if (overview.mistakes.length > 0) {
    parts.push(`${overview.mistakes.length} open ${overview.mistakes.length === 1 ? 'mistake' : 'mistakes'}`)
  }
  if (overview.fixedThisWeek > 0) parts.push(`${overview.fixedThisWeek} fixed this week`)
  return parts.length > 0 ? `${parts.join(' · ')}.` : 'No topics recorded yet.'
}

/** Sắp xếp chủ đề theo đúng thứ tự: Đang vướng → Cần củng cố → Đã kiểm chứng → Đã luyện. */
export function sortMasteryTopics(topics: readonly MasteryTopic[]): MasteryTopic[] {
  const rank = (s: MasteryState) => MASTERY_STATE_ORDER.indexOf(s)
  return [...topics].sort((a, b) => {
    const r = rank(a.state) - rank(b.state)
    if (r !== 0) return r
    if (b.openMistakes !== a.openMistakes) return b.openMistakes - a.openMistakes
    return b.lastAt.localeCompare(a.lastAt)
  })
}

/** Nhóm chủ đề theo kỹ năng, bỏ kỹ năng trống. */
export function groupMasteryBySkill(
  topics: readonly MasteryTopic[],
): { skill: MasterySkill; topics: MasteryTopic[] }[] {
  const map = new Map<MasterySkill, MasteryTopic[]>()
  for (const t of topics) {
    const arr = map.get(t.skill)
    if (arr) arr.push(t)
    else map.set(t.skill, [t])
  }
  const out: { skill: MasterySkill; topics: MasteryTopic[] }[] = []
  for (const skill of MASTERY_SKILL_ORDER) {
    const list = map.get(skill)
    if (list && list.length > 0) out.push({ skill, topics: sortMasteryTopics(list) })
  }
  return out
}

/** Chuỗi dùng chung của hai nền tảng (lời văn bình thường, không khen quá lời, không trách). */
export const MASTERY_UI_TEXT = {
  vi: {
    navLabel: 'Năng lực',
    pageTitle: 'Năng lực theo chủ đề',
    statsCardTitle: 'Năng lực & lỗi cần sửa',
    statsCardAction: 'Xem năng lực',
    mistakesSectionTitle: 'Lỗi cần sửa lại',
    mistakesPageTitle: 'Lỗi cần sửa lại',
    mistakesPageSub: 'Các lỗi đang mở từ câu trả lời và nhận xét AI. Lỗi AI tự rời danh sách khi không lặp lại.',
    seeAll: 'Xem tất cả',
    seeAllCount: (n: number) => `Xem tất cả (${n})`,
    retryBtn: 'Sửa lại',
    relearnBtn: 'Học lại',
    viewTopicBtn: 'Xem chủ đề',
    backToProgress: 'Về Năng lực',
    backToMistakes: 'Về Lỗi cần sửa lại',
    backToToday: 'Về Hôm nay',
    openMistakes: 'Lỗi đang mở',
    fixedThisWeek: 'Đã gỡ 7 ngày qua',
    answeredCount: (c: number, t: number) => `${c}/${t} câu đúng`,
    noObjectiveYet: 'Chưa có câu chấm đáp án',
    openMistakeCount: (n: number) => `${n} lỗi mở`,
    showMoreTopics: (n: number) => `Xem thêm ${n} chủ đề`,
    showLessTopics: 'Thu gọn',
    emptyTitle: 'Chưa có dữ liệu năng lực',
    emptyBody: 'Hoàn thành bài đọc, nghe, ngữ pháp hoặc từ vựng có câu hỏi để app theo dõi từng chủ đề.',
    emptyAction: 'Mở giáo trình',
    mistakesEmptyTitle: 'Không còn lỗi đang mở',
    mistakesEmptyBody: 'Khi làm sai một câu hoặc AI chỉ ra lỗi lặp lại, lỗi đó sẽ nằm ở đây để bạn sửa sau.',
    topicNotFoundTitle: 'Không tìm thấy chủ đề',
    topicNotFoundBody: 'Chủ đề này có thể chưa có dữ liệu hoặc nội dung đã được gỡ.',
    retryNotFoundTitle: 'Không tìm thấy bài sửa lỗi',
    retryNotFoundBody: 'Lỗi này có thể đã được gỡ hoặc không còn câu hỏi phù hợp.',
    retryNoItemsTitle: 'Chưa có câu khác để sửa lại',
    retryNoItemsBody: 'Hiện chưa có câu khác cùng chủ đề. Bạn có thể học lại bài gốc.',
    topicAttemptsTitle: 'Lịch sử làm bài gần đây',
    topicAttemptsEmpty: 'Chưa có lượt làm bài nào trong chủ đề này.',
    topicMistakesEmpty: 'Không có lỗi nào đang mở trong chủ đề này.',
    topicRelearn: 'Học lại chủ đề',
    topicRemovedNote: 'Nội dung gốc không còn trong kho bài.',
    topicLastAt: 'Gần nhất',
    topicScore: 'Kết quả câu đáp án',
    topicStatusLabel: 'Trạng thái',
    topicReasonLabel: 'Vì sao',
    outcomeCorrect: 'Đúng',
    outcomeWrong: 'Chưa đúng',
    outcomePartial: 'Đạt một phần',
    outcomePracticed: 'Đã luyện',
    basisAnswer: 'Đáp án khách quan',
    basisMeasurement: 'Phép đo',
    basisAi: 'Nhận xét AI',
    basisSelf: 'Tự đánh giá',
    freshTag: 'Câu mới',
    repeatedTimes: (n: number) => `Lặp ${n} lần`,
    sourceAi: 'Nhận xét AI',
    correctionLabel: 'Cách sửa / đáp án',
    explainLabel: 'Giải thích',
    dismissBtn: 'Xóa',
    dismissTitle: 'Xóa lỗi AI này?',
    dismissBody: 'Lỗi sẽ rời khỏi danh sách Lỗi cần sửa lại. Nếu sau này mắc lại, app sẽ ghi nhận lại.',
    dismissConfirm: 'Xóa lỗi',
    dismissCancel: 'Quay lại',
    dismissDone: 'Đã xóa lỗi khỏi danh sách.',
    filterAll: 'Tất cả',
    filterRetry: 'Sửa ngay',
    filterAi: 'Lỗi AI',
    filterEmpty: 'Không có lỗi nào khớp bộ lọc này.',
    retryTitle: 'Sửa lại lỗi',
    retryPromptLabel: 'Câu đã sai trước đó',
    retryStep: (a: number, b: number) => `Câu ${a}/${b}`,
    retryFinish: 'Xem kết quả',
    retryNext: 'Câu tiếp',
    retryDoneScore: (c: number, t: number) => `Đúng ${c}/${t} câu mới.`,
    retryClearedTitle: 'Đã gỡ lỗi này',
    retryClearedBody: 'Lỗi đã rời khỏi danh sách Lỗi cần sửa lại.',
    retryStillOpenTitle: 'Lỗi vẫn đang mở',
    retryStillOpenBody: 'Bạn chưa vượt qua đủ câu mới. Có thể quay lại sửa tiếp hoặc học lại bài gốc.',
    retryUnknownStatusTitle: 'Đã hoàn tất lượt sửa',
    retryUnknownStatusBody: 'Trạng thái lỗi sẽ được cập nhật khi tải lại dữ liệu.',
    retryNextStepLabel: 'Việc nên làm tiếp',
    retryNextMistake: 'Sửa lỗi tiếp theo',
    retryBackProgress: 'Xem Năng lực',
    loadErrorTitle: 'Không tải được tiến độ',
    loadErrorOffline: 'Đang ngoại tuyến hoặc chưa tải xong dữ liệu. Bấm Thử lại hoặc chờ khi có mạng.',
    retryLoadBtn: 'Thử lại',
    loadingLabel: 'Đang tải năng lực…',
    ruleNote: 'Trạng thái "Đã kiểm chứng" chỉ có khi bạn đúng từ 80% trên ít nhất 3 câu mới ở ngày sau lần học đầu.',
    aiNote: 'Lỗi AI chỉ ghi là "không lặp lại", không ghi là "Đã kiểm chứng".',
    practiceAnotherIelts: 'Luyện phần khác',
  },
  en: {
    navLabel: 'Mastery',
    pageTitle: 'Topic mastery',
    statsCardTitle: 'Mastery & mistakes to fix',
    statsCardAction: 'View mastery',
    mistakesSectionTitle: 'Mistakes to fix',
    mistakesPageTitle: 'Mistakes to fix',
    mistakesPageSub: 'Open mistakes from graded answers and AI feedback. AI notes clear once not repeated.',
    seeAll: 'See all',
    seeAllCount: (n: number) => `See all (${n})`,
    retryBtn: 'Fix it',
    relearnBtn: 'Relearn',
    viewTopicBtn: 'Open topic',
    backToProgress: 'Back to Mastery',
    backToMistakes: 'Back to Mistakes',
    backToToday: 'Back to Today',
    openMistakes: 'Open mistakes',
    fixedThisWeek: 'Fixed (7 days)',
    answeredCount: (c: number, t: number) => `${c}/${t} correct`,
    noObjectiveYet: 'No graded questions yet',
    openMistakeCount: (n: number) => `${n} open`,
    showMoreTopics: (n: number) => `Show ${n} more`,
    showLessTopics: 'Show less',
    emptyTitle: 'No mastery data yet',
    emptyBody: 'Complete a reading, listening, grammar or vocabulary lesson with questions to track each topic.',
    emptyAction: 'Open course',
    mistakesEmptyTitle: 'No open mistakes',
    mistakesEmptyBody: 'When you miss a question or AI notes a repeated issue, it will appear here to revisit.',
    topicNotFoundTitle: 'Topic not found',
    topicNotFoundBody: 'This topic may not have any data yet or the content has been removed.',
    retryNotFoundTitle: 'Retry quiz not found',
    retryNotFoundBody: 'This mistake may already be cleared or no matching questions remain.',
    retryNoItemsTitle: 'No extra questions available',
    retryNoItemsBody: 'There are no other questions in this topic right now. You can relearn the original lesson.',
    topicAttemptsTitle: 'Recent attempts',
    topicAttemptsEmpty: 'No attempts recorded for this topic yet.',
    topicMistakesEmpty: 'No open mistakes in this topic.',
    topicRelearn: 'Relearn topic',
    topicRemovedNote: 'The original content is no longer available.',
    topicLastAt: 'Latest',
    topicScore: 'Graded answers',
    topicStatusLabel: 'State',
    topicReasonLabel: 'Why',
    outcomeCorrect: 'Correct',
    outcomeWrong: 'Wrong',
    outcomePartial: 'Partial',
    outcomePracticed: 'Practised',
    basisAnswer: 'Objective answer',
    basisMeasurement: 'Measurement',
    basisAi: 'AI feedback',
    basisSelf: 'Self check',
    freshTag: 'New question',
    repeatedTimes: (n: number) => `Repeated ${n} times`,
    sourceAi: 'AI feedback',
    correctionLabel: 'Correction / answer',
    explainLabel: 'Explanation',
    dismissBtn: 'Remove',
    dismissTitle: 'Remove this AI note?',
    dismissBody: 'It will leave your Mistakes list. If it happens again later, it will be recorded again.',
    dismissConfirm: 'Remove',
    dismissCancel: 'Go back',
    dismissDone: 'Removed from list.',
    filterAll: 'All',
    filterRetry: 'Can fix now',
    filterAi: 'AI notes',
    filterEmpty: 'No mistakes match this filter.',
    retryTitle: 'Fix mistake',
    retryPromptLabel: 'Previous missed question',
    retryStep: (a: number, b: number) => `Question ${a}/${b}`,
    retryFinish: 'View result',
    retryNext: 'Next question',
    retryDoneScore: (c: number, t: number) => `${c}/${t} new questions correct.`,
    retryClearedTitle: 'Mistake cleared',
    retryClearedBody: 'This mistake has been removed from your list.',
    retryStillOpenTitle: 'Still open',
    retryStillOpenBody: 'You have not passed enough new questions yet. Try again or relearn the original lesson.',
    retryUnknownStatusTitle: 'Retry complete',
    retryUnknownStatusBody: 'Mistake status will update once data reloads.',
    retryNextStepLabel: 'Recommended next',
    retryNextMistake: 'Fix next mistake',
    retryBackProgress: 'View Mastery',
    loadErrorTitle: 'Could not load mastery',
    loadErrorOffline: 'You are offline or the data failed to load. Retry or wait until you are back online.',
    retryLoadBtn: 'Retry',
    loadingLabel: 'Loading mastery…',
    ruleNote: 'A topic is "Verified" only after scoring at least 80% on 3 or more new questions on a later day.',
    aiNote: 'AI feedback notes are marked "not repeated", never "Verified".',
    practiceAnotherIelts: 'Practise another part',
  },
} as const
