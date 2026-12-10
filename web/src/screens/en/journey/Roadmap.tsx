// Kế hoạch 12 tuần (phần kế hoạch của JourneyPage desktop): AI/ngoại tuyến, dự báo, thói quen, ghi chú, kỹ năng, mục tiêu
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Compass,
  GraduationCap,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  WifiOff,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { LearningGoal } from '@shared/types'
import { localDateKey } from '@core/dates'
import { displayRoadmapText as rt } from '@core/roadmap'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  Empty,
  Input,
  ListCard,
  Notice,
  ProgressBar,
  SectionTitle,
  Sheet,
  Stat,
  cx,
} from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { aiRoadmap } from '../../../lib/en-path/journeyAi'
import {
  goalDeleteRow,
  goalRow,
  goalsOf,
  SKILL_VI,
  skillLevelsOf,
  type GoalDraft,
  type GoalView,
} from '../../../lib/en-path/journey'
import { loadLibrary } from '../../../lib/en-path/journeyContent'
import {
  buildRoadmap,
  roadmapInput,
  roadmapNotesRow,
  roadmapRows,
  roadmapView,
  weekStatusRow,
  type RoadmapAiOutput,
  type RoadmapView,
} from '../../../lib/en-path/journeyCore'
import { client, useApp } from '../../../store'
import { HelpButton, shortDate, SkillGrid, themeLabel, useLoad } from './parts'
import { NAMES } from '@shared/names'

const ROUTINE_VI: Record<string, string> = { ...SKILL_VI, cinema: 'Truyện', review: 'Ôn tập' }

export default function Roadmap() {
  usePageTitle(NAMES.english.plan12w.vi, { back: '/journey' })
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const library = useLoad(loadLibrary)
  const [generating, setGenerating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const autoRan = useRef(false)
  const today = localDateKey()
  const data = useMemo(() => roadmapView(cache, today), [cache, today])
  const skills = useMemo(() => skillLevelsOf(cache), [cache])

  const generate = async (useAi: boolean) => {
    if (!library.data) return
    setGenerating(true)
    setNotice(null)
    const input = roadmapInput(useApp.getState().cache, library.data.grammar)
    let ai: RoadmapAiOutput | null = null
    if (useAi)
      try {
        ai = await aiRoadmap(client, input)
      } catch (e) {
        setNotice(`Đã tạo kế hoạch không cần mạng. ${aiErrorText(e)}`)
      }
    const built = buildRoadmap(input, ai)
    commit(roadmapRows(useApp.getState().cache, built, new Date()).rows)
    setGenerating(false)
  }

  // ?generate=1 (từ onboarding / bài xếp lớp): tự tạo bằng AI một lần
  useEffect(() => {
    if (params.get('generate') !== '1' || autoRan.current || !library.data) return
    autoRan.current = true
    setParams({}, { replace: true })
    void generate(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, library.data])

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Button icon={<GraduationCap className="size-4" />} onClick={() => navigate('/journey/course')}>
          Giáo trình
        </Button>
        <Button icon={<Compass className="size-4" />} onClick={() => navigate('/journey/assessment')}>
          Bài xếp lớp
        </Button>
      </div>

      {notice && (
        <div className="mt-3">
          <Notice tone="warning">{notice}</Notice>
        </div>
      )}
      {library.error && (
        <div className="mt-3">
          <Notice tone="danger">
            {library.error}{' '}
            <button type="button" className="font-semibold text-accent" onClick={library.reload}>
              Thử lại
            </button>
          </Notice>
        </div>
      )}

      <div className="mt-3">
        {generating || params.get('generate') === '1' ? (
          <Card padding="lg" className="flex flex-col items-center gap-3 text-center">
            <Compass className="size-10 animate-spin text-accent [animation-duration:6s]" />
            <div className="font-display text-lg font-semibold">Đang soạn kế hoạch 12 tuần của bạn…</div>
            <p className="max-w-sm text-sm text-muted">
              Đang xem trình độ, mục tiêu và sở thích của bạn để lên kế hoạch 12 tuần tới.
            </p>
          </Card>
        ) : !data ? (
          <Empty
            icon={<Sparkles className="size-8" />}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  variant="primary"
                  icon={<Sparkles className="size-4" />}
                  disabled={!library.data}
                  onClick={() => void generate(true)}
                >
                  Tạo kế hoạch
                </Button>
                <Button
                  icon={<WifiOff className="size-4" />}
                  disabled={!library.data}
                  onClick={() => void generate(false)}
                >
                  Tạo không cần mạng
                </Button>
              </div>
            }
          >
            Chưa có kế hoạch 12 tuần. Tạo kế hoạch dựa trên trình độ, mục tiêu và sở thích: có mạng thì AI soạn, ngoại
            tuyến thì dùng bộ quy tắc đã kiểm chứng.
          </Empty>
        ) : (
          <RoadmapContent data={data} canRegenerate={!!library.data} onRegenerate={(ai) => void generate(ai)} />
        )}
      </div>

      <SectionTitle>Trình độ từng kỹ năng</SectionTitle>
      <SkillGrid skills={skills} />

      <GoalsPanel />
    </div>
  )
}

function RoadmapContent({
  data,
  canRegenerate,
  onRegenerate,
}: {
  data: RoadmapView
  canRegenerate: boolean
  onRegenerate: (useAi: boolean) => void
}) {
  const [confirm, setConfirm] = useState(false)
  const s = data.summary
  const p = s.projection
  return (
    <div>
      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-caption text-faint">
              {data.source === 'ai' ? (
                <Chip tone="accent">AI soạn</Chip>
              ) : (
                <Chip>
                  <WifiOff className="size-3" /> Soạn theo quy tắc
                </Chip>
              )}
              <span>Bắt đầu {shortDate(data.startDate)}</span>
            </div>
            <h1 className="mt-2 font-display text-lg font-semibold leading-snug">
              {rt(s.headline) || NAMES.english.plan12w.vi}
            </h1>
          </div>
          <button
            type="button"
            aria-label="Tạo lại kế hoạch"
            disabled={!canRegenerate}
            onClick={() => setConfirm(true)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2 disabled:opacity-40"
          >
            <RefreshCw className="size-5" />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat label="Hiện tại" value={p.currentCefr} />
          <Stat label="Mục tiêu" value={p.targetCefr} />
          <Stat label="Số giờ cần" value={p.hoursNeeded} hint="giờ học có hướng dẫn" />
          <Stat label="Thời gian ước tính" value={p.estimatedWeeks ? `${p.estimatedWeeks} tuần` : 'Đã đạt!'} />
        </div>
        {p.note && <p className="mt-2 text-caption leading-relaxed text-faint">{rt(p.note)}</p>}
        {s.milestones.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {s.milestones.map((m) => (
              <Chip key={`${m.title}-${m.week}`} tone={m.week <= data.currentWeek ? 'success' : 'neutral'}>
                {m.cefr ? `${m.cefr} · ` : ''}
                {rt(m.title)} · tuần {m.week}
              </Chip>
            ))}
          </div>
        )}
      </Card>

      {s.prioritySkills.length > 0 && (
        <Card className="mt-3">
          <div className="mb-2 text-footnote font-semibold text-muted">Kỹ năng ưu tiên</div>
          <div className="flex flex-wrap gap-1.5">
            {s.prioritySkills.map((k) => (
              <Chip key={k} tone="accent">
                {SKILL_VI[k]}
              </Chip>
            ))}
          </div>
          {s.interestThemes.length > 0 && (
            <>
              <div className="mb-2 mt-4 text-footnote font-semibold text-muted">Chủ đề</div>
              <div className="flex flex-wrap gap-1.5">
                {s.interestThemes.map((t) => (
                  <Chip key={t}>{rt(themeLabel(t))}</Chip>
                ))}
              </div>
            </>
          )}
        </Card>
      )}

      {s.dailyRoutine.length > 0 && (
        <Card className="mt-3">
          <div className="mb-2 flex items-center gap-2 text-footnote font-semibold text-muted">
            <Clock className="size-4" /> Thói quen mỗi ngày
          </div>
          <ul className="space-y-2">
            {s.dailyRoutine.map((r, i) => (
              <li key={`${r.skill}-${i}`} className="flex items-start gap-2 text-sm">
                <span className="w-16 shrink-0 font-mono text-caption text-accent">{r.minutes} phút</span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{ROUTINE_VI[r.skill] ?? r.skill}</span>
                  <span className="block text-caption text-muted">{rt(r.activity)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(s.shortTermGoals.length > 0 || s.longTermGoals.length > 0) && (
        <div className="mt-3 grid gap-3">
          <GoalList title="Mục tiêu ngắn hạn" items={s.shortTermGoals} />
          <GoalList title="Mục tiêu dài hạn" items={s.longTermGoals} />
        </div>
      )}

      <NotesCard data={data} />

      <SectionTitle
        action={
          <HelpButton title={NAMES.english.plan12w.vi}>
            <p>
              Mỗi tuần có chủ đề, kỹ năng trọng tâm và các mục tiêu cụ thể. Kế hoạch hằng ngày ưu tiên kỹ năng của tuần
              hiện tại.
            </p>
            <p>
              Đánh dấu tuần đã xong khi bạn hoàn thành phần lớn mục tiêu. Tuần đã qua mà chưa xong sẽ hiện “cần bắt
              kịp”.
            </p>
          </HelpButton>
        }
      >
        Các tuần
      </SectionTitle>
      <WeekTimeline data={data} />

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Tạo lại kế hoạch 12 tuần?">
        <div className="space-y-3 px-4 pb-4">
          <p className="text-sm text-muted">
            Kế hoạch mới thay cho kế hoạch hiện tại (ghi chú của bạn được giữ lại). Kế hoạch cũ vẫn được lưu trên máy
            tính.
          </p>
          <Button
            size="lg"
            variant="primary"
            className="w-full"
            onClick={() => {
              setConfirm(false)
              onRegenerate(true)
            }}
          >
            Tạo lại bằng AI
          </Button>
          <Button
            size="lg"
            className="w-full"
            onClick={() => {
              setConfirm(false)
              onRegenerate(false)
            }}
          >
            Tạo lại không cần mạng
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

function GoalList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <Card>
      <div className="mb-2 text-footnote font-semibold text-muted">{title}</div>
      <ul className="space-y-1.5">
        {items.map((g) => (
          <li key={g} className="flex items-start gap-2 text-sm">
            <Target className="mt-0.5 size-4 shrink-0 text-accent" />
            {rt(g)}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function WeekTimeline({ data }: { data: RoadmapView }) {
  const commit = useApp((s) => s.commit)
  const [open, setOpen] = useState<string | null>(() => data.weeks.find((w) => w.status === 'current')?.key ?? null)
  const toggle = (key: string, done: boolean) => {
    const row = weekStatusRow(useApp.getState().cache, key, done ? 'upcoming' : 'done', new Date())
    if (row) commit([row])
  }
  return (
    <>
      {data.currentWeek > data.weeks.length && (
        <div className="mb-2">
          <Notice>Đã hết kế hoạch 12 tuần – hãy tạo kế hoạch mới!</Notice>
        </div>
      )}
      <ListCard>
        {data.weeks.map((w) => {
          const done = w.status === 'done'
          const current = w.status === 'current'
          const behind = !done && w.weekIndex < data.currentWeek
          const expanded = open === w.key
          return (
            <div key={w.key} className={cx(current && 'bg-accent/5')}>
              <div className="flex items-center gap-1 pr-1">
                <button
                  type="button"
                  aria-label={done ? 'Đánh dấu tuần chưa xong' : 'Đánh dấu tuần đã xong'}
                  onClick={() => toggle(w.key, done)}
                  className="inline-flex size-12 shrink-0 items-center justify-center active:bg-surface-2"
                >
                  {done ? (
                    <CheckCircle2 className="size-6 text-success" />
                  ) : (
                    <Circle className={cx('size-6', current ? 'text-accent' : 'text-faint')} />
                  )}
                </button>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : w.key)}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5 text-caption text-faint">
                      Tuần {w.weekIndex}
                      {current && <Chip tone="accent">tuần này</Chip>}
                      {behind && <Chip tone="warning">cần bắt kịp</Chip>}
                    </span>
                    <span className={cx('block truncate text-body font-medium', done && 'text-muted')}>
                      {rt(w.theme)}
                    </span>
                  </span>
                  <ChevronDown
                    className={cx('size-4 shrink-0 text-faint transition-transform', expanded && 'rotate-180')}
                  />
                </button>
              </div>
              {expanded && (
                <div className="px-4 pb-3 pl-12">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {w.focusSkills.map((k) => (
                      <Chip key={k} tone="accent">
                        {SKILL_VI[k]}
                      </Chip>
                    ))}
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-sm text-muted">
                    {w.objectives.map((o) => (
                      <li key={o}>{rt(o)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )
        })}
      </ListCard>
    </>
  )
}

function NotesCard({ data }: { data: RoadmapView }) {
  const commit = useApp((s) => s.commit)
  const [notes, setNotes] = useState(data.userNotes)
  const [saved, setSaved] = useState(false)
  useEffect(() => setNotes(data.userNotes), [data.key, data.userNotes])
  const dirty = notes !== data.userNotes
  return (
    <Card className="mt-3">
      <div className="mb-2 flex items-center gap-2 text-footnote font-semibold text-muted">
        <NotebookPen className="size-4" /> Ghi chú của tôi
      </div>
      <textarea
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value)
          setSaved(false)
        }}
        rows={3}
        maxLength={5000}
        placeholder="Ghi lại điều bạn muốn nhớ về kế hoạch…"
        className="w-full rounded-control border border-line bg-surface-2 p-3 text-base text-text outline-none placeholder:text-faint focus:border-accent"
      />
      <div className="mt-2 flex items-center justify-end gap-3">
        {saved && <span className="text-caption text-success">Đã lưu ghi chú</span>}
        <Button
          disabled={!dirty}
          onClick={() => {
            const row = roadmapNotesRow(useApp.getState().cache, data.key, notes, new Date())
            if (row) commit([row])
            setSaved(true)
          }}
        >
          Lưu
        </Button>
      </div>
    </Card>
  )
}

const METRIC_VI: Record<LearningGoal['metric'], string> = {
  minutes: 'phút',
  words: 'từ',
  lessons: 'bài học',
  xp: 'XP',
  none: '',
}
const KIND_VI: Record<LearningGoal['kind'], string> = { short: 'ngắn hạn', long: 'dài hạn', custom: 'tùy chỉnh' }
const EMPTY_GOAL: GoalDraft = {
  kind: 'short',
  title: '',
  metric: 'minutes',
  targetValue: 300,
  targetDate: null,
  status: 'active',
}

// Mục tiêu của tôi (GoalsPanel của desktop): thêm, sửa, đánh dấu đạt, xóa
function GoalsPanel() {
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const goals = useMemo(() => goalsOf(cache), [cache])
  const [editing, setEditing] = useState<GoalDraft | null>(null)
  const [deleting, setDeleting] = useState<GoalView | null>(null)

  const save = () => {
    if (!editing || !editing.title.trim()) return
    commit([goalRow(useApp.getState().cache, editing, new Date())])
    setEditing(null)
  }
  const toggleDone = (g: GoalView) =>
    commit([goalRow(useApp.getState().cache, { ...g, status: g.status === 'done' ? 'active' : 'done' }, new Date())])

  return (
    <>
      <SectionTitle
        action={
          <Button
            size="sm"
            variant="ghost"
            icon={<Plus className="size-4" />}
            onClick={() => setEditing({ ...EMPTY_GOAL })}
          >
            Thêm
          </Button>
        }
      >
        Mục tiêu của tôi
      </SectionTitle>
      {goals.length === 0 ? (
        <Empty icon={<Target className="size-8" />}>
          Chưa có mục tiêu. Nhấn “Thêm” để đặt mục tiêu như “Học 300 từ mới”; tiến độ được đếm tự động từ hoạt động của
          bạn.
        </Empty>
      ) : (
        <ListCard>
          {goals.map((g) => {
            const done = g.status === 'done'
            const pct = g.targetValue > 0 ? Math.min(1, g.currentValue / g.targetValue) : done ? 1 : 0
            return (
              <div key={g.key} className="flex items-start gap-1 py-2 pr-1">
                <button
                  type="button"
                  aria-label={done ? 'Đánh dấu đang thực hiện' : 'Đánh dấu đã đạt'}
                  onClick={() => toggleDone(g)}
                  className="inline-flex size-11 shrink-0 items-center justify-center active:bg-surface-2"
                >
                  {done ? <CheckCircle2 className="size-6 text-success" /> : <Circle className="size-6 text-faint" />}
                </button>
                <div className="min-w-0 flex-1 py-1">
                  <div className={cx('text-body', done && 'text-muted line-through')}>{g.title}</div>
                  <div className="mt-0.5 text-caption text-faint">
                    {KIND_VI[g.kind]}
                    {g.targetDate ? ` · hạn ${shortDate(g.targetDate)}` : ''}
                  </div>
                  {g.metric !== 'none' && (
                    <>
                      <ProgressBar className="mt-1.5" value={pct} tone={done ? 'success' : 'accent'} />
                      <div className="mt-1 font-mono text-caption text-faint">
                        {Math.round(g.currentValue)}/{g.targetValue} {METRIC_VI[g.metric]}
                      </div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Sửa"
                  onClick={() =>
                    setEditing({
                      key: g.key,
                      kind: g.kind,
                      title: g.title,
                      metric: g.metric,
                      targetValue: g.targetValue,
                      targetDate: g.targetDate,
                      status: g.status,
                    })
                  }
                  className="inline-flex size-11 shrink-0 items-center justify-center text-muted active:bg-surface-2"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Xóa"
                  onClick={() => setDeleting(g)}
                  className="inline-flex size-11 shrink-0 items-center justify-center text-muted active:bg-surface-2"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            )
          })}
        </ListCard>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.key ? 'Sửa mục tiêu' : 'Mục tiêu mới'}>
        {editing && (
          <div className="space-y-3 px-4 pb-4">
            <Input
              label="Mục tiêu"
              value={editing.title}
              maxLength={200}
              placeholder="VD: Học 300 từ mới"
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
            />
            <label className="block">
              <span className="mb-1.5 block text-footnote text-muted">Loại</span>
              <select
                value={editing.kind}
                onChange={(e) => setEditing({ ...editing, kind: e.target.value as LearningGoal['kind'] })}
                className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-body-lg text-text"
              >
                <option value="short">Ngắn hạn</option>
                <option value="long">Dài hạn</option>
                <option value="custom">Tùy chỉnh</option>
              </select>
            </label>
            <Input
              label="Hạn (tùy chọn)"
              type="date"
              value={editing.targetDate ?? ''}
              onChange={(e) => setEditing({ ...editing, targetDate: e.target.value || null })}
            />
            <label className="block">
              <span className="mb-1.5 block text-footnote text-muted">Theo dõi (tự động đếm từ hoạt động của bạn)</span>
              <select
                value={editing.metric}
                onChange={(e) => setEditing({ ...editing, metric: e.target.value as LearningGoal['metric'] })}
                className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-body-lg text-text"
              >
                <option value="minutes">Số phút học</option>
                <option value="words">Số từ đã lưu</option>
                <option value="lessons">Số bài hoàn thành</option>
                <option value="xp">XP</option>
                <option value="none">Không (tự đánh dấu)</option>
              </select>
            </label>
            {editing.metric !== 'none' && (
              <Input
                label="Chỉ tiêu"
                type="number"
                inputMode="numeric"
                min={1}
                value={editing.targetValue}
                onChange={(e) => setEditing({ ...editing, targetValue: Math.max(0, Number(e.target.value) || 0) })}
              />
            )}
            <div className="flex gap-2 pt-1">
              <Button size="lg" variant="ghost" onClick={() => setEditing(null)}>
                Hủy
              </Button>
              <Button size="lg" variant="primary" className="flex-1" disabled={!editing.title.trim()} onClick={save}>
                Lưu
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!deleting} onClose={() => setDeleting(null)} title="Xóa mục tiêu?">
        <div className="space-y-3 px-4 pb-4">
          <p className="text-sm text-muted">“{deleting?.title}” sẽ bị xóa trên mọi thiết bị.</p>
          <div className="flex gap-2">
            <Button size="lg" variant="ghost" onClick={() => setDeleting(null)}>
              Hủy
            </Button>
            <Button
              size="lg"
              variant="danger"
              className="flex-1"
              onClick={() => {
                if (deleting) commit([goalDeleteRow(useApp.getState().cache, deleting.key, new Date())])
                setDeleting(null)
              }}
            >
              Xóa
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  )
}
