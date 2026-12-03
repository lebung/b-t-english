// Thành phần xác định của báo cáo lỗ hổng và so sánh: xu hướng, thay đổi LO, kết luận, nhãn tiếng Việt
import {
  isCorrect,
  isSkipped,
  type Confidence,
  type ErrorPattern,
  type HistoryStats,
  type MasteryBand,
  type Readiness,
} from './analysis'
import type { AttemptRecord, Misconception } from './types'

// Hướng của điểm đề thi thử chuẩn (độ dốc bình phương tối thiểu, điểm phần trăm mỗi bài)
export type ScoreTrend = 'improving' | 'flat' | 'declining' | 'insufficient'
// Nhãn tiếng Việt của xu hướng điểm
export const SCORE_TREND_VI: Record<ScoreTrend, string> = {
  improving: 'Đang tăng',
  flat: 'Đi ngang',
  declining: 'Đang giảm',
  insufficient: 'Chưa đủ dữ liệu',
}
// Độ dốc dưới 2 điểm/bài là nhiễu trên đề 40 câu (một câu = 2,5 điểm)
export const TREND_SLOPE_MIN = 2

// Xu hướng điểm từ thống kê lịch sử
export function scoreTrendOf(stats: HistoryStats): ScoreTrend {
  if (stats.standardAttempts < 2 || stats.improvementPerExam === null) return 'insufficient'
  if (stats.improvementPerExam >= TREND_SLOPE_MIN) return 'improving'
  if (stats.improvementPerExam <= -TREND_SLOPE_MIN) return 'declining'
  return 'flat'
}

// Kết luận so sánh: chỉ coi là tiến bộ thật khi hai bài so sánh được và không do học thuộc
export type ComparisonVerdict = 'improved' | 'improved_unverified' | 'unchanged' | 'regressed'
// Nhãn tiếng Việt của kết luận so sánh
export const VERDICT_VI: Record<ComparisonVerdict, string> = {
  improved: 'Tiến bộ thật (so sánh được, không có dấu hiệu nhớ câu)',
  improved_unverified: 'Điểm tăng nhưng chưa kiểm chứng được',
  unchanged: 'Không tiến bộ rõ rệt',
  regressed: 'Giảm sút',
}
// Ngưỡng thay đổi điểm (điểm phần trăm) để coi hai bài là không đổi
export const VERDICT_DELTA_MIN = 5

// Kết luận so sánh hai bài dựa trên khả năng so sánh và điểm thay đổi
export function comparisonVerdict(
  deltaPct: number,
  comparable: boolean,
  possibleMemorisation: boolean,
): ComparisonVerdict {
  if (deltaPct >= VERDICT_DELTA_MIN) return comparable && !possibleMemorisation ? 'improved' : 'improved_unverified'
  if (deltaPct <= -VERDICT_DELTA_MIN) return 'regressed'
  return 'unchanged'
}

// Nhãn tiếng Việt của xu hướng LO
export const LO_TREND_VI = {
  improved: 'Tiến bộ',
  unchanged: 'Không đổi',
  regressed: 'Giảm',
}

// Tên tiếng Việt của các mẫu lỗi (thẻ hiểu lầm cộng mẫu hành vi)
export const MISCONCEPTION_VI: Record<ErrorPattern['kind'], string> = {
  definition_confusion: 'Nhầm định nghĩa',
  concept_confusion: 'Nhầm hai khái niệm gần nhau',
  wording_misread: 'Đọc sai câu chữ',
  negative_keyword_missed: 'Bỏ sót từ phủ định (NOT)',
  scenario_misread: 'Hiểu sai tình huống',
  technique_misapplied: 'Áp dụng sai kỹ thuật',
  calculation_error: 'Tính toán sai',
  logic_error: 'Suy luận sai',
  guessing: 'Đoán nhanh (trả lời sai dưới 20 giây)',
  time_management: 'Phân bổ thời gian',
}

// Cách sửa tương ứng từng mẫu lỗi (dùng cho báo cáo theo luật và gợi ý mặc định cho AI)
export const CORRECTION_VI: Record<ErrorPattern['kind'], string> = {
  definition_confusion:
    'Đối chiếu lại định nghĩa trong ISTQB Glossary và syllabus, tự diễn đạt lại bằng lời của mình, rồi luyện thuật ngữ (định nghĩa ↔ thuật ngữ).',
  concept_confusion:
    'Lập bảng so sánh hai khái niệm hay bị nhầm (mục đích, thời điểm, người thực hiện, kết quả) rồi làm câu mới buộc phải phân biệt chúng.',
  wording_misread: 'Đọc hết câu hỏi và mọi phương án trước khi chọn; gạch chân từ giới hạn như MOST, BEST, FIRST, NOT.',
  negative_keyword_missed:
    'Với câu có NOT/EXCEPT, đánh dấu từ phủ định trước khi đọc phương án và kiểm tra lại lựa chọn theo từ đó.',
  scenario_misread: 'Tóm tắt tình huống thành 1–2 câu (bối cảnh, mục tiêu, ràng buộc) trước khi xem phương án.',
  technique_misapplied:
    'Làm lại từng bước của kỹ thuật trên giấy (phân vùng, giá trị biên, bảng quyết định, chuyển trạng thái) theo ví dụ trong syllabus.',
  calculation_error:
    'Viết rõ từng bước tính (số phân vùng, số giá trị biên, độ bao phủ) và kiểm tra lại kết quả trước khi chọn.',
  logic_error: 'Loại từng phương án sai kèm lý do theo syllabus thay vì chọn theo cảm giác.',
  guessing: 'Dành đủ thời gian cho câu K2/K3; nếu chưa chắc, đánh dấu để xem lại thay vì trả lời vội.',
  time_management: 'Luyện đề chuẩn có bấm giờ, đặt mốc thời gian mỗi 10 câu và để câu K3 dài lại sau.',
}

export interface LoTally {
  answered: number
  correct: number
}

// Thay đổi LO theo câu hỏi giữa hai bài (mẫu nhỏ: một hai câu mỗi LO)
export interface LoShifts {
  repeated: { lo: string; before: LoTally; after: LoTally }[]
  newlyCorrect: { lo: string; before: LoTally; after: LoTally; validated: boolean }[]
  newlyWrong: { lo: string; before: LoTally; after: LoTally }[]
}

// Thay đổi LO theo câu giữa bài đầu và bài cuối
export function loShifts(first: AttemptRecord, last: AttemptRecord): LoShifts {
  const tally = (a: AttemptRecord, lo: string) => {
    const its = a.items.filter((i) => i.lo === lo && !isSkipped(i))
    const fresh = its.filter((i) => i.seenBefore === 0)
    return {
      answered: its.length,
      correct: its.filter(isCorrect).length,
      fresh: fresh.length,
      freshCorrect: fresh.filter(isCorrect).length,
    }
  }
  const los = [...new Set([...first.items, ...last.items].map((i) => i.lo))].sort()
  const out: LoShifts = { repeated: [], newlyCorrect: [], newlyWrong: [] }
  for (const lo of los) {
    const f = tally(first, lo)
    const l = tally(last, lo)
    if (!f.answered || !l.answered) continue
    const before = { answered: f.answered, correct: f.correct }
    const after = { answered: l.answered, correct: l.correct }
    const fWrong = f.correct < f.answered
    const lWrong = l.correct < l.answered
    if (fWrong && lWrong) out.repeated.push({ lo, before, after })
    else if (fWrong && !lWrong)
      out.newlyCorrect.push({ lo, before, after, validated: l.fresh > 0 && l.freshCorrect === l.fresh })
    else if (!fWrong && lWrong) out.newlyWrong.push({ lo, before, after })
  }
  return out
}

// Bằng chứng giao cho người viết báo cáo (AI hoặc luật) và lưu cùng mỗi báo cáo
export interface WeakLoEvidence {
  lo: string
  answered: number
  correct: number
  band: string
  recurring: boolean
  chapter: number
  section: string
  sectionTitle: string
  k: number
  mistakes: number
  misconception: Misconception | null
  misconceptionCount: number
  unseenAnswered: number
  unseenCorrect: number
}

export interface LoChangeEvidence {
  lo: string
  before: LoTally
  after: LoTally
  trend: 'improved' | 'unchanged' | 'regressed'
  validated: boolean
  wasWeak: boolean
}

export interface ComparisonAttemptEvidence {
  id: string
  mode: string
  date: string | null
  score: number
  max: number
  pct: number
  durationSec: number
  avgTimeSec: number
  avgTimeCorrectSec: number | null
  avgTimeWrongSec: number | null
  changed: number
  changedCorrectToWrong: number
  changedWrongToCorrect: number
  skipped: number
  lateAnswered: number
  lateCorrectPct: number | null
  earlyCorrectPct: number | null
  fastWrong: number
  repeated: number
  repeatPct: number | null
  newPct: number | null
  possibleMemorisation: boolean
}

export interface DeltaRow {
  key: string
  before: number | null
  after: number | null
  delta: number | null
}

export interface ComparisonEvidence {
  comparable: boolean
  verdict: ComparisonVerdict
  scoreDeltaPct: number
  attempts: ComparisonAttemptEvidence[]
  chapters: DeltaRow[]
  kLevels: DeltaRow[]
  repeated: LoShifts['repeated']
  newlyCorrect: LoShifts['newlyCorrect']
  newlyWrong: LoShifts['newlyWrong']
  unresolved: string[]
  patterns: { kind: string; before: number; after: number; status: string }[]
}

export interface AssessEvidence {
  confidence: Confidence
  validatedLos: string[]
  weakLos: WeakLoEvidence[]
  patterns: { kind: string; count: number; sessions: number; strength: string; los: string[] }[]
  limitations: string[]
  readiness: { level: Readiness; levelVi: string; confidence: string; risks: string[] } | null
  facts: string[]
  trend: {
    direction: ScoreTrend
    standardAttempts: number
    firstPct: number | null
    latestPct: number | null
    avgPct: number | null
    bestPct: number | null
    improvementPerExam: number | null
    confidence: Confidence
  }
  mastery: {
    answered: number
    correct: number
    pct: number | null
    band: MasteryBand | null
    losTested: number
    losTotal: number
  }
  loChanges: LoChangeEvidence[]
  changeBasis: string
  terminology: {
    answered: number
    correct: number
    pct: number | null
    termsPractised: number
    confidence: Confidence
    weakest: string[]
  } | null
  comparison: ComparisonEvidence | null
}
