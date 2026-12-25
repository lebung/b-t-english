// Bài học giáo trình (PLAN UX 4.1): phiên học có bước ngay trong trang (học từ → nghe → nói → câu hỏi nhanh),
// tự đánh dấu đã học khi xong các bước; "Đánh dấu đã học xong" chỉ còn là nút phụ. Dưới phiên: trọng tâm ngữ pháp,
// danh sách từ (lưu vào kho từ), bài trước/bài sau.
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, BookmarkPlus, Check, CheckCircle2, Layers, Puzzle, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { SpeakButton } from '@/components/learning'
import {
  BackLink,
  Badge,
  Button,
  Card,
  CefrBadge,
  ErrorState,
  LoadingBlock,
  NotFoundState,
  PageHeader,
  Section,
  isNotFound,
  cx,
} from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import { LessonSession, Pattern } from '../components/LessonSession'

// Phòng kỹ năng hợp với loại hoạt động của bài (gợi ý "Luyện thêm" dưới thẻ hoàn thành)
function practiceLinks(types: string[]) {
  const set = new Set(types)
  const links: { route: string; en: string; vi: string }[] = []
  if ([...set].some((t) => t.startsWith('listen'))) links.push({ route: '/listening', en: 'Listening', vi: 'Nghe' })
  if (set.has('speak')) links.push({ route: '/speaking', en: 'Speaking practice', vi: 'Luyện nói' })
  if (set.has('dialogue') || set.has('roleplay') || set.has('video_call'))
    links.push({ route: '/tutor', en: 'Role-play with AI Tutor', vi: 'Nhập vai với gia sư AI' })
  if (set.has('story')) links.push({ route: '/cinema', en: 'Interactive stories', vi: 'Truyện tương tác' })
  if (set.has('translate') || set.has('sentence_complete') || set.has('error_correct'))
    links.push({ route: '/writing', en: 'Writing', vi: 'Viết' })
  return links
}

// Bài giáo trình: phiên học có bước, trọng tâm ngữ pháp, từ vựng
export default function CourseLessonPage() {
  const L = useL()
  const navigate = useNavigate()
  const { lessonId = '' } = useParams()
  const toast = useApp((s) => s.toast)
  const refreshGame = useApp((s) => s.refreshGame)
  const lesson = useApi('journey:courseLesson', lessonId ? { id: lessonId } : null, [lessonId])
  const [busy, setBusy] = useState<null | 'complete' | 'words'>(null)

  const setCompleted = async (completed: boolean) => {
    setBusy('complete')
    try {
      const res = await api('journey:courseComplete', { id: lessonId, completed })
      lesson.setData(res.lesson)
      if (res.reward) void refreshGame()
      if (completed && res.lesson.nextId)
        toast({
          kind: 'success',
          title: L('Lesson complete!', 'Hoàn thành bài học!'),
          action: { label: L('Next lesson', 'Bài tiếp theo'), route: `/journey/course/${res.lesson.nextId}` },
        })
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(null)
    }
  }

  // Phiên đủ bước và đạt điểm: tự đánh dấu bài đã học (bài đã đánh dấu thì thôi); thẻ hoàn thành dẫn sang bài sau
  const finishLesson = async () => {
    if (lesson.data?.completed) return
    try {
      const res = await api('journey:courseComplete', { id: lessonId, completed: true })
      lesson.setData(res.lesson)
      if (res.reward) void refreshGame()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }

  const saveWords = async () => {
    setBusy('words')
    try {
      const res = await api('journey:courseSaveWords', { id: lessonId })
      lesson.setData(res.lesson)
      void refreshGame()
      toast({
        kind: 'success',
        title: L(`${res.saved} new words saved`, `Đã lưu ${res.saved} từ mới`),
        body: res.existing
          ? L(`${res.existing} were already in your word bank.`, `${res.existing} từ đã có trong kho từ.`)
          : undefined,
        action: { label: L('Word bank', 'Kho từ'), route: '/vocabulary' },
      })
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(null)
    }
  }

  // Chỉ dùng dữ liệu của đúng bài trên địa chỉ: useApi giữ dữ liệu bài trước khi bài mới lỗi (liên kết hỏng
  // mở từ một bài khác thì phải hiện "Không tìm thấy bài", không hiện lại bài cũ)
  const d = lesson.data?.id === lessonId ? lesson.data : undefined
  const practice = d ? practiceLinks(d.activities.map((a) => a.type))[0] : undefined
  const allSaved = !!d && d.vocabulary.every((w) => w.saved)
  return (
    <div data-testid="page-journey" className="max-w-page-reading">
      {lesson.loading && !d ? (
        <>
          <BackLink to="/journey/course" label={L('Course', 'Giáo trình')} className="mb-2" />
          <LoadingBlock rows={5} />
        </>
      ) : lesson.error && !isNotFound(lesson.error) ? (
        <>
          <BackLink to="/journey/course" label={L('Course', 'Giáo trình')} className="mb-2" />
          <ErrorState error={lesson.error} onRetry={lesson.reload} />
        </>
      ) : !d ? (
        <>
          <BackLink to="/journey/course" label={L('Course', 'Giáo trình')} className="mb-2" />
          <NotFoundState
            to="/journey/course"
            body={L(
              'This lesson is no longer in the course – the link may be out of date.',
              'Bài này không còn trong giáo trình – liên kết có thể đã cũ.',
            )}
          />
        </>
      ) : (
        <motion.div
          key={d.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          data-testid="course-lesson"
        >
          <PageHeader
            size="detail"
            back={{ to: `/journey/course?level=${d.cefr}`, label: L('Course', 'Giáo trình') }}
            meta={
              <>
                <CefrBadge level={d.cefr} />
                <span>{d.levelTitle}</span>
                <span>·</span>
                <span>
                  {d.unit.icon} {d.unit.title}
                </span>
                <span>·</span>
                <span>
                  {L('Lesson', 'Bài')} {d.order}/{d.unit.lessonCount}
                </span>
              </>
            }
            title={d.title}
            subtitle={d.description ?? undefined}
            actions={
              d.completed ? (
                <>
                  <Badge tone="success" className="h-8 px-3 text-body">
                    <CheckCircle2 className="size-4" /> {L('Completed', 'Đã hoàn thành')}
                  </Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw className="size-4" />}
                    loading={busy === 'complete'}
                    onClick={() => void setCompleted(false)}
                  >
                    {L('Mark as not done', 'Đánh dấu chưa học')}
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Check className="size-4" />}
                  loading={busy === 'complete'}
                  onClick={() => void setCompleted(true)}
                  title={L(
                    'Already know this lesson? Mark it done without the steps',
                    'Đã biết bài này? Đánh dấu xong mà không làm các bước',
                  )}
                  data-testid="course-complete"
                >
                  {L('Mark lesson complete', 'Đánh dấu đã học xong')}
                </Button>
              )
            }
          />

          <LessonSession
            lesson={d}
            onFinished={() => void finishLesson()}
            onNextLesson={() => d.nextId && navigate(`/journey/course/${d.nextId}`)}
            onBackToCourse={() => navigate(`/journey/course?level=${d.cefr}`)}
            practice={
              practice && {
                label: L(`More practice: ${practice.en}`, `Luyện thêm: ${practice.vi}`),
                onClick: () => navigate(practice.route),
              }
            }
          />

          {(d.grammar.length > 0 || d.relatedGrammar.length > 0) && (
            <Section title={L('Grammar focus', 'Trọng tâm ngữ pháp')} className="mt-8">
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
                  <p className="text-body text-muted">
                    {L('This lesson focuses on vocabulary and phrases.', 'Bài này tập trung vào từ vựng và cụm từ.')}
                  </p>
                )}
                {d.relatedGrammar.length > 0 && (
                  <div className="mt-4 border-t border-line pt-3">
                    <div className="mb-2 text-caption text-muted">
                      {L('Study it in Grammar', 'Học kỹ hơn ở Ngữ pháp')}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {d.relatedGrammar.map((g) => (
                        <Button
                          key={g.id}
                          size="sm"
                          onClick={() => navigate(`/grammar/${g.id}`)}
                          data-testid="course-related-grammar"
                        >
                          <CefrBadge level={g.cefr} /> {g.title}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            </Section>
          )}

          {d.vocabulary.length > 0 && (
            <Section
              title={L('Words in this lesson', 'Từ vựng của bài')}
              className={d.grammar.length > 0 || d.relatedGrammar.length > 0 ? undefined : 'mt-8'}
              actions={
                <Button
                  size="sm"
                  variant={allSaved ? 'ghost' : 'secondary'}
                  icon={<BookmarkPlus className="size-4" />}
                  loading={busy === 'words'}
                  disabled={allSaved}
                  onClick={() => void saveWords()}
                  data-testid="course-save-words"
                >
                  {allSaved ? L('All in word bank', 'Đã lưu hết') : L('Save all to word bank', 'Lưu tất cả vào kho từ')}
                </Button>
              }
            >
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {d.vocabulary.map((w) => (
                  <div
                    key={w.word}
                    className={cx(
                      'flex items-center gap-2 rounded-card border bg-surface p-3',
                      w.saved ? 'border-success/25' : 'border-line',
                    )}
                  >
                    <SpeakButton text={w.word} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{w.word}</span>
                        {w.ipa && <span className="truncate font-mono text-caption text-muted">{w.ipa}</span>}
                      </div>
                      {w.meaningVi && <div className="truncate text-caption text-muted">{w.meaningVi}</div>}
                    </div>
                    {w.saved && (
                      <Layers
                        className="size-4 shrink-0 text-success"
                        aria-label={L('In word bank', 'Đã có trong kho từ')}
                      />
                    )}
                  </div>
                ))}
              </div>
            </Section>
          )}

          <div className="mt-2 flex items-center justify-between gap-4 border-t border-line pt-4">
            <Button
              variant="ghost"
              disabled={!d.prevId}
              icon={<ArrowLeft className="size-4" />}
              onClick={() => d.prevId && navigate(`/journey/course/${d.prevId}`)}
            >
              {L('Previous', 'Bài trước')}
            </Button>
            <span className="text-center text-caption text-muted">
              {L('Course outline adapted from Sprigo (MIT)', 'Đề cương khóa học phỏng theo Sprigo (MIT)')}
            </span>
            <Button
              variant="ghost"
              disabled={!d.nextId}
              onClick={() => d.nextId && navigate(`/journey/course/${d.nextId}`)}
              data-testid="course-next"
            >
              {L('Next', 'Bài sau')} <ArrowRight className="size-4" />
            </Button>
          </div>
        </motion.div>
      )}
    </div>
  )
}
