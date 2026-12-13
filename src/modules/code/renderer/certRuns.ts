// Lượt làm bài OCP đang dở, lưu trên máy (localStorage) để "Làm tiếp" sau khi rời màn hay khởi động lại (PLAN 5.2).
// Không đồng bộ, không đổi schema. Thi thử giữ đúng khóa và dạng giá trị của bản trước (`lq.code.certMock.v1`):
// bản mới chỉ thêm trường tùy chọn `pausedAt` (dừng đồng hồ khi "Lưu và thoát"), bản cũ đọc vẫn được.
import type {
  CertAreaId,
  CertChecked,
  CertMockCard,
  CertMockResult,
  CertMockView,
  CertQuestionView,
} from '../shared/cert'

export const MOCK_RUN_KEY = 'lq.code.certMock.v1'
export const PRACTICE_RUN_KEY = 'lq.code.certPractice.v1'

/** Bài thi thử đang dở (dạng giá trị như bản trước; `pausedAt` là trường mới, tùy chọn). */
export interface SavedMockRun {
  mock: CertMockView
  answers: Record<string, number[]>
  flags: string[]
  i: number
  /** Date.now() lúc bắt đầu bài thi (đã cộng thêm thời gian tạm dừng) */
  started: number
  /** Date.now() lúc "Lưu và thoát": đồng hồ dừng tới khi làm tiếp */
  pausedAt?: number
}

/** Lượt luyện đang dở: 10 câu của một mảng (hoặc trộn), đáp án đã chọn và kết quả từng câu đã kiểm tra. */
export interface SavedPracticeRun {
  /** Mã mảng hoặc 'all' (luyện ngẫu nhiên) */
  area: CertAreaId | 'all'
  questions: CertQuestionView[]
  given: Record<string, number[]>
  checked: Record<string, CertChecked & { aiAvailable: boolean }>
  i: number
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as unknown) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value))
    else localStorage.removeItem(key)
  } catch {
    // Lưu trữ lỗi: vẫn làm bài được, chỉ không khôi phục sau khi khởi động lại
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Đọc bài thi thử đang dở; giá trị hỏng thì coi như không có. */
export function loadMockRun(): SavedMockRun | null {
  const r = read(MOCK_RUN_KEY)
  if (!isObj(r) || !isObj(r.mock)) return null
  const mock = r.mock as unknown as CertMockView
  if (!mock.mockId || !Array.isArray(mock.questions) || !mock.questions.length || typeof r.started !== 'number')
    return null
  return {
    mock,
    answers: isObj(r.answers) ? (r.answers as Record<string, number[]>) : {},
    flags: Array.isArray(r.flags) ? (r.flags as string[]) : [],
    i: Math.min(Math.max(0, typeof r.i === 'number' ? r.i : 0), mock.questions.length - 1),
    started: r.started,
    ...(typeof r.pausedAt === 'number' ? { pausedAt: r.pausedAt } : {}),
  }
}

/** Lưu (hoặc xóa khi null) bài thi thử đang dở. */
export function saveMockRun(r: SavedMockRun | null) {
  write(MOCK_RUN_KEY, r)
}

/** Số giây còn lại của bài thi thử; đang tạm dừng thì tính tới lúc dừng. */
export function mockSecondsLeft(r: Pick<SavedMockRun, 'mock' | 'started' | 'pausedAt'>, now = Date.now()) {
  return Math.max(0, r.mock.minutes * 60 - Math.floor(((r.pausedAt ?? now) - r.started) / 1000))
}

/** Làm tiếp sau khi tạm dừng: dời mốc bắt đầu thêm đúng khoảng đã dừng, bỏ `pausedAt`. */
export function resumeMockRun(r: SavedMockRun, now = Date.now()): SavedMockRun {
  if (r.pausedAt === undefined) return r
  const { pausedAt, ...rest } = r
  return { ...rest, started: r.started + Math.max(0, now - pausedAt) }
}

/** Số câu thi thử đã trả lời đủ số đáp án. */
export const mockAnswered = (r: Pick<SavedMockRun, 'mock' | 'answers'>) =>
  r.mock.questions.filter((x) => (r.answers[x.id]?.length ?? 0) === x.choose).length

/** Đọc lượt luyện đang dở (của mảng `area` nếu có), bỏ lượt đã kiểm tra hết câu. */
export function loadPracticeRun(area?: CertAreaId | 'all'): SavedPracticeRun | null {
  const r = read(PRACTICE_RUN_KEY)
  if (!isObj(r) || !Array.isArray(r.questions) || !r.questions.length || typeof r.area !== 'string') return null
  const run: SavedPracticeRun = {
    area: r.area as SavedPracticeRun['area'],
    questions: r.questions as CertQuestionView[],
    given: isObj(r.given) ? (r.given as SavedPracticeRun['given']) : {},
    checked: isObj(r.checked) ? (r.checked as SavedPracticeRun['checked']) : {},
    i: Math.min(Math.max(0, typeof r.i === 'number' ? r.i : 0), r.questions.length - 1),
  }
  if (area !== undefined && run.area !== area) return null
  if (practiceDone(run)) return null
  return run
}

/** Lưu (hoặc xóa khi null) lượt luyện đang dở. */
export function savePracticeRun(r: SavedPracticeRun | null) {
  write(PRACTICE_RUN_KEY, r)
}

/** Đã kiểm tra hết câu của lượt luyện chưa. */
export const practiceDone = (r: Pick<SavedPracticeRun, 'questions' | 'checked'>) =>
  r.questions.every((q) => !!r.checked[q.id])

/** Lần thi thử ngay trước lần này (theo thời điểm nộp), nếu có. */
export function previousMock(mocks: CertMockCard[], current: Pick<CertMockResult, 'attemptId' | 'createdAt'>) {
  return mocks
    .filter((m) => m.attemptId !== current.attemptId && m.createdAt < current.createdAt)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]
}
