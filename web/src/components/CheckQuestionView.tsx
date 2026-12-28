// Thành phần trắc nghiệm từng câu dùng chung trên điện thoại cho Kiểm tra nhanh (/session/check) và Sửa lỗi (/progress/retry/:id).
// Quản lý tiêu điểm bàn phím và trình đọc màn hình khi trả lời xong và khi sang câu mới.
import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { CheckQuestionItem } from '@shared/masteryUi'
import { SESSION_UI_TEXT } from '@shared/sessionUi'
import { ActionBar, Button, cx, ProgressBar } from './ui'
import { useApp } from '../store'

export interface CheckQuestionViewProps {
  item: CheckQuestionItem
  index: number
  total: number
  chosen: number | undefined
  onAnswer: (choice: number) => void
  onNext: () => void
  nextLabel: string
  progressLabel: string
  extraHeader?: React.ReactNode
  /** Tiền tố data-testid: 'session-check' cho Kiểm tra nhanh, 'mastery-retry' cho Sửa lỗi. */
  testIdPrefix?: string
}

export function CheckQuestionView({
  item,
  index,
  total,
  chosen,
  onAnswer,
  onNext,
  nextLabel,
  progressLabel,
  extraHeader,
  testIdPrefix = 'session-check',
}: CheckQuestionViewProps) {
  const lang = useApp((s) => s.lang)
  const T = SESSION_UI_TEXT[lang]
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === item.answer

  const headingRef = useRef<HTMLHeadingElement>(null)
  const nextWrapRef = useRef<HTMLDivElement>(null)
  const prevItemIdRef = useRef<string>(item.id)
  const prevAnsweredRef = useRef<boolean>(answered)

  // Sang câu mới -> đưa tiêu điểm về câu hỏi để bàn phím và trình đọc màn hình đọc ngay câu mới
  useEffect(() => {
    if (prevItemIdRef.current !== item.id) {
      prevItemIdRef.current = item.id
      prevAnsweredRef.current = answered
      headingRef.current?.focus()
    }
  }, [item.id, answered])

  // Vừa trả lời -> đưa tiêu điểm sang nút Tiếp / Hoàn tất
  useEffect(() => {
    if (!prevAnsweredRef.current && answered) {
      window.setTimeout(() => {
        nextWrapRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
      }, 0)
    }
    prevAnsweredRef.current = answered
  }, [answered])

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between gap-2 text-body">
        <span className="font-semibold text-muted tabular-nums">{progressLabel}</span>
        {extraHeader}
      </div>

      <ProgressBar value={(index + (answered ? 1 : 0)) / total} />

      <section className="space-y-4">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-subtitle leading-relaxed font-semibold outline-none [overflow-wrap:anywhere]"
        >
          {item.prompt}
        </h2>

        <div className="space-y-2" role="group" aria-label={item.prompt}>
          {item.options.map((opt, i) => {
            const picked = chosen === i
            const rightOpt = i === item.answer
            return (
              <button
                key={`${item.id}-${i}`}
                type="button"
                disabled={answered}
                aria-pressed={picked}
                data-testid={`${testIdPrefix}-option-${i}`}
                data-state={answered ? (rightOpt ? 'correct' : picked ? 'wrong' : 'idle') : 'idle'}
                onClick={() => onAnswer(i)}
                className={cx(
                  'flex min-h-12 w-full flex-wrap items-center gap-2.5 rounded-card border px-3.5 py-2.5 text-left text-body-lg transition-colors focus-visible:outline-2 focus-visible:outline-text',
                  !answered && 'border-line bg-surface text-text active:bg-surface-2',
                  answered && rightOpt && 'border-success bg-success/10 font-semibold text-text',
                  answered && picked && !rightOpt && 'border-danger bg-danger/10 text-text',
                  answered && !picked && !rightOpt && 'border-line bg-surface/60 text-muted',
                )}
              >
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-caption font-semibold tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">{opt}</span>
                {answered && rightOpt && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-success">
                    <CheckCircle2 className="size-4" aria-hidden />
                    <span>{T.checkRightAnswer}</span>
                  </span>
                )}
                {answered && picked && !rightOpt && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-danger">
                    <XCircle className="size-4" aria-hidden />
                    <span>{T.checkYourChoice}</span>
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div aria-live="polite" aria-atomic="true">
          {answered && (
            <div
              data-testid={`${testIdPrefix}-explain`}
              className={cx(
                'flex gap-2.5 rounded-card border p-3.5 text-body',
                isCorrect ? 'border-success/40 bg-success/10' : 'border-danger/40 bg-danger/10',
              )}
            >
              {isCorrect ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
              ) : (
                <XCircle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="font-semibold">{isCorrect ? T.checkCorrect : T.checkWrong}</div>
                <p className="leading-relaxed text-text">{item.explain[lang]}</p>
              </div>
            </div>
          )}
        </div>
      </section>

      <ActionBar>
        <div ref={nextWrapRef} className="flex flex-1">
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            disabled={!answered}
            icon={<ArrowRight className="size-4" />}
            onClick={onNext}
            data-testid={`${testIdPrefix}-next`}
          >
            {nextLabel}
          </Button>
        </div>
      </ActionBar>
    </div>
  )
}
