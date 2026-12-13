// Phần dùng chung của các màn luyện thi Java: dữ liệu từ cache, khung câu hỏi, bài thi thử đang làm
import { CheckCircle2, ChevronDown, CircleDashed, Target, XCircle } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CERT_AREAS, type CertAreaId, type CertQuestion } from '@modules/code/shared/cert'
import { RESULT_TEXT } from '@shared/istqbResult'
import { OptionList, ReviewGrid, type ReviewState } from '../../components/ExamKit'
import { CodeBlock, Inline, Markdown } from '../../components/Markdown'
import { Card, Chip, cx, Empty, Segmented } from '../../components/ui'
import {
  certOverview,
  certRows,
  certState,
  letter,
  parseMockRun,
  parsePracticeRun,
  type MockRun,
  type PracticeRun,
} from '../../lib/cert'
import { noteTrack } from '../../lib/codeTrack'
import { kv, useApp } from '../../store'

/** Ghi nhớ lộ trình đang mở (Khóa Java hay Luyện thi OCP) để trang Hôm nay ưu tiên lộ trình vừa làm (PLAN UX 5.1). */
/** Phạm vi nhớ chỗ đọc của bài OCP trong ReadingLayout (khóa lq.reading.<user>, chỉ trên máy này). */
export const CERT_READING_SCOPE = 'code-cert-lesson'

export function useNoteTrack(track: 'course' | 'cert') {
  useEffect(() => noteTrack(kv, track), [track])
}

// Tiến độ chứng chỉ (mọi máy) từ cache đồng bộ
export function useCert() {
  const cache = useApp((s) => s.cache)
  return useMemo(() => {
    const rows = certRows(cache)
    const state = certState(rows)
    return { rows, state, ...certOverview(state) }
  }, [cache])
}

const DIFF_VI = { 1: 'Dễ', 2: 'Vừa', 3: 'Khó' } as const

/** Phương án là code hay kết quả in ra (không có chữ tiếng Việt có dấu): hiện bằng chữ đơn cách. */
export const isCodeText = (t: string) => !/[À-ỹđĐ]/u.test(t)

// Đề và phương án của một câu; sau khi chấm tô đúng/sai
export function CertQuestionView({
  q,
  given,
  onToggle,
  checked,
  index,
}: {
  q: CertQuestion
  given: number[]
  onToggle?: (i: number) => void
  /** Đã chấm: hiện đáp án đúng và giải thích. */
  checked?: boolean
  index?: string
}) {
  const multi = q.answers.length > 1
  const ok = checked && given.length === q.answers.length && given.every((g) => q.answers.includes(g))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {index && <span className="text-body font-semibold">{index}</span>}
        <Chip tone="accent">{q.objective}</Chip>
        <Chip>{DIFF_VI[q.difficulty]}</Chip>
        {multi && <Chip tone="warning">Chọn {q.answers.length}</Chip>}
      </div>
      <p className="whitespace-pre-wrap break-words text-body-lg leading-relaxed [overflow-wrap:anywhere]">
        {/* Mã trong câu hỏi bằng chữ đơn cách, không lộ dấu backtick (tiêu chí GĐ5, duyệt GĐ5) */}
        <Inline text={q.question} />
      </p>
      {q.code && <CodeBlock code={q.code} />}
      <OptionList
        options={q.options.map((o, i) => ({ key: letter(i), text: o.text, mono: isCodeText(o.text) }))}
        given={given.map(letter)}
        correct={q.answers.map(letter)}
        multi={multi}
        revealed={!!checked}
        onChoose={(k) => onToggle?.(k.charCodeAt(0) - 65)}
      />
      {checked && (
        <div
          className={cx(
            'rounded-card border p-3.5 text-body leading-relaxed',
            ok ? 'border-success/40 bg-success/5' : 'border-danger/40 bg-danger/5',
          )}
        >
          <p className={cx('mb-1.5 font-semibold', ok ? 'text-success' : 'text-danger')}>
            {ok ? 'Chính xác!' : `Chưa đúng – đáp án: ${q.answers.map(letter).join(', ')}`}
          </p>
          <Markdown text={q.explanation} className="space-y-2" />
        </div>
      )}
    </div>
  )
}

// Bài thi thử đang làm (chưa nộp): chỉ lưu trên máy (khóa lq.cert.run.<user>, dạng MockRun không đổi)
export type { MockRun } from '../../lib/cert'

const runKey = (userId: string) => `lq.cert.run.${userId}`

export function loadMock(userId: string | null): MockRun | null {
  return userId ? parseMockRun(kv.get(runKey(userId))) : null
}
export const saveMock = (userId: string, r: MockRun) => kv.set(runKey(userId), JSON.stringify(r))
export const clearMock = (userId: string) => kv.remove(runKey(userId))

export const toggleGiven = (q: CertQuestion, given: number[], i: number) => {
  if (q.answers.length > 1) {
    const next = given.includes(i) ? given.filter((x) => x !== i) : [...given, i]
    return next.length > q.answers.length ? given : next.sort((a, b) => a - b)
  }
  return given[0] === i ? [] : [i]
}

// Lượt luyện theo mảng đang làm (PLAN UX 5.2): chỉ lưu trên máy (khóa lq.cert.practice.<user>) để "Làm tiếp"
// sau khi đổi tab hay đóng app. Câu đã kiểm tra đã ghi thành dòng lesson_attempts như trước.
export type { PracticeRun } from '../../lib/cert'

const practiceKey = (userId: string) => `lq.cert.practice.${userId}`

export function loadPractice(userId: string | null): PracticeRun | null {
  return userId ? parsePracticeRun(kv.get(practiceKey(userId))) : null
}
export const savePractice = (userId: string, r: PracticeRun) => kv.set(practiceKey(userId), JSON.stringify(r))
export const clearPractice = (userId: string) => kv.remove(practiceKey(userId))

/** Tên mảng để ghi trên nút và tiêu đề ('' = tất cả). */
export const areaTitle = (area: CertAreaId | '') => CERT_AREAS.find((a) => a.id === area)?.title ?? 'Tất cả các mảng'

export interface CertReviewItem {
  q: CertQuestion
  given: number[]
  state: ReviewState
  marked?: boolean
}

/**
 * Xem lại từng câu (OCP thi thử và lượt luyện; PLAN UX 5.2 theo mẫu ISTQB 2.6): lưới nhảy câu Đúng / Sai / Bỏ trống,
 * lọc Sai / Tất cả, câu gập sẵn; mở một câu thấy đáp án, giải thích và "Hỏi gia sư AI" khi sai.
 * jump: mở câu i và cuộn tới (nút "Xem lại N câu sai" hoặc lưới câu); n đổi mỗi lần bấm.
 */
export function CertReview({
  items,
  jump,
  aiHelp,
}: {
  items: CertReviewItem[]
  jump?: { i: number; n: number } | null
  aiHelp?: (it: CertReviewItem) => ReactNode
}) {
  const wrongCount = items.filter((x) => x.state !== 'correct').length
  const [filter, setFilter] = useState<'wrong' | 'all'>(wrongCount ? 'wrong' : 'all')
  const [open, setOpen] = useState<number | null>(null)
  const [scrollTo, setScrollTo] = useState<{ i: number; n: number } | null>(null)
  const openAt = (i: number, n: number) => {
    if (items[i]?.state === 'correct') setFilter('all')
    setOpen(i)
    setScrollTo({ i, n })
  }
  useEffect(() => {
    if (jump) openAt(jump.i, jump.n)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.n])
  useEffect(() => {
    if (!scrollTo) return
    document.querySelector(`[data-testid="code-review-${scrollTo.i}"]`)?.scrollIntoView({ block: 'start' })
  }, [scrollTo])
  const list = items.map((it, i) => ({ it, i })).filter(({ it }) => filter === 'all' || it.state !== 'correct')
  return (
    <div className="space-y-3" data-testid="code-review">
      <Card padding="sm">
        <ReviewGrid
          items={items.map((x) => ({ state: x.state, marked: !!x.marked }))}
          onPick={(i) => openAt(i, Date.now())}
          legend={RESULT_TEXT.legend}
          label={RESULT_TEXT.gridLabel}
        />
      </Card>
      <Segmented
        value={filter}
        onChange={setFilter}
        label={RESULT_TEXT.filterLabel}
        options={[
          { value: 'wrong', label: `${RESULT_TEXT.filters.wrong} ${wrongCount}` },
          { value: 'all', label: `${RESULT_TEXT.filters.all} ${items.length}` },
        ]}
      />
      <div className="space-y-2">
        {list.map(({ it, i }) => {
          const isOpen = open === i
          return (
            <div
              key={it.q.id}
              className="scroll-mt-3 rounded-card border border-line bg-surface shadow-card"
              data-testid={`code-review-${i}`}
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
                className="flex min-h-11 w-full items-start gap-3 p-3.5 text-left"
              >
                {it.state === 'correct' ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                ) : it.state === 'wrong' ? (
                  <XCircle className="mt-0.5 size-5 shrink-0 text-danger" />
                ) : (
                  <CircleDashed className="mt-0.5 size-5 shrink-0 text-warning" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-caption text-muted">
                    Câu {i + 1} · {it.q.objective}
                  </span>
                  {!isOpen && (
                    <span className="line-clamp-2 text-body">
                      <Inline text={it.q.question} />
                    </span>
                  )}
                </span>
                <ChevronDown className={cx('mt-0.5 size-5 shrink-0 text-muted', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <div className="space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
                  <CertQuestionView q={it.q} given={it.given} checked />
                  {it.state !== 'correct' && aiHelp?.(it)}
                </div>
              )}
            </div>
          )
        })}
        {list.length === 0 && <Empty>{RESULT_TEXT.empty.wrong}</Empty>}
      </div>
    </div>
  )
}

/**
 * Thẻ điểm OCP (thi thử và lượt luyện), cùng thứ tự với ISTQB (PLAN 2.6): "đúng/tổng" lớn + %, nhãn Đạt / Chưa đạt
 * kèm "cần x/y" (chỉ thi thử), một câu nhận xét, thanh Đúng · Sai · Bỏ trống có chú thích, rồi `children`
 * (so với lần trước, nút chính "Xem lại N câu sai").
 */
export function CertScoreCard({
  correct,
  wrong,
  skipped,
  graded,
  summary,
  chips,
  children,
}: {
  correct: number
  wrong: number
  skipped: number
  /** Thi thử: chấm Đạt / Chưa đạt theo ngưỡng; lượt luyện: giọng trung tính. */
  graded?: { passed: boolean; need: number }
  summary: string
  chips?: ReactNode
  children?: ReactNode
}) {
  const total = correct + wrong + skipped
  const pct = total ? Math.round((correct / total) * 100) : 0
  return (
    <Card tone={graded ? (graded.passed ? 'success' : 'danger') : null} data-testid="code-score-card">
      <div className="flex items-center gap-3">
        {!graded ? (
          <Target className="size-10 shrink-0 text-accent" />
        ) : graded.passed ? (
          <CheckCircle2 className="size-10 shrink-0 text-success" />
        ) : (
          <XCircle className="size-10 shrink-0 text-danger" />
        )}
        <div className="min-w-0 flex-1">
          <div className="font-display text-display font-semibold tabular-nums" data-testid="code-score">
            {correct}/{total}
            <span className="ml-2 text-body-lg text-muted">{pct}%</span>
          </div>
          {graded ? (
            <div
              className={cx('text-body font-semibold', graded.passed ? 'text-success' : 'text-danger')}
              data-testid="code-outcome"
            >
              {graded.passed ? 'Đạt' : 'Chưa đạt'} · cần {graded.need}/{total}
            </div>
          ) : (
            <div className="text-body font-semibold text-accent">Lượt luyện</div>
          )}
        </div>
      </div>
      <p className="mt-2 text-body" data-testid="code-summary">
        {summary}
      </p>
      {chips && <div className="mt-2 flex flex-wrap gap-1.5">{chips}</div>}
      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        <div className="bg-success" style={{ width: `${(correct / Math.max(1, total)) * 100}%` }} />
        <div className="bg-danger" style={{ width: `${(wrong / Math.max(1, total)) * 100}%` }} />
        <div className="bg-warning" style={{ width: `${(skipped / Math.max(1, total)) * 100}%` }} />
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption tabular-nums text-muted">
        {(
          [
            ['bg-success', RESULT_TEXT.legend.correct, correct],
            ['bg-danger', RESULT_TEXT.legend.wrong, wrong],
            ['bg-warning', RESULT_TEXT.legend.skipped, skipped],
          ] as const
        ).map(([bg, label, n]) => (
          <li key={label} className="inline-flex items-center gap-1.5">
            <span className={cx('size-2.5 rounded-full', bg)} aria-hidden />
            {label} <b className="font-semibold text-text">{n}</b>
          </li>
        ))}
      </ul>
      {children}
    </Card>
  )
}
