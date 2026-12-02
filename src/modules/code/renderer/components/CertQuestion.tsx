// One certification question: the prompt, the program (if any) and the options (one answer: radio-like, "choose
// N": checkboxes). After checking, the right options turn green, a wrong pick turns red, and the explanation shows.
import { CheckCircle2, Circle, Square, SquareCheck, XCircle } from 'lucide-react'
import { cx } from '@/components/ui'
import { useL } from '@/i18n'
import type { CertQuestionView } from '../../shared/cert'
import { CodeBlock } from './JavaCode'
import { RichText } from './parts'

export function CertQuestionCard({
  q,
  number,
  total,
  selected,
  onSelect,
  reveal,
}: {
  q: CertQuestionView
  number?: number
  total?: number
  selected: number[]
  onSelect?: (next: number[]) => void
  /** After checking: the key, what was given and the explanation. */
  reveal?: { answers: number[]; explanation: string; correct: boolean } | null
}) {
  const L = useL()
  const multi = q.choose > 1
  const toggle = (i: number) => {
    if (!onSelect || reveal) return
    if (!multi) return onSelect([i])
    onSelect(selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i].slice(-q.choose))
  }
  return (
    <div className="space-y-4" data-testid="cert-question" data-id={q.id}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {number !== undefined && (
          <span className="rounded-full bg-surface-3 px-2 py-0.5 font-semibold text-text">
            {L('Question', 'Câu')} {number}
            {total ? `/${total}` : ''}
          </span>
        )}
        <span>{q.objective}</span>
        <span className="text-faint">{'★'.repeat(q.difficulty)}</span>
      </div>
      <div className="text-base leading-relaxed font-medium">
        <RichText text={q.question} />
      </div>
      {q.code && <CodeBlock code={q.code} />}
      {multi && (
        <p className="text-xs font-medium text-info">
          {L(`Choose ${q.choose} answers.`, `Chọn ${q.choose} đáp án đúng.`)}
        </p>
      )}
      <div className="space-y-2">
        {q.options.map((text, i) => {
          const picked = selected.includes(i)
          const right = reveal?.answers.includes(i)
          const wrong = reveal && picked && !right
          const Icon = reveal
            ? right
              ? CheckCircle2
              : wrong
                ? XCircle
                : multi
                  ? Square
                  : Circle
            : multi
              ? picked
                ? SquareCheck
                : Square
              : picked
                ? CheckCircle2
                : Circle
          return (
            <button
              key={i}
              type="button"
              onClick={() => toggle(i)}
              disabled={!onSelect || !!reveal}
              data-testid={`cert-option-${i}`}
              aria-pressed={picked}
              className={cx(
                'flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition',
                reveal
                  ? right
                    ? 'border-success/60 bg-success/10'
                    : wrong
                      ? 'border-danger/60 bg-danger/10'
                      : 'border-line opacity-70'
                  : picked
                    ? 'border-accent bg-accent/10'
                    : 'border-line hover:border-accent/60',
              )}
            >
              <span className="mt-0.5 flex shrink-0 items-center gap-1.5 font-semibold text-muted">
                <Icon
                  className={cx(
                    'size-4',
                    reveal && right ? 'text-success' : wrong ? 'text-danger' : picked ? 'text-accent' : 'text-faint',
                  )}
                />
                {String.fromCharCode(65 + i)}.
              </span>
              <span className={cx('min-w-0 flex-1 break-words', q.code && 'font-code text-[13px] whitespace-pre-wrap')}>
                {text}
              </span>
            </button>
          )
        })}
      </div>
      {reveal && (
        <div
          className={cx(
            'rounded-xl border p-3 text-sm leading-relaxed',
            reveal.correct ? 'border-success/40 bg-success/5' : 'border-warning/40 bg-warning/5',
          )}
          data-testid="cert-explanation"
        >
          <div className="mb-1 font-semibold">
            {reveal.correct ? L('Correct!', 'Chính xác!') : L('Not quite.', 'Chưa đúng.')} {L('Answer', 'Đáp án')}:{' '}
            {reveal.answers.map((i) => String.fromCharCode(65 + i)).join(', ')}
          </div>
          <RichText text={reveal.explanation} />
        </div>
      )}
    </div>
  )
}
