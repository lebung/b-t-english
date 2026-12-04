// Luyện câu hỏi Java theo mảng: chọn mảng và số câu, chấm ngay từng câu kèm giải thích (ghi vào tiến độ chung)
import { RotateCcw, Target, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CERT_AREAS, type CertAreaId } from '@modules/code/shared/cert'
import type { CertQuestion } from '@modules/code/shared/cert'
import { Button, Card, ProgressBar, Segmented } from '../../components/ui'
import { checkRows, pickPractice } from '../../lib/cert'
import { useApp } from '../../store'
import { CertQuestionView, toggleGiven, useCert } from './parts'

interface Round {
  qs: CertQuestion[]
  i: number
  given: number[]
  checked: boolean
  correct: number
  xp: number
}

export default function CodePractice() {
  const [params] = useSearchParams()
  const commit = useApp((s) => s.commit)
  const { state, areas } = useCert()
  const [area, setArea] = useState<CertAreaId | ''>(() => {
    const a = params.get('area')
    return CERT_AREAS.some((x) => x.id === a) ? (a as CertAreaId) : ''
  })
  const [count, setCount] = useState('10')
  const [round, setRound] = useState<Round | null>(null)

  const start = () =>
    setRound({
      qs: pickPractice(state, area || null, Number(count)),
      i: 0,
      given: [],
      checked: false,
      correct: 0,
      xp: 0,
    })

  if (!round)
    return (
      <div className="space-y-3">
        <Card>
          <h3 className="font-semibold">Chọn mảng</h3>
          <p className="mt-0.5 text-sm text-muted">
            Câu chưa làm ra trước, rồi câu sai lần trước, rồi phần còn lại. Mỗi câu chấm ngay và có giải thích.
          </p>
          <div className="mt-3 space-y-1.5">
            {[{ id: '' as const, title: 'Tất cả các mảng', answered: 0, questions: 0, accuracy: null }, ...areas].map(
              (a) => {
                const active = area === a.id
                return (
                  <button
                    key={a.id || 'all'}
                    onClick={() => setArea(a.id)}
                    className={
                      'flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm ' +
                      (active
                        ? 'border-accent bg-accent/10 font-semibold text-accent'
                        : 'border-line active:bg-surface-2')
                    }
                  >
                    <span className="min-w-0 flex-1 truncate">{a.title}</span>
                    {a.id && (
                      <span className="shrink-0 font-mono text-xs text-muted">
                        {a.answered}/{a.questions}
                        {a.accuracy !== null ? ` · ${Math.round(a.accuracy * 100)}%` : ''}
                      </span>
                    )}
                  </button>
                )
              },
            )}
          </div>
        </Card>
        <Card className="space-y-3">
          <Segmented
            value={count}
            onChange={setCount}
            options={['5', '10', '20', '30'].map((n) => ({ value: n, label: `${n} câu` }))}
          />
          <Button variant="primary" className="w-full" icon={<Target className="size-4" />} onClick={start}>
            Bắt đầu luyện
          </Button>
        </Card>
      </div>
    )

  if (round.i >= round.qs.length)
    return (
      <Card className="flex flex-col items-center gap-3 py-8 text-center">
        <Trophy className="size-10 text-accent" />
        <div className="font-display text-3xl font-semibold">
          {round.correct}/{round.qs.length}
        </div>
        <p className="text-sm text-muted">
          {round.xp > 0 ? `+${round.xp} XP lập trình. ` : ''}Kết quả đã lưu và đồng bộ với máy tính.
        </p>
        <div className="grid w-full grid-cols-2 gap-2">
          <Button onClick={() => setRound(null)}>Đổi mảng</Button>
          <Button variant="primary" icon={<RotateCcw className="size-4" />} onClick={start}>
            Lượt mới
          </Button>
        </div>
      </Card>
    )

  const q = round.qs[round.i]!
  const check = () => {
    const r = checkRows(state, q, round.given, new Date(), () => crypto.randomUUID())
    commit(r.rows)
    setRound({
      ...round,
      checked: true,
      given: r.given,
      correct: round.correct + (r.correct ? 1 : 0),
      xp: round.xp + r.xp,
    })
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <span className="font-semibold">
          {round.i + 1}/{round.qs.length}
        </span>
        <ProgressBar value={round.i / round.qs.length} className="flex-1" />
        <span className="font-mono text-muted">{round.correct} đúng</span>
      </div>
      <CertQuestionView
        q={q}
        given={round.given}
        checked={round.checked}
        onToggle={(i) => setRound({ ...round, given: toggleGiven(q, round.given, i) })}
      />
      <div className="sticky -bottom-8 -mx-4 bg-bg/95 px-4 py-2 backdrop-blur">
        {round.checked ? (
          <Button
            variant="primary"
            className="w-full"
            onClick={() => setRound({ ...round, i: round.i + 1, given: [], checked: false })}
          >
            {round.i + 1 < round.qs.length ? 'Câu tiếp' : 'Xem kết quả'}
          </Button>
        ) : (
          <Button
            variant="primary"
            className="w-full"
            disabled={round.given.length !== q.answers.length}
            onClick={check}
          >
            Kiểm tra
          </Button>
        )}
      </div>
    </div>
  )
}
