// Thành phần trắc nghiệm từng câu dùng chung cho Kiểm tra nhanh (/session/check) và Sửa lại lỗi (/progress/retry/:id).
// Quản lý tiêu điểm bàn phím và trình đọc màn hình khi trả lời và khi sang câu mới.
import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { CheckQuestionItem } from '@shared/masteryUi'
import { SESSION_UI_TEXT } from '@shared/sessionUi'
import { Button, Callout, ErrorState, Kbd, ProgressBar, cx } from '@/components/ui'
import { useLang } from '@/lib/store'

export interface CheckQuestionViewProps {
  item: CheckQuestionItem
  index: number
  total: number
  chosen: number | undefined
  submitting?: boolean
  submitError?: string | null
  onAnswer: (choice: number) => void
  onNext: () => void
  nextLabel: string
  progressLabel: string
  extraActions?: React.ReactNode
  /** Tiền tố data-testid: 'session-check' cho Kiểm tra nhanh, 'mastery-retry' cho Sửa lỗi. */
  testIdPrefix?: string
}

export function CheckQuestionView({
  item,
  index,
  total,
  chosen,
  submitting = false,
  submitError = null,
  onAnswer,
  onNext,
  nextLabel,
  progressLabel,
  extraActions,
  testIdPrefix = 'session-check',
}: CheckQuestionViewProps) {
  const lang = useLang()
  const T = SESSION_UI_TEXT[lang]
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === item.answer

  const headingRef = useRef<HTMLHeadingElement>(null)
  const nextBtnRef = useRef<HTMLButtonElement>(null)
  const prevItemIdRef = useRef<string>(item.id)
  const prevAnsweredRef = useRef<boolean>(answered)

  // Chuyển câu mới -> đưa tiêu điểm và trình đọc màn hình về câu hỏi mới
  useEffect(() => {
    if (prevItemIdRef.current !== item.id) {
      prevItemIdRef.current = item.id
      prevAnsweredRef.current = answered
      headingRef.current?.focus()
    }
  }, [item.id, answered])

  // Vừa trả lời xong -> đưa tiêu điểm về nút Tiếp / Hoàn tất
  useEffect(() => {
    if (!prevAnsweredRef.current && answered) {
      window.setTimeout(() => nextBtnRef.current?.focus(), 0)
    }
    prevAnsweredRef.current = answered
  }, [answered])

  // Bàn phím: 1–4 chọn đáp án, Enter sang câu tiếp / hoàn tất
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (!answered && /^[1-4]$/.test(e.key)) {
        const choice = Number(e.key) - 1
        if (choice < item.options.length && !submitting) {
          e.preventDefault()
          onAnswer(choice)
        }
      } else if (answered && e.key === 'Enter') {
        if (target?.tagName === 'BUTTON') return
        e.preventDefault()
        onNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [item.options.length, answered, submitting, onAnswer, onNext])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="text-body font-semibold text-muted tabular-nums">{progressLabel}</span>
      </div>

      <ProgressBar value={index + (answered ? 1 : 0)} max={total} />

      <section className="space-y-5">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-subtitle leading-relaxed font-semibold outline-none [overflow-wrap:anywhere]"
        >
          {item.prompt}
        </h1>

        <div className="grid gap-2.5" role="group" aria-label={item.prompt}>
          {item.options.map((opt, i) => {
            const picked = chosen === i
            const rightOpt = i === item.answer
            return (
              <button
                key={`${item.id}-${i}`}
                type="button"
                disabled={answered || submitting}
                onClick={() => onAnswer(i)}
                data-testid={`${testIdPrefix}-option-${i}`}
                data-state={answered ? (rightOpt ? 'correct' : picked ? 'wrong' : 'idle') : 'idle'}
                aria-pressed={picked}
                className={cx(
                  'flex min-h-12 w-full items-center gap-3 rounded-card border px-4 py-3 text-left text-body-lg transition-colors focus-visible:outline-2 focus-visible:outline-text',
                  !answered &&
                    'border-line bg-surface text-text hover:border-line-strong hover:bg-surface-2 disabled:opacity-60',
                  answered && rightOpt && 'border-success bg-success/10 font-semibold text-text',
                  answered && picked && !rightOpt && 'border-danger bg-danger/10 text-text',
                  answered && !picked && !rightOpt && 'border-line bg-surface/60 text-muted',
                )}
              >
                <span className="shrink-0">
                  <Kbd>{i + 1}</Kbd>
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{opt}</span>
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

        {submitError && <ErrorState error={submitError} compact />}

        <div aria-live="polite" aria-atomic="true">
          {answered && (
            <div data-testid={`${testIdPrefix}-explain`}>
              <Callout
                tone={isCorrect ? 'success' : 'danger'}
                icon={isCorrect ? CheckCircle2 : XCircle}
                title={isCorrect ? T.checkCorrect : T.checkWrong}
              >
                <p className="text-body leading-relaxed text-text">{item.explain[lang]}</p>
              </Callout>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-caption text-muted">{T.checkKeyHint}</span>
          <div className="flex flex-wrap items-center gap-2">
            {extraActions}
            <Button
              ref={nextBtnRef}
              variant="primary"
              size="lg"
              disabled={!answered}
              icon={<ArrowRight className="size-4" />}
              onClick={onNext}
              data-testid={`${testIdPrefix}-next`}
            >
              {nextLabel}
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
