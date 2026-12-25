// Xếp lớp Java thích ứng: câu Parsons dựng từ lời giải mẫu, mỗi đáp án chốt nhiều khái niệm
import { NAMES } from '@shared/names'
import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Compass, HelpCircle, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { shuffled } from '@core/shuffle'
import { Button, Card, ErrorState, LoadingBlock, PageHeader, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { checkOrder } from '../../shared/check'
import { nextProbe, settle, type PlacementProbe, type PlacementResult, type PlacementState } from '../../shared/track'
import { notifyCodeProgress } from '../components/CodeLevel'
import { CodeBlock } from '../components/JavaCode'

// Số câu tối đa; đồ thị thường chốt xong sớm hơn
const MAX_QUESTIONS = 12

// Câu Parsons: sắp xếp lại các dòng mã
function Parsons({ probe, onAnswer }: { probe: PlacementProbe; onAnswer: (ok: boolean) => void }) {
  const L = useL()
  const pool0 = useMemo(() => {
    let s = shuffled(probe.step.lines.map((l, i) => ({ l, i })))
    for (let n = 0; n < 5 && s.every((x, k) => x.i === k); n++) s = shuffled(s)
    return s
  }, [probe])
  const [placed, setPlaced] = useState<{ l: string; i: number }[]>([])
  const pool = pool0.filter((p) => !placed.some((x) => x.i === p.i))
  return (
    <div className="space-y-4">
      <CodeBlock code={`${probe.signature} {\n    …\n}`} />
      <div className="text-body text-muted">
        {L(
          'Tap the lines in the order that makes the method body. Tap a placed line to take it back.',
          'Bấm các dòng theo đúng thứ tự để tạo thành thân phương thức. Bấm dòng đã xếp để trả lại.',
        )}
      </div>
      <div
        className="min-h-24 space-y-1 rounded-card border border-dashed border-line p-2"
        data-testid="placement-answer"
      >
        {placed.map((p) => (
          <button
            key={p.i}
            type="button"
            onClick={() => setPlaced((x) => x.filter((y) => y.i !== p.i))}
            className="block w-full rounded-control border border-line bg-surface-2 px-3 py-1.5 text-left font-code text-body [overflow-wrap:anywhere] whitespace-pre-wrap"
          >
            {p.l}
          </button>
        ))}
        {!placed.length && (
          <div className="p-3 text-center text-body text-faint">{L('Your answer', 'Câu trả lời của bạn')}</div>
        )}
      </div>
      <div className="space-y-1">
        {pool.map((p) => (
          <button
            key={p.i}
            type="button"
            data-testid="placement-line"
            onClick={() => setPlaced((x) => [...x, p])}
            className="block w-full rounded-control border border-line bg-surface px-3 py-1.5 text-left font-code text-body [overflow-wrap:anywhere] whitespace-pre-wrap hover:border-accent"
          >
            {p.l.trim()}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={pool.length > 0}
          onClick={() =>
            onAnswer(
              checkOrder(
                probe.step,
                placed.map((p) => p.l),
              ),
            )
          }
          data-testid="placement-check"
        >
          {L('Check', 'Kiểm tra')}
        </Button>
        <Button
          variant="ghost"
          icon={<Undo2 className="size-4" />}
          disabled={!placed.length}
          onClick={() => setPlaced([])}
        >
          {L('Start over', 'Xếp lại')}
        </Button>
        <Button
          variant="ghost"
          icon={<HelpCircle className="size-4" />}
          onClick={() => onAnswer(false)}
          data-testid="placement-dont-know"
        >
          {L("I haven't learned this", 'Tôi chưa học phần này')}
        </Button>
      </div>
    </div>
  )
}

// Trang xếp lớp Java thích ứng
export default function PlacementPage() {
  const L = useL()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('code:placement', undefined, [])
  const [started, setStarted] = useState(false)
  const [state, setState] = useState<PlacementState>({ known: [], unknown: [] })
  const [answers, setAnswers] = useState<Record<string, boolean>>({})
  const [asked, setAsked] = useState(0)
  const [last, setLast] = useState<boolean | null>(null)
  const [result, setResult] = useState<PlacementResult | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const graph = useMemo(() => ({ exercises: data?.graph ?? [] }), [data])
  const current = useMemo(() => {
    if (!data || asked >= MAX_QUESTIONS) return null
    const c = nextProbe(graph, state, data.probeable)
    return c ? (data.probes.find((p) => p.concept === c) ?? null) : null
  }, [data, graph, state, asked])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={4} />

  // Kết thúc xếp lớp và lưu kết quả
  const finish = async (s: PlacementState) => {
    setSaving(true)
    setSaveError(null)
    try {
      setResult(await api('code:finishPlacement', { known: s.known, answers }))
      notifyCodeProgress()
    } catch (e) {
      setSaveError(toApiError(e).message)
    } finally {
      setSaving(false)
    }
  }

  const answer = (ok: boolean) => {
    if (!current) return
    setAnswers((prev) => ({ ...prev, [current.concept]: ok }))
    const next = settle(graph, state, current.concept, ok)
    setState(next)
    setAsked((n) => n + 1)
    setLast(ok)
  }

  const settled = state.known.length + state.unknown.length
  const total = data.graph.reduce((n, e) => n + e.concepts.length, 0)

  return (
    <div className="max-w-page-reading" data-testid="page-code">
      <PageHeader
        back={{ to: '/code', label: L(NAMES.common.today.en, NAMES.common.today.vi) }}
        icon={<Compass />}
        title={L('Java placement', 'Xếp lớp Java')}
        subtitle={L(
          'A few questions so you skip what you already know.',
          'Vài câu hỏi để bạn bỏ qua những gì đã biết.',
        )}
      />
      {result ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="text-center" data-testid="placement-result">
            <CheckCircle2 className="mx-auto size-10 text-success" />
            <div className="mt-2 font-display text-subtitle font-semibold">
              {L('You are placed!', 'Đã xếp lớp xong!')}
            </div>
            <p className="mt-1 text-muted">
              {result.skippedExercises
                ? L(
                    `${result.known.length} concepts known – ${result.skippedExercises} exercises marked as known, you can skip them.`,
                    `Bạn đã biết ${result.known.length} khái niệm – ${result.skippedExercises} bài được đánh dấu "đã biết", bạn có thể bỏ qua.`,
                  )
                : L('You start from the beginning of the track.', 'Bạn sẽ bắt đầu từ đầu lộ trình.')}
            </p>
            <Button
              className="mt-4"
              variant="primary"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate('/code')}
              data-testid="placement-done"
            >
              {L('See my map', 'Xem bản đồ của tôi')}
            </Button>
          </Card>
        </motion.div>
      ) : !started ? (
        <Card className="space-y-3">
          <p>
            {L(
              'Each question shows a method from the course with its lines mixed up. Put them back in order – or say you have not learned it yet. No pressure: a wrong answer only means you will learn that part.',
              'Mỗi câu là một phương thức trong khóa học với các dòng bị xáo trộn. Hãy xếp lại cho đúng – hoặc chọn "chưa học phần này". Không áp lực: trả lời sai chỉ có nghĩa là bạn sẽ học phần đó.',
            )}
          </p>
          <p className="text-body text-muted">
            {L(`At most ${MAX_QUESTIONS} questions.`, `Tối đa ${MAX_QUESTIONS} câu.`)}
          </p>
          <Button variant="primary" onClick={() => setStarted(true)} data-testid="placement-start">
            {L('Start', 'Bắt đầu')}
          </Button>
        </Card>
      ) : current ? (
        <Card key={current.concept} className="space-y-4" data-testid="placement-question">
          {/* Tiến độ theo số câu (tối đa MAX_QUESTIONS); số khái niệm đã xác định là dòng phụ (d-code-15) */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body">
              <span className="font-medium tabular-nums" data-testid="placement-count">
                {L('Question', 'Câu')} {asked + 1}
                <span className="text-muted">
                  {' '}
                  / {L('at most', 'tối đa')} {MAX_QUESTIONS}
                </span>
              </span>
              <span className="text-caption text-muted tabular-nums">
                {L(`${settled}/${total} concepts placed`, `đã xác định ${settled}/${total} khái niệm`)}
              </span>
              {last !== null && (
                <span className={cx('ml-auto text-caption', last ? 'text-success' : 'text-muted')}>
                  {last ? L('Last one: right', 'Câu trước: đúng') : L('Last one: to learn', 'Câu trước: sẽ học')}
                </span>
              )}
            </div>
            <ProgressBar value={asked} max={MAX_QUESTIONS} />
          </div>
          <div className="font-display text-body-lg font-semibold">
            {L('Topic', 'Chủ đề')}: {current.conceptName}
          </div>
          <Parsons probe={current} onAnswer={answer} />
          {asked > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <Button
                variant="ghost"
                size="sm"
                loading={saving}
                onClick={() => void finish(state)}
                data-testid="placement-stop"
              >
                {L('Stop and place me now', 'Dừng và xếp lớp theo kết quả hiện tại')}
              </Button>
              {saveError && <ErrorState compact error={saveError} />}
            </div>
          )}
        </Card>
      ) : (
        <Card className="space-y-3 text-center">
          <p>{L('That is all we need to know.', 'Vậy là đủ để xếp lớp.')}</p>
          {saveError && <ErrorState compact error={saveError} />}
          <Button variant="primary" loading={saving} onClick={() => void finish(state)} data-testid="placement-finish">
            {L('See the result', 'Xem kết quả')}
          </Button>
        </Card>
      )}
    </div>
  )
}
