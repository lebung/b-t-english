// Một bài của khóa Java trên điện thoại: bài học, nhiệm vụ + gợi ý (EN/VI), luyện xếp dòng/tìm lỗi,
// bản nháp (sao chép, chia sẻ sang máy tính), lời giải mẫu và gia sư AI. Chạy JUnit để hoàn thành bài chỉ có trên
// máy tính; ghi chú đó chỉ nằm ở tab Code (PLAN UX 5.3). Thanh 4 tab dính dưới header, đổi tab thì về đầu nội dung.
import {
  ArrowRight,
  Dumbbell,
  Bot,
  Check,
  CheckCircle2,
  Circle,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Languages,
  Laptop,
  Lightbulb,
  ListChecks,
  Lock,
  RotateCcw,
  Share2,
  Stethoscope,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { TrackFile } from '@modules/code/shared/track'
import { Markdown } from '../../../components/Markdown'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  cx,
  IconButton,
  ListCard,
  NotFoundState,
  Notice,
  RowLink,
  Sheet,
  SubTabs,
} from '../../../components/ui'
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
import { scrollMainBackTo } from '../../../lib/scroll'
import { client, kv, useApp } from '../../../store'
import { useNoteTrack } from '../parts'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { Drill } from './Drill'
import { DifficultyMeter, NumberedCode, useCourse } from './parts'

type Tab = 'lesson' | 'tasks' | 'drill' | 'code'

// Tên tiếng Anh chỉ in khi khác tên hiển thị (như bản đồ khóa)
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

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

// Bản nháp (khởi đầu bằng code khởi đầu), tệp có sẵn, lời giải mẫu và gia sư AI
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
  // Kết quả lần sao chép gần nhất (hiện trên thanh tên tệp vài giây)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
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
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(null), 2500)
    return () => clearTimeout(t)
  }, [copied])

  const copy = async () => {
    if (!file) return
    try {
      await navigator.clipboard.writeText(file.content)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }

  const share = async () => {
    if (!file) return
    try {
      await navigator.share({ title: `${view.nameEn} · ${baseName(file.path)}`, text: file.content })
    } catch {
      // Người dùng đóng bảng chia sẻ: không báo lỗi
    }
  }

  return (
    <div className="space-y-3">
      <p className="flex items-start gap-2 px-1 text-caption text-muted" data-testid="course-desktop-note">
        <Laptop className="mt-0.5 size-4 shrink-0" />
        <span>
          Chạy test JUnit và hoàn thành bài
          {view.status === 'done' ? '' : ` (+${view.rewardXp} XP lần đầu)`} làm trên ứng dụng máy tính. Bản nháp chỉ lưu
          trên điện thoại này: bấm Sao chép rồi dán sang máy tính.
        </span>
      </p>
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
            <div className="flex items-center gap-1 border-b border-line bg-surface-2 pl-3 font-code text-caption text-muted">
              <span className="min-w-0 flex-1 truncate">{baseName(file.path)}</span>
              <span
                className="shrink-0 font-sans text-caption text-muted"
                role="status"
                data-testid="course-draft-status"
              >
                {copied === 'ok' ? (
                  <span className="inline-flex items-center gap-1 text-success">
                    <Check className="size-4" /> Đã chép
                  </span>
                ) : copied === 'fail' ? (
                  'Máy không cho chép'
                ) : changed ? (
                  'Đã lưu trên máy này'
                ) : (
                  ''
                )}
              </span>
              <IconButton
                label={`Sao chép ${baseName(file.path)}`}
                icon={<Copy className="size-4" />}
                onClick={() => void copy()}
                data-testid="course-draft-copy"
              />
              {canShare && (
                <IconButton
                  label={`Chia sẻ ${baseName(file.path)}`}
                  icon={<Share2 className="size-4" />}
                  onClick={() => void share()}
                />
              )}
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
        {/* "Làm lại từ đầu" chỉ hiện khi bản nháp khác code khởi đầu (không để nút khóa không rõ lý do) */}
        <div className="flex gap-2 [&>*]:flex-1">
          {changed && (
            <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => setConfirmReset(true)}>
              Làm lại từ đầu
            </Button>
          )}
          <Button variant="ghost" icon={<Stethoscope className="size-4" />} onClick={() => setRefs(true)}>
            Tra lỗi Java
          </Button>
        </div>
      </section>

      {view.readonly.length > 0 && (
        <section className="space-y-2">
          <h3 className="px-1 text-footnote font-semibold text-muted">Tệp có sẵn</h3>
          {view.readonly.map((f) => (
            <NumberedCode key={f.path} code={f.content} title={`${baseName(f.path)} · có sẵn, không sửa`} />
          ))}
        </section>
      )}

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

      <ErrorReference open={refs} onClose={() => setRefs(false)} />
      <ConfirmDialog
        open={confirmReset}
        title="Làm lại từ đầu?"
        body="Bản nháp trên máy này bị xóa và thay bằng code khởi đầu. Không hoàn tác được."
        cancelLabel="Giữ bản nháp"
        confirmLabel="Xóa bản nháp"
        danger
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />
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
  // Mốc cao 0 ngay trước thanh tab dính: đổi tab thì cuộn về đây nếu đã cuộn qua (p-code-07)
  const tabsTop = useRef<HTMLDivElement>(null)
  usePageTitle(view?.name ?? 'Bài Java', { back: '/code/course' })

  // Sang bài khác: về tab đầu
  useEffect(() => {
    setTab(view?.kind === 'practice' ? 'tasks' : 'lesson')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  const go = (t: Tab) => {
    setTab(t)
    scrollMainBackTo(tabsTop.current)
  }

  if (!view) return <NotFoundState backTo="/code/course" backLabel="Về Khóa Java" />

  const tabs: { value: Tab; label: string; count?: number }[] =
    view.kind === 'practice'
      ? [
          { value: 'tasks', label: 'Đề bài' },
          { value: 'drill', label: 'Luyện' },
          { value: 'code', label: 'Code' },
        ]
      : [
          { value: 'lesson', label: 'Bài học' },
          { value: 'tasks', label: 'Nhiệm vụ', count: view.tasks.length },
          { value: 'drill', label: 'Luyện' },
          { value: 'code', label: 'Code' },
        ]

  return (
    <div className="space-y-3 pb-4">
      {/* Đầu bài gọn một khối: tên tiếng Anh (khi khác tên), chip, tiến độ và nút EN/VI */}
      <div className="flex items-start gap-2" data-testid="course-ex-head">
        <div className="min-w-0 flex-1 space-y-1.5">
          {!sameName(view.name, view.nameEn) && <div className="text-caption text-muted">{view.nameEn}</div>}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {view.status === 'done' && <Chip tone="success">Đã xong</Chip>}
            {view.status === 'known' && <Chip tone="accent">Đã biết</Chip>}
            {view.status === 'locked' && <Chip tone="warning">Chưa mở</Chip>}
            {view.kind === 'practice' && <Chip tone="accent">Bài luyện</Chip>}
            {view.concepts.map((c) => (
              <Chip key={c.slug}>{c.name}</Chip>
            ))}
            {view.kind === 'practice' && view.difficulty !== null ? (
              <span className="text-caption text-muted">
                <DifficultyMeter value={view.difficulty} />
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-caption text-muted">
                <ListChecks className="size-4" />
                {view.passedTasks.length}/{view.tasks.length} nhiệm vụ đạt
              </span>
            )}
          </div>
        </div>
        {view.translated && (
          <Button
            size="sm"
            variant="ghost"
            className="-mr-1 -mt-2.5 h-11"
            icon={<Languages className="size-4" />}
            onClick={() => setEnglish(!english)}
            aria-label={english ? 'Đọc tiếng Việt' : 'Read in English'}
          >
            {english ? 'VI' : 'EN'}
          </Button>
        )}
      </div>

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

      <div ref={tabsTop} aria-hidden />
      {/* Thanh tab trang con dính sát header (gạch chân, ô 44px, chật thì cuộn ngang chứ không cắt chữ); -top-3 bù
          đệm trên của <main> để chữ cuộn không lộ ra phía trên thanh */}
      <div className="sticky -top-3 z-[5] -mx-4 !mt-0 bg-bg px-4" data-testid="course-ex-tabs">
        <SubTabs value={tab} onChange={go} options={tabs} label="Phần của bài" />
      </div>

      {tab === 'lesson' && (
        <div className="space-y-4">
          <Markdown text={(english ? view.docsEn : view.docs).introduction} className="space-y-3 text-body" />
          <Button
            variant="primary"
            className="w-full"
            icon={<ArrowRight className="size-4" />}
            onClick={() => go('tasks')}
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
            <Button icon={<Dumbbell className="size-4" />} onClick={() => go('drill')}>
              Luyện
            </Button>
            <Button variant="primary" icon={<Code2 className="size-4" />} onClick={() => go('code')}>
              Viết code
            </Button>
          </div>
        </div>
      )}
      {tab === 'drill' && <Drill key={view.slug} slug={view.slug} name={view.nameEn} exemplar={view.exemplar} />}
      {tab === 'code' && <CodePanel key={view.slug} view={view} english={english} />}

      {view.next && view.status === 'done' && (
        <ListCard>
          <RowLink to={`/code/course/ex/${view.next.slug}`}>
            <div className="text-caption font-semibold text-accent">Bài tiếp</div>
            <div className="truncate text-body font-semibold">{view.next.name}</div>
          </RowLink>
        </ListCard>
      )}
    </div>
  )
}
