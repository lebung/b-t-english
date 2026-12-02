// "Test out" of a course unit: one question at a time, graded by main at the end. Passing marks every lesson of the
// unit as known, so the learner does not have to study what they already master.
import { motion } from 'framer-motion'
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, ErrorState, LoadingBlock, Modal, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, type ApiError } from '@/lib/api'
import type { UnitTestResult, UnitTestView } from '../../contract'

export function UnitTestModal({
  unitId,
  onClose,
  onPassed,
}: {
  unitId: string | null
  onClose: () => void
  onPassed: () => void
}) {
  const L = useL()
  const [test, setTest] = useState<UnitTestView | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [result, setResult] = useState<UnitTestResult | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!unitId) return
    setTest(null)
    setError(null)
    setIndex(0)
    setAnswers({})
    setResult(null)
    api('journey:unitTest', { unitId })
      .then(setTest)
      .catch((e) => setError(toApiError(e)))
  }, [unitId])

  const q = test?.questions[index]
  const submit = async () => {
    if (!test) return
    setSending(true)
    try {
      const res = await api('journey:unitTestSubmit', {
        unitId: test.unitId,
        attempt: test.attempt,
        answers: Object.entries(answers).map(([id, choice]) => ({ id, choice })),
      })
      setResult(res)
      if (res.passed) onPassed()
    } catch (e) {
      setError(toApiError(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={!!unitId}
      onClose={onClose}
      title={test ? `${L('Test out', 'Kiểm tra vượt bài')}: ${test.title}` : L('Test out', 'Kiểm tra vượt bài')}
      wide
    >
      <div data-testid="unit-test">
        {error ? (
          <ErrorState error={error} compact />
        ) : !test ? (
          <LoadingBlock rows={3} />
        ) : result ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 text-center">
            {result.passed ? (
              <ShieldCheck className="mx-auto size-12 text-success" />
            ) : (
              <XCircle className="mx-auto size-12 text-warning" />
            )}
            <div className="font-display text-xl font-semibold" data-testid="unit-test-result">
              {result.passed ? L('You tested out!', 'Bạn đã vượt qua!') : L('Not yet', 'Chưa đạt')}{' '}
              <span className="tabular-nums">
                {result.correct}/{result.total}
              </span>
            </div>
            <p className="text-sm text-muted">
              {result.passed
                ? L(
                    `${result.markedLessons} lessons are marked as known – you can skip them.`,
                    `${result.markedLessons} bài đã được đánh dấu "đã vượt" – bạn có thể bỏ qua.`,
                  )
                : L(
                    `You need ${Math.round(test.passScore * 100)}%. Study the unit, then try again (new questions each time).`,
                    `Cần đạt ${Math.round(test.passScore * 100)}%. Hãy học unit này rồi thử lại (mỗi lần là bộ câu hỏi mới).`,
                  )}
            </p>
            <ul className="mx-auto max-w-md space-y-1 text-left text-sm">
              {test.questions.map((x) => {
                const r = result.results.find((y) => y.id === x.id)
                return (
                  <li key={x.id} className="flex items-start gap-2">
                    {r?.correct ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : (
                      <XCircle className="mt-0.5 size-4 shrink-0 text-warning" />
                    )}
                    <span className="min-w-0">
                      <span className="text-muted">{x.prompt.split(' / ')[0]}</span> →{' '}
                      <span className="font-medium">{x.options[r?.answer ?? 0]}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
            <Button variant="primary" onClick={onClose} data-testid="unit-test-close">
              {L('Close', 'Đóng')}
            </Button>
          </motion.div>
        ) : q ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-sm text-muted">
              <span className="tabular-nums">
                {index + 1}/{test.questions.length}
              </span>
              <ProgressBar value={index} max={test.questions.length} className="flex-1" />
            </div>
            {q.passage && <p className="rounded-xl bg-surface-2 p-3 text-sm leading-relaxed">{q.passage}</p>}
            <p className="font-medium">{q.prompt}</p>
            <div className="grid gap-2">
              {q.options.map((o, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: i }))}
                  data-testid={`unit-test-option-${i}`}
                  aria-pressed={answers[q.id] === i}
                  className={cx(
                    'rounded-xl border px-4 py-2.5 text-left text-sm transition',
                    answers[q.id] === i ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong',
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
            <div className="flex justify-between">
              <Button variant="ghost" disabled={index === 0} onClick={() => setIndex(index - 1)}>
                {L('Back', 'Quay lại')}
              </Button>
              {index < test.questions.length - 1 ? (
                <Button
                  variant="primary"
                  disabled={answers[q.id] === undefined}
                  onClick={() => setIndex(index + 1)}
                  data-testid="unit-test-next"
                >
                  {L('Next', 'Tiếp')}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  loading={sending}
                  disabled={answers[q.id] === undefined}
                  onClick={() => void submit()}
                  data-testid="unit-test-submit"
                >
                  {L('Submit', 'Nộp bài')}
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
