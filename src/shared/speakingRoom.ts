// Phòng nói (PLAN UX GĐ4 việc 4.8), chung cho máy tính và điện thoại: một câu báo lỗi micro, nhãn của nút ghi âm
// theo ba trạng thái (chờ – đang ghi – đang xử lý), và màn hoàn thành chung cho mọi dạng luyện nói (số câu, điểm,
// câu cần luyện lại, bước tiếp theo). Thuần: chỉ tính và viết lời; không đổi cách chấm hay dữ liệu phiên nói.
import type { NextStepPlan } from './nextStep'
import type { Lang } from './names'

/** Ngưỡng "đạt" của một câu (tỷ lệ từ khớp với câu mẫu); dưới ngưỡng là câu cần luyện lại. */
export const SPEAKING_PASS = 0.8

/** Một câu báo cho mỗi sự cố micro, dùng chung Phòng nói và IELTS Nói (p-en-b-18). */
export const MIC_TEXT = {
  vi: {
    denied: 'Ứng dụng chưa được phép dùng micro. Mở Cài đặt của máy → ứng dụng này → bật Micro rồi thử lại.',
    unsupported: 'Máy hoặc trình duyệt này không ghi âm được.',
  },
  en: {
    denied:
      'The app is not allowed to use the microphone. Open your device Settings → this app → turn on Microphone, then try again.',
    unsupported: 'This device or browser cannot record audio.',
  },
} as const

export type RecordPhase = 'idle' | 'recording' | 'processing'

const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Nhãn nút ghi âm: chờ ("Ghi âm" / "Ghi lại"), đang ghi ("Dừng · 0:05"), đang xử lý. */
export function recordActionLabel(
  phase: RecordPhase,
  o: { elapsedSec?: number; again?: boolean; idleLabel?: string; stopLabel?: string } = {},
  lang: Lang = 'vi',
): string {
  const en = lang === 'en'
  if (phase === 'recording') return `${o.stopLabel ?? (en ? 'Stop' : 'Dừng')} · ${clock(o.elapsedSec ?? 0)}`
  if (phase === 'processing') return en ? 'Processing…' : 'Đang xử lý…'
  return o.idleLabel ?? (o.again ? (en ? 'Record again' : 'Ghi lại') : en ? 'Record' : 'Ghi âm')
}

/** Dòng trạng thái dưới thẻ câu: hướng dẫn, đồng hồ khi đang ghi, hoặc đang xử lý. */
export function recordStatusText(
  phase: RecordPhase,
  o: { elapsedSec?: number; maxSec: number; action?: string },
  lang: Lang = 'vi',
): string {
  const en = lang === 'en'
  if (phase === 'recording')
    return en
      ? `Recording ${clock(o.elapsedSec ?? 0)} / ${clock(o.maxSec)}`
      : `Đang ghi ${clock(o.elapsedSec ?? 0)} / ${clock(o.maxSec)}`
  if (phase === 'processing') return en ? 'Measuring and transcribing…' : 'Đang đo và chuyển thành chữ…'
  const action = o.action ?? (en ? 'Record' : 'Ghi âm')
  return en ? `Tap ${action} below, up to ${clock(o.maxSec)}` : `Bấm ${action} ở dưới để nói, tối đa ${clock(o.maxSec)}`
}

/** Một câu (lượt) của buổi luyện: đã nói chưa và điểm khớp (null khi chưa chấm được, ví dụ không có chữ). */
export interface SpokenItem {
  label: string
  /** undefined = chưa nói; null = đã nói nhưng chưa có điểm; 0..1 = tỷ lệ từ khớp. */
  score?: number | null
}

export interface SpeakingSummary {
  total: number
  /** Số câu đã nói (có bản ghi hoặc câu gõ). */
  done: number
  /** Điểm trung bình 0..1 của các câu có điểm; null khi chưa câu nào có điểm. */
  avg: number | null
  /** Câu cần luyện lại (có điểm dưới ngưỡng), thấp nhất trước. */
  weak: { index: number; label: string; score: number }[]
  xp: number
}

/** Tổng kết một buổi luyện nói từ danh sách câu. */
export function speakingSummary(items: SpokenItem[], xp = 0, pass = SPEAKING_PASS): SpeakingSummary {
  const said = items.map((it, index) => ({ ...it, index })).filter((it) => it.score !== undefined)
  const scored = said.filter((it): it is typeof it & { score: number } => typeof it.score === 'number')
  return {
    total: items.length,
    done: said.length,
    avg: scored.length ? scored.reduce((s, it) => s + it.score, 0) / scored.length : null,
    weak: scored
      .filter((it) => it.score < pass)
      .sort((a, b) => a.score - b.score || a.index - b.index)
      .map(({ index, label, score }) => ({ index, label, score })),
    xp: Math.max(0, Math.round(xp)),
  }
}

export const SPEAKING_TEXT = {
  vi: {
    summaryTitle: 'Hoàn thành bài nói',
    count: (s: SpeakingSummary, unit: string) => `${s.done}/${s.total} ${unit}`,
    unitSentence: 'câu',
    unitTurn: 'lượt',
    statCount: 'Đã nói',
    statScore: 'Khớp trung bình',
    statWeak: 'Cần luyện lại',
    statXp: 'XP nhận',
    noScore: 'Chưa có điểm',
    noScoreNote: 'Chưa có chữ nhận dạng nên chưa chấm được độ khớp; số đo thời lượng và quãng nghỉ vẫn được lưu.',
    weakTitle: 'Câu cần luyện lại',
    allGood: 'Mọi câu đều khớp từ 80% trở lên.',
    retryWeak: (n: number) => `Luyện lại ${n} câu cần luyện`,
    retryWeakDetail: (label: string, pct: number) => `Bắt đầu từ câu khớp thấp nhất: “${label}” · ${pct}%`,
    retryWeakAction: 'Luyện lại câu yếu',
    next: (title: string) => title,
    nextDetail: 'Bài nói tiếp theo hợp trình độ của bạn',
    nextAction: 'Bài tiếp theo',
    retry: 'Luyện lại bài này',
    home: 'Về Phòng nói',
    homeTitle: 'Bạn đã luyện hết các bài gợi ý',
    homeDetail: 'Chọn một bài khác trong Phòng nói',
    nothing: 'Chưa nói câu nào',
    nothingDetail: 'Ghi âm ít nhất một câu để có kết quả',
    finish: 'Hoàn thành',
    metrics: 'Chi tiết số đo',
    playTake: 'Nghe bản ghi',
    playModel: 'Nghe câu mẫu',
  },
  en: {
    summaryTitle: 'Speaking practice complete',
    count: (s: SpeakingSummary, unit: string) => `${s.done}/${s.total} ${unit}`,
    unitSentence: 'sentences',
    unitTurn: 'turns',
    statCount: 'Spoken',
    statScore: 'Average match',
    statWeak: 'To practise',
    statXp: 'XP earned',
    noScore: 'No score yet',
    noScoreNote: 'No transcript, so the word match could not be scored; duration and pauses are still saved.',
    weakTitle: 'Sentences to practise again',
    allGood: 'Every sentence matched 80% or more.',
    retryWeak: (n: number) => `Practise ${n} weak ${n === 1 ? 'sentence' : 'sentences'} again`,
    retryWeakDetail: (label: string, pct: number) => `Start with the lowest match: “${label}” · ${pct}%`,
    retryWeakAction: 'Practise weak sentences',
    next: (title: string) => title,
    nextDetail: 'Next speaking task at your level',
    nextAction: 'Next task',
    retry: 'Practise this again',
    home: 'Back to Speaking',
    homeTitle: 'You have done all suggested tasks',
    homeDetail: 'Pick another task in Speaking',
    nothing: 'Nothing recorded yet',
    nothingDetail: 'Record at least one sentence to get a result',
    finish: 'Finish',
    metrics: 'Measurement details',
    playTake: 'Play my recording',
    playModel: 'Play model',
  },
} as const

export type SpeakingNextKind = 'retry-weak' | 'next-prompt' | 'retry' | 'home'

/** Bước tiếp theo sau buổi luyện: còn câu yếu → luyện lại; không thì bài tiếp theo; hết bài gợi ý → về Phòng nói. */
export function speakingNextStep(
  sum: SpeakingSummary,
  nextTitle: string | null,
  lang: Lang = 'vi',
): NextStepPlan<SpeakingNextKind> {
  const t = SPEAKING_TEXT[lang]
  if (sum.done === 0)
    return {
      kind: 'retry',
      title: t.nothing,
      detail: t.nothingDetail,
      action: t.retry,
      links: [{ kind: 'home', label: t.home }],
    }
  const weakest = sum.weak[0]
  if (weakest)
    return {
      kind: 'retry-weak',
      title: t.retryWeak(sum.weak.length),
      detail: t.retryWeakDetail(weakest.label, Math.round(weakest.score * 100)),
      action: t.retryWeakAction,
      links: [
        ...(nextTitle ? [{ kind: 'next-prompt' as const, label: t.nextAction }] : []),
        { kind: 'home', label: t.home },
      ],
    }
  if (nextTitle)
    return {
      kind: 'next-prompt',
      title: t.next(nextTitle),
      detail: t.nextDetail,
      action: t.nextAction,
      links: [
        { kind: 'retry', label: t.retry },
        { kind: 'home', label: t.home },
      ],
    }
  return {
    kind: 'home',
    title: t.homeTitle,
    detail: t.homeDetail,
    action: t.home,
    links: [{ kind: 'retry', label: t.retry }],
  }
}
