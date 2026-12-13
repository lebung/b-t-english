// Bộ dựng màn làm bài dùng chung (PLAN 2.5): ExamHeader (đồng hồ, số câu đã trả lời), QuestionNavigator (lưới câu,
// chú thích ba trạng thái, "Tới câu chưa trả lời"), OptionList (các phương án A–E), ExamNavBar (hàng nút đáy) và
// useExamKeys (A–E hoặc 1–9 chọn, ←/→ đổi câu, F đánh dấu), ReadSizePicker (cỡ chữ đề). Đặt trong FocusLayout. ISTQB dùng ở GĐ2; OCP, IELTS ở GĐ5.
// Mã kiểm thử theo tiền tố (`testIdPrefix`), ISTQB giữ "istqb-…" như trước khi tách.
import { ArrowLeft, ArrowRight, Clock, Flag, Send } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useL } from '../../i18n'
import { READ_SIZE_LABEL, READ_SIZES, type ReadSize, useReadSize } from '../../lib/readSize'
import { Button, cx, Kbd, SegmentedControl } from '../ui'

/** Chữ dùng chung của màn làm bài. */
export const EXAM_TEXT = {
  prev: 'Câu trước',
  next: 'Câu sau',
  submit: 'Nộp bài',
  mark: 'Đánh dấu xem lại',
  marked: 'Đã đánh dấu',
  answeredOf: 'đã trả lời',
  navigator: 'Danh sách câu',
  legendDone: 'Đã trả lời',
  legendOpen: 'Chưa trả lời',
  legendMarked: 'Đánh dấu xem lại',
  nextOpen: (n: number) => `Tới câu chưa trả lời (${n})`,
  savedHint: 'Đáp án được lưu ngay khi chọn.',
} as const

/** Định dạng số giây thành m:ss. */
export const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`

// Đồng hồ thanh trên: viên thuốc chữ đơn cách; vàng khi sắp hết giờ (`warn`), đỏ khi rất gần hết (`low`)
export function ExamTimer({
  seconds,
  low,
  warn,
  label,
  testIdPrefix = 'exam',
}: {
  seconds: number
  low?: boolean
  warn?: boolean
  /** Nhãn đọc màn hình, ví dụ "Còn 42:15" */
  label: string
  testIdPrefix?: string
}) {
  return (
    <span
      className={cx(
        'flex items-center gap-1.5 rounded-full px-3 py-1 font-code text-body font-semibold tabular-nums',
        low ? 'bg-danger/15 text-danger' : warn ? 'bg-warning/15 text-warning' : 'bg-surface-3',
      )}
      data-testid={`${testIdPrefix}-timer`}
      role="timer"
      aria-label={label}
    >
      <Clock className="size-4" /> {fmtClock(seconds)}
    </span>
  )
}

// Trạng thái giữa thanh trên: đồng hồ (đỏ khi còn dưới 5 phút) và "N/40 đã trả lời"
export function ExamHeader({
  seconds,
  low,
  warn,
  label,
  answered,
  total,
  testIdPrefix = 'exam',
}: {
  /** Số giây hiện trên đồng hồ (còn lại hoặc đã làm) */
  seconds: number
  /** Đồng hồ đỏ (sắp hết giờ) */
  low?: boolean
  /** Đồng hồ vàng (còn ít thời gian, trước mức `low`) */
  warn?: boolean
  /** Nhãn đọc màn hình, ví dụ "Còn 42:15" */
  label: string
  answered: number
  total: number
  testIdPrefix?: string
}) {
  return (
    <>
      <ExamTimer seconds={seconds} low={low} warn={warn} label={label} testIdPrefix={testIdPrefix} />
      <span className="text-body text-muted tabular-nums max-[700px]:hidden" data-testid={`${testIdPrefix}-answered`}>
        <b className="text-text">{answered}</b>/{total} {EXAM_TEXT.answeredOf}
      </span>
    </>
  )
}

export interface NavigatorItem {
  done: boolean
  marked: boolean
}

// Lưới câu bên phải: ô số câu, chú thích ba trạng thái, nút tới câu chưa trả lời kế tiếp
export function QuestionNavigator({
  items,
  current,
  onGo,
  meta,
  footer,
  marks = true,
  testIdPrefix = 'exam',
}: {
  items: NavigatorItem[]
  current: number
  onGo: (index: number) => void
  /** Chữ nhỏ bên phải tiêu đề, ví dụ "đạt từ 26 câu" */
  meta?: ReactNode
  /** Phần thêm dưới cùng (cỡ chữ đề, ghi chú nguồn câu) */
  footer?: ReactNode
  /** false: bài không có đánh dấu xem lại (IELTS) nên bỏ dòng chú thích cờ */
  marks?: boolean
  testIdPrefix?: string
}) {
  const answered = items.filter((x) => x.done).length
  const open = items.map((x, j) => (x.done ? -1 : j)).filter((j) => j >= 0)
  const markedCount = items.filter((x) => x.marked).length
  const nextOpen = open.find((j) => j > current) ?? open[0]
  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="text-body font-semibold">{EXAM_TEXT.navigator}</span>
        {meta && <span className="text-caption text-muted tabular-nums">{meta}</span>}
      </div>
      <div className="grid grid-cols-5 gap-x-1.5 gap-y-1" data-testid={`${testIdPrefix}-navigator`}>
        {items.map((x, j) => (
          <button
            key={j}
            type="button"
            onClick={() => onGo(j)}
            className={cx(
              'relative h-9 rounded-control border text-caption font-semibold tabular-nums transition-colors',
              j === current ? 'border-accent ring-2 ring-accent/40' : 'border-line hover:border-line-strong',
              x.done ? 'bg-accent/15 text-accent' : 'bg-surface text-muted',
            )}
            aria-label={`Câu ${j + 1}${x.done ? ', đã trả lời' : ', chưa trả lời'}${x.marked ? ', đánh dấu xem lại' : ''}`}
            aria-current={j === current ? 'step' : undefined}
          >
            {j + 1}
            {x.marked && (
              <Flag className="absolute -top-1.5 -right-1.5 size-3.5 fill-warning text-warning" aria-hidden />
            )}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-caption text-muted">
        <div className="flex items-center gap-2">
          <span className="size-3 rounded-control border border-accent/40 bg-accent/15" /> {EXAM_TEXT.legendDone}
          <span className="ml-auto tabular-nums">{answered}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="size-3 rounded-control border border-line bg-surface" /> {EXAM_TEXT.legendOpen}
          <span className="ml-auto tabular-nums">{open.length}</span>
        </div>
        {marks && (
          <div className="flex items-center gap-2">
            <Flag className="size-3.5 fill-warning text-warning" /> {EXAM_TEXT.legendMarked}
            <span className="ml-auto tabular-nums">{markedCount}</span>
          </div>
        )}
      </div>
      {nextOpen !== undefined && nextOpen !== current && (
        <Button size="sm" variant="ghost" className="mt-3 w-full" onClick={() => onGo(nextOpen)}>
          {EXAM_TEXT.nextOpen(nextOpen + 1)}
        </Button>
      )}
      {footer}
    </div>
  )
}

export interface OptionItem {
  key: string
  text: ReactNode
  /** Mã kiểm thử riêng của phương án (mặc định `<tiền tố>-option-<key>`) */
  testId?: string
}

// Danh sách phương án: chọn một (tròn) hay nhiều (vuông); sau khi chấm tô đáp án đúng và lựa chọn sai
export function OptionList({
  options,
  select,
  selected,
  onToggle,
  correct,
  disabled,
  size = 'md',
  testIdPrefix = 'exam',
}: {
  options: OptionItem[]
  select: number
  selected: string[]
  onToggle?: (key: string) => void
  /** Có thì đang xem lại: đánh dấu đáp án đúng và lựa chọn sai */
  correct?: string[]
  disabled?: boolean
  /** lg: màn làm bài, chữ theo cỡ đề người học chọn (text-body-read) */
  size?: 'md' | 'lg'
  testIdPrefix?: string
}) {
  const lg = size === 'lg'
  // Nhãn xem lại theo ngôn ngữ giao diện (bài học tiếng Anh dùng cùng OptionList, PLAN UX 6.5)
  const L = useL()
  return (
    <div className={lg ? 'space-y-2.5' : 'space-y-2'} role={select > 1 ? 'group' : 'radiogroup'}>
      {options.map((o) => {
        const on = selected.includes(o.key)
        const isKey = correct?.includes(o.key)
        const state = correct ? (isKey ? 'key' : on ? 'wrong' : 'idle') : on ? 'on' : 'idle'
        return (
          <button
            key={o.key}
            type="button"
            disabled={disabled || !onToggle}
            onClick={() => onToggle?.(o.key)}
            aria-pressed={on}
            data-testid={o.testId ?? `${testIdPrefix}-option-${o.key}`}
            className={cx(
              'flex w-full items-start gap-3 rounded-card border text-left transition-colors',
              lg ? 'px-4 py-3 text-body-read leading-normal' : 'px-3 py-2.5 text-body',
              state === 'key'
                ? 'border-success/60 bg-success/10'
                : state === 'wrong'
                  ? 'border-danger/60 bg-danger/10'
                  : state === 'on'
                    ? 'border-accent bg-accent/10'
                    : cx('border-line', onToggle && !disabled && 'hover:border-line-strong hover:bg-surface-2'),
            )}
          >
            <span
              className={cx(
                'flex size-6 shrink-0 items-center justify-center border text-caption font-bold uppercase',
                lg && 'mt-px',
                select > 1 ? 'rounded-control' : 'rounded-full',
                state === 'key'
                  ? 'border-success bg-success text-accent-ink'
                  : state === 'wrong'
                    ? 'border-danger bg-danger text-accent-ink'
                    : on
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line-strong text-muted',
              )}
            >
              {o.key}
            </span>
            <span className="min-w-0 flex-1 pt-px">{o.text}</span>
            {state === 'key' && (
              <span className="shrink-0 text-caption font-semibold text-success">
                {on ? L('Your answer – correct', 'Bạn chọn đúng') : L('Correct answer', 'Đáp án đúng')}
              </span>
            )}
            {state === 'wrong' && (
              <span className="shrink-0 text-caption font-semibold text-danger">{L('Your answer', 'Bạn chọn')}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// Hàng nút dính đáy: Câu trước · Đánh dấu · gợi ý phím (từ 1100px) · Câu sau (câu cuối: Nộp bài, nút chính duy nhất).
// Bài luyện chấm từng câu (OCP, GĐ5): không có Đánh dấu (bỏ `onMark`), nút chính do trang đưa vào (`primary`:
// Kiểm tra / Câu sau) và gợi ý phím thêm "Enter kiểm tra" (`enterHint`).
export function ExamNavBar({
  first,
  last,
  marked = false,
  lastOptionKey = 'd',
  busy,
  onPrev,
  onNext,
  onMark,
  onSubmit,
  primary,
  enterHint,
  savedHint = EXAM_TEXT.savedHint,
  testIdPrefix = 'exam',
}: {
  first: boolean
  last: boolean
  marked?: boolean
  /** Chữ của phương án cuối trong gợi ý phím "A–D chọn" */
  lastOptionKey?: string
  busy?: boolean
  onPrev: () => void
  onNext: () => void
  /** Không có thì ẩn nút Đánh dấu và gợi ý phím F */
  onMark?: () => void
  onSubmit: () => void
  /** Thay nút chính bên phải (Câu sau / Nộp bài) bằng nút riêng của trang */
  primary?: ReactNode
  /** Việc của phím Enter trong gợi ý phím, ví dụ "kiểm tra" */
  enterHint?: string
  /** Câu cuối của gợi ý phím */
  savedHint?: string
  testIdPrefix?: string
}) {
  return (
    <>
      <Button icon={<ArrowLeft className="size-4" />} disabled={first} onClick={onPrev}>
        {EXAM_TEXT.prev}
      </Button>
      {onMark && (
        <Button
          variant="ghost"
          className={cx(marked && 'bg-warning/15 text-warning hover:bg-warning/25 hover:text-warning')}
          icon={<Flag className="size-4" />}
          onClick={onMark}
          aria-pressed={marked}
          data-testid={`${testIdPrefix}-mark`}
        >
          {marked ? EXAM_TEXT.marked : EXAM_TEXT.mark}
        </Button>
      )}
      <p className="mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-caption text-muted max-[1100px]:hidden">
        <span>
          <Kbd>A</Kbd>–<Kbd>{lastOptionKey.toUpperCase()}</Kbd> chọn
        </span>
        {enterHint && (
          <span>
            <Kbd>Enter</Kbd> {enterHint}
          </span>
        )}
        <span>
          <Kbd>←</Kbd> <Kbd>→</Kbd> đổi câu
        </span>
        {onMark && (
          <span>
            <Kbd>F</Kbd> đánh dấu
          </span>
        )}
        <span>{savedHint}</span>
      </p>
      {primary ??
        (last ? (
          <Button
            variant="primary"
            className="ml-auto"
            icon={<Send className="size-4" />}
            loading={busy}
            onClick={onSubmit}
            data-testid={`${testIdPrefix}-submit-last`}
          >
            {EXAM_TEXT.submit}
          </Button>
        ) : (
          <Button variant="primary" className="ml-auto" onClick={onNext} data-testid={`${testIdPrefix}-next`}>
            {EXAM_TEXT.next} <ArrowRight className="size-4" />
          </Button>
        ))}
    </>
  )
}

// Danh sách số câu gọn: "3, 7, 12" hoặc "3, 7, 12 … (+5)"
const numList = (xs: number[], max = 12) =>
  xs.length <= max ? xs.join(', ') : `${xs.slice(0, max).join(', ')} … (+${xs.length - max})`

// Thân hộp thoại "Nộp bài thi?": ba ô đã trả lời · chưa trả lời · đánh dấu, rồi số các câu còn trống (GĐ5, OCP;
// cùng cách trình bày với hộp thoại nộp bài của ISTQB). `unanswered`, `marked`: số thứ tự câu, đếm từ 1.
export function ExamSubmitSummary({
  answered,
  unanswered,
  marked: markedIn,
  note,
}: {
  answered: number
  unanswered: number[]
  /** Bỏ đi (bài không có đánh dấu xem lại, IELTS) thì chỉ còn hai ô */
  marked?: number[]
  /** Câu cuối, ví dụ "Còn 42:15." */
  note?: ReactNode
}) {
  const marks = markedIn !== undefined
  const marked = markedIn ?? []
  const cell = (n: number, label: string, tone?: 'danger' | 'warning') => (
    <div
      className={cx(
        'rounded-control p-2',
        tone === 'danger' ? 'bg-danger/10' : tone === 'warning' ? 'bg-warning/10' : 'bg-surface-2',
      )}
    >
      <div
        className={cx(
          'font-display text-subtitle font-semibold tabular-nums',
          tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-text',
        )}
      >
        {n}
      </div>
      <div className="text-caption">{label}</div>
    </div>
  )
  return (
    <div className="space-y-3" data-testid="exam-submit-summary">
      <div className={cx('grid gap-2 text-center', marks ? 'grid-cols-3' : 'grid-cols-2')}>
        {cell(answered, 'đã trả lời')}
        {cell(unanswered.length, 'chưa trả lời', unanswered.length ? 'danger' : undefined)}
        {marks && cell(marked.length, 'đánh dấu', marked.length ? 'warning' : undefined)}
      </div>
      {unanswered.length > 0 ? (
        <p>
          Câu chưa trả lời ({numList(unanswered)}) sẽ bị tính là sai.
          {marked.length > 0 && ` Câu đang đánh dấu: ${numList(marked)}.`}
        </p>
      ) : (
        <p>
          Bạn đã trả lời hết các câu.
          {marked.length > 0 && ` Còn ${marked.length} câu đang đánh dấu xem lại.`}
        </p>
      )}
      {note && <p>{note}</p>}
    </div>
  )
}

export interface ExamKeyHandlers {
  /** Khóa các phương án của câu đang xem, theo thứ tự hiện */
  options: string[]
  index: number
  total: number
  /** Đang có hộp thoại riêng hay đang nộp: bỏ qua phím */
  blocked?: boolean
  onOption: (key: string) => void
  onGo: (index: number) => void
  /** Không có thì phím F không làm gì (bài luyện không đánh dấu) */
  onMark?: () => void
  /** Enter (khi không đứng trên nút hay liên kết): Kiểm tra / Câu sau của bài luyện chấm từng câu */
  onEnter?: () => void
}

/**
 * Phím tắt màn làm bài: chữ phương án hoặc 1–9 chọn, ←/→ đổi câu, F đánh dấu, Enter kiểm tra (nếu trang có). Bỏ qua khi có Ctrl/Alt/Meta, giữ phím,
 * đang gõ chữ hay có hộp thoại mở (kể cả hộp thoại Thoát của FocusLayout).
 */
export function useExamKeys(h: ExamKeyHandlers) {
  const ref = useRef(h)
  useEffect(() => {
    ref.current = h
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = ref.current
      if (k.blocked || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      if (document.querySelector('[role="dialog"]')) return
      const key = e.key.toLowerCase()
      const byNum = /^[1-9]$/.test(key) ? k.options[Number(key) - 1] : undefined
      const opt = k.options.includes(key) ? key : byNum
      if (opt) {
        e.preventDefault()
        k.onOption(opt)
      } else if (e.key === 'ArrowRight' && k.index < k.total - 1) {
        e.preventDefault()
        k.onGo(k.index + 1)
      } else if (e.key === 'ArrowLeft' && k.index > 0) {
        e.preventDefault()
        k.onGo(k.index - 1)
      } else if (key === 'f' && k.onMark) {
        e.preventDefault()
        k.onMark()
      } else if (e.key === 'Enter' && k.onEnter && !t?.closest('button, a')) {
        e.preventDefault()
        k.onEnter()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

// Tên cỡ khi giao diện tiếng Anh (bản Việt ở READ_SIZES)
const READ_SIZE_EN: Record<ReadSize, string> = { md: 'Normal', lg: 'Large', xl: 'Extra large' }

// Chọn cỡ chữ đề (Vừa / Lớn / Rất lớn); cùng giá trị với Cài đặt › Giao diện, đổi là áp ngay
export function ReadSizePicker({ compact, className }: { compact?: boolean; className?: string }) {
  const [size, setSize] = useReadSize()
  const L = useL()
  return (
    <div className={cx(compact ? 'space-y-1.5' : undefined, className)}>
      {compact && <div className="text-caption font-semibold text-muted">{L('Text size', 'Cỡ chữ đề')}</div>}
      <SegmentedControl
        label={L('Exam and reading text size', READ_SIZE_LABEL)}
        value={size}
        onChange={setSize}
        items={READ_SIZES.map((s) => ({
          value: s.value,
          label: L(READ_SIZE_EN[s.value], s.label),
          testId: `read-size-${s.value}`,
        }))}
      />
    </div>
  )
}

/** Chữ dùng chung của phần xem lại sau khi nộp (PLAN 2.6). */
export const REVIEW_TEXT = {
  navigator: 'Nhảy tới câu',
  correct: 'Đúng',
  wrong: 'Sai',
  skipped: 'Bỏ trống',
  reviewWrong: (n: number) => `Xem lại ${n} câu sai`,
  reviewAll: 'Xem lại bài làm',
  expand: 'Mở câu này',
  collapse: 'Thu gọn',
  keysHint: 'J/K: câu sau/câu trước',
} as const

export type ReviewState = 'correct' | 'wrong' | 'skipped'

export interface ReviewNavItem {
  state: ReviewState
  marked?: boolean
}

const REVIEW_TONE: Record<ReviewState, string> = {
  correct: 'border-success/40 bg-success/15 text-success',
  wrong: 'border-danger/40 bg-danger/15 text-danger',
  skipped: 'border-line bg-surface-3 text-muted',
}

// Lưới nhảy câu của phần xem lại (PLAN 2.6, d-istqb-07): tô xanh/đỏ/xám theo đúng/sai/bỏ trống, cờ cho câu đã đánh
// dấu, câu đang mở có viền nhấn. Lưới tự xếp theo bề rộng (cột phải hẹp hay hàng ngang trên danh sách).
export function ReviewNavigator({
  items,
  current,
  onGo,
  title = REVIEW_TEXT.navigator,
  skippedLabel = REVIEW_TEXT.skipped,
  testIdPrefix = 'exam',
  className,
}: {
  items: ReviewNavItem[]
  current?: number | null
  onGo: (index: number) => void
  /** Tiêu đề khung, mặc định "Nhảy tới câu" */
  title?: string
  /** Tên trạng thái xám: "Bỏ trống" (đã nộp) hay "Chưa làm" (bài luyện đang làm) */
  skippedLabel?: string
  testIdPrefix?: string
  className?: string
}) {
  const count = (s: ReviewState) => items.filter((x) => x.state === s).length
  const label = (s: ReviewState) => (s === 'skipped' ? skippedLabel : REVIEW_TEXT[s])
  return (
    <nav aria-label={title} className={cx('rounded-card border border-line bg-surface p-4 shadow-card', className)}>
      <div className="mb-3 text-body font-semibold">{title}</div>
      <div
        className="grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1.5"
        data-testid={`${testIdPrefix}-review-nav`}
      >
        {items.map((x, j) => (
          <button
            key={j}
            type="button"
            onClick={() => onGo(j)}
            className={cx(
              'relative h-9 rounded-control border text-caption font-semibold tabular-nums transition-colors hover:border-line-strong',
              REVIEW_TONE[x.state],
              j === current && 'ring-2 ring-accent/60',
            )}
            aria-label={`Câu ${j + 1}, ${label(x.state).toLowerCase()}${x.marked ? ', đã đánh dấu' : ''}`}
            aria-current={j === current ? 'true' : undefined}
          >
            {j + 1}
            {x.marked && (
              <Flag className="absolute -top-1.5 -right-1.5 size-3.5 fill-warning text-warning" aria-hidden />
            )}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-caption text-muted tabular-nums">
        {(['correct', 'wrong', 'skipped'] as const).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={cx('size-3 rounded-control border', REVIEW_TONE[s])} /> {label(s)} {count(s)}
          </span>
        ))}
      </div>
    </nav>
  )
}
