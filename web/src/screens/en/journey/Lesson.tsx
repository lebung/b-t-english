// Một bài của khóa học (CourseLessonPage của desktop): mẫu câu, từ vựng, hoạt động, luyện tập, hoàn thành
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clapperboard,
  Ear,
  Layers,
  ListChecks,
  MessageCircle,
  Mic,
  PenLine,
  Puzzle,
  RotateCcw,
  Volume2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, Notice, SectionTitle, Spinner } from '../../../components/ui'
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
import { useApp } from '../../../store'
import { CefrChip, useLoad } from './parts'

const ACTIVITY_VI: Record<string, string> = {
  learn: 'Học nội dung mới',
  translate: 'Dịch câu',
  word_select: 'Chọn từ đúng',
  match: 'Nối cặp',
  word_bank: 'Ghép câu',
  fill_blank: 'Điền vào chỗ trống',
  multiple_choice: 'Trắc nghiệm',
  listen_type: 'Nghe và gõ lại',
  listen_select: 'Nghe và chọn',
  image_select: 'Chọn hình',
  sentence_complete: 'Hoàn thành câu',
  error_correct: 'Sửa lỗi sai',
  dialogue: 'Hội thoại',
  speak: 'Luyện nói',
  story: 'Truyện ngắn',
  roleplay: 'Nhập vai',
  video_call: 'Gọi video luyện tập',
}

// Nơi luyện từng loại hoạt động trên điện thoại
function practiceLinks(types: string[]) {
  const set = new Set(types)
  const links: { route: string; icon: typeof Ear; label: string }[] = []
  if ([...set].some((t) => t.startsWith('listen'))) links.push({ route: '/listening', icon: Ear, label: 'Phòng nghe' })
  if (set.has('speak')) links.push({ route: '/speaking', icon: Mic, label: 'Luyện nói' })
  if (set.has('dialogue') || set.has('roleplay') || set.has('video_call'))
    links.push({ route: '/tutor', icon: MessageCircle, label: 'Nhập vai với gia sư AI' })
  if (set.has('story')) links.push({ route: '/stories', icon: Clapperboard, label: 'Truyện điện ảnh' })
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
  return { syllabus: course.syllabus, library }
}

export default function Lesson() {
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const content = useLoad(loadBoth)
  const [toast, setToast] = useState<{ text: string; next?: string } | null>(null)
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
  const d = detail.d
  usePageTitle(d ? `Bài ${d.order}/${d.unit.lessonCount}` : 'Bài học', {
    back: d ? `/journey/course?level=${d.cefr}` : '/journey/course',
  })

  if (content.error || detail.error)
    return (
      <Card>
        <p className="text-sm text-muted">{content.error ?? detail.error}</p>
        <Button className="mt-3" onClick={() => (content.error ? content.reload() : navigate('/journey/course'))}>
          {content.error ? 'Thử lại' : 'Về khóa học'}
        </Button>
      </Card>
    )
  if (!d || !content.data)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    )

  const { syllabus, library } = content.data
  const setCompleted = (completed: boolean) => {
    const out = completeLessonRows(useApp.getState().cache, syllabus, d.id, completed, library.lookup, new Date())
    if (out.rows.length) commit(out.rows)
    setToast(
      completed ? { text: `Hoàn thành bài học!${out.xp ? ` +${out.xp} XP` : ''}`, next: d.nextId ?? undefined } : null,
    )
  }
  const saveWords = () => {
    const out = saveLessonWordsRows(useApp.getState().cache, syllabus, d.id, library.lookup, new Date())
    if (out.rows.length) commit(out.rows)
    setToast({
      text: `Đã lưu ${out.saved} từ mới${out.existing ? ` · ${out.existing} từ đã có trong kho từ` : ''}.`,
    })
  }
  const allSaved = d.vocabulary.every((w) => w.saved)
  const links = practiceLinks(d.activities.map((a) => a.type))
  const tts = canSpeak()

  return (
    <div>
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
        {d.description && <p className="mt-1 text-sm text-muted">{d.description}</p>}
        {d.completed && (
          <div className="mt-3 flex items-center gap-2">
            <Chip tone="success">
              <CheckCircle2 className="size-3.5" /> Đã hoàn thành
            </Chip>
            <Button
              size="sm"
              variant="ghost"
              icon={<RotateCcw className="size-4" />}
              onClick={() => setCompleted(false)}
            >
              Đánh dấu chưa học
            </Button>
          </div>
        )}
      </Card>

      {toast && (
        <div className="mt-3">
          <Notice>
            <span className="flex items-center gap-2">
              <span className="flex-1">{toast.text}</span>
              {toast.next ? (
                <button
                  type="button"
                  className="min-h-11 font-semibold text-accent"
                  onClick={() => {
                    setToast(null)
                    navigate(`/journey/course/${toast.next}`)
                  }}
                >
                  Bài tiếp theo
                </button>
              ) : !toast.next && toast.text.startsWith('Đã lưu') ? (
                <button type="button" className="min-h-11 font-semibold text-accent" onClick={() => navigate('/vocab')}>
                  Kho từ
                </button>
              ) : null}
            </span>
          </Notice>
        </div>
      )}

      <SectionTitle>Trọng tâm ngữ pháp</SectionTitle>
      <Card>
        {d.grammar.length ? (
          <ul className="space-y-2">
            {d.grammar.map((g) => (
              <li key={g} className="flex items-start gap-2 text-sm">
                <Puzzle className="mt-0.5 size-4 shrink-0 text-accent" />
                <Pattern text={g} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-faint">Bài này tập trung vào từ vựng và cụm từ.</p>
        )}
        {d.relatedGrammar.length > 0 && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-2 text-caption text-faint">Học kỹ hơn ở Vương quốc Ngữ pháp</div>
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
              variant={allSaved ? 'ghost' : 'primary'}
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
        <Card className="divide-y divide-line p-0">
          {d.vocabulary.map((w) => (
            <div key={w.word} className="flex min-h-12 items-center gap-2 py-1.5 pl-1 pr-3">
              {tts ? (
                <button
                  type="button"
                  aria-label={`Nghe “${w.word}”`}
                  onClick={() => speak(w.word)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-accent active:bg-surface-2"
                >
                  <Volume2 className="size-5" />
                </button>
              ) : (
                <span className="w-3" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-semibold">{w.word}</span>
                  {w.ipa && <span className="truncate font-mono text-caption text-faint">{w.ipa}</span>}
                </div>
                {w.meaningVi && <div className="truncate text-caption text-muted">{w.meaningVi}</div>}
              </div>
              {w.saved && <Layers className="size-4 shrink-0 text-success" aria-label="Đã có trong kho từ" />}
            </div>
          ))}
        </Card>
      ) : (
        <Card>
          <p className="text-sm text-faint">Bài này không có danh sách từ.</p>
        </Card>
      )}

      <SectionTitle>Hoạt động</SectionTitle>
      <Card>
        <ul className="space-y-2">
          {d.activities.map((a, i) => (
            <li key={`${a.type}-${i}`} className="flex items-start gap-2 text-sm">
              <ListChecks className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="flex-1">
                {ACTIVITY_VI[a.type] ?? a.type}
                {a.scenario && <span className="block text-caption text-faint">{a.scenario}</span>}
                {a.goal && <span className="block text-caption text-faint">{a.goal}</span>}
              </span>
              <span className="font-mono text-caption text-faint">×{a.count}</span>
            </li>
          ))}
        </ul>
        {links.length > 0 && (
          <div className="mt-3 grid gap-1 border-t border-line pt-2">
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
          </div>
        )}
      </Card>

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
      <p className="mt-2 text-center text-caption text-faint">{COURSE_ATTRIBUTION}</p>

      {!d.completed && (
        <div className="pb-safe sticky bottom-0 -mx-4 mt-4 border-t border-line bg-bg/95 px-4 pt-2 backdrop-blur">
          <div className="flex gap-2 pb-2">
            <Button
              size="lg"
              variant="primary"
              className="flex-1"
              icon={<Check className="size-4" />}
              onClick={() => setCompleted(true)}
            >
              Đánh dấu đã học xong
            </Button>
          </div>
        </div>
      )}
      {d.completed && d.nextId && (
        <Button
          size="lg"
          variant="primary"
          className={cx('mt-3 w-full')}
          onClick={() => navigate(`/journey/course/${d.nextId}`)}
        >
          Bài tiếp theo <ArrowRight className="size-4" />
        </Button>
      )}
    </div>
  )
}
