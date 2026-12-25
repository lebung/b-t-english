// Xếp lớp Java thích ứng: câu xếp dòng (Parsons) dựng từ lời giải mẫu, mỗi đáp án chốt nhiều khái niệm (như desktop)
import { ArrowRight, CheckCircle2, Compass } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { checkOrder } from '@modules/code/shared/check'
import { nextProbe, settle, type PlacementState } from '@modules/code/shared/track'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, ProgressBar, cx } from '../../../components/ui'
import { placementRows, placementView } from '../../../lib/course/state'
import { useApp } from '../../../store'
import { Parsons, useCourse } from './parts'

// Số câu tối đa; đồ thị thường chốt xong sớm hơn
export const MAX_QUESTIONS = 12

export default function Placement() {
  const navigate = useNavigate()
  const commit = useApp((s) => s.commit)
  const { state: course } = useCourse()
  const data = useMemo(() => placementView(), [])
  const graph = useMemo(() => ({ exercises: data.graph }), [data])
  const [started, setStarted] = useState(false)
  const [state, setState] = useState<PlacementState>({ known: [], unknown: [] })
  const [answers, setAnswers] = useState<Record<string, boolean>>({})
  const [asked, setAsked] = useState(0)
  const [last, setLast] = useState<boolean | null>(null)
  const [result, setResult] = useState<{ known: number; skipped: number } | null>(null)
  usePageTitle('Xếp lớp Java', { back: '/code/course', focus: started && !result })

  const current = useMemo(() => {
    if (asked >= MAX_QUESTIONS) return null
    const c = nextProbe(graph, state, data.probeable)
    return c ? (data.probes.find((p) => p.concept === c) ?? null) : null
  }, [data, graph, state, asked])

  const answer = (ok: boolean) => {
    if (!current) return
    setAnswers((prev) => ({ ...prev, [current.concept]: ok }))
    setState(settle(graph, state, current.concept, ok))
    setAsked((n) => n + 1)
    setLast(ok)
  }

  // Lưu kết quả: một dòng lesson_attempts module code-placement như desktop
  const finish = () => {
    const out = placementRows(state.known, course, new Date(), undefined, answers)
    commit(out.rows)
    setResult({ known: out.known.length, skipped: out.skippedExercises })
  }

  const settled = state.known.length + state.unknown.length
  const total = data.graph.reduce((n, e) => n + e.concepts.length, 0)

  if (result)
    return (
      <Card padding="lg" className="flex flex-col items-center gap-2 text-center">
        <CheckCircle2 className="size-10 text-success" />
        <div className="font-display text-subtitle font-semibold">Đã xếp lớp xong!</div>
        <p className="text-body text-muted">
          {result.skipped
            ? `Bạn đã biết ${result.known} khái niệm – ${result.skipped} bài được đánh dấu "đã biết", bạn có thể bỏ qua.`
            : 'Bạn sẽ bắt đầu từ đầu lộ trình.'}
        </p>
        <Button
          variant="primary"
          className="mt-2 w-full"
          icon={<ArrowRight className="size-4" />}
          onClick={() => navigate('/code/course', { replace: true })}
        >
          Xem bản đồ của tôi
        </Button>
      </Card>
    )

  if (!started)
    return (
      <div className="space-y-3">
        <Card className="space-y-3">
          <Compass className="size-8 text-accent" />
          <p className="text-body leading-relaxed">
            Mỗi câu là một phương thức trong khóa học với các dòng bị xáo trộn. Hãy xếp lại cho đúng – hoặc chọn "Tôi
            chưa học phần này". Không áp lực: trả lời sai chỉ có nghĩa là bạn sẽ học phần đó.
          </p>
          <p className="text-body text-muted">
            Tối đa {MAX_QUESTIONS} câu. Kết quả lưu vào tài khoản, máy tính cũng thấy.
          </p>
        </Card>
        <Button variant="primary" size="lg" className="w-full" onClick={() => setStarted(true)}>
          Bắt đầu
        </Button>
      </div>
    )

  if (!current)
    return (
      <Card className="space-y-3 text-center">
        <p>Vậy là đủ để xếp lớp.</p>
        <Button variant="primary" className="w-full" onClick={finish}>
          Xem kết quả
        </Button>
      </Card>
    )

  return (
    <div key={current.concept} className="space-y-3 pb-4">
      {/* Bài xếp lớp cho biết còn bao nhiêu câu (PLAN 5.2, d-code-15): thanh chạy theo số câu, khái niệm là dòng phụ */}
      <div className="space-y-1" data-testid="placement-progress">
        <div className="flex items-center gap-3 text-body">
          <span className="shrink-0 font-semibold tabular-nums">
            Câu {asked + 1} / tối đa {MAX_QUESTIONS}
          </span>
          <ProgressBar value={asked / MAX_QUESTIONS} className="flex-1" />
        </div>
        <div className="flex flex-wrap justify-between gap-x-3 text-caption text-muted">
          <span>
            Đã xác định {settled}/{total} khái niệm
          </span>
          {last !== null && (
            <span className={cx(last ? 'text-success' : 'text-muted')}>
              {last ? 'Câu trước: đúng' : 'Câu trước: sẽ học'}
            </span>
          )}
        </div>
      </div>
      <div className="font-display text-body-lg font-semibold">Chủ đề: {current.conceptName}</div>
      <Parsons
        signature={current.signature}
        lines={current.step.lines}
        onCheck={(given) => answer(checkOrder(current.step, given))}
        onSkip={() => answer(false)}
        skipLabel="Tôi chưa học phần này"
      />
    </div>
  )
}
