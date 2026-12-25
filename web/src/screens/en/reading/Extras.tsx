import { retelling } from '@shared/evidence'
import { evidenceRows } from '../../../lib/evidence'
// Câu hỏi đọc hiểu và kể lại bằng AI (dùng cho bài đọc và chương sách)
import { Check, MessageSquareText, X } from 'lucide-react'
import { useState } from 'react'
import type { Cefr, Question } from '@shared/content'
import { countWords } from '@core/text'
import { Button, Card, Chip, cx, Notice } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { retellAi, type RetellFeedback } from '../../../lib/en-core/ai'
import { skillProgress } from '../../../lib/en-core/common'
import { client, useApp } from '../../../store'

const TFNG: Record<string, string> = { True: 'Đúng', False: 'Sai', 'Not Given': 'Không có thông tin' }

// Danh sách câu hỏi; khi đã chấm thì tô đúng/sai và hiện giải thích
export function QuizList({
  questions,
  answers,
  setAnswer,
  checked,
}: {
  questions: Question[]
  answers: number[]
  setAnswer: (i: number, v: number) => void
  checked: boolean[] | null
}) {
  return (
    <div className="space-y-3">
      {questions.map((q, qi) => (
        <Card key={q.id}>
          <div className="mb-2 flex items-start gap-2">
            <Chip tone="accent">{qi + 1}</Chip>
            <p className="flex-1 font-medium">{q.prompt}</p>
          </div>
          <div className="space-y-2">
            {q.options.map((o, oi) => {
              const chosen = answers[qi] === oi
              const right = checked && oi === q.answerIndex
              const wrong = checked && chosen && oi !== q.answerIndex
              return (
                <button
                  key={`${o}-${oi}`}
                  type="button"
                  disabled={!!checked}
                  onClick={() => setAnswer(qi, oi)}
                  aria-pressed={chosen}
                  className={cx(
                    'flex min-h-12 w-full items-center gap-2 rounded-card border px-3 py-2 text-left text-body-lg',
                    right
                      ? 'border-success bg-success/10'
                      : wrong
                        ? 'border-danger bg-danger/10'
                        : chosen
                          ? 'border-accent bg-accent/10'
                          : 'border-line bg-surface-2',
                  )}
                >
                  <span className="flex-1">
                    {o}
                    {q.type === 'true-false-ng' && TFNG[o] && (
                      <span className="ml-1 text-caption text-faint">({TFNG[o]})</span>
                    )}
                  </span>
                  {right && <Check className="size-4 text-success" />}
                  {wrong && <X className="size-4 text-danger" />}
                </button>
              )
            })}
          </div>
          {checked && q.explanation && <p className="mt-2 text-body text-muted">{q.explanation}</p>}
        </Card>
      ))}
    </div>
  )
}

// Kể lại bài bằng lời của mình, AI chấm ý chính và sửa câu; điểm từ 6 cộng thêm kỹ năng đọc như desktop
export function RetellPanel({
  passageId,
  title,
  body,
  cefr,
}: {
  passageId: string
  title: string
  body: string
  cefr: Cefr
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fb, setFb] = useState<RetellFeedback | null>(null)
  const words = countWords(text)
  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await retellAi(client, { title, body, cefr }, text)
      setFb(res)
      const { cache, commit } = useApp.getState()
      const now = new Date()
      const rows = evidenceRows(cache, [retelling(passageId, res.score)], now)
      if (res.score >= 6) rows.push(skillProgress(cache, 'reading', 0.5, now).row)
      commit(rows)
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <div className="mb-1 flex items-center gap-2 text-body font-semibold">
        <MessageSquareText className="size-4 text-accent" /> Kể lại bằng tiếng Anh
      </div>
      <p className="text-body text-muted">
        Viết vài câu tóm tắt ý chính của bài. AI cho biết bạn nắm được ý nào, sửa câu và gợi ý bản tốt hơn.
      </p>
      <textarea
        rows={5}
        value={text}
        aria-label="Kể lại bằng tiếng Anh"
        maxLength={4000}
        onChange={(e) => setText(e.target.value)}
        placeholder="In this text, ..."
        className="mt-2 w-full rounded-control border border-line bg-surface-2 px-3 py-2 text-body-lg outline-none focus:border-accent"
        autoCapitalize="sentences"
      />
      <div className="mt-1 flex items-center justify-between text-caption text-faint">
        <span>{words} từ (nên từ 30 từ)</span>
      </div>
      <Button
        variant="primary"
        className="mt-2 w-full"
        loading={busy}
        disabled={text.trim().length < 10}
        onClick={() => void submit()}
      >
        Gửi để AI nhận xét
      </Button>
      {error && (
        <div className="mt-2">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      {fb && (
        <div className="mt-3 space-y-2 text-body">
          <div className="flex items-center gap-2">
            <span className="font-display text-title font-semibold">{fb.score}/10</span>
            <Chip>{Math.round(fb.coverage * 100)}% ý chính</Chip>
            {fb.score >= 6 && <Chip tone="success">+0,5 kỹ năng đọc</Chip>}
          </div>
          <p>{fb.encouragementVi}</p>
          <ul className="space-y-1">
            {fb.mainPoints.map((p) => (
              <li key={p.point} className="flex items-start gap-1.5">
                {p.covered ? (
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                ) : (
                  <X className="mt-0.5 size-4 shrink-0 text-danger" />
                )}
                <span>{p.point}</span>
              </li>
            ))}
          </ul>
          {fb.strengths.length > 0 && (
            <p className="text-success">
              <b>Điểm tốt:</b> {fb.strengths.join(' · ')}
            </p>
          )}
          {fb.inaccuracies.length > 0 && (
            <p className="text-danger">
              <b>Chưa đúng ý bài:</b> {fb.inaccuracies.join(' · ')}
            </p>
          )}
          {fb.languageCorrections.length > 0 && (
            <div>
              <b>Sửa câu</b>
              <ul className="mt-1 space-y-1.5">
                {fb.languageCorrections.map((c) => (
                  <li key={c.original}>
                    <span className="text-danger line-through">{c.original}</span> →{' '}
                    <span className="text-success">{c.better}</span>
                    <div className="text-caption text-muted">{c.explanationVi}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="rounded-control bg-surface-2 p-2">
            <b>Bản gợi ý:</b> {fb.improvedVersion}
          </div>
        </div>
      )}
    </Card>
  )
}
