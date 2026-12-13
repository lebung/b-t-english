// Giáo trình Sprigo A1 → C2 (CoursePage của desktop): cấp độ, unit, bài, kiểm tra vượt bài và cuối cấp
import { CheckCircle2, ChevronRight, Circle, PlayCircle, ShieldCheck, Sparkles, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { courseProgressKey, parseLessonProgress, resumeLesson } from '@shared/courseLesson'
import { ContinueCard, LibraryHeader } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, Empty, ErrorState, LoadingState, ProgressBar } from '../../../components/ui'
import { loadSyllabus } from '../../../lib/en-path/journeyContent'
import { COURSE_ATTRIBUTION, courseOverview, type CourseLessonStatus } from '../../../lib/en-path/journeyCore'
import { kv, useApp } from '../../../store'
import { CEFR_INFO, HelpButton, useLoad } from './parts'
import { NAMES } from '@shared/names'

type Filter = 'all' | 'todo' | 'done'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'todo', label: 'Chưa học' },
  { value: 'done', label: 'Đã xong' },
]

function LessonIcon({ status, next }: { status: CourseLessonStatus; next?: boolean }) {
  if (next) return <PlayCircle className="size-5 shrink-0 text-accent" aria-hidden />
  if (status === 'done') return <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Đã học" />
  if (status === 'tested-out') return <ShieldCheck className="size-5 shrink-0 text-info" aria-label="Đã vượt" />
  if (status === 'placed') return <Sparkles className="size-5 shrink-0 text-info" aria-label="Đã biết (xếp lớp)" />
  return <Circle className="size-5 shrink-0 text-faint" aria-label="Chưa học" />
}

export default function Course() {
  usePageTitle(NAMES.english.course.vi, { back: '/journey' })
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const cache = useApp((s) => s.cache)
  const userId = useApp((s) => s.userId)
  const content = useLoad(loadSyllabus)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const course = useMemo(
    () => (content.data ? courseOverview(cache, content.data.syllabus) : null),
    [cache, content.data],
  )

  if (content.error)
    return (
      <ErrorState
        title="Không tải được nội dung"
        message="Nội dung chưa tải xong. Bấm Thử lại; nếu vẫn lỗi, mở lại ứng dụng."
        onRetry={content.reload}
      />
    )
  if (!course || !content.data) return <LoadingState />

  const levelParam = params.get('level')
  const selected: Cefr =
    levelParam && (CEFR_LEVELS as readonly string[]).includes(levelParam)
      ? (levelParam as Cefr)
      : course.recommendedLevel
  const level = course.levels.find((l) => l.cefr === selected) ?? course.levels[0]
  if (!level)
    return (
      <ErrorState
        title="Giáo trình trống"
        message="Nội dung giáo trình chưa tải đủ. Mở lại ứng dụng để tải bản mới."
        offline={false}
        onRetry={() => window.location.reload()}
        retryLabel="Mở lại"
      />
    )
  const info = CEFR_INFO[level.cefr]
  const next = level.units.flatMap((u) => u.lessons).find((l) => !l.completed)
  const doneIds = new Set(
    course.levels.flatMap((lv) => lv.units.flatMap((u) => u.lessons.filter((l) => l.completed).map((l) => l.id))),
  )
  const resume = resumeLesson(
    parseLessonProgress(kv.get(courseProgressKey(userId))),
    (id) => doneIds.has(id),
    new Date(),
  )
  const needle = q.trim().toLowerCase()
  const units = level.units
    .map((u) => ({
      ...u,
      shown: u.lessons.filter(
        (l) =>
          (filter === 'all' || (filter === 'done' ? l.completed : !l.completed)) &&
          (!needle || l.title.toLowerCase().includes(needle) || u.title.toLowerCase().includes(needle)),
      ),
    }))
    .filter((u) => u.shown.length)

  // Thẻ đầu (PLAN UX 4.5, mẫu thư viện): bài đang học dở trên máy này trước, không có thì bài tiếp theo của cấp
  const nextUnit = next ? level.units.find((u) => u.lessons.some((l) => l.id === next.id)) : undefined
  const tabs = (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Cấp độ">
      {course.levels.map((l) => (
        <button
          key={l.cefr}
          type="button"
          role="tab"
          aria-selected={l.cefr === level.cefr}
          onClick={() => setParams({ level: l.cefr }, { replace: true })}
          className={cx(
            'flex h-11 shrink-0 items-center gap-1.5 rounded-control border px-3.5 font-mono text-body',
            l.cefr === level.cefr
              ? 'border-accent bg-accent/10 font-semibold text-text'
              : 'border-line bg-surface text-muted',
          )}
        >
          {l.cefr}
          {l.cefr === course.recommendedLevel && (
            <span className="size-1.5 rounded-full bg-accent" aria-label="trình độ của bạn" />
          )}
          {l.completed === l.total && l.total > 0 && <CheckCircle2 className="size-3.5 text-success" />}
        </button>
      ))}
    </div>
  )
  const finalTest = level.completed < level.total && (
    <Button
      variant="ghost"
      className="w-full"
      icon={<Trophy className="size-4" />}
      onClick={() => navigate(`/journey/test?level=${level.cefr}`)}
    >
      Kiểm tra cuối cấp {level.cefr}
    </Button>
  )
  const continueCard = resume ? (
    <ContinueCard
      label="Làm tiếp"
      title={resume.title}
      meta={
        resume.stepsTotal
          ? `Bài giáo trình đang dở · đã xong ${resume.stepsDone}/${resume.stepsTotal} bước`
          : 'Bài giáo trình đang dở'
      }
      action="Học tiếp bài này"
      icon={<PlayCircle className="size-5" />}
      onAction={() => navigate(`/journey/course/${resume.id}`)}
      footer={finalTest}
      testId="course-continue"
    />
  ) : next ? (
    <ContinueCard
      label={`${level.completed ? 'Học tiếp' : 'Bắt đầu'} · ${level.cefr}`}
      title={next.title}
      meta={nextUnit ? `Chương ${nextUnit.order} · ${nextUnit.title}` : undefined}
      action={level.completed ? 'Học tiếp' : 'Học bài này'}
      icon={<PlayCircle className="size-5" />}
      onAction={() => navigate(`/journey/course/${next.id}`)}
      footer={finalTest}
      testId="course-continue"
    />
  ) : (
    <Card tone="success">
      <p className="text-body font-semibold text-success">Bạn đã học xong cấp {level.cefr}.</p>
    </Card>
  )

  return (
    <div className="space-y-3">
      <LibraryHeader
        tabs={tabs}
        continueCard={continueCard}
        search={{ value: q, onChange: setQ, placeholder: `Tìm bài trong ${level.cefr}…`, label: 'Tìm bài' }}
        chips={{ value: filter, options: FILTERS, onChange: setFilter, label: 'Trạng thái' }}
      />

      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-body-lg font-semibold">{level.title}</span>
              {level.cefr === course.recommendedLevel && <Chip tone="accent">trình độ của bạn</Chip>}
              {level.placed && (
                <Chip tone="success">
                  <Sparkles className="size-3" /> đã biết qua bài xếp lớp
                </Chip>
              )}
            </div>
          </div>
          <HelpButton title="Giáo trình hoạt động thế nào?">
            <p>
              Mỗi trình độ CEFR gồm nhiều chương, mỗi chương có vài bài. Mỗi bài là một phiên học ngắn; xong các bước là
              bài tự được đánh dấu.
            </p>
            <p>
              Biết rồi thì “Kiểm tra vượt bài”: đạt từ 80% thì cả chương được tính là đã học. Bài kiểm tra cuối cấp đạt
              thì cả cấp xong và từ vựng, ngữ pháp của bạn lên cấp kế.
            </p>
            <p>Bài thấp hơn trình độ xếp lớp được đánh dấu “đã biết”.</p>
            <p>
              {level.cefr}: {level.canDo ?? info.can}
            </p>
            <p>
              Cả giáo trình: đã học {course.completed}/{course.total} bài.
            </p>
          </HelpButton>
        </div>
        <div className="mt-2 flex justify-between text-caption text-muted">
          <span>Tiến độ {level.cefr}</span>
          <span className="font-mono">
            {level.completed}/{level.total}
          </span>
        </div>
        <ProgressBar className="mt-1" value={level.total ? level.completed / level.total : 0} />
      </Card>

      <div className="space-y-3">
        {units.length === 0 ? (
          <Empty>Không có bài nào khớp. Hãy đổi từ khóa hoặc chọn “Tất cả”.</Empty>
        ) : (
          units.map((u) => {
            const complete = u.completed === u.total
            return (
              <Card key={u.id} padding="none" tone={complete ? 'success' : null}>
                <div className="flex items-start gap-3 px-4 pt-3">
                  <div
                    className="flex size-11 shrink-0 items-center justify-center rounded-control bg-surface-2 text-subtitle font-normal"
                    aria-hidden
                  >
                    {u.icon ?? '📘'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-caption text-faint">Chương {u.order}</div>
                    <div className="font-semibold">{u.title}</div>
                    {u.description && <div className="text-caption text-muted">{u.description}</div>}
                  </div>
                  <div className="font-mono text-caption text-muted">
                    {Math.round((u.completed / Math.max(1, u.total)) * 100)}%
                  </div>
                </div>
                <div className="px-4">
                  <ProgressBar
                    className="mt-2"
                    value={u.total ? u.completed / u.total : 0}
                    tone={complete ? 'success' : 'accent'}
                  />
                </div>
                <ul className="mt-1">
                  {u.shown.map((l) => {
                    // Bài tiếp theo của cấp (PLAN UX 4.1, d-en-home-19): nền nhấn nhạt, biểu tượng phát, nhãn "Tiếp theo"
                    const isNext = next?.id === l.id
                    return (
                      <li key={l.id}>
                        <button
                          type="button"
                          onClick={() => navigate(`/journey/course/${l.id}`)}
                          className={cx(
                            'flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-2',
                            isNext && 'bg-accent/10',
                          )}
                          data-testid={isNext ? 'course-next-lesson' : undefined}
                        >
                          <LessonIcon status={l.status} next={isNext} />
                          <span
                            className={cx(
                              'min-w-0 flex-1 text-body',
                              l.completed && 'text-muted',
                              isNext && 'font-semibold',
                            )}
                          >
                            {l.title}
                          </span>
                          {isNext && <span className="shrink-0 text-caption font-semibold text-accent">Tiếp theo</span>}
                          <ChevronRight className="size-4 shrink-0 text-faint" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {u.testable && (
                  <div className="border-t border-line px-2 py-1">
                    <Button
                      variant="ghost"
                      className="w-full justify-start"
                      icon={<ShieldCheck className="size-4" />}
                      onClick={() => navigate(`/journey/test?unit=${encodeURIComponent(u.id)}`)}
                    >
                      Đã biết rồi? Kiểm tra vượt bài
                    </Button>
                  </div>
                )}
              </Card>
            )
          })
        )}
      </div>

      <p className="mt-6 text-center text-caption text-faint">
        {COURSE_ATTRIBUTION} · <span className="font-mono">{content.data.meta.source.replace(/^https?:\/\//, '')}</span>
      </p>
    </div>
  )
}
