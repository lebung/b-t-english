// Một bài của giáo trình (CourseLessonPage của desktop). PLAN UX 4.1: bài là một phiên học có bước
// (Học từ → Nghe và chọn → Ghép câu → Câu hỏi nhanh) dựng từ dữ liệu bài, chạy ngay trong trang (LessonSession);
// xong mọi bước và đủ điểm thì bài tự được đánh dấu đã học. "Đánh dấu đã học" chỉ còn là nút phụ cho người đã biết.
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clapperboard,
  Ear,
  Eye,
  Layers,
  ListChecks,
  MessageCircle,
  Mic,
  PenLine,
  Puzzle,
  RotateCcw,
  Trophy,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  buildLessonSteps,
  COURSE_LESSON_TEXT as T,
  courseProgressKey,
  lessonStepInput,
  openLessonStep,
  parseLessonProgress,
  putLessonProgress,
  stepSummary,
  type LessonProgress,
  type LessonStep,
  type LessonStepKind,
} from '@shared/courseLesson'
import { lessonResult, lessonRetryText, type LessonScore } from '@shared/lessonResult'
import { NAMES } from '@shared/names'
import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import {
  ActionBar,
  Button,
  Card,
  cx,
  ErrorState,
  IconButton,
  ListCard,
  LoadingState,
  NotFoundState,
  Notice,
  ProgressBar,
  SectionTitle,
} from '../../../components/ui'
import { loadLibrary, loadSyllabus } from '../../../lib/en-path/journeyContent'
import {
  COURSE_ATTRIBUTION,
  completeLessonRows,
  JourneyError,
  lessonDetail,
  saveLessonWordsRows,
  type CourseLessonDetail,
} from '../../../lib/en-path/journeyCore'
import { canSpeak, speak } from '../../../lib/media'
import { kv, useApp } from '../../../store'
import { LessonSession } from './LessonSession'
import { CefrChip, useLoad } from './parts'

// Nơi luyện từng loại hoạt động trên điện thoại
function practiceLinks(types: string[]) {
  const set = new Set(types)
  const links: { route: string; icon: typeof Ear; label: string }[] = []
  if ([...set].some((t) => t.startsWith('listen'))) links.push({ route: '/listening', icon: Ear, label: 'Phòng nghe' })
  if (set.has('speak')) links.push({ route: '/speaking', icon: Mic, label: 'Luyện nói' })
  if (set.has('dialogue') || set.has('roleplay') || set.has('video_call'))
    links.push({ route: '/tutor', icon: MessageCircle, label: 'Nhập vai với gia sư AI' })
  if (set.has('story')) links.push({ route: '/stories', icon: Clapperboard, label: NAMES.english.stories.vi })
  if (set.has('translate') || set.has('sentence_complete') || set.has('error_correct'))
    links.push({ route: '/writing', icon: PenLine, label: 'Xưởng viết' })
  return links
}

// Mẫu ngữ pháp, tô các chỗ `{slot}`
function Pattern({ text }: { text: string }) {
  return (
    <span>
      {text
        .split(/(\{[^}]+\})/g)
        .filter(Boolean)
        .map((p, i) =>
          p.startsWith('{') && p.endsWith('}') ? (
            <span
              key={i}
              className="mx-0.5 rounded-control bg-accent/15 px-1.5 py-0.5 font-mono text-caption text-accent"
            >
              {p.slice(1, -1)}
            </span>
          ) : (
            <span key={i}>{p}</span>
          ),
        )}
    </span>
  )
}

const loadBoth = async () => {
  const [course, library] = await Promise.all([loadSyllabus(), loadLibrary()])
  return { syllabus: course.syllabus, library, checks: course.checks }
}

const STEP_ICON: Record<LessonStepKind, LucideIcon> = { learn: BookOpen, listen: Ear, build: Puzzle, quiz: ListChecks }

const EMPTY_PROGRESS: LessonProgress = { step: 0, item: 0, correct: 0, answered: 0, done: [], at: '' }

function readProgress(userId: string | null, id: string): LessonProgress | null {
  return parseLessonProgress(kv.get(courseProgressKey(userId)))[id] ?? null
}
function writeProgress(userId: string | null, id: string, p: LessonProgress | null) {
  const key = courseProgressKey(userId)
  kv.set(key, JSON.stringify(putLessonProgress(parseLessonProgress(kv.get(key)), id, p)))
}

// Danh sách bước của bài: mỗi bước là một hàng bấm được, có trạng thái chưa làm / đang làm / đã xong
function StepList({
  steps,
  progress,
  completed,
  onOpen,
}: {
  steps: LessonStep[]
  progress: LessonProgress | null
  completed: boolean
  onOpen: (i: number) => void
}) {
  return (
    <ListCard data-testid="lesson-steps">
      {steps.map((s, i) => {
        const state =
          completed || progress?.done.includes(s.kind) ? 'done' : progress && progress.step === i ? 'current' : 'todo'
        const Icon = STEP_ICON[s.kind]
        return (
          <button
            key={s.kind}
            type="button"
            onClick={() => onOpen(i)}
            className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-2"
            data-testid={`lesson-step-${s.kind}`}
            data-state={state}
          >
            <span
              className={cx(
                'inline-flex size-9 shrink-0 items-center justify-center rounded-control',
                state === 'done' ? 'bg-success/15 text-success' : 'bg-accent/10 text-accent',
              )}
            >
              {state === 'done' ? <CheckCircle2 className="size-5" /> : <Icon className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">
                {i + 1}. {s.title}
              </span>
              <span className="block text-caption text-muted">{stepSummary(s, state)}</span>
            </span>
            {state === 'todo' ? (
              <Circle className="size-4 shrink-0 text-faint" aria-hidden />
            ) : (
              <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
            )}
          </button>
        )
      })}
    </ListCard>
  )
}

export default function Lesson() {
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const userId = useApp((s) => s.userId)
  const content = useLoad(loadBoth)
  const [toast, setToast] = useState<string | null>(null)
  // Bước đang chạy (null = trang bài); tiến độ đọc lại từ kho key-value mỗi khi mở bài
  const [running, setRunning] = useState<LessonProgress | null>(null)
  const [progress, setProgress] = useState<{ id: string; p: LessonProgress | null } | null>(null)
  const [finished, setFinished] = useState<(LessonScore & { id: string; passed: boolean; xp: number }) | null>(null)
  const detail = useMemo((): { d: CourseLessonDetail | null; error: string | null } => {
    if (!content.data) return { d: null, error: null }
    try {
      return {
        d: lessonDetail(cache, content.data.syllabus, id, content.data.library.lookup, content.data.library.grammar),
        error: null,
      }
    } catch (e) {
      return { d: null, error: e instanceof JourneyError ? e.message : 'Không mở được bài học.' }
    }
  }, [cache, content.data, id])
  const steps = useMemo(() => {
    if (!content.data) return []
    const input = lessonStepInput(
      content.data.syllabus,
      id,
      content.data.library.lookup,
      canSpeak(),
      content.data.checks,
    )
    return input ? buildLessonSteps(input) : []
  }, [content.data, id])
  const d = detail.d
  usePageTitle(d ? `Bài ${d.order}/${d.unit.lessonCount}` : 'Bài học', {
    back: d ? `/journey/course?level=${d.cefr}` : '/journey/course',
    // Đang làm một bước: ẩn thanh tab (chế độ tập trung, PLAN UX 2.1)
    focus: !!running,
  })

  if (content.error)
    return (
      <ErrorState
        title="Không tải được bài học"
        message="Nội dung giáo trình chưa tải xong. Bấm Thử lại; nếu vẫn lỗi, mở lại ứng dụng."
        onRetry={content.reload}
      />
    )
  if (detail.error)
    return (
      <NotFoundState
        message="Bài này không còn trong giáo trình. Chọn bài khác trong danh sách."
        backTo="/journey/course"
        backLabel="Về giáo trình"
      />
    )
  if (!d || !content.data) return <LoadingState cards={2} />

  const { syllabus, library } = content.data
  const saved = progress && progress.id === d.id ? progress.p : readProgress(userId, d.id)
  const setSaved = (p: LessonProgress | null) => {
    // Ghi kèm tên bài và số bước để trang Hôm nay mời "Làm tiếp" (PLAN UX 4.2)
    const next = p && { ...p, title: d.title, total: steps.length }
    writeProgress(userId, d.id, next)
    setProgress({ id: d.id, p: next })
  }
  const done = finished && finished.id === d.id ? finished : null

  const setCompleted = (completed: boolean) => {
    const out = completeLessonRows(useApp.getState().cache, syllabus, d.id, completed, library.lookup, new Date())
    if (out.rows.length) commit(out.rows)
    return out.xp
  }
  const saveWords = () => {
    const out = saveLessonWordsRows(useApp.getState().cache, syllabus, d.id, library.lookup, new Date())
    if (out.rows.length) commit(out.rows)
    setToast(`Đã lưu ${out.saved} từ mới${out.existing ? ` · ${out.existing} từ đã có trong kho từ` : ''}.`)
  }
  // Mở một bước: bước đang dở thì làm tiếp đúng câu đã dừng, bước khác thì làm từ câu đầu
  const open = (i: number) => {
    const base = saved ?? EMPTY_PROGRESS
    setFinished(null)
    setRunning(openLessonStep(steps, base, i))
  }
  const begin = () => {
    if (d.completed || !saved) return open(0)
    return open(Math.min(saved.step, steps.length - 1))
  }

  if (running && steps.length)
    return (
      <LessonSession
        key={`${d.id}-${running.step}-${running.at}`}
        lessonId={d.id}
        lessonTitle={d.title}
        steps={steps}
        start={running}
        onSave={setSaved}
        onExit={() => setRunning(null)}
        onFinish={(score) => {
          const { passed, shouldComplete } = lessonResult(score, true, d.completed)
          const xp = shouldComplete ? setCompleted(true) : 0
          setSaved(null)
          setRunning(null)
          setFinished({ id: d.id, ...score, passed, xp })
        }}
      />
    )

  const allSaved = d.vocabulary.every((w) => w.saved)
  const links = practiceLinks(d.activities.map((a) => a.type))
  const tts = canSpeak()
  const doneSteps = d.completed ? steps.length : (saved?.done.length ?? 0)

  return (
    <div>
      {done && !done.passed ? (
        <Card className="text-center" data-testid="lesson-retry">
          <h1 className="font-display text-subtitle font-semibold">{d.title}</h1>
          <p className="mt-2 text-body" data-testid="lesson-score">
            {lessonRetryText(done).vi}
          </p>
        </Card>
      ) : done ? (
        <Card className="text-center" data-testid="lesson-done">
          <Trophy className="mx-auto size-10 text-warning" />
          <h1 className="mt-2 font-display text-subtitle font-semibold">{T.doneTitle}</h1>
          <p className="mt-1 text-body text-muted">{d.title}</p>
          {done.total > 0 && (
            <div className="mt-3 font-display text-title font-semibold" data-testid="lesson-score">
              {done.correct}/{done.total} câu đúng
            </div>
          )}
          {done.total > 0 && <ProgressBar value={done.correct / done.total} tone="success" className="mt-2" />}
          {done.xp > 0 && <p className="mt-2 text-body text-muted">+{done.xp} XP · bài đã được đánh dấu đã học</p>}
        </Card>
      ) : (
        <Card>
          <div className="flex flex-wrap items-center gap-1.5 text-caption text-muted">
            <CefrChip level={d.cefr} />
            <span>{d.levelTitle}</span>
            <span>·</span>
            <span>
              {d.unit.icon} {d.unit.title}
            </span>
          </div>
          <h1 className="mt-2 font-display text-subtitle font-semibold">{d.title}</h1>
          {d.description && <p className="mt-1 text-body text-muted">{d.description}</p>}
          {steps.length > 0 && (
            <div className="mt-3" data-testid="lesson-progress">
              <div className="flex justify-between text-caption text-muted">
                <span>{d.completed ? T.done : `Đã xong ${doneSteps}/${steps.length} bước`}</span>
                <span>khoảng {Math.max(5, Math.round(steps.reduce((t, s) => t + s.items.length, 0) / 2))} phút</span>
              </div>
              <ProgressBar
                className="mt-1"
                value={doneSteps / steps.length}
                tone={d.completed ? 'success' : 'accent'}
              />
            </div>
          )}
        </Card>
      )}

      {toast && (
        <div className="mt-3">
          <Notice>
            <span className="flex items-center gap-2">
              <span className="flex-1">{toast}</span>
              <Button size="sm" variant="ghost" onClick={() => navigate('/vocab')}>
                Kho từ
              </Button>
            </span>
          </Notice>
        </div>
      )}

      <SectionTitle>{T.steps}</SectionTitle>
      {steps.length ? (
        <StepList steps={steps} progress={saved} completed={d.completed} onOpen={open} />
      ) : (
        <Notice>{T.noSteps}</Notice>
      )}

      <SectionTitle>Trọng tâm ngữ pháp</SectionTitle>
      <Card>
        {d.grammar.length ? (
          <ul className="space-y-2">
            {d.grammar.map((g) => (
              <li key={g} className="flex items-start gap-2 text-body">
                <Puzzle className="mt-0.5 size-4 shrink-0 text-accent" />
                <Pattern text={g} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-muted">Bài này tập trung vào từ vựng và cụm từ.</p>
        )}
        {d.relatedGrammar.length > 0 && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-2 text-caption text-muted">Học kỹ hơn ở Vương quốc Ngữ pháp</div>
            <div className="flex flex-wrap gap-2">
              {d.relatedGrammar.map((g) => (
                <Button key={g.id} size="sm" onClick={() => navigate(`/grammar/${g.id}`)}>
                  <span className="font-mono text-caption text-accent">{g.cefr}</span> {g.title}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <SectionTitle
        action={
          d.vocabulary.length > 0 ? (
            <Button
              size="sm"
              variant={allSaved ? 'ghost' : 'secondary'}
              icon={<BookmarkPlus className="size-4" />}
              disabled={allSaved}
              onClick={saveWords}
            >
              {allSaved ? 'Đã lưu hết' : 'Lưu tất cả'}
            </Button>
          ) : undefined
        }
      >
        Từ vựng
      </SectionTitle>
      {d.vocabulary.length ? (
        <ListCard>
          {d.vocabulary.map((w) => (
            <div key={w.word} className="flex min-h-12 items-center gap-2 py-1.5 pl-1 pr-3">
              {tts ? (
                <IconButton
                  label={`Nghe “${w.word}”`}
                  tone="accent"
                  icon={<Volume2 className="size-5" />}
                  onClick={() => speak(w.word)}
                />
              ) : (
                <span className="w-3" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-semibold">{w.word}</span>
                  {w.ipa && <span className="truncate font-mono text-caption text-muted">{w.ipa}</span>}
                </div>
                {w.meaningVi && <div className="truncate text-caption text-muted">{w.meaningVi}</div>}
              </div>
              {w.saved && <Layers className="size-4 shrink-0 text-success" aria-label="Đã có trong kho từ" />}
            </div>
          ))}
        </ListCard>
      ) : (
        <Card>
          <p className="text-body text-muted">Bài này không có danh sách từ.</p>
        </Card>
      )}

      {links.length > 0 && (
        <>
          <SectionTitle>{T.more}</SectionTitle>
          <Card padding="sm" className="grid gap-1">
            {links.map((p) => (
              <Button
                key={p.route}
                variant="ghost"
                className="justify-start"
                icon={<p.icon className="size-4" />}
                onClick={() => navigate(p.route)}
              >
                {p.label}
              </Button>
            ))}
          </Card>
        </>
      )}

      <div className="mt-4 flex items-center justify-between">
        <Button
          variant="ghost"
          disabled={!d.prevId}
          icon={<ArrowLeft className="size-4" />}
          onClick={() => d.prevId && navigate(`/journey/course/${d.prevId}`, { replace: true })}
        >
          Bài trước
        </Button>
        <Button
          variant="ghost"
          disabled={!d.nextId}
          onClick={() => d.nextId && navigate(`/journey/course/${d.nextId}`, { replace: true })}
        >
          Bài sau <ArrowRight className="size-4" />
        </Button>
      </div>
      <div className="mt-2 flex justify-center">
        {d.completed ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw className="size-4" />}
            onClick={() => {
              setCompleted(false)
              setFinished(null)
            }}
          >
            {T.markUndone}
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            icon={<Eye className="size-4" />}
            onClick={() => {
              const xp = setCompleted(true)
              setSaved(null)
              setFinished({ id: d.id, correct: 0, total: 0, passed: true, xp })
            }}
            data-testid="lesson-mark-done"
          >
            {T.markDone}
          </Button>
        )}
      </div>
      <p className="mt-2 text-center text-caption text-muted">{COURSE_ATTRIBUTION}</p>

      <ActionBar>
        {done && !done.passed ? (
          <Button size="lg" variant="primary" className="flex-1" onClick={begin} data-testid="lesson-restart">
            Làm lại
          </Button>
        ) : d.completed && d.nextId ? (
          <Button
            size="lg"
            variant="primary"
            className="flex-1"
            onClick={() => navigate(`/journey/course/${d.nextId}`)}
            data-testid="lesson-next"
          >
            {T.next} <ArrowRight className="size-4" />
          </Button>
        ) : steps.length ? (
          <Button
            size="lg"
            variant="primary"
            className="flex-1"
            icon={d.completed ? <RotateCcw className="size-4" /> : undefined}
            onClick={begin}
            data-testid="lesson-start"
          >
            {d.completed
              ? T.again
              : saved
                ? `${T.resume} · Bước ${Math.min(saved.step, steps.length - 1) + 1}/${steps.length}`
                : T.start}
            {!d.completed && <ArrowRight className="size-4" />}
          </Button>
        ) : (
          <Button size="lg" variant="primary" className="flex-1" onClick={() => setCompleted(true)}>
            <CheckCircle2 className="size-4" /> Đánh dấu đã học xong
          </Button>
        )}
      </ActionBar>
    </div>
  )
}
