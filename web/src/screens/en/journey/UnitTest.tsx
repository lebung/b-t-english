// Kiểm tra vượt unit / cuối cấp (UnitTestModal của desktop), toàn màn hình từng câu
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  cx,
  ErrorState,
  ListCard,
  LoadingState,
  NotFoundState,
  Notice,
  ProgressBar,
} from '../../../components/ui'
import { loadAssessmentItems, loadCefrWords, loadSyllabus } from '../../../lib/en-path/journeyContent'
import {
  JourneyError,
  levelTestOf,
  submitTestRows,
  unitTestOf,
  type UnitTestResult,
  type UnitTestView,
} from '../../../lib/en-path/journeyCore'
import { useApp } from '../../../store'
import { StickyBar } from './parts'
import { scrollMainToTop } from '../../../lib/scroll'

const loadAll = async () => {
  const [course, cefr, items] = await Promise.all([loadSyllabus(), loadCefrWords(), loadAssessmentItems()])
  return { syllabus: course.syllabus, content: { cefr, grammar: items } }
}

export default function UnitTest() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const commit = useApp((s) => s.commit)
  const unitId = params.get('unit')
  const levelParam = params.get('level')
  const cefr = levelParam && (CEFR_LEVELS as readonly string[]).includes(levelParam) ? (levelParam as Cefr) : null
  const [test, setTest] = useState<UnitTestView | null>(null)
  // Lỗi khi dựng đề: 'missing' là không có bài (không thử lại được), 'load' là lỗi tải (thử lại được)
  const [error, setError] = useState<{ kind: 'missing' | 'load'; text: string } | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [result, setResult] = useState<UnitTestResult | null>(null)
  const [syllabus, setSyllabus] = useState<Awaited<ReturnType<typeof loadAll>>['syllabus'] | null>(null)
  const [nonce, setNonce] = useState(0)
  // Chỉ tập trung khi đã có đề và đang làm; lỗi hay kết quả thì giữ thanh tab (PLAN 3.7)
  usePageTitle(cefr ? 'Kiểm tra cuối cấp' : 'Kiểm tra vượt bài', {
    focus: !!test && !result && !error,
    back: '/journey/course',
  })

  // Dựng bài một lần (số lần thử chốt lúc mở, nộp xong cache đổi cũng không đổi đề)
  useEffect(() => {
    let alive = true
    setError(null)
    setSubmitError(null)
    setTest(null)
    setResult(null)
    setAnswers({})
    setIndex(0)
    loadAll()
      .then(({ syllabus: s, content }) => {
        if (!alive) return
        const cache = useApp.getState().cache
        setSyllabus(s)
        try {
          if (cefr) setTest(levelTestOf(cache, s, cefr, content))
          else if (unitId) setTest(unitTestOf(cache, s, unitId, content))
          else setError({ kind: 'missing', text: 'Quay lại giáo trình và chọn lại chương.' })
        } catch (e) {
          if (e instanceof JourneyError) setError({ kind: 'missing', text: e.message })
          else throw e
        }
      })
      .catch((e: unknown) => {
        if (alive) setError({ kind: 'load', text: e instanceof Error ? e.message : 'Không tải được bài kiểm tra.' })
      })
    return () => {
      alive = false
    }
  }, [unitId, cefr, nonce])

  if (error?.kind === 'missing')
    return (
      <NotFoundState
        title="Không mở được bài kiểm tra này"
        message={error.text}
        backTo="/journey/course"
        backLabel="Về giáo trình"
      />
    )
  if (error)
    return (
      <ErrorState
        title="Không tải được bài kiểm tra"
        message="Nội dung giáo trình chưa tải xong. Bấm Thử lại; nếu vẫn lỗi, mở lại ứng dụng."
        onRetry={() => setNonce((x) => x + 1)}
      />
    )
  if (!test || !syllabus) return <LoadingState cards={1} lines={4} />

  const submit = () => {
    try {
      const out = submitTestRows(useApp.getState().cache, syllabus, test, answers, new Date())
      commit(out.rows)
      setResult(out.result)
      scrollMainToTop()
    } catch (e) {
      setSubmitError(e instanceof JourneyError ? e.message : 'Không nộp được bài. Bấm Nộp bài lần nữa.')
    }
  }

  if (result)
    return (
      <div>
        <Card className="text-center">
          {result.passed ? (
            <ShieldCheck className="mx-auto size-12 text-success" />
          ) : (
            <XCircle className="mx-auto size-12 text-warning" />
          )}
          <div className="mt-2 font-display text-subtitle font-semibold">
            {result.passed ? 'Bạn đã vượt qua!' : 'Chưa đạt'}{' '}
            <span className="font-mono">
              {result.correct}/{result.total}
            </span>
          </div>
          <p className="mt-2 text-body text-muted">
            {result.passed
              ? cefr
                ? `Đã qua cấp: ${result.markedLessons} bài được đánh dấu "đã vượt", trình độ từ vựng và ngữ pháp được nâng lên cấp tiếp theo.`
                : `${result.markedLessons} bài đã được đánh dấu "đã vượt" – bạn có thể bỏ qua.`
              : `Cần đạt ${Math.round(test.passScore * 100)}%. Hãy học chương này rồi thử lại (mỗi lần là bộ câu hỏi mới).`}
          </p>
        </Card>
        <ListCard className="mt-3">
          {test.questions.map((x) => {
            const r = result.results.find((y) => y.id === x.id)
            return (
              <div key={x.id} className="flex items-start gap-2 px-4 py-2.5 text-body">
                {r?.correct ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-warning" />
                )}
                <span className="min-w-0">
                  <span className="text-muted">{x.prompt.split(' / ')[0]}</span> →{' '}
                  <span className="font-medium">{x.options[r?.answer ?? 0]}</span>
                </span>
              </div>
            )
          })}
        </ListCard>
        <div className="mt-4 grid gap-2">
          <Button size="lg" variant="primary" onClick={() => navigate('/journey/course', { replace: true })}>
            Về giáo trình
          </Button>
          {!result.passed && (
            <Button size="lg" onClick={() => setNonce((x) => x + 1)}>
              Làm bài mới
            </Button>
          )}
        </div>
      </div>
    )

  const q = test.questions[index]
  if (!q) return null
  const last = index === test.questions.length - 1
  return (
    <div>
      <div className="mb-1 text-body font-semibold">{test.title}</div>
      <div className="mb-4 flex items-center gap-3 text-body text-muted">
        <span className="font-mono">
          {index + 1}/{test.questions.length}
        </span>
        <ProgressBar className="flex-1" value={index / test.questions.length} mark={test.passScore} />
      </div>
      <Card>
        {q.passage && <p className="mb-3 rounded-card bg-surface-2 p-3 text-body leading-relaxed">{q.passage}</p>}
        <p className="mb-3 text-body-lg font-medium">{q.prompt}</p>
        <div className="space-y-2">
          {q.options.map((o, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={answers[q.id] === i}
              onClick={() => setAnswers((a) => ({ ...a, [q.id]: i }))}
              className={cx(
                'min-h-12 w-full rounded-card border px-4 py-2.5 text-left text-body',
                answers[q.id] === i
                  ? 'border-accent bg-accent/10 ring-1 ring-accent'
                  : 'border-line active:bg-surface-2',
              )}
            >
              {o}
            </button>
          ))}
        </div>
      </Card>
      <p className="mt-2 px-1 text-caption text-faint">Cần đúng {Math.round(test.passScore * 100)}% để vượt qua.</p>
      {submitError && (
        <div className="mt-3" role="alert">
          <Notice tone="danger">{submitError}</Notice>
        </div>
      )}
      <StickyBar>
        <Button
          size="lg"
          variant="ghost"
          disabled={index === 0}
          icon={<ArrowLeft className="size-4" />}
          onClick={() => setIndex(index - 1)}
        >
          Quay lại
        </Button>
        {last ? (
          <Button
            size="lg"
            variant="primary"
            className="flex-1"
            disabled={test.questions.some((x) => answers[x.id] === undefined)}
            onClick={submit}
          >
            Nộp bài
          </Button>
        ) : (
          <Button
            size="lg"
            variant="primary"
            className="flex-1"
            disabled={answers[q.id] === undefined}
            onClick={() => setIndex(index + 1)}
          >
            Tiếp <ArrowRight className="size-4" />
          </Button>
        )}
      </StickyBar>
    </div>
  )
}
