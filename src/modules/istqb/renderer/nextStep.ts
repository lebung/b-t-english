// Luật "Việc tiếp theo" của ISTQB (PLAN 2.2), dùng chung lời với điện thoại (web/src/screens/istqb/Home.tsx):
//   có bài dở → "Làm tiếp"; chưa có đề chuẩn nào → đề thi thử chuẩn đầu tiên; có LO yếu → luyện LO yếu nhất;
//   còn lại → luyện thích ứng hôm nay. Dòng phụ là nhịp học theo ngày thi (paceHint).
// Chỉ ánh xạ việc sang hành động ở tầng giao diện; không đổi cách chọn câu (analysis.ts giữ nguyên).
// Không phụ thuộc React để test bằng Node.
import { pickNextStep, type NextStepKind } from '@/components/learning/nextStep'
import type { ExamMode } from '../shared/types'

/** Hành động của nút chính hoặc gợi ý phụ; HomePage nối sang api/điều hướng. */
export type IstqbNextAction =
  | { type: 'resume'; attemptId: string }
  | { type: 'standard' }
  | { type: 'adaptive'; size: number; lo?: string }
  | { type: 'lesson'; lo: string }

export interface IstqbNextLink {
  label: string
  action: IstqbNextAction
}

export interface IstqbNextStep {
  kind: NextStepKind
  title: string
  why: string
  duration?: string
  actionLabel: string
  action: IstqbNextAction
  links: IstqbNextLink[]
  note: string | null
}

export interface IstqbNextInput {
  inProgress: { attemptId: string; mode: ExamMode; title: string; examLang?: string } | null
  /** Tiến độ bài dở (đọc từ istqb:exam); chưa có thì chỉ ghi tên loại bài */
  progress?: { answered: number; total: number; secondsLeft: number } | null
  standardAttempts: number
  /** Mức nắm từng LO (mọi bài đã nộp) */
  los: { lo: string; pct: number; answered: number; correct: number }[]
  /** Tên tiếng Việt của LO */
  loTitle?: (lo: string) => string | undefined
  passPct: number
  /** Số phút của đề chuẩn theo ngôn ngữ đề đang chọn */
  standardMinutes: number
  /** Số ngày tới ngày thi; null khi chưa đặt */
  daysLeft: number | null
}

/** Số câu của bài luyện LO yếu và bài luyện thích ứng hằng ngày. */
export const WEAK_LO_SIZE = 10
export const DAILY_ADAPTIVE_SIZE = 20
/** Bài luyện tính khoảng 1,5 phút một câu (60 phút cho 40 câu của đề chuẩn). */
export const practiceMinutes = (n: number) => Math.round(n * 1.5)

// Nhịp học theo số ngày còn lại tới ngày thi; cùng lời với Goal.tsx của điện thoại
export function paceHint(days: number | null): string | null {
  if (days === null || days < 0) return null
  if (days <= 3) return 'Sát ngày thi: làm 1 đề chuẩn mỗi ngày, xem lại câu sai, nghỉ ngơi đủ.'
  if (days <= 14) return 'Hai tuần cuối: xen kẽ đề chuẩn 40 câu và luyện LO yếu.'
  return 'Còn nhiều thời gian: học theo LO, luyện thích ứng mỗi ngày, mỗi tuần 1 đề chuẩn.'
}

// "Còn 12 ngày · Hai tuần cuối: …"; hôm nay là ngày thi thì "Thi hôm nay"
export function paceNote(days: number | null): string | null {
  const pace = paceHint(days)
  if (!pace || days === null) return null
  return `${days === 0 ? 'Thi hôm nay' : `Còn ${days} ngày`} · ${pace}`
}

const MODE_NAME: Record<ExamMode, string> = {
  standard: 'Đề thi thử chuẩn',
  adaptive: 'Luyện thích ứng',
  diagnostic: 'Bài chẩn đoán',
  sample: 'Đề mẫu chính thức',
}

// Tên ngắn của bài dở: tên loại bài thay cho tiêu đề dài bị cắt
export function inProgressName(p: { mode: ExamMode; examLang?: string }): string {
  return p.mode === 'standard' && p.examLang === 'vi' ? 'Đề thi thử tiếng Việt' : MODE_NAME[p.mode]
}

// LO yếu nhất: có câu trả lời, tỉ lệ đúng thấp nhất (nhiều câu hơn đứng trước khi bằng nhau), dưới ngưỡng đạt
export function weakestLo<T extends { lo: string; pct: number; answered: number }>(
  los: T[],
  passPct: number,
): T | null {
  return (
    los
      .filter((m) => m.answered > 0)
      .sort((a, b) => a.pct - b.pct || b.answered - a.answered)
      .find((m) => m.pct < passPct) ?? null
  )
}

export function istqbNextStep(i: IstqbNextInput): IstqbNextStep {
  const note = paceNote(i.daysLeft)
  const p = i.progress
  const resume: IstqbNextStep | null = i.inProgress && {
    kind: 'resume',
    title: [
      inProgressName(i.inProgress),
      ...(p ? [`đã làm ${p.answered}/${p.total}`, `còn ${Math.max(0, Math.ceil(p.secondsLeft / 60))} phút`] : []),
    ].join(' · '),
    why: 'Đáp án đã lưu, đồng hồ chạy tiếp khi bạn quay lại',
    actionLabel: 'Làm tiếp',
    action: { type: 'resume', attemptId: i.inProgress.attemptId },
    links: [],
    note,
  }
  const weak = weakestLo(i.los, i.passPct)
  const plan: IstqbNextStep =
    i.standardAttempts === 0
      ? {
          kind: 'plan',
          title: `Làm đề thi thử chuẩn đầu tiên (${i.standardMinutes} phút)`,
          why: `Để biết bạn đang ở đâu so với mức đạt ${i.passPct}%`,
          actionLabel: 'Bắt đầu đề chuẩn',
          action: { type: 'standard' },
          links: [{ label: 'Luyện thích ứng 10 câu', action: { type: 'adaptive', size: 10 } }],
          note,
        }
      : weak
        ? {
            kind: 'plan',
            // Tên tiếng Việt trước, mã LO là phụ (PLAN 2.8) – cùng cách viết với bản điện thoại (src/shared/nextStep.ts)
            title: `Luyện LO yếu nhất: ${i.loTitle?.(weak.lo) ?? weak.lo}`,
            why: `${weak.lo} · đang đúng ${weak.correct}/${weak.answered}`,
            duration: `${WEAK_LO_SIZE} câu · khoảng ${practiceMinutes(WEAK_LO_SIZE)} phút`,
            actionLabel: `Luyện ${WEAK_LO_SIZE} câu`,
            action: { type: 'adaptive', size: WEAK_LO_SIZE, lo: weak.lo },
            links: [
              { label: 'Xem bài học', action: { type: 'lesson', lo: weak.lo } },
              { label: 'Làm đề chuẩn 40 câu', action: { type: 'standard' } },
            ],
            note,
          }
        : {
            kind: 'plan',
            title: 'Luyện thích ứng hôm nay',
            why: 'App chọn câu theo điểm yếu và câu bạn chưa gặp',
            duration: `${DAILY_ADAPTIVE_SIZE} câu · khoảng ${practiceMinutes(DAILY_ADAPTIVE_SIZE)} phút`,
            actionLabel: `Luyện ${DAILY_ADAPTIVE_SIZE} câu`,
            action: { type: 'adaptive', size: DAILY_ADAPTIVE_SIZE },
            links: [{ label: 'Làm đề chuẩn 40 câu', action: { type: 'standard' } }],
            note,
          }
  return pickNextStep({ resume, plan })!.step
}
