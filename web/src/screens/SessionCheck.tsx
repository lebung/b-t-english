// Màn /session/check trên điện thoại: dùng lại CheckQuestionView, đích chạm ≥ 44px,
// đúng/sai không chỉ phân biệt bằng màu (có icon + chữ + giải thích).
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionCheckStats, SESSION_UI_TEXT } from '@shared/sessionUi'
import { useDay } from '@shared/useDay'
import { CheckQuestionView } from '../components/CheckQuestionView'
import { ActionBar, Button, Empty, LoadingState } from '../components/ui'
import { sessionCheckAnswerRows, sessionCheckOf } from '../lib/en-path/session'
import { useApp } from '../store'

// Qua ngày mới thì dựng lại màn với bộ câu của hôm đó
export default function SessionCheck() {
  return <DayCheck key={useDay()} />
}

function DayCheck() {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const commit = useApp((s) => s.commit)
  const T = SESSION_UI_TEXT[lang]

  const check = useMemo(() => (cache ? sessionCheckOf(cache, new Date()) : null), [cache])
  const [index, setIndex] = useState(0)
  const [reviewingDone, setReviewingDone] = useState(false)
  const initRef = useRef(false)
  const doneHeadingRef = useRef<HTMLHeadingElement>(null)

  // Mở lại thì tự nhảy tới câu đầu chưa trả lời; đã trả lời hết thì mở danh sách xem lại
  useEffect(() => {
    if (!check || initRef.current) return
    initRef.current = true
    if (check.items.length === 0) return
    const first = check.items.findIndex((it) => !Object.prototype.hasOwnProperty.call(check.answers, it.id))
    if (first >= 0) setIndex(first)
    else setReviewingDone(true)
  }, [check])

  useEffect(() => {
    if (reviewingDone) {
      window.setTimeout(() => doneHeadingRef.current?.focus(), 0)
    }
  }, [reviewingDone])

  if (!check) return <LoadingState cards={1} />

  const items = check.items
  const stats = sessionCheckStats(check)

  if (items.length === 0) {
    return (
      <div data-testid="session-check">
        <Empty
          icon={<ClipboardCheck className="size-8" />}
          title={T.checkEmptyTitle}
          description={T.checkEmptyBody}
          primary={
            <Button variant="primary" size="lg" onClick={() => navigate('/session')}>
              {T.barBack}
            </Button>
          }
        />
      </div>
    )
  }

  if (reviewingDone) {
    return (
      <div data-testid="session-check" className="space-y-4 pb-6">
        <header className="space-y-1 border-b border-line pb-3">
          <h2 ref={doneHeadingRef} tabIndex={-1} className="font-display text-title font-semibold outline-none">
            {T.checkDoneTitle}
          </h2>
          <p className="text-body text-muted">{T.checkDoneSub(stats.correct, stats.total)}</p>
        </header>
        <ol className="divide-y divide-line border-b border-line">
          {items.map((it, i) => {
            const ans = check.answers[it.id]
            const ok = ans === it.answer
            return (
              <li key={it.id} className="space-y-1 py-3">
                <div className="flex items-start gap-2.5">
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-label={T.checkCorrect} />
                  ) : (
                    <XCircle className="mt-0.5 size-5 shrink-0 text-danger" aria-label={T.checkWrong} />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-body font-semibold">
                      {i + 1}. {it.prompt}
                    </p>
                    <p className="text-caption text-muted">
                      {ok ? T.checkCorrect : `${T.checkWrong} · ${T.checkRightAnswer}: ${it.options[it.answer] ?? ''}`}
                    </p>
                    <p className="text-body text-muted">{it.explain[lang]}</p>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
        <ActionBar>
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            onClick={() => navigate('/session')}
            data-testid="session-check-next"
          >
            {T.checkFinish}
          </Button>
        </ActionBar>
      </div>
    )
  }

  const item = items[index]
  if (!item) return null
  const chosen = Object.prototype.hasOwnProperty.call(check.answers, item.id) ? check.answers[item.id] : undefined
  const answered = chosen !== undefined
  const isLast = index >= items.length - 1

  const choose = (choice: number) => {
    if (answered) return
    const rows = sessionCheckAnswerRows(useApp.getState().cache, item.id, choice, new Date())
    if (rows.length) commit(rows)
  }

  const next = () => {
    if (isLast) {
      navigate('/session')
      return
    }
    setIndex((i) => Math.min(items.length - 1, i + 1))
  }

  return (
    <div data-testid="session-check">
      <CheckQuestionView
        item={item}
        index={index}
        total={items.length}
        chosen={chosen}
        onAnswer={choose}
        onNext={next}
        nextLabel={isLast ? T.checkFinish : T.checkNext}
        progressLabel={T.checkProgress(index + 1, items.length)}
        testIdPrefix="session-check"
        extraHeader={
          stats.complete ? (
            <Button size="sm" variant="ghost" onClick={() => setReviewingDone(true)}>
              {T.checkReviewHeading}
            </Button>
          ) : undefined
        }
      />
    </div>
  )
}
