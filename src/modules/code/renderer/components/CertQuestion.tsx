// Một câu hỏi chứng chỉ: đề, đoạn mã, các lựa chọn và kết quả sau khi kiểm tra.
// Phương án dùng OptionList của bộ làm bài chung (GĐ5, PLAN 5.2): ô chữ cái A–E như màn thi ISTQB, phím A–E chọn.
import { cx } from '@/components/ui'
import { OptionList } from '@/components/learning'
import { useL } from '@/i18n'
import type { CertQuestionView } from '../../shared/cert'
import { CodeBlock } from './JavaCode'
import { RichText } from './parts'
import { looksLikeCode } from '../lessonText'

/** Khóa chữ của phương án thứ i: a, b, c… (dùng cho phím tắt và ô chữ cái) */
export const certOptionKey = (i: number) => String.fromCharCode(97 + i)
/** Phương án thứ mấy ứng với khóa chữ */
export const certOptionIndex = (key: string) => key.charCodeAt(0) - 97

/** Chọn hoặc bỏ phương án i theo luật của câu (một đáp án: thay; nhiều đáp án: giữ tối đa `choose` lựa chọn mới nhất) */
export function toggleCertOption(q: Pick<CertQuestionView, 'choose'>, selected: number[], i: number): number[] {
  if (q.choose <= 1) return [i]
  return selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i].slice(-q.choose)
}

// Thẻ một câu hỏi chứng chỉ. size 'lg': màn làm bài (chế độ tập trung), đầu câu "Câu 3/50" lớn, chữ theo cỡ đề.
export function CertQuestionCard({
  q,
  number,
  total,
  selected,
  onSelect,
  reveal,
  size = 'md',
}: {
  q: CertQuestionView
  number?: number
  total?: number
  selected: number[]
  onSelect?: (next: number[]) => void
  // Sau khi kiểm tra: đáp án, lựa chọn đã chọn và giải thích
  reveal?: { answers: number[]; explanation: string; correct: boolean } | null
  size?: 'md' | 'lg'
}) {
  const L = useL()
  const lg = size === 'lg'
  const multi = q.choose > 1
  const toggle = (key: string) => {
    if (!onSelect || reveal) return
    onSelect(toggleCertOption(q, selected, certOptionIndex(key)))
  }
  const meta = (
    <>
      <span>{q.objective}</span>
      <span className="text-faint" aria-label={L(`Difficulty ${q.difficulty}/3`, `Độ khó ${q.difficulty}/3`)}>
        {'★'.repeat(q.difficulty)}
      </span>
    </>
  )
  return (
    <div className="space-y-4" data-testid="cert-question" data-id={q.id}>
      {lg ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {number !== undefined && (
            <span className="font-display text-subtitle font-semibold tabular-nums">
              {L('Question', 'Câu')} {number}
              {total ? <span className="text-body-lg font-normal text-faint">/{total}</span> : null}
            </span>
          )}
          <span className="flex flex-wrap items-center gap-2 text-caption text-muted">{meta}</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
          {number !== undefined && (
            <span className="rounded-full bg-surface-3 px-2 py-0.5 font-semibold text-text">
              {L('Question', 'Câu')} {number}
              {total ? `/${total}` : ''}
            </span>
          )}
          {meta}
        </div>
      )}
      <div className={cx('leading-relaxed font-medium', lg ? 'text-body-read' : 'text-body-lg')}>
        <RichText text={q.question} />
      </div>
      {q.code && <CodeBlock code={q.code} />}
      {multi && (
        <p className="text-caption font-medium text-info">
          {L(`Choose ${q.choose} answers.`, `Chọn ${q.choose} đáp án đúng.`)}
        </p>
      )}
      <OptionList
        options={q.options.map((text, i) => ({
          key: certOptionKey(i),
          testId: `cert-option-${i}`,
          // Chữ đơn cách chỉ cho đáp án là code/output; đáp án câu văn dùng chữ thường (d-code-09)
          text:
            q.code && looksLikeCode(text) ? (
              <span className="font-code text-body break-words whitespace-pre-wrap">{text}</span>
            ) : (
              text
            ),
        }))}
        select={q.choose}
        selected={selected.map(certOptionKey)}
        onToggle={onSelect && !reveal ? toggle : undefined}
        correct={reveal ? reveal.answers.map(certOptionKey) : undefined}
        size={size}
        testIdPrefix="cert"
      />
      {reveal && (
        <div
          className={cx(
            'rounded-card border p-3 text-body leading-relaxed',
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
