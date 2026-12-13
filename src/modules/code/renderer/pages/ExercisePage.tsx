// Một bài của track: bài học, task có gợi ý, trình soạn Monaco và kết quả JUnit theo task
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Circle,
  Languages,
  Lightbulb,
  ListChecks,
  Play,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { noteTrack } from '../home'
import { useNavigate, useParams } from 'react-router-dom'
import { FocusLayout } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Kbd,
  LoadingBlock,
  SegmentedControl,
  Spinner,
  cx,
} from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import { explainCompileError } from '../../shared/explain'
import type { ExerciseView, GradeView, TrackFile } from '../../shared/track'
import type { CodeExplanation } from '../../shared/types'
import { notifyCodeProgress } from '../components/CodeLevel'
import { Markdown, splitTasks } from '../components/Markdown'
import { RuntimeStrip, runtimeBlockReason } from '../components/parts'
import { DifficultyMeter } from '../components/PracticeSection'
import { SplitPane } from '../components/SplitPane'
import { useJavaRuntime } from '../components/useRuntime'

const MonacoEditor = lazy(() => import('../components/Monaco'))

type Tab = 'lesson' | 'tasks'

// Danh sách task kèm gợi ý và kết quả test
function TaskList({ view, english, result }: { view: ExerciseView; english: boolean; result: GradeView | null }) {
  const L = useL()
  const docs = english ? view.docsEn : view.docs
  const { intro, tasks } = useMemo(() => splitTasks(docs.instructions), [docs.instructions])
  const [open, setOpen] = useState<Record<number, boolean>>({})
  const [generalHint, setGeneralHint] = useState(false)
  return (
    <div className="space-y-4">
      {intro && <Markdown text={intro} />}
      {view.tasks.map((t) => {
        const r = result?.tasks.find((x) => x.id === t.id)
        const passed = r ? r.passed : view.passedTasks.includes(t.id)
        const hint = docs.hints.tasks[String(t.id)]
        return (
          <div
            key={t.id}
            className={cx(
              'rounded-card border p-4',
              passed ? 'border-success/40 bg-success/5' : r ? 'border-warning/40' : 'border-line',
            )}
            data-testid={`code-task-${t.id}`}
          >
            <div className="mb-2 flex items-start gap-2 font-semibold">
              {passed ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              ) : r ? (
                <XCircle className="mt-0.5 size-5 shrink-0 text-warning" />
              ) : (
                <Circle className="mt-0.5 size-5 shrink-0 text-faint" />
              )}
              <span>
                {t.id}. {english ? (view.docsEn && splitTitle(view.docsEn.instructions, t.id)) || t.title : t.title}
              </span>
            </div>
            <Markdown text={tasks.get(t.id) ?? ''} className="space-y-2 text-body" />
            {r && !r.passed && r.tests.some((x) => !x.passed) && (
              <ul className="mt-3 space-y-1 text-caption">
                {r.tests
                  .filter((x) => !x.passed)
                  .slice(0, 4)
                  .map((x, i) => (
                    <li key={i} className="rounded-control bg-warning/10 px-2 py-1">
                      <span className="font-medium">✗ {x.name}</span>
                      {x.message && x.message !== 'not run' && (
                        <pre className="mt-0.5 font-code whitespace-pre-wrap text-muted">{x.message.slice(0, 400)}</pre>
                      )}
                    </li>
                  ))}
              </ul>
            )}
            {hint && (
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Lightbulb className="size-4" />}
                  onClick={() => setOpen((o) => ({ ...o, [t.id]: !o[t.id] }))}
                >
                  {open[t.id] ? L('Hide hint', 'Ẩn gợi ý') : L('Show a hint', 'Xem gợi ý')}
                </Button>
                {open[t.id] && (
                  <Markdown text={hint} className="mt-2 space-y-2 rounded-control bg-accent/5 p-3 text-body" />
                )}
              </div>
            )}
          </div>
        )
      })}
      {docs.hints.general && (
        <div>
          <Button
            size="sm"
            variant="ghost"
            icon={<Lightbulb className="size-4" />}
            onClick={() => setGeneralHint(!generalHint)}
          >
            {L('General tips', 'Mẹo chung')}
          </Button>
          {generalHint && (
            <Markdown text={docs.hints.general} className="mt-2 space-y-2 rounded-control bg-accent/5 p-3 text-body" />
          )}
        </div>
      )}
    </div>
  )
}

// Bài luyện: đề bài rồi từng test với kết quả sau khi chạy
function PracticeBrief({ view, english, result }: { view: ExerciseView; english: boolean; result: GradeView | null }) {
  const L = useL()
  const tests = result?.compiled ? [...(result.tasks[0]?.tests ?? []), ...result.other] : []
  const passed = tests.filter((t) => t.passed).length
  return (
    <div className="space-y-4" data-testid="code-practice-brief">
      <Markdown text={(english ? view.docsEn : view.docs).instructions} />
      <div
        className={cx(
          'rounded-card border p-4',
          result?.allPassed ? 'border-success/40 bg-success/5' : result ? 'border-warning/40' : 'border-line',
        )}
        data-testid="code-task-1"
      >
        <div className="flex items-center gap-2 font-semibold">
          {result?.allPassed || (!result && view.passedTasks.includes(1)) ? (
            <CheckCircle2 className="size-5 shrink-0 text-success" />
          ) : result ? (
            <XCircle className="size-5 shrink-0 text-warning" />
          ) : (
            <Circle className="size-5 shrink-0 text-faint" />
          )}
          {L('Goal: make every test pass', 'Mục tiêu: vượt qua tất cả các test')}
          {tests.length > 0 && (
            <span className="ml-auto text-body font-normal text-muted">
              {passed}/{tests.length} test
            </span>
          )}
        </div>
        {!result && (
          <p className="mt-1 text-body text-muted">
            {L(
              'Write your solution in the editor, then press "Run the tests".',
              'Viết lời giải trong khung soạn thảo rồi bấm "Chạy kiểm tra".',
            )}
          </p>
        )}
        {tests.length > 0 && (
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto text-caption">
            {[...tests]
              .sort((a, b) => Number(a.passed) - Number(b.passed))
              .map((x, i) => (
                <li key={i} className={cx('rounded-control px-2 py-1', x.passed ? 'text-success' : 'bg-warning/10')}>
                  <span className="font-medium">
                    {x.passed ? '✓' : '✗'} {x.name}
                  </span>
                  {!x.passed && x.message && x.message !== 'not run' && (
                    <pre className="mt-0.5 font-code whitespace-pre-wrap text-muted">{x.message.slice(0, 400)}</pre>
                  )}
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// Lấy tiêu đề của task thứ id từ Markdown
function splitTitle(md: string, id: number): string | null {
  return new RegExp(`^## ${id}\\.\\s+(.+)$`, 'm').exec(md)?.[1]?.trim() ?? null
}

// Thông báo hoàn thành bài kèm XP nhận được
function Completed({ view, result }: { view: ExerciseView; result: NonNullable<GradeView['completed']> }) {
  const L = useL()
  const navigate = useNavigate()
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="text-center" tone="success" data-testid="code-completed">
        <Trophy className="mx-auto size-10 text-warning" />
        <div className="mt-2 font-display text-subtitle font-semibold">
          {L('Exercise complete!', 'Hoàn thành bài!')} <span className="text-accent">+{result.xp} XP</span>
        </div>
        {view.concepts.length > 0 && (
          <p className="mt-1 text-body text-muted">
            {view.kind === 'practice' ? L('You practised', 'Bạn đã luyện') : L('You can now use', 'Bạn đã nắm được')}:{' '}
            {view.concepts.map((c) => c.name).join(', ')}
          </p>
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {result.next && (
            <Button
              variant="primary"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(`/code/${result.next?.slug}`)}
              data-testid="code-next-exercise"
            >
              {L('Next', 'Bài tiếp')}: {result.next.name}
            </Button>
          )}
          <Button onClick={() => navigate('/code')}>{L('Course map', 'Về bản đồ')}</Button>
        </div>
      </Card>
    </motion.div>
  )
}

type Pane = 'brief' | 'code'

// Trang làm một bài tập: chế độ tập trung, không gian làm việc cao bằng cửa sổ (PLAN 5.3, d-code-02, d-code-12).
// Cột trái đề bài, cột phải trình soạn; vạch chia kéo được; mỗi cột tự cuộn. Hàng nút chạy dính ngay dưới trình soạn,
// kết quả chạy và thẻ "Hoàn thành bài" hiện ngay dưới hàng nút.
export default function ExercisePage() {
  const { slug = '' } = useParams()
  const L = useL()
  const pushReward = useApp((s) => s.pushReward)
  const { data, error, loading, reload } = useApi('code:exercise', { slug }, [slug])
  const rt = useJavaRuntime()
  const [tab, setTab] = useState<Tab>('lesson')
  const [pane, setPane] = useState<Pane>('brief')
  const [english, setEnglish] = useState(false)
  const [files, setFiles] = useState<TrackFile[] | null>(null)
  const [result, setResult] = useState<GradeView | null>(null)
  const [grading, setGrading] = useState(false)
  const [gradeError, setGradeError] = useState<string | null>(null)
  const [ai, setAi] = useState<CodeExplanation | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetting, setResetting] = useState(false)
  const started = useRef(Date.now())
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingDraft = useRef<{ slug: string; files: TrackFile[] } | null>(null)

  // Lưu ngay bản nháp đang chờ (rời trang, sang bài khác trước khi hết 1,2 giây chờ)
  const flushDraft = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
    const p = pendingDraft.current
    pendingDraft.current = null
    if (p) void api('code:saveDraft', p).catch(() => undefined)
  }
  const flushRef = useRef(flushDraft)
  flushRef.current = flushDraft

  // Lộ trình vừa làm gần nhất: trang Hôm nay ưu tiên lộ trình này (PLAN 5.1)
  useEffect(() => noteTrack('course'), [])
  useEffect(() => {
    setFiles(null)
    setResult(null)
    setAi(null)
    setTab('lesson')
    setPane('brief')
    started.current = Date.now()
    return () => flushRef.current()
  }, [slug])
  useEffect(() => {
    if (data && !files) setFiles(data.files)
  }, [data, files])

  if (error) return <ErrorState backTo="/code" error={error} onRetry={reload} />
  if (loading || !data || !files) return <LoadingBlock rows={6} />

  const change = (next: TrackFile[]) => {
    setFiles(next)
    pendingDraft.current = { slug, files: next }
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(flushDraft, 1200)
  }

  // Chạy test của bài
  const runTests = async () => {
    if (rt.status.state !== 'ready' || grading) return
    setGrading(true)
    setGradeError(null)
    setAi(null)
    try {
      const res = await api('code:grade', {
        slug,
        files,
        durationSec: Math.round((Date.now() - started.current) / 1000),
      })
      setResult(res)
      setTab('tasks')
      if (res.completed) {
        pushReward(res.completed.reward)
        notifyCodeProgress()
      }
    } catch (e) {
      setGradeError(toApiError(e).message)
    } finally {
      setGrading(false)
    }
  }

  // Đặt lại về file khởi đầu (đã hỏi lại qua ConfirmDialog, d-code-12)
  const reset = async () => {
    setResetting(true)
    try {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      pendingDraft.current = null
      const starter = await api('code:resetDraft', { slug })
      setFiles(starter)
      setResult(null)
      setAi(null)
    } catch (e) {
      setGradeError(toApiError(e).message)
    } finally {
      setResetting(false)
      setConfirmReset(false)
    }
  }

  // Nhờ AI giải thích lỗi hoặc test thất bại
  const askAi = async () => {
    if (!result) return
    setAiLoading(true)
    try {
      const problem = result.compiled
        ? result.tasks
            .flatMap((t) => t.tests.filter((x) => !x.passed).map((x) => `Task ${t.id} – ${x.name}: ${x.message ?? ''}`))
            .slice(0, 6)
            .join('\n')
        : result.compileErrors.map((e) => `${e.file}:${e.line ?? '?'}: ${e.message}`).join('\n')
      const code = files.map((f) => `// ${f.path}\n${f.content}`).join('\n\n')
      setAi(await api('code:explain', { slug, code, problem }))
    } catch (e) {
      setGradeError(toApiError(e).message)
    } finally {
      setAiLoading(false)
    }
  }

  const passedCount = result ? result.tasks.filter((t) => t.passed).length : data.passedTasks.length
  const marks = result?.compileErrors ?? []
  const blocked = runtimeBlockReason(rt.status, L)
  const done = !!result?.completed

  const brief = (
    <Card padding="none" className="flex min-h-0 flex-1 flex-col" data-testid="code-brief">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        {data.kind === 'practice' ? (
          <div className="flex items-center gap-1.5 font-semibold">
            <BookOpen className="size-4" /> {L('The problem', 'Đề bài')}
          </div>
        ) : (
          <SegmentedControl<Tab>
            value={tab}
            onChange={setTab}
            items={[
              {
                value: 'lesson',
                label: (
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="size-4" /> {L('Lesson', 'Bài học')}
                  </span>
                ),
              },
              {
                value: 'tasks',
                label: (
                  <span className="flex items-center gap-1.5">
                    <ListChecks className="size-4" /> {L('Tasks', 'Nhiệm vụ')}
                  </span>
                ),
                count: data.tasks.length,
              },
            ]}
          />
        )}
        {data.translated && (
          <Button
            size="sm"
            variant="ghost"
            icon={<Languages className="size-4" />}
            onClick={() => setEnglish(!english)}
          >
            {english ? 'Tiếng Việt' : 'English'}
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" data-testid="code-brief-scroll">
        {(data.nameEn !== data.name || data.concepts.length > 0) && (
          <div className="mb-3 flex flex-wrap items-center gap-2 text-caption text-muted">
            {data.nameEn !== data.name && <span>{data.nameEn}</span>}
            {data.concepts.map((c) => (
              <Badge key={c.slug} tone="accent">
                {c.name}
              </Badge>
            ))}
          </div>
        )}
        {data.kind === 'practice' ? (
          <PracticeBrief view={data} english={english} result={result} />
        ) : tab === 'lesson' ? (
          <div className="space-y-4">
            <Markdown text={(english ? data.docsEn : data.docs).introduction} />
            {/* Nút thường: nút chính duy nhất của màn là "Chạy kiểm tra" */}
            <Button
              icon={<ArrowRight className="size-4" />}
              onClick={() => setTab('tasks')}
              data-testid="code-to-tasks"
            >
              {L('To the tasks', 'Sang nhiệm vụ')}
            </Button>
          </div>
        ) : (
          <TaskList view={data} english={english} result={result} />
        )}
      </div>
    </Card>
  )

  const editor = (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="code-workbench">
      <RuntimeStrip status={rt.status} onInstall={rt.install} onRefresh={rt.refresh} />
      <Suspense
        fallback={
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-card border border-line">
            <Spinner />
          </div>
        }
      >
        <div className="flex min-h-40 flex-1 flex-col">
          <MonacoEditor
            files={files}
            readonly={data.readonly}
            onChange={change}
            onRun={() => void runTests()}
            marks={marks}
            height="fill"
            toolbar={
              // Xa nút chạy, hỏi lại trước khi xóa code (d-code-12)
              <Button
                size="sm"
                variant="ghost"
                icon={<RotateCcw className="size-4" />}
                onClick={() => setConfirmReset(true)}
                data-testid="code-reset"
              >
                {L('Start over', 'Làm lại từ đầu')}
              </Button>
            }
          />
        </div>
      </Suspense>
      <div className="flex shrink-0 flex-wrap items-center gap-2" data-testid="code-actions">
        <Button
          variant={done ? 'secondary' : 'primary'}
          icon={<Play className="size-4" />}
          loading={grading}
          disabled={blocked !== null}
          title={blocked ?? undefined}
          onClick={() => void runTests()}
          data-testid="code-run-tests"
        >
          {L('Run the tests', 'Chạy kiểm tra')}
        </Button>
        {blocked && (
          <span className="text-caption text-muted" data-testid="code-run-blocked">
            {blocked}
          </span>
        )}
        {result && !result.allPassed && data.aiAvailable && (
          <Button variant="ghost" icon={<Bot className="size-4" />} loading={aiLoading} onClick={() => void askAi()}>
            {L('Ask the AI tutor', 'Hỏi gia sư AI')}
          </Button>
        )}
        <span className="ml-auto flex items-center gap-1 text-caption text-muted">
          <Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd>
        </span>
      </div>
      {(result || gradeError || ai) && (
        <div className="max-h-[40%] shrink-0 space-y-3 overflow-y-auto" data-testid="code-results">
          {result?.completed && <Completed view={data} result={result.completed} />}
          {gradeError && <ErrorState compact error={gradeError} />}
          {result && (
            <div
              className={cx(
                'rounded-card border p-4 text-body',
                result.allPassed ? 'border-success/40 bg-success/5' : 'border-warning/40 bg-warning/5',
              )}
              data-testid="code-grade"
            >
              {!result.compiled ? (
                <div className="space-y-2">
                  <div className="font-semibold text-warning">
                    {L('The code does not compile', 'Code chưa biên dịch được')}
                  </div>
                  {result.compileErrors.slice(0, 5).map((e, i) => (
                    <div key={i}>
                      <div className="font-code text-caption">
                        {e.file.split('/').pop()}
                        {e.line ? `:${e.line}` : ''} – {e.message}
                      </div>
                      {explainCompileError(e) && (
                        <div className="text-caption text-muted">💡 {explainCompileError(e)}</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : result.timedOut ? (
                <div>{L('The tests took too long (endless loop?).', 'Chạy quá lâu (có vòng lặp vô tận?).')}</div>
              ) : (
                <div className="flex items-center gap-2 font-semibold">
                  {result.allPassed ? (
                    <CheckCircle2 className="size-4 text-success" />
                  ) : (
                    <XCircle className="size-4 text-warning" />
                  )}
                  {L(
                    `${result.tasks.filter((t) => t.passed).length} of ${result.tasks.length} tasks pass`,
                    `${result.tasks.filter((t) => t.passed).length}/${result.tasks.length} nhiệm vụ đạt`,
                  )}
                  <span className="ml-auto text-caption font-normal text-muted">{(result.ms / 1000).toFixed(1)}s</span>
                </div>
              )}
            </div>
          )}
          {ai && (
            <div className="space-y-1 rounded-card border border-accent/30 bg-accent/5 p-4 text-body">
              <Markdown text={ai.explanationVi} />
              <div className="font-medium text-accent">👉 {ai.hint}</div>
            </div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <FocusLayout
      fill
      testId="page-code"
      title={data.name}
      // Bản nháp tự lưu nên Thoát đi luôn, không hỏi (lưu nốt phần đang chờ khi rời trang)
      exit={{ to: '/code', confirm: false }}
      status={
        data.kind === 'practice' && data.difficulty !== null ? (
          <span className="flex items-center gap-2 text-body text-muted">
            <Badge tone="info">{L('Practice', 'Bài luyện')}</Badge>
            <DifficultyMeter value={data.difficulty} />
          </span>
        ) : (
          <span className="flex items-center gap-1 text-body text-muted" data-testid="code-task-count">
            <ListChecks className="size-4" />
            {passedCount}/{data.tasks.length} {L('tasks', 'nhiệm vụ')}
          </span>
        )
      }
    >
      <SplitPane<Pane>
        left={brief}
        right={editor}
        label={L('Resize the problem and the editor', 'Đổi bề rộng đề bài và trình soạn')}
        active={pane}
        onActive={setPane}
        tabs={[
          { value: 'brief', label: L('Problem', 'Đề bài') },
          { value: 'code', label: 'Code' },
        ]}
      />
      <ConfirmDialog
        open={confirmReset}
        title={L('Start over?', 'Làm lại từ đầu?')}
        body={L(
          'The code you wrote for this exercise is deleted and replaced with the starter code. This cannot be undone.',
          'Code bạn đã viết cho bài này bị xóa và thay bằng code khởi đầu. Không lấy lại được.',
        )}
        cancelLabel={L('Keep my code', 'Giữ lại')}
        confirmLabel={L('Start over', 'Làm lại')}
        danger
        loading={resetting}
        confirmTestId="code-reset-confirm"
        onConfirm={() => void reset()}
        onCancel={() => setConfirmReset(false)}
      />
    </FocusLayout>
  )
}
