// Hàm thuần hỗ trợ giao diện Buổi học (dùng chung máy tính và điện thoại).
// Không chứa luật chọn bài hay dựng buổi (phần đó thuộc src/shared/session.ts / GPT).
import type { LearningSession, SessionCheck, SessionLeg, SessionLegKind } from './session'
import type { Lang } from './names'

export const SESSION_QUERY_KEY = 'from'
export const SESSION_QUERY_VAL = 'session'

/** Các đường dẫn tuyệt đối không bao giờ hiện thanh buổi học (thi thử, xếp lớp, thiết lập, chế độ khác, chính màn buổi). */
const EXCLUDED_PREFIXES = [
  '/ielts',
  '/assessment',
  '/journey/assessment',
  '/onboarding',
  '/journey/onboarding',
  '/istqb',
  '/code',
  '/settings',
  '/search',
  '/library',
  '/session',
] as const

/** Bỏ ?query và #hash, bỏ dấu "/" cuối (trừ "/"). */
export function stripRouteQuery(route: string): string {
  const clean = route.split(/[?#]/)[0]?.replace(/\/+$/, '') ?? ''
  return clean || '/'
}

/** Đường dẫn nằm trong nhóm cấm hiện thanh buổi học. */
export function isSessionExcludedPath(pathname: string): boolean {
  const p = stripRouteQuery(pathname)
  if (p === '/') return true
  return EXCLUDED_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`))
}

/** Kiểm tra đường dẫn hiện tại có khớp đường dẫn chặng không. */
export function legMatchesPath(pathname: string, legRoute: string, search = ''): boolean {
  const cur = stripRouteQuery(pathname)
  const target = stripRouteQuery(legRoute)
  if (!target || target === '/') return false
  if (cur !== target) return false
  // Cùng màn viết hoặc nói nhưng đã đổi sang đề khác thì không còn là chặng này
  const open = new URLSearchParams(search).get('prompt')
  const own = new URLSearchParams(legRoute.split('?')[1] ?? '').get('prompt')
  return !open || !own || open === own
}

/** Gắn ?from=session vào đường dẫn khi mở bài từ buổi học. */
export function withSessionParam(route: string): string {
  const [withoutHash, hash] = route.split('#')
  const base = withoutHash ?? route
  const [path, query] = base.split('?')
  const params = new URLSearchParams(query ?? '')
  params.set(SESSION_QUERY_KEY, SESSION_QUERY_VAL)
  const q = params.toString()
  return `${path}${q ? `?${q}` : ''}${hash !== undefined ? `#${hash}` : ''}`
}

/** Kiểm tra URL hiện tại có ?from=session không. */
export function hasSessionParam(search: string): boolean {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return params.get(SESSION_QUERY_KEY) === SESSION_QUERY_VAL
}

export interface SessionStats {
  activeLegs: SessionLeg[]
  doneCount: number
  totalCount: number
  totalMinutes: number
  doneMinutes: number
  isDone: boolean
  /** Hết việc chỉ vì mọi chặng đều bị bỏ qua: không được nói là đã học xong. */
  allSkipped: boolean
}

/** Số liệu hiển thị gọn từ LearningSession (chỉ tính chặng không bị bỏ qua cho tiến độ chính). */
export function sessionStats(session: LearningSession): SessionStats {
  const activeLegs = session.legs.filter((l) => l.status !== 'skipped')
  const doneLegs = activeLegs.filter((l) => l.status === 'done')
  return {
    activeLegs,
    doneCount: doneLegs.length,
    totalCount: activeLegs.length,
    totalMinutes: activeLegs.reduce((sum, l) => sum + l.minutes, 0),
    doneMinutes: doneLegs.reduce((sum, l) => sum + l.minutes, 0),
    isDone: session.current === -1,
    allSkipped: session.legs.length > 0 && activeLegs.length === 0,
  }
}

export interface MatchedSessionLeg {
  leg: SessionLeg
  /** Vị trí 1-based trong danh sách chặng hiển thị (bỏ qua chặng đã bỏ). */
  stepNumber: number
  /** Tổng số chặng không bị bỏ qua. */
  stepTotal: number
}

/** Tìm chặng khớp đường dẫn màn bài đang mở (bỏ qua chặng kiểm tra vì /session/check có khung riêng). */
export function findMatchingSessionLeg(
  session: LearningSession | null,
  pathname: string,
  search = '',
): MatchedSessionLeg | null {
  if (!session || isSessionExcludedPath(pathname)) return null
  const active = session.legs.filter((l) => l.status !== 'skipped')
  for (let i = 0; i < active.length; i++) {
    const leg = active[i]!
    if (leg.kind === 'check') continue
    if (legMatchesPath(pathname, leg.route, search)) {
      return { leg, stepNumber: i + 1, stepTotal: active.length }
    }
  }
  const skippedMatch = session.legs.find((l) => l.kind !== 'check' && legMatchesPath(pathname, l.route, search))
  if (skippedMatch) {
    const idx = Math.max(1, session.legs.indexOf(skippedMatch) + 1)
    return { leg: skippedMatch, stepNumber: idx, stepTotal: Math.max(active.length, session.legs.length) }
  }
  return null
}

/** Tìm chặng chưa xong tiếp theo sau một khóa chặng; không còn thì trả null (tới màn tổng kết). */
export function findNextSessionLeg(session: LearningSession | null, currentKey: string): SessionLeg | null {
  if (!session) return null
  const idx = session.legs.findIndex((l) => l.key === currentKey)
  if (idx >= 0) {
    const after = session.legs.slice(idx + 1).find((l) => l.status === 'todo')
    if (after) return after
  }
  if (session.current >= 0) {
    const cur = session.legs[session.current]
    if (cur && cur.key !== currentKey && cur.status === 'todo') return cur
  }
  return session.legs.find((l) => l.key !== currentKey && l.status === 'todo') ?? null
}

/** Thống kê kết quả kiểm tra từ SessionCheck. */
export function sessionCheckStats(check: SessionCheck | null): {
  answered: number
  total: number
  correct: number
  complete: boolean
} {
  if (!check || check.items.length === 0) return { answered: 0, total: 0, correct: 0, complete: false }
  let answered = 0
  let correct = 0
  for (const item of check.items) {
    if (Object.prototype.hasOwnProperty.call(check.answers, item.id)) {
      answered++
      if (check.answers[item.id] === item.answer) correct++
    }
  }
  return { answered, total: check.items.length, correct, complete: answered === check.items.length }
}

/** Nhãn loại chặng song ngữ (viết hoa chữ đầu câu). */
export const SESSION_LEG_KIND_LABEL: Record<SessionLegKind, { vi: string; en: string }> = {
  review: { vi: 'Ôn thẻ cần ôn', en: 'Review cards' },
  input: { vi: 'Nghe & đọc', en: 'Listen & read' },
  output: { vi: 'Nói & viết', en: 'Speak & write' },
  check: { vi: 'Kiểm tra nhanh', en: 'Quick check' },
}

export const sessionKindLabel = (kind: SessionLegKind, lang: Lang): string => SESSION_LEG_KIND_LABEL[kind][lang]

/** Chuỗi chữ chung cho buổi học (dùng "thẻ cần ôn", không viết hoa giữa câu). */
export const SESSION_UI_TEXT = {
  vi: {
    sessionTitle: 'Buổi học hôm nay',
    sessionMeta: (left: number) => `Còn khoảng ${left} phút`,
    minutesLabel: 'Chọn số phút buổi học',
    minutesOpt: (m: number) => `${m} phút`,
    start: 'Bắt đầu',
    continue: 'Học tiếp',
    startLeg: 'Bắt đầu chặng',
    skipLeg: 'Bỏ qua chặng',
    reopenLeg: 'Mở lại',
    viewSummary: 'Xem tổng kết',
    doneTitle: 'Đã xong buổi học hôm nay',
    doneSub: 'Muốn học thêm thì chọn một việc nhẹ bên dưới.',
    skippedTitle: 'Bạn đã bỏ qua các chặng hôm nay',
    skippedSub: 'Mở lại một chặng bất cứ lúc nào, hoặc chọn một việc nhẹ bên dưới.',
    doneExtraReview: (n: number) => `Ôn thêm ${n} thẻ cần ôn`,
    doneExtraLearn: 'Mở thư viện kỹ năng',
    summaryTitle: 'Tổng kết buổi học',
    summaryLegs: 'Chặng đã xong',
    summaryMinutes: 'Thời lượng các chặng đã xong',
    summaryCheck: 'Phần kiểm tra',
    summaryNext: 'Việc nên làm tiếp',
    summaryBackHome: 'Về Hôm nay',
    statusDone: 'Đã xong',
    statusSkipped: 'Đã bỏ qua',
    statusTodo: 'Chưa học',
    statusCurrent: 'Đang tới',
    emptyTitle: 'Chưa có chặng phù hợp',
    emptyBody: 'Với số phút này hiện chưa có bài vừa sức. Bạn có thể chọn thời lượng dài hơn hoặc mở giáo trình.',
    offlineNote: 'Đang ngoại tuyến: bạn vẫn đi trọn buổi học. Nói và viết vẫn được tính là đã luyện.',
    barLabel: (a: number, b: number) => `Buổi học · chặng ${a}/${b}`,
    barBack: 'Về buổi học',
    barNext: 'Chặng tiếp theo',
    barSummary: 'Xem tổng kết',
    barDoneTag: 'Đã xong chặng',
    checkTitle: 'Kiểm tra nhanh',
    checkEmptyTitle: 'Chưa đủ câu kiểm tra hôm nay',
    checkEmptyBody: 'Buổi này cần ít nhất 3 câu trắc nghiệm có sẵn. Bạn có thể quay về buổi học.',
    checkProgress: (a: number, b: number) => `Câu ${a}/${b}`,
    checkCorrect: 'Chính xác',
    checkWrong: 'Chưa đúng',
    checkYourChoice: 'Lựa chọn của bạn',
    checkRightAnswer: 'Đáp án đúng',
    checkNext: 'Câu tiếp',
    checkFinish: 'Xem tổng kết buổi học',
    checkDoneTitle: 'Đã hoàn tất phần kiểm tra',
    checkDoneSub: (c: number, t: number) => `Đúng ${c}/${t} câu.`,
    checkKeyHint: 'Phím 1–4 để chọn · Enter để tiếp tục',
    checkReviewHeading: 'Xem lại câu đã trả lời',
    docOpenReading: 'Xem bài đọc',
    docOpenListening: 'Xem câu nghe',
    docHideTranscript: 'Ẩn văn bản',
    docShowTranscript: 'Hiện văn bản',
    quizPrev: 'Câu trước',
    quizNext: 'Câu tiếp',
    quizStep: (a: number, b: number) => `Câu ${a}/${b}`,
    totalBudget: (total: number, budget: number) => `Tổng ${total} / ${budget} phút`,
    leftBudget: (left: number) => (left > 0 ? `Còn ${left} phút` : 'Đã xong'),
  },
  en: {
    sessionTitle: "Today's session",
    sessionMeta: (left: number) => `About ${left} min left`,
    minutesLabel: 'Choose session length',
    minutesOpt: (m: number) => `${m} min`,
    start: 'Start',
    continue: 'Continue',
    startLeg: 'Start step',
    skipLeg: 'Skip step',
    reopenLeg: 'Open again',
    viewSummary: 'View summary',
    doneTitle: "Today's session is done",
    doneSub: 'Want a bit more? Pick a light activity below.',
    skippedTitle: "You skipped today's steps",
    skippedSub: 'Open a step again any time, or pick a light activity below.',
    doneExtraReview: (n: number) => `Review ${n} ${n === 1 ? 'card' : 'cards'} due`,
    doneExtraLearn: 'Open skills library',
    summaryTitle: 'Session summary',
    summaryLegs: 'Steps done',
    summaryMinutes: 'Length of finished steps',
    summaryCheck: 'Quick check',
    summaryNext: 'Recommended next',
    summaryBackHome: 'Back to Today',
    statusDone: 'Done',
    statusSkipped: 'Skipped',
    statusTodo: 'To do',
    statusCurrent: 'Up next',
    emptyTitle: 'No matching steps yet',
    emptyBody: 'No lessons fit this duration at your level right now. Try a longer duration or open the course.',
    offlineNote: 'You are offline: you can still finish the whole session. Speaking and writing count as practiced.',
    barLabel: (a: number, b: number) => `Session · step ${a}/${b}`,
    barBack: 'Back to session',
    barNext: 'Next step',
    barSummary: 'View summary',
    barDoneTag: 'Step done',
    checkTitle: 'Quick check',
    checkEmptyTitle: 'Not enough check questions today',
    checkEmptyBody: 'The quick check needs at least 3 available questions. Head back to your session.',
    checkProgress: (a: number, b: number) => `Question ${a}/${b}`,
    checkCorrect: 'Correct',
    checkWrong: 'Not quite',
    checkYourChoice: 'Your choice',
    checkRightAnswer: 'Correct answer',
    checkNext: 'Next question',
    checkFinish: 'Back to session summary',
    checkDoneTitle: 'Quick check complete',
    checkDoneSub: (c: number, t: number) => `${c}/${t} correct.`,
    checkKeyHint: 'Keys 1–4 to answer · Enter to continue',
    checkReviewHeading: 'Review your answers',
    docOpenReading: 'View passage',
    docOpenListening: 'View audio lines',
    docHideTranscript: 'Hide transcript',
    docShowTranscript: 'Show transcript',
    quizPrev: 'Previous',
    quizNext: 'Next',
    quizStep: (a: number, b: number) => `Question ${a}/${b}`,
    totalBudget: (total: number, budget: number) => `${total} / ${budget} min`,
    leftBudget: (left: number) => (left > 0 ? `${left} min left` : 'Done'),
  },
} as const
