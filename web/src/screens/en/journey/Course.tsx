// Giáo trình Sprigo A1 → C2 (CoursePage của desktop): cấp độ, unit, bài, kiểm tra vượt bài và cuối cấp
import { CheckCircle2, ChevronRight, Circle, PlayCircle, Search, ShieldCheck, Sparkles, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, Empty, ErrorState, LoadingState, ProgressBar } from '../../../components/ui'
import { loadSyllabus } from '../../../lib/en-path/journeyContent'
import { COURSE_ATTRIBUTION, courseOverview, type CourseLessonStatus } from '../../../lib/en-path/journeyCore'
import { useApp } from '../../../store'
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

  return (
    <div>
      <Card className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Giáo trình A1 → C2</div>
          <p className="text-caption text-muted">
            Mỗi bài là một phiên học ngắn; xong các bước là bài tự được đánh dấu.
          </p>
        </div>
        <div className="text-right">
          <div className="font-mono text-lg font-semibold">
            {course.completed}/{course.total}
          </div>
          <div className="text-caption text-faint">bài đã học</div>
        </div>
        <HelpButton title="Giáo trình hoạt động thế nào?">
          <p>Mỗi trình độ CEFR gồm nhiều chương, mỗi chương có vài bài với mẫu câu, từ vựng và hoạt động luyện tập.</p>
          <p>
            Biết rồi thì “Kiểm tra vượt bài”: đạt từ 80% thì cả chương được tính là đã học. Bài kiểm tra cuối cấp đạt
            thì cả cấp xong và từ vựng, ngữ pháp của bạn lên cấp kế.
          </p>
          <p>Bài thấp hơn trình độ xếp lớp được đánh dấu “đã biết”.</p>
        </HelpButton>
      </Card>

      <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Cấp độ">
        {course.levels.map((l) => (
          <button
            key={l.cefr}
            type="button"
            role="tab"
            aria-selected={l.cefr === level.cefr}
            onClick={() => setParams({ level: l.cefr }, { replace: true })}
            className={cx(
              'flex h-11 shrink-0 items-center gap-1.5 rounded-control border px-3.5 font-mono text-sm',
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

      <Card className="mt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-lg font-semibold">{level.title}</span>
          {level.cefr === course.recommendedLevel && <Chip tone="accent">trình độ của bạn</Chip>}
          {level.placed && (
            <Chip tone="success">
              <Sparkles className="size-3" /> đã biết qua bài xếp lớp
            </Chip>
          )}
        </div>
        <p className="mt-2 text-sm text-muted">{level.canDo ?? info.can}</p>
        {level.canDo && <p className="mt-1 text-caption text-faint">{info.can}</p>}
        <div className="mt-3 flex justify-between text-caption text-muted">
          <span>Tiến độ</span>
          <span className="font-mono">
            {level.completed}/{level.total}
          </span>
        </div>
        <ProgressBar className="mt-1" value={level.total ? level.completed / level.total : 0} />
        <div className="mt-3 grid gap-2">
          {next && (
            <Button variant="primary" onClick={() => navigate(`/journey/course/${next.id}`)}>
              {level.completed ? 'Học tiếp' : 'Bắt đầu cấp độ'} <ChevronRight className="size-4" />
            </Button>
          )}
          {level.completed < level.total && (
            <Button icon={<Trophy className="size-4" />} onClick={() => navigate(`/journey/test?level=${level.cefr}`)}>
              Kiểm tra cuối cấp {level.cefr}
            </Button>
          )}
        </div>
      </Card>

      <div className="mt-3 flex h-11 items-center gap-2 rounded-control border border-line bg-surface-2 px-3">
        <Search className="size-4 shrink-0 text-faint" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Tìm bài trong ${level.cefr}…`}
          aria-label="Tìm bài"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-faint"
        />
      </div>
      <div className="mt-2 flex gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cx(
              'min-h-11 rounded-full border px-3 text-sm',
              filter === f.value ? 'border-accent bg-accent/10 font-semibold' : 'border-line text-muted',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-3">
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
