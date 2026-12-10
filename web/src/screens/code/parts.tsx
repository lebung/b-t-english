// Phần dùng chung của các màn luyện thi Java: dữ liệu từ cache, khung câu hỏi, bài thi thử đang làm
import { CheckCircle2, XCircle } from 'lucide-react'
import { useMemo } from 'react'
import type { CertQuestion } from '@modules/code/shared/cert'
import { CodeBlock, Markdown } from '../../components/Markdown'
import { Chip, cx } from '../../components/ui'
import { certOverview, certRows, certState, letter } from '../../lib/cert'
import { kv, useApp } from '../../store'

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
        {index && <span className="text-sm font-semibold">{index}</span>}
        <Chip tone="accent">{q.objective}</Chip>
        <Chip>{DIFF_VI[q.difficulty]}</Chip>
        {multi && <Chip tone="warning">Chọn {q.answers.length}</Chip>}
      </div>
      <p className="whitespace-pre-wrap text-base leading-relaxed">{q.question}</p>
      {q.code && <CodeBlock code={q.code} />}
      <div className="space-y-2">
        {q.options.map((o, i) => {
          const picked = given.includes(i)
          const right = q.answers.includes(i)
          const state = checked ? (right && picked ? 'correct' : picked ? 'wrong' : right ? 'missed' : null) : null
          return (
            <button
              key={i}
              type="button"
              disabled={checked}
              onClick={() => onToggle?.(i)}
              aria-pressed={picked}
              className={cx(
                'flex w-full items-start gap-3 rounded-card border px-3 py-3 text-left text-[0.9375rem] leading-snug',
                state === 'correct'
                  ? 'border-success/60 bg-success/10'
                  : state === 'wrong'
                    ? 'border-danger/60 bg-danger/10'
                    : state === 'missed'
                      ? 'border-dashed border-success/60'
                      : picked
                        ? 'border-accent bg-accent/10'
                        : 'border-line bg-surface active:bg-surface-2',
              )}
            >
              <span
                className={cx(
                  'mt-px inline-flex size-6 shrink-0 items-center justify-center border text-xs font-semibold',
                  multi ? 'rounded-control' : 'rounded-full',
                  picked ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong text-muted',
                )}
              >
                {letter(i)}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words font-code text-sm">{o.text}</span>
              {state === 'correct' && <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />}
              {state === 'wrong' && <XCircle className="mt-0.5 size-5 shrink-0 text-danger" />}
            </button>
          )
        })}
      </div>
      {checked && (
        <div
          className={cx(
            'rounded-card border p-3.5 text-sm leading-relaxed',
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

// Bài thi thử đang làm (chưa nộp): chỉ lưu trên máy
export interface MockRun {
  mockId: string
  ids: string[]
  answers: Record<string, number[]>
  marked: string[]
  startedAt: string
  durationSec: number
}

const runKey = (userId: string) => `lq.cert.run.${userId}`

export function loadMock(userId: string | null): MockRun | null {
  if (!userId) return null
  try {
    const r = JSON.parse(kv.get(runKey(userId)) ?? 'null') as MockRun | null
    return r && Array.isArray(r.ids) && r.ids.length ? r : null
  } catch {
    return null
  }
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
