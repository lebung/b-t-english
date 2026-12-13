// Một bài của khóa Java trên điện thoại: bài học, nhiệm vụ + gợi ý (EN/VI), luyện xếp dòng/tìm lỗi,
// code khởi đầu, lời giải mẫu, bản nháp và gia sư AI. Chạy JUnit để hoàn thành bài chỉ có trên máy tính
import {
  ArrowRight,
  Dumbbell,
  Bot,
  CheckCircle2,
  Circle,
  Code2,
  Eye,
  EyeOff,
  Languages,
  Laptop,
  Lightbulb,
  ListChecks,
  Lock,
  RotateCcw,
  Stethoscope,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { TrackFile } from '@modules/code/shared/track'
import { Markdown } from '../../../components/Markdown'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, NotFoundState, Notice, Segmented, Sheet } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { baseName, exerciseView, splitTasks, type PhoneExercise } from '../../../lib/course/state'
import {
  askCodeTutor,
  clearDraft,
  errorReference,
  explainInput,
  loadDraft,
  saveDraft,
  type CodeExplanation,
} from '../../../lib/course/tutor'
import { client, kv, useApp } from '../../../store'
import { useNoteTrack } from '../parts'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { Drill } from './Drill'
import { DifficultyMeter, NumberedCode, useCourse } from './parts'

type Tab = 'lesson' | 'tasks' | 'drill' | 'code'

// Tiêu đề task thứ id trong Markdown tiếng Anh
const titleEn = (md: string, id: number) => new RegExp(`^## ${id}\\.\\s+(.+)$`, 'm').exec(md)?.[1]?.trim() ?? null

// Nhiệm vụ kèm gợi ý từng task và mẹo chung
function TaskList({ view, english }: { view: PhoneExercise; english: boolean }) {
  const docs = english ? view.docsEn : view.docs
  const { intro, tasks } = useMemo(() => splitTasks(docs.instructions), [docs.instructions])
  const [open, setOpen] = useState<Record<number, boolean>>({})
  const [general, setGeneral] = useState(false)
  const list = english ? view.tasksEn : view.tasks
  return (
    <div className="space-y-3">
      {intro && <Markdown text={intro} className="space-y-3 text-body" />}
      {list.map((t) => {
        const passed = view.passedTasks.includes(t.id)
        const hint = docs.hints.tasks[String(t.id)]
        return (
          <Card key={t.id} padding="sm" tone={passed ? 'success' : null}>
            <div className="mb-2 flex items-start gap-2 font-semibold">
              {passed ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-label="Đã đạt trên máy tính" />
              ) : (
                <Circle className="mt-0.5 size-5 shrink-0 text-faint" />
              )}
              <span>
                {t.id}. {english ? (titleEn(view.docsEn.instructions, t.id) ?? t.title) : t.title}
              </span>
            </div>
            <Markdown text={tasks.get(t.id) ?? ''} className="space-y-2 text-sm" />
            {hint && (
              <div className="mt-2">
                <button
                  type="button"
                  className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-accent"
                  onClick={() => setOpen((o) => ({ ...o, [t.id]: !o[t.id] }))}
                >
                  <Lightbulb className="size-4" />
                  {open[t.id] ? (english ? 'Hide hint' : 'Ẩn gợi ý') : english ? 'Show a hint' : 'Xem gợi ý'}
                </button>
                {open[t.id] && <Markdown text={hint} className="space-y-2 rounded-control bg-accent/5 p-3 text-sm" />}
              </div>
            )}
          </Card>
        )
      })}
      {docs.hints.general && (
        <div>
          <button
            type="button"
            className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-accent"
            onClick={() => setGeneral(!general)}
          >
            <Lightbulb className="size-4" /> {english ? 'General tips' : 'Mẹo chung'}
          </button>
          {general && (
            <Markdown text={docs.hints.general} className="space-y-2 rounded-control bg-accent/5 p-3 text-sm" />
          )}
        </div>
      )}
    </div>
  )
}

// Đề bài luyện thêm: một mục tiêu là vượt qua mọi test
function PracticeBrief({ view, english }: { view: PhoneExercise; english: boolean }) {
  const passed = view.passedTasks.includes(1)
  return (
    <div className="space-y-3">
      <Markdown text={(english ? view.docsEn : view.docs).instructions} className="space-y-3 text-body" />
      <Card padding="sm" tone={passed ? 'success' : null} className="flex items-center gap-2 font-semibold">
        {passed ? (
          <CheckCircle2 className="size-5 shrink-0 text-success" />
        ) : (
          <Circle className="size-5 shrink-0 text-faint" />
        )}
        {english ? 'Goal: make every test pass' : 'Mục tiêu: vượt qua tất cả các test'}
      </Card>
    </div>
  )
}

// Bảng tra lỗi Java hay gặp (giải thích dùng chung với desktop)
function ErrorReference({ open, onClose }: { open: boolean; onClose: () => void }) {
  const refs = useMemo(() => errorReference(), [])
  return (
    <Sheet open={open} onClose={onClose} title="Tra lỗi Java hay gặp">
      <p className="mb-3 text-sm text-muted">
        Khi chạy trên máy tính, Java báo lỗi bằng tiếng Anh. Đây là các lỗi người mới hay gặp và ý nghĩa của chúng.
      </p>
      <div className="space-y-2.5">
        {refs.map((r) => (
          <div key={r.message} className="rounded-card border border-line bg-surface p-3">
            <div className="flex items-start gap-2">
              <Chip tone={r.kind === 'compile' ? 'warning' : 'danger'}>
                {r.kind === 'compile' ? 'Biên dịch' : 'Khi chạy'}
              </Chip>
              <code className="min-w-0 flex-1 break-words font-code text-caption">{r.message}</code>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed">{r.vi}</p>
            <pre className="mt-1.5 overflow-x-auto rounded-control bg-bg px-2 py-1.5 font-code text-caption text-muted">
              {r.example}
            </pre>
          </div>
        ))}
      </div>
    </Sheet>
  )
}

// Code khởi đầu, lời giải mẫu, bản nháp và gia sư AI
function CodePanel({ view, english }: { view: PhoneExercise; english: boolean }) {
  const userId = useApp((s) => s.userId)
  const [files, setFiles] = useState<TrackFile[]>(() => loadDraft(kv, userId, view.slug, view.starter) ?? view.starter)
  const [active, setActive] = useState(0)
  const [solution, setSolution] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [refs, setRefs] = useState(false)
  const [question, setQuestion] = useState('')
  const [ai, setAi] = useState<CodeExplanation | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const net = needsNetwork(useOnline())
  const [aiErr, setAiErr] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef(files)
  latest.current = files

  // Lưu ngay khi rời màn (không mất chữ vừa gõ)
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current)
        saveDraft(kv, userId, view.slug, latest.current)
      }
    },
    [userId, view.slug],
  )

  const edit = (content: string) => {
    const next = files.map((f, i) => (i === active ? { ...f, content } : f))
    setFiles(next)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      saveDraft(kv, userId, view.slug, next)
    }, 600)
  }

  const reset = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    clearDraft(kv, userId, view.slug)
    setFiles(view.starter)
    setConfirmReset(false)
  }

  const ask = async () => {
    setAiLoading(true)
    setAiErr(null)
    try {
      setAi(
        await askCodeTutor(
          client,
          explainInput({
            name: view.name,
            instructions: (english ? view.docsEn : view.docs).instructions,
            files,
            question,
          }),
        ),
      )
    } catch (e) {
      setAiErr(aiErrorText(e))
    } finally {
      setAiLoading(false)
    }
  }

  const file = files[active] ?? files[0]
  const changed = files.some((f, i) => f.content !== view.starter[i]?.content)

  return (
    <div className="space-y-3">
      <section className="space-y-2">
        <h3 className="px-1 text-footnote font-semibold text-muted">Bản nháp của bạn</h3>
        {files.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {files.map((f, i) => (
              <button
                key={f.path}
                onClick={() => setActive(i)}
                className={cx(
                  'min-h-11 shrink-0 rounded-full border px-3 font-code text-caption',
                  i === active ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted',
                )}
              >
                {baseName(f.path)}
              </button>
            ))}
          </div>
        )}
        {file && (
          <div className="overflow-hidden rounded-card border border-line bg-bg focus-within:border-accent">
            <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-3 py-1.5 font-code text-caption text-muted">
              <span className="min-w-0 flex-1 truncate">{baseName(file.path)}</span>
              {changed && <span className="font-sans text-caption text-faint">đã lưu trên máy này</span>}
            </div>
            <textarea
              value={file.content}
              onChange={(e) => edit(e.target.value)}
              wrap="off"
              rows={Math.min(22, Math.max(10, file.content.split('\n').length + 2))}
              autoCorrect="off"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              aria-label={`Bản nháp ${baseName(file.path)}`}
              className="block w-full resize-y overflow-x-auto whitespace-pre bg-transparent px-3 py-2 font-code text-base leading-snug outline-none"
            />
          </div>
        )}
        <p className="px-1 text-caption text-faint">
          Viết nháp ở đây (chỉ lưu trên điện thoại này), rồi chép sang máy tính để chạy test.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="ghost"
            icon={<RotateCcw className="size-4" />}
            disabled={!changed}
            onClick={() => setConfirmReset(true)}
          >
            Làm lại từ đầu
          </Button>
          <Button variant="ghost" icon={<Stethoscope className="size-4" />} onClick={() => setRefs(true)}>
            Tra lỗi Java
          </Button>
        </div>
      </section>

      <Card className="space-y-2.5">
        <div className="flex items-center gap-2 font-semibold">
          <Bot className="size-5 text-accent" /> Hỏi gia sư AI
        </div>
        <p className="text-sm text-muted">
          Gia sư đọc đề và bản nháp của bạn, giải thích và gợi ý bước tiếp theo – không viết sẵn lời giải.
        </p>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Bạn vướng ở đâu? Có thể dán thông báo lỗi khi chạy code. Để trống: nhờ nhận xét bản nháp."
          className="block w-full resize-y rounded-control border border-line bg-surface-2 px-3 py-2 text-base outline-none placeholder:text-faint focus:border-accent"
        />
        <Button
          variant="primary"
          className="w-full"
          icon={<Bot className="size-4" />}
          loading={aiLoading}
          disabled={net.disabled}
          title={net.title}
          onClick={() => void ask()}
        >
          Hỏi gia sư AI
        </Button>
        {net.note && <p className="text-center text-caption text-muted">{net.note}</p>}
        {aiErr && <Notice tone="danger">{aiErr}</Notice>}
        {ai && (
          <div className="space-y-1.5 rounded-card border border-accent/30 bg-accent/5 p-3 text-sm">
            <Markdown text={ai.explanationVi} className="space-y-2" />
            <div className="font-medium text-accent">👉 {ai.hint}</div>
          </div>
        )}
      </Card>

      <section className="space-y-2">
        <h3 className="px-1 text-footnote font-semibold text-muted">Code khởi đầu</h3>
        {view.starter.map((f) => (
          <NumberedCode key={f.path} code={f.content} title={baseName(f.path)} />
        ))}
        {view.readonly.map((f) => (
          <NumberedCode key={f.path} code={f.content} title={`${baseName(f.path)} · có sẵn, không sửa`} />
        ))}
      </section>

      <section className="space-y-2">
        <Button
          className="w-full"
          icon={solution ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          onClick={() => setSolution(!solution)}
        >
          {solution ? 'Ẩn lời giải' : 'Xem lời giải'}
        </Button>
        {solution && (
          <>
            <p className="px-1 text-caption text-faint">
              Lời giải mẫu của Exercism – một trong nhiều cách đúng. Thử tự làm trước khi xem nhé.
            </p>
            {view.exemplar.map((f) => (
              <NumberedCode key={f.path} code={f.content} title={baseName(f.path)} />
            ))}
          </>
        )}
      </section>

      <ErrorReference open={refs} onClose={() => setRefs(false)} />
      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Làm lại từ đầu?">
        <p className="text-sm text-muted">Bản nháp trên máy này bị xóa và thay bằng code khởi đầu.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmReset(false)}>Giữ lại</Button>
          <Button variant="danger" onClick={reset}>
            Làm lại
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

export default function Exercise() {
  useNoteTrack('course')
  const { slug = '' } = useParams()
  const { state } = useCourse()
  const view = useMemo(() => exerciseView(slug, state), [slug, state])
  const [tab, setTab] = useState<Tab>(() => (view?.kind === 'practice' ? 'tasks' : 'lesson'))
  const [english, setEnglish] = useState(false)
  usePageTitle(view?.name ?? 'Bài Java', { back: '/code/course' })

  // Sang bài khác: về tab đầu
  useEffect(() => {
    setTab(view?.kind === 'practice' ? 'tasks' : 'lesson')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  if (!view) return <NotFoundState backTo="/code/course" backLabel="Về Khóa Java" />

  const tabs: { value: Tab; label: string }[] =
    view.kind === 'practice'
      ? [
          { value: 'tasks', label: 'Đề bài' },
          { value: 'drill', label: 'Luyện' },
          { value: 'code', label: 'Code' },
        ]
      : [
          { value: 'lesson', label: 'Bài học' },
          { value: 'tasks', label: `Nhiệm vụ ${view.tasks.length}` },
          { value: 'drill', label: 'Luyện' },
          { value: 'code', label: 'Code' },
        ]

  return (
    <div className="space-y-3 pb-4">
      <Card padding="sm">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-caption text-muted">{view.nameEn}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {view.status === 'done' && <Chip tone="success">Đã xong</Chip>}
              {view.status === 'known' && <Chip tone="accent">Đã biết</Chip>}
              {view.status === 'locked' && <Chip tone="warning">Chưa mở</Chip>}
              {view.kind === 'practice' && <Chip tone="accent">Bài luyện</Chip>}
              {view.concepts.map((c) => (
                <Chip key={c.slug}>{c.name}</Chip>
              ))}
            </div>
          </div>
          {view.translated && (
            <Button
              size="sm"
              variant="ghost"
              className="-mr-1 h-11"
              icon={<Languages className="size-4" />}
              onClick={() => setEnglish(!english)}
              aria-label={english ? 'Đọc tiếng Việt' : 'Read in English'}
            >
              {english ? 'VI' : 'EN'}
            </Button>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2 text-caption text-muted">
          {view.kind === 'practice' && view.difficulty !== null ? (
            <DifficultyMeter value={view.difficulty} />
          ) : (
            <span className="inline-flex items-center gap-1">
              <ListChecks className="size-4" />
              {view.passedTasks.length}/{view.tasks.length} nhiệm vụ đạt
            </span>
          )}
        </div>
      </Card>

      {view.status === 'locked' && view.missing.length > 0 && (
        <Notice tone="warning">
          <span className="inline-flex items-start gap-1.5">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <span>
              Bài này chưa mở trên lộ trình – cần nắm trước: {view.missing.map((m) => m.name).join(', ')}. Bạn vẫn đọc
              trước được.
            </span>
          </span>
        </Notice>
      )}

      <div className="flex items-start gap-2.5 rounded-card border border-line bg-surface-2 p-3 text-caption text-muted">
        <Laptop className="mt-0.5 size-4 shrink-0 text-faint" />
        <span>
          Chạy test JUnit và hoàn thành bài
          {view.status === 'done' ? '' : ` (+${view.rewardXp} XP lần đầu)`} chỉ làm được trên ứng dụng máy tính. Ở đây
          bạn đọc bài, luyện xếp dòng và tìm lỗi, viết nháp và hỏi gia sư AI.
        </span>
      </div>

      <Segmented value={tab} onChange={setTab} options={tabs} />

      {tab === 'lesson' && (
        <div className="space-y-4">
          <Markdown text={(english ? view.docsEn : view.docs).introduction} className="space-y-3 text-body" />
          <Button
            variant="primary"
            className="w-full"
            icon={<ArrowRight className="size-4" />}
            onClick={() => setTab('tasks')}
          >
            {english ? 'To the tasks' : 'Sang nhiệm vụ'}
          </Button>
        </div>
      )}
      {tab === 'tasks' && (
        <div className="space-y-3">
          {view.kind === 'practice' ? (
            <PracticeBrief view={view} english={english} />
          ) : (
            <TaskList view={view} english={english} />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button icon={<Dumbbell className="size-4" />} onClick={() => setTab('drill')}>
              Luyện
            </Button>
            <Button variant="primary" icon={<Code2 className="size-4" />} onClick={() => setTab('code')}>
              Viết code
            </Button>
          </div>
        </div>
      )}
      {tab === 'drill' && <Drill key={view.slug} slug={view.slug} name={view.nameEn} exemplar={view.exemplar} />}
      {tab === 'code' && <CodePanel key={view.slug} view={view} english={english} />}

      {view.next && view.status === 'done' && (
        <Link
          to={`/code/course/ex/${view.next.slug}`}
          className="flex items-center gap-3 rounded-card border border-accent/40 bg-accent/10 p-4 active:bg-accent/15"
        >
          <div className="min-w-0 flex-1">
            <div className="text-caption font-semibold text-accent">Bài tiếp</div>
            <div className="truncate text-sm font-semibold">{view.next.name}</div>
          </div>
          <ArrowRight className="size-5 shrink-0 text-accent" />
        </Link>
      )}
    </div>
  )
}
