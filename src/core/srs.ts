// Lập lịch lặp lại ngắt quãng, bọc mỏng ts-fsrs
import { createEmptyCard, default_w, fsrs, generatorParameters, State, type Card, type FSRS, type Grade } from 'ts-fsrs'

export type Rating = 1 | 2 | 3 | 4
export type CardState = 'new' | 'learning' | 'review' | 'relearning'

/** Giữ nguyên kiểu thẻ lưu trong SQLite: stability = số ngày để khả năng nhớ tụt còn 90%, difficulty 1..10. */
export interface CardMemory {
  state: CardState
  stability: number
  difficulty: number
  reps: number
  lapses: number
  lastReviewAt: string | null
  dueAt: string
  scheduledDays: number
  /** Vị trí trong các bước học ngắn; 0 khi đã tốt nghiệp sang khoảng ngày. */
  learningSteps?: number
}

/** requestRetention = xác suất nhớ mong muốn; maximumInterval tính bằng ngày. */
export interface SchedulerOptions {
  requestRetention?: number
  maximumInterval?: number
  learningSteps?: `${number}m`[]
  relearningSteps?: `${number}m`[]
}

const DAY_MS = 86_400_000
const STATE_TO_LIB: Record<CardState, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
}
const STATE_FROM_LIB: Record<State, CardState> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
}

// Chuyển thẻ của app sang thẻ ts-fsrs
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function toLib(card: CardMemory): Card {
  return {
    due: new Date(card.dueAt),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduledDays,
    learning_steps: card.learningSteps ?? 0,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_TO_LIB[card.state],
    ...(card.lastReviewAt ? { last_review: new Date(card.lastReviewAt) } : {}),
  }
}

// Chuyển thẻ ts-fsrs về dạng thuần dữ liệu để lưu
function fromLib(card: Card): CardMemory {
  return {
    state: STATE_FROM_LIB[card.state],
    stability: card.stability,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    lastReviewAt: card.last_review ? card.last_review.toISOString() : null,
    dueAt: card.due.toISOString(),
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
  }
}

// Tạo thẻ mới tinh
export function newCard(now: Date): CardMemory {
  return fromLib(createEmptyCard(now))
}

// Đường cong quên FSRS-6: R = (1 + factor*t/S)^-w20, factor chọn để R(S,S) = 0.9
const DECAY = -(default_w[20] ?? 0.1542)
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1

// Xác suất nhớ sau elapsedDays ngày với độ ổn định cho trước
export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY)
}

// Bộ lập lịch FSRS, bọc ts-fsrs
export class FsrsScheduler {
  private readonly engine: FSRS

  constructor(opts: SchedulerOptions = {}) {
    // enable_fuzz tắt để khoảng ôn tất định, dễ giải thích và dễ kiểm thử
    this.engine = fsrs(
      generatorParameters({
        request_retention: clamp(opts.requestRetention ?? 0.9, 0.7, 0.99),
        maximum_interval: opts.maximumInterval ?? 36500,
        enable_fuzz: false,
        enable_short_term: true,
        learning_steps: opts.learningSteps ?? ['1m', '10m'],
        relearning_steps: opts.relearningSteps ?? ['10m'],
      }),
    )
  }

  // Giờ ôn không sớm hơn lần ôn trước: đồng hồ hệ thống lùi thì ts-fsrs từ chối khoảng âm
  private reviewTime(card: CardMemory, now: Date): Date {
    const last = card.lastReviewAt ? Date.parse(card.lastReviewAt) : Number.NaN
    if (Number.isNaN(now.getTime())) return Number.isNaN(last) ? new Date() : new Date(last)
    return !Number.isNaN(last) && now.getTime() < last ? new Date(last) : now
  }

  // Ôn thẻ với mức đánh giá, trả về thẻ mới
  review(card: CardMemory, rating: Rating, now: Date): CardMemory {
    return fromLib(this.engine.next(toLib(card), this.reviewTime(card, now), rating as Grade).card)
  }

  // Xem trước hạn ôn kế tiếp cho từng mức (hiện trên nút flashcard)
  preview(card: CardMemory, now: Date): Record<Rating, { dueAt: string; label: string }> {
    const out = {} as Record<Rating, { dueAt: string; label: string }>
    const at = this.reviewTime(card, now)
    const all = this.engine.repeat(toLib(card), at)
    for (const r of [1, 2, 3, 4] as Rating[]) {
      const due = all[r as Grade].card.due
      out[r] = { dueAt: due.toISOString(), label: formatInterval(due.getTime() - at.getTime()) }
    }
    return out
  }

  // Xác suất nhớ hiện tại, dùng hiển thị "độ bền trí nhớ"
  currentRetrievability(card: CardMemory, now: Date): number {
    if (!card.lastReviewAt || card.stability <= 0 || card.state === 'new') return 0
    const days = (now.getTime() - new Date(card.lastReviewAt).getTime()) / DAY_MS
    return retrievability(days, card.stability)
  }
}

// Định dạng khoảng thời gian ngắn gọn: 5m, 3h, 2d, 4mo, 1.2y
export function formatInterval(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${Math.max(1, min)}m`
  const hours = Math.round(min / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.round(hours / 24)
  if (days < 31) return `${days}d`
  const months = Math.round(days / 30)
  if (months < 12) return `${months}mo`
  return `${(days / 365).toFixed(1)}y`
}

// Mã khoảng ôn của formatInterval ("1m", "2h", "3d", "4mo", "1.2y") ra chữ hiển thị (PLAN 4.7):
// "1 phút", "8 ngày" / "1 min", "8 days". Mã giữ nguyên ở nguồn (test và nút ôn so mã); mã lạ trả lại như cũ.
const INTERVAL_UNIT: Record<string, { vi: string; en: [string, string] }> = {
  m: { vi: 'phút', en: ['min', 'min'] },
  h: { vi: 'giờ', en: ['hour', 'hours'] },
  d: { vi: 'ngày', en: ['day', 'days'] },
  mo: { vi: 'tháng', en: ['month', 'months'] },
  y: { vi: 'năm', en: ['year', 'years'] },
}
export function formatIntervalVi(code: string, lang: 'vi' | 'en' = 'vi'): string {
  const m = /^(\d+(?:\.\d+)?)(mo|m|h|d|y)$/.exec(code.trim())
  if (!m) return code
  const value = m[1] as string
  const unit = INTERVAL_UNIT[m[2] as string] as { vi: string; en: [string, string] }
  if (lang === 'vi') return `${value.replace('.', ',')} ${unit.vi}`
  return `${value} ${Number(value) === 1 ? unit.en[0] : unit.en[1]}`
}
