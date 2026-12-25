// Bộ khung màn làm bài trên điện thoại (PLAN UX 2.5), tách từ màn thi ISTQB để GĐ5 (OCP, IELTS) dùng lại.
// Cùng tên với bộ máy tính: ExamHeader (header tập trung + đồng hồ), QuestionNavigator (lưới câu),
// OptionList (phương án). Điện thoại không có phím tắt: useExamSwipe (vuốt ngang) thay cho useExamKeys,
// ExamBar là thanh đáy Trước · Đánh dấu · "x/y" · nút chính. Không chứa luật chấm điểm hay lưu bài.
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  CornerDownRight,
  Flag,
  Send,
  Timer,
  XCircle,
} from 'lucide-react'
import { useRef, useState, type ReactNode, type TouchEvent } from 'react'
import { FocusLayout } from '../Focus'
import { ActionBar, Button, Sheet, cx } from '../ui'

/** mm:ss (hoặc h:mm:ss) cho đồng hồ bài làm. */
export function examClock(sec: number) {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}

/**
 * Header màn làm bài: chế độ tập trung (lùi · tên bài · đồng hồ · vạch tiến độ). Đồng hồ đếm ngược
 * (countdown) đổi màu nguy hiểm khi còn dưới `warnBelow` giây; đếm xuôi khi luyện không giới hạn giờ.
 */
export function ExamHeader({
  title,
  seconds,
  countdown,
  warnBelow = 300,
  clock = examClock,
  progress,
  onExit,
  children,
}: {
  title: string
  /** Giây còn lại (countdown) hoặc giây đã làm. */
  seconds: number
  countdown: boolean
  warnBelow?: number
  clock?: (sec: number) => string
  progress: number
  onExit: () => void
  children: ReactNode
}) {
  const timer = (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-control px-2 py-1 font-mono text-body tabular-nums',
        countdown && seconds < warnBelow ? 'bg-danger/15 text-danger' : 'bg-surface-2 text-text',
      )}
      aria-label={countdown ? 'Thời gian còn lại' : 'Thời gian đã làm'}
      data-testid="exam-timer"
    >
      <Timer className="size-4" />
      {clock(seconds)}
    </span>
  )
  return (
    <FocusLayout title={title} meta={timer} progress={progress} onExit={onExit}>
      {children}
    </FocusLayout>
  )
}

/** Vuốt ngang trên vùng câu để chuyển câu (vuốt trái: câu sau). Trả về props gắn vào vùng câu. */
export function useExamSwipe(onStep: (dir: 1 | -1) => void) {
  const touch = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0]
      touch.current = t ? { x: t.clientX, y: t.clientY } : null
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = touch.current
      const t = e.changedTouches[0]
      touch.current = null
      if (!s || !t) return
      const dx = t.clientX - s.x
      if (Math.abs(dx) > 70 && Math.abs(t.clientY - s.y) < 50) onStep(dx < 0 ? 1 : -1)
    },
  }
}

/** Trạng thái một phương án sau khi chấm. */
export function optionState(it: { given: string[]; correct: string[] }, key: string) {
  const picked = it.given.includes(key)
  const right = it.correct.includes(key)
  return right && picked ? 'correct' : picked ? 'wrong' : right ? 'missed' : null
}

// Phương án câu hỏi: chạm để chọn; khi đã chấm thì tô đúng/sai
export function OptionButton({
  k,
  text,
  selected,
  multi,
  state,
  onClick,
  disabled,
  mono,
}: {
  k: string
  text: string
  selected: boolean
  multi: boolean
  /** Sau khi chấm: đúng, chọn sai, hoặc không liên quan. */
  state?: 'correct' | 'wrong' | 'missed' | null
  onClick?: () => void
  disabled?: boolean
  /** Phương án là code hay kết quả in ra (OCP): chữ đơn cách cỡ nhỏ hơn, giữ xuống dòng. */
  mono?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      data-state={state ?? undefined}
      className={cx(
        'flex w-full items-start gap-3 rounded-card border px-3 py-3 text-left text-body leading-snug transition-colors',
        state === 'correct'
          ? 'border-success/60 bg-success/10'
          : state === 'wrong'
            ? 'border-danger/60 bg-danger/10'
            : state === 'missed'
              ? 'border-success/60 border-dashed'
              : selected
                ? 'border-accent bg-accent/10'
                : 'border-line bg-surface active:bg-surface-2',
        disabled && !state && 'opacity-90',
      )}
    >
      <span
        className={cx(
          'mt-px inline-flex size-6 shrink-0 items-center justify-center border text-caption font-semibold uppercase',
          multi ? 'rounded-control' : 'rounded-full',
          selected ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong text-muted',
        )}
      >
        {k}
      </span>
      <span className={cx('min-w-0 flex-1 whitespace-pre-wrap', mono && 'break-words font-code text-body')}>
        {text}
      </span>
      {state === 'correct' && <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />}
      {state === 'wrong' && <XCircle className="mt-0.5 size-5 shrink-0 text-danger" />}
    </button>
  )
}

/** Danh sách phương án của một câu. revealed: tô đúng/sai theo correct và khóa chọn. */
export function OptionList({
  options,
  given,
  correct,
  multi,
  revealed,
  onChoose,
  mono,
}: {
  /** mono theo từng phương án (true: code hay kết quả in ra). */
  options: { key: string; text: string; mono?: boolean }[]
  given: string[]
  correct: string[]
  multi: boolean
  revealed: boolean
  onChoose: (key: string) => void
  /** Mọi phương án dùng chữ đơn cách. */
  mono?: boolean
}) {
  return (
    <div className="space-y-2">
      {options.map((o) => (
        <OptionButton
          key={o.key}
          k={o.key}
          text={o.text}
          multi={multi}
          selected={given.includes(o.key)}
          state={revealed ? optionState({ given, correct }, o.key) : null}
          disabled={revealed}
          mono={o.mono ?? mono}
          onClick={() => onChoose(o.key)}
        />
      ))}
    </div>
  )
}

/**
 * Thanh đáy màn làm bài: Trước · Đánh dấu · "x/y" (mở lưới câu) · nút chính.
 * check: chế độ xem đáp án ngay; pending = câu này chưa kiểm tra (nút chính "Kiểm tra", sang câu là "Bỏ qua"),
 * đã kiểm tra thì nút chính "Câu tiếp". Câu cuối: nút chính "Nộp bài".
 */
export function ExamBar({
  index,
  total,
  marked,
  onGo,
  onMark,
  onOpenGrid,
  onSubmit,
  check,
}: {
  index: number
  total: number
  marked: boolean
  onGo: (i: number) => void
  onMark: () => void
  onOpenGrid: () => void
  onSubmit: () => void
  check?: { pending: boolean; ready: boolean; onCheck: () => void }
}) {
  const last = index === total - 1
  const checking = !!check?.pending
  return (
    <ActionBar
      className={cx(
        'grid gap-1.5 min-[360px]:gap-2',
        checking && !last
          ? 'grid-cols-[auto_auto_auto_auto_minmax(0,1fr)]'
          : check
            ? 'grid-cols-[auto_auto_auto_minmax(0,1fr)]'
            : 'grid-cols-[auto_minmax(0,1fr)_auto_auto]',
      )}
    >
      <Button aria-label="Câu trước" className="w-11 px-0" disabled={index === 0} onClick={() => onGo(index - 1)}>
        <ChevronLeft className="size-5" />
      </Button>
      <Button
        variant={marked ? 'success' : 'ghost'}
        icon={<Flag className="size-4" />}
        onClick={onMark}
        aria-pressed={marked}
        className={cx(
          check ? 'w-11 px-0' : 'min-w-0 px-3',
          marked && '!border-warning/40 !bg-warning/15 !text-warning',
        )}
      >
        {/* Dưới 360px, ở cỡ chữ lớn (chữ bị cắt còn 'Đánh…') và khi xem đáp án ngay chỉ còn biểu tượng; chữ vẫn đọc được bằng trình đọc màn hình */}
        <span className={cx('truncate', check ? 'sr-only' : 'max-[359px]:sr-only in-data-font-large:sr-only')}>
          {marked ? 'Đã đánh dấu' : 'Đánh dấu'}
        </span>
      </Button>
      <Button
        aria-label={`Câu ${index + 1}/${total}, mở danh sách câu`}
        className="min-w-11 px-2 tabular-nums"
        onClick={onOpenGrid}
        data-testid="exam-counter"
      >
        {index + 1}/{total}
      </Button>
      {checking && !last && (
        <Button
          variant="ghost"
          className="min-w-11 px-2"
          onClick={() => onGo(index + 1)}
          aria-label="Bỏ qua"
          data-testid="exam-skip"
        >
          <span className="max-[359px]:sr-only" aria-hidden>
            Bỏ qua
          </span>
          <ChevronsRight className="size-5 min-[360px]:hidden" />
        </Button>
      )}
      {checking ? (
        <Button
          variant="primary"
          className="min-w-0 px-3"
          disabled={!check?.ready}
          onClick={check?.onCheck}
          data-testid="exam-check"
        >
          Kiểm tra
        </Button>
      ) : !last ? (
        check ? (
          <Button variant="primary" className="min-w-0 px-3" onClick={() => onGo(index + 1)} data-testid="exam-next">
            Câu tiếp
            <ChevronRight className="size-5" />
          </Button>
        ) : (
          <Button aria-label="Câu sau" variant="primary" className="w-12 px-0" onClick={() => onGo(index + 1)}>
            <ChevronRight className="size-5" />
          </Button>
        )
      ) : (
        <Button
          variant="primary"
          className="min-w-0 px-3"
          icon={<Send className="size-4" />}
          onClick={onSubmit}
          data-testid="exam-finish"
        >
          Nộp bài
        </Button>
      )}
    </ActionBar>
  )
}

/**
 * Lưới câu (Sheet mở từ "x/y"): chú thích 3 trạng thái, ô từng câu (đang xem có viền nhấn),
 * "Tới câu chưa trả lời" và nút "Nộp bài".
 */
export function QuestionNavigator({
  open,
  onClose,
  items,
  current,
  nextOpen,
  onPick,
  onSubmit,
  markable = true,
  sections,
  first = 1,
}: {
  open: boolean
  onClose: () => void
  items: { answered: boolean; marked: boolean }[]
  current: number
  /** Câu chưa trả lời kế tiếp (undefined: không còn). */
  nextOpen?: number
  onPick: (i: number) => void
  onSubmit: () => void
  /** false: bài không có đánh dấu (IELTS) – bỏ chú thích và số câu đánh dấu. */
  markable?: boolean
  /** Chia lưới theo nhóm (Part, Bài đọc): tên nhóm và chỉ số câu đầu/cuối (từ 0, gồm cả hai đầu). */
  sections?: { label: string; start: number; end: number }[]
  /** Số in trên ô câu đầu tiên (IELTS đánh số theo đề). */
  first?: number
}) {
  const answered = items.filter((x) => x.answered).length
  const marked = items.filter((x) => x.marked).length
  const cell = (x: { answered: boolean; marked: boolean }, i: number) => (
    <button
      key={i}
      onClick={() => onPick(i)}
      aria-current={i === current ? 'true' : undefined}
      className={cx(
        'relative h-11 rounded-control border text-body font-semibold',
        i === current ? 'border-accent ring-2 ring-accent/40' : 'border-line',
        x.answered ? 'bg-accent/15 text-accent' : 'bg-surface text-muted',
      )}
    >
      {i + first}
      {x.marked && <Flag className="absolute right-1 top-1 size-3 text-warning" />}
    </button>
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        markable
          ? `${answered}/${items.length} câu đã làm · ${marked} đánh dấu`
          : `${answered}/${items.length} câu đã làm`
      }
      // Nộp bài dính đáy sheet: ở 320 lưới 40–50 câu dài hơn sheet, chỉ lưới cuộn
      footer={
        <>
          {nextOpen !== undefined && nextOpen !== current && (
            <Button
              variant="ghost"
              className="w-full"
              icon={<CornerDownRight className="size-4" />}
              onClick={() => onPick(nextOpen)}
              data-testid="istqb-next-unanswered"
            >
              Tới câu chưa trả lời ({nextOpen + first})
            </Button>
          )}
          <Button variant="primary" className="w-full" icon={<Send className="size-4" />} onClick={onSubmit}>
            Nộp bài
          </Button>
        </>
      }
    >
      {/* Chú thích 3 trạng thái của ô câu (PLAN 2.5) */}
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted" data-testid="exam-grid-legend">
        <li className="inline-flex items-center gap-1.5">
          <span className="size-4 rounded-control border border-line bg-accent/15" aria-hidden />
          Đã trả lời
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="size-4 rounded-control border border-line bg-surface" aria-hidden />
          Chưa trả lời
        </li>
        {markable && (
          <li className="inline-flex items-center gap-1.5">
            <Flag className="size-4 text-warning" aria-hidden />
            Đánh dấu
          </li>
        )}
      </ul>
      {sections ? (
        <div className="space-y-3">
          {sections.map((g) => (
            <div key={g.label} role="group" aria-label={g.label}>
              <div className="mb-1.5 text-footnote font-semibold text-muted">
                {g.label} · {items.slice(g.start, g.end + 1).filter((x) => x.answered).length}/{g.end - g.start + 1}
              </div>
              {/* Nhóm 10 câu (Part IELTS): 5 cột để không lẻ nửa hàng */}
              <div className="grid grid-cols-5 gap-2">
                {items.slice(g.start, g.end + 1).map((x, k) => cell(x, g.start + k))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2">{items.map(cell)}</div>
      )}
    </Sheet>
  )
}

/** Trạng thái một câu đã nộp trên lưới xem lại. */
export type ReviewState = 'correct' | 'wrong' | 'skipped'

const REVIEW_CELL: Record<ReviewState, string> = {
  correct: 'border-success/40 bg-success/15 text-success',
  wrong: 'border-danger/50 bg-danger/15 text-danger',
  skipped: 'border-dashed border-warning/60 bg-warning/10 text-warning',
}

/**
 * Lưới nhảy câu của phần xem lại sau khi nộp (PLAN UX 2.6): ô từng câu tô theo Đúng / Sai / Bỏ trống, cờ khi
 * đánh dấu, chú thích phía trên. Chạm một ô gọi onPick(i) (trang mở câu đó và cuộn tới). Cùng tên với máy tính.
 */
export function ReviewGrid({
  items,
  onPick,
  legend = { correct: 'Đúng', wrong: 'Sai', skipped: 'Bỏ trống', marked: 'Đánh dấu' },
  label,
}: {
  items: { state: ReviewState; marked: boolean }[]
  onPick: (i: number) => void
  legend?: Record<ReviewState | 'marked', string>
  /** Tên nhóm cho trình đọc màn hình. */
  label?: string
}) {
  return (
    <div data-testid="review-grid">
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
        {(['correct', 'wrong', 'skipped'] as const).map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <span className={cx('size-4 rounded-control border', REVIEW_CELL[s])} aria-hidden />
            {legend[s]}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5">
          <Flag className="size-4 text-warning" aria-hidden />
          {legend.marked}
        </li>
      </ul>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2" role="group" aria-label={label}>
        {items.map((x, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPick(i)}
            aria-label={`Câu ${i + 1}: ${legend[x.state]}${x.marked ? `, ${legend.marked.toLowerCase()}` : ''}`}
            data-state={x.state}
            className={cx(
              'relative h-11 rounded-control border text-body font-semibold tabular-nums',
              REVIEW_CELL[x.state],
            )}
          >
            {i + 1}
            {x.marked && <Flag className="absolute right-0.5 top-0.5 size-3 text-warning" aria-hidden />}
          </button>
        ))}
      </div>
    </div>
  )
}

// Số câu dạng chip chạm được để nhảy tới câu đó (hộp Nộp bài)
function NumberChips({
  list,
  tone,
  onPick,
  first = 1,
}: {
  list: number[]
  tone: 'danger' | 'warning'
  onPick: (i: number) => void
  first?: number
}) {
  // Nhiều câu (thi thử 50 câu ở 320): hiện 12 chip đầu và một chip "+n" để mở hết, hai nút Nộp bài · Làm tiếp
  // vẫn trong tầm nhìn mà không thêm vùng cuộn hay thanh dính (duyệt GĐ5)
  const [all, setAll] = useState(false)
  const shown = all || list.length <= CHIP_LIMIT + 1 ? list : list.slice(0, CHIP_LIMIT)
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((i) => (
        <button
          key={i}
          type="button"
          onClick={() => onPick(i)}
          className={cx(
            CHIP,
            tone === 'danger'
              ? 'border-danger/40 bg-danger/10 text-danger'
              : 'border-warning/40 bg-warning/10 text-warning',
          )}
        >
          {i + first}
        </button>
      ))}
      {shown.length < list.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          aria-label={`Hiện thêm ${list.length - shown.length} câu`}
          className={cx(CHIP, 'border-line text-muted')}
        >
          +{list.length - shown.length}
        </button>
      )}
    </div>
  )
}
const CHIP_LIMIT = 12
const CHIP = 'h-11 min-w-11 rounded-control border px-2 text-body font-semibold tabular-nums'

/**
 * Hộp "Nộp bài?" (PLAN 2.5): ba ô đã trả lời / chưa trả lời / đánh dấu, chip số câu chưa trả lời và câu đánh dấu
 * (chạm để quay lại câu đó), một dòng ghi chú, "Làm tiếp" và nút chính "Nộp bài". Dùng chung cho ISTQB và OCP.
 * idPrefix giữ data-testid cũ của từng màn (istqb-submit…, code-submit…).
 */
export function SubmitSheet({
  open,
  onClose,
  total,
  unanswered,
  marked,
  onPick,
  onSubmit,
  note,
  idPrefix,
  unansweredLabel = 'Câu chưa trả lời (tính là sai) – chạm để quay lại:',
  markable = true,
  first = 1,
}: {
  open: boolean
  onClose: () => void
  total: number
  /** Chỉ số (từ 0) các câu chưa trả lời. */
  unanswered: number[]
  /** Chỉ số (từ 0) các câu đang đánh dấu. */
  marked: number[]
  onPick: (i: number) => void
  onSubmit: () => void
  note?: ReactNode
  idPrefix: string
  /** Lời trên chip câu chưa trả lời (lượt luyện: câu chưa kiểm tra không tính). */
  unansweredLabel?: string
  /** false: bài không có đánh dấu (IELTS) – chỉ hai ô đã trả lời / chưa trả lời. */
  markable?: boolean
  /** Số in trên chip của câu đầu tiên (IELTS đánh số theo đề). */
  first?: number
}) {
  const box = (n: number, label: string, tone: 'danger' | 'warning' | null) => (
    <div
      className={cx(
        'rounded-control p-2',
        n && tone === 'danger' ? 'bg-danger/10' : n && tone === 'warning' ? 'bg-warning/10' : 'bg-surface-2',
      )}
    >
      <div
        className={cx(
          'font-display text-subtitle font-semibold tabular-nums',
          n && tone === 'danger' ? 'text-danger' : n && tone === 'warning' ? 'text-warning' : 'text-text',
        )}
      >
        {n}
      </div>
      <div className="text-caption">{label}</div>
    </div>
  )
  return (
    <Sheet open={open} onClose={onClose} title="Nộp bài?">
      <div className="space-y-3 text-body text-muted">
        <div className={cx('grid gap-2 text-center', markable ? 'grid-cols-3' : 'grid-cols-2')}>
          {box(total - unanswered.length, 'đã trả lời', null)}
          {box(unanswered.length, 'chưa trả lời', 'danger')}
          {markable && box(marked.length, 'đánh dấu', 'warning')}
        </div>
        {unanswered.length > 0 ? (
          <div className="space-y-1.5" data-testid={`${idPrefix}-submit-unanswered`}>
            <p className="text-warning">{unansweredLabel}</p>
            <NumberChips list={unanswered} tone="danger" onPick={onPick} first={first} />
          </div>
        ) : (
          <p>Bạn đã trả lời hết các câu.</p>
        )}
        {marked.length > 0 && (
          <div className="space-y-1.5" data-testid={`${idPrefix}-submit-marked`}>
            <p>Câu đang đánh dấu xem lại:</p>
            <NumberChips list={marked} tone="warning" onPick={onPick} first={first} />
          </div>
        )}
        {note && <p>{note}</p>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={onClose}>Làm tiếp</Button>
        <Button variant="primary" onClick={onSubmit} data-testid={`${idPrefix}-submit`}>
          Nộp bài
        </Button>
      </div>
    </Sheet>
  )
}
