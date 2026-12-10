// Khối "Việc tiếp theo" (PLAN UX 2.2), chung cho máy tính và điện thoại: một câu nói việc gì, vì sao, mất bao lâu;
// một nút chính; tối đa hai gợi ý phụ dạng liên kết. Thứ tự ưu tiên: bài dở ("Làm tiếp") → việc của kế hoạch hôm nay
// → thiết lập. File này chỉ chọn việc và viết lời; ánh xạ việc sang đường dẫn làm ở tầng giao diện.
import type { Lang } from './names'

/** Một gợi ý phụ dạng liên kết; `kind` để tầng giao diện chọn đường dẫn. */
export interface NextStepLink<K extends string = string> {
  kind: K
  label: string
}

/** Việc tiếp theo đã chọn: một câu (title + detail), một nút chính, tối đa hai liên kết phụ. */
export interface NextStepPlan<K extends string = string> {
  kind: K
  /** Việc gì (chữ đậm, được xuống dòng, không cắt). */
  title: string
  /** Vì sao · mất bao lâu (một dòng phụ). */
  detail: string
  /** Nhãn nút chính. */
  action: string
  /** Tối đa hai liên kết phụ. */
  links: NextStepLink<K>[]
}

/** Giới hạn của luật: một nút chính, tối đa hai liên kết phụ. */
export const NEXT_STEP_MAX_LINKS = 2

/** Tiêu đề khối, giống nhau ở mọi chế độ. */
export const NEXT_STEP_TITLE = { vi: 'Việc tiếp theo', en: 'Next step' } as const

// ── Ngày thi và nhịp học (dòng phụ của thẻ; trước ở web/src/components/Goal.tsx)

export type PaceMode = 'istqb' | 'code'

/** Đếm ngược tới ngày thi; null là chưa đặt ngày. */
export function countdownText(days: number | null): string {
  if (days === null) return 'Chưa đặt ngày thi'
  if (days > 1) return `Còn ${days} ngày tới ngày thi`
  if (days === 1) return 'Thi ngày mai'
  if (days === 0) return 'Thi hôm nay, chúc bạn may mắn!'
  return 'Ngày thi đã qua, đặt ngày mới?'
}

/** Gợi ý nhịp học theo số ngày còn lại: càng gần ngày thi càng nên làm đề chuẩn. */
export function paceHint(days: number | null, mode: PaceMode): string | null {
  if (days === null || days < 0) return null
  if (mode === 'istqb') {
    if (days <= 3) return 'Sát ngày thi: làm 1 đề chuẩn mỗi ngày, xem lại câu sai, nghỉ ngơi đủ.'
    if (days <= 14) return 'Hai tuần cuối: xen kẽ đề chuẩn 40 câu và luyện LO yếu.'
    return 'Còn nhiều thời gian: học theo LO, luyện thích ứng mỗi ngày, mỗi tuần 1 đề chuẩn.'
  }
  if (days <= 3) return 'Sát ngày thi: làm lại câu sai và 1 bài thi thử.'
  if (days <= 14) return 'Hai tuần cuối: cứ 2–3 ngày làm một bài thi thử 50 câu.'
  return 'Còn nhiều thời gian: học hết 11 bài và luyện theo từng mảng.'
}

// ── Luật ISTQB (lấy từ luật đang chạy trên điện thoại, PLAN 2.2)

export type IstqbNextKind = 'resume' | 'first-standard' | 'weak-lo' | 'adaptive' | 'standard'

export interface IstqbNextInput {
  /** Bài đang làm dở (đã lưu trên máy), nếu có. */
  run: {
    /** Tên bài, ví dụ "Luyện thích ứng". */
    title: string
    answered: number
    total: number
    /** Số giây còn lại; null với bài luyện xem đáp án ngay (không giới hạn giờ). */
    remainingSec: number | null
  } | null
  /** Số đề chuẩn đã nộp. */
  standardAttempts: number
  /** LO yếu nhất dưới ngưỡng đạt (đã có câu trả lời), nếu có. */
  weakLo: { lo: string; title: string; correct: number; answered: number } | null
  /** Số câu và số phút của đề chuẩn. */
  exam: { questions: number; minutes: number; passPercent: number }
  /** Số câu của một bài luyện thích ứng (tùy chọn của người học). */
  practiceSize: number
  /** Số câu của bài luyện riêng một LO. */
  loSize: number
}

/** "Đã làm 4/20 · còn 52 phút" (bài dở); bài không giới hạn giờ thì bỏ phần còn lại. */
export function resumeDetail(run: NonNullable<IstqbNextInput['run']>): string {
  const parts = [`Đã làm ${run.answered}/${run.total}`]
  if (run.remainingSec !== null) parts.push(`còn ${Math.max(1, Math.ceil(run.remainingSec / 60))} phút`)
  return parts.join(' · ')
}

/** Ước lượng thời gian bài luyện: khoảng 1 phút mỗi câu (như gợi ý ở bước thiết lập). */
export const practiceMinutes = (questions: number) => `khoảng ${Math.max(1, questions)} phút`

/**
 * Việc tiếp theo của ISTQB:
 * có bài dở → "Làm tiếp"; chưa có đề chuẩn → đề chuẩn đầu tiên; có LO yếu → luyện LO yếu nhất;
 * còn lại → luyện thích ứng hôm nay.
 */
export function istqbNextStep(input: IstqbNextInput): NextStepPlan<IstqbNextKind> {
  const { run, exam } = input
  if (run)
    return {
      kind: 'resume',
      title: run.title,
      detail: resumeDetail(run),
      action: 'Làm tiếp',
      links: [],
    }
  if (input.standardAttempts === 0)
    return {
      kind: 'first-standard',
      title: 'Làm đề thi thử chuẩn đầu tiên',
      detail: `${exam.questions} câu như thi thật, để biết bạn đang ở đâu so với mức đạt ${exam.passPercent}%`,
      action: `Làm đề chuẩn (${exam.minutes} phút)`,
      links: [{ kind: 'adaptive', label: 'Luyện thích ứng trước' }],
    }
  if (input.weakLo) {
    const w = input.weakLo
    return {
      kind: 'weak-lo',
      title: `Luyện LO yếu nhất: ${w.title}`,
      detail: `${w.lo} · đang đúng ${w.correct}/${w.answered} · ${input.loSize} câu, ${practiceMinutes(input.loSize)}`,
      action: 'Luyện LO yếu nhất',
      links: [{ kind: 'adaptive', label: 'Luyện thích ứng' }],
    }
  }
  return {
    kind: 'adaptive',
    title: 'Luyện thích ứng hôm nay',
    detail: `App chọn câu theo điểm yếu và câu bạn chưa gặp · ${input.practiceSize} câu, ${practiceMinutes(input.practiceSize)}`,
    action: 'Luyện thích ứng',
    links: [{ kind: 'standard', label: `Làm đề chuẩn ${exam.questions} câu` }],
  }
}

/** Tiêu đề khối theo ngôn ngữ giao diện. */
export const nextStepTitle = (lang: Lang) => NEXT_STEP_TITLE[lang]
