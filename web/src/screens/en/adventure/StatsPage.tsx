// Tab Tiến độ (Thống kê chi tiết, desktop StatsPage): KPI, biểu đồ ngày, kỹ năng, xu hướng, lịch học, mục tiêu, hoạt động
import {
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  ClipboardCheck,
  Clock,
  Feather,
  Flag,
  GraduationCap,
  Headphones,
  Layers,
  Leaf,
  type LucideIcon,
  MessagesSquare,
  Mic,
  Repeat,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import { CEFR_LEVELS } from '@shared/content'
import { SKILLS } from '@shared/types'
import {
  BarChart,
  Button,
  Card,
  Chip,
  Empty,
  ListCard,
  ProgressBar,
  SectionTitle,
  Segmented,
  LoadingState,
  Stat,
} from '../../../components/ui'
import {
  activityRows,
  calendarOf,
  dailyMinutesOf,
  goalDone,
  goalsOf,
  recentActivity,
  statsOf,
  xpRows,
} from '../../../lib/en-path/adventure'
import {
  actionLabel,
  buildHeatmapWeeks,
  cefrFraction,
  cefrRingFraction,
  GOAL_METRIC_LABELS,
  groupByDay,
  heatmapRange,
  heatmapSummary,
  SKILL_LABELS,
  toPercentSeries,
} from '../../../lib/en-path/adventure-meta'
import { nextStep } from '../../../lib/en-path/journey'
import { useApp } from '../../../store'
import { HBarChart, Heatmap, LineChart, RadarChart } from './charts'

const HEATMAP_WEEKS = 18
const PAGE = 20
const fmt = (n: number, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: 0 })
const dm = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const weekday = (d: string) => WD[new Date(`${d}T12:00:00`).getDay()] ?? ''

const ACTION_ICONS: Record<string, LucideIcon> = {
  word_saved: Leaf,
  review_done: Repeat,
  lesson_completed: GraduationCap,
  listening_done: Headphones,
  speaking_done: Mic,
  reading_done: BookOpen,
  writing_submitted: Feather,
  grammar_done: Shield,
  cinema_scene: Clapperboard,
  story_completed: Clapperboard,
  tutor_message: MessagesSquare,
  assessment_done: ClipboardCheck,
}

const KIND_LABELS = { short: 'Ngắn hạn', long: 'Dài hạn', custom: 'Tự đặt' }

// Thẻ biểu đồ có tiêu đề
function ChartCard({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <Card className="mt-3 min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {subtitle && <span className="text-caption text-muted">{subtitle}</span>}
      </div>
      {children}
    </Card>
  )
}

// Nội dung tab Tiến độ của Tiếng Anh (PLAN UX 3.6): /stats mở trang này, /adventure/stats chuyển về /stats.
// period: khối số liệu theo ngày, tuần, tháng của trang Thống kê cũ, đặt cuối phần Hoạt động.
export default function StatsPage({ period }: { period?: ReactNode }) {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const [range, setRange] = useState<'7' | '30'>('7')
  const [shown, setShown] = useState(PAGE)
  const data = useMemo(() => {
    if (!cache) return null
    const now = new Date()
    const today = localDateKey(now)
    const acts = activityRows(cache)
    const xp = xpRows(cache)
    const goal = dailyMinutesOf(cache)
    const hr = heatmapRange(today, HEATMAP_WEEKS)
    const cols = buildHeatmapWeeks(today, HEATMAP_WEEKS, calendarOf(acts, xp, hr.from, hr.to), goal)
    return {
      stats: statsOf(cache, now),
      cols,
      summary: heatmapSummary(cols),
      goal,
      goals: goalsOf(cache),
      feed: recentActivity(acts, 500),
      next: nextStep(cache, now),
    }
  }, [cache])

  if (!data) return <LoadingState cards={3} />
  const s = data.stats
  const t = s.totals
  // Lần đầu (chưa có hoạt động nào): một câu giải thích và một hành động thay cho 10 ô số 0 (PLAN 3.7)
  const firstRun = t.xp === 0 && t.minutes === 0 && data.feed.length === 0
  const days = range === '7' ? s.last7 : s.last30
  const periodMinutes = days.reduce((a, d) => a + d.minutes, 0)
  const periodXp = days.reduce((a, d) => a + d.xp, 0)
  const activeInPeriod = days.filter((d) => d.minutes > 0 || d.xp > 0).length
  const label = (d: string) => (range === '7' ? weekday(d) : dm(d))
  const skillTotal = SKILLS.reduce((a, k) => a + (s.skillMinutes[k] ?? 0), 0)
  const accuracy = toPercentSeries(s.listeningAccuracy.map((p) => p.accuracy))
  const target = CEFR_LEVELS.indexOf('B2')
  const hours = t.minutes / 60
  const groups = groupByDay(
    data.feed.slice(0, shown).map((a) => ({ ...a })),
    (iso) => localDateKey(new Date(iso)),
  )
  const today = localDateKey()

  return (
    <div className="pb-6">
      <p className="mb-3 px-1 text-sm text-muted">
        Tiếng Anh của bạn tiến bộ ra sao – thời gian, XP, kỹ năng và thói quen, gộp từ mọi thiết bị.
      </p>

      <SectionTitle
        action={
          <Link to="/adventure" className="inline-flex min-h-11 items-center gap-1 px-1 text-sm text-accent">
            <Swords className="size-4" /> Phiêu lưu
          </Link>
        }
      >
        Tổng quan
      </SectionTitle>
      {firstRun ? (
        <Card className="flex flex-col items-start gap-3" data-testid="stats-first-run">
          <div>
            <h2 className="text-body-lg font-semibold">Chưa có số liệu</h2>
            <p className="mt-1 text-sm text-muted">
              Học 5 phút để thấy cột đầu tiên. Thời gian, XP và kỹ năng được ghi tự động, gộp từ mọi thiết bị.
            </p>
          </div>
          <Button variant="primary" onClick={() => navigate(data.next.route)}>
            Học 5 phút đầu tiên
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Stat
            label="Tổng XP"
            value={
              <span className="inline-flex items-center gap-1">
                <Sparkles className="size-4 text-accent" />
                {fmt(t.xp)}
              </span>
            }
            hint={`+${fmt(s.today.xp)} hôm nay`}
          />
          <Stat
            label="Thời gian học"
            value={
              <span className="inline-flex items-center gap-1">
                <Clock className="size-4 text-accent" />
                {hours >= 1 ? `${fmt(hours, 1)} giờ` : `${fmt(t.minutes)} phút`}
              </span>
            }
            hint={`${fmt(s.today.minutes, 1)} phút hôm nay`}
          />
          <Stat
            label="Ngày đã học"
            value={
              <span className="inline-flex items-center gap-1">
                <CalendarCheck className="size-4 text-accent" />
                {fmt(t.activeDays)}
              </span>
            }
          />
          <Stat label="Từ đã lưu" value={fmt(t.words)} />
          <Stat
            label="Lượt ôn"
            value={
              <span className="inline-flex items-center gap-1">
                <Layers className="size-4 text-accent" />
                {fmt(t.reviews)}
              </span>
            }
          />
          <Stat label="Bài nghe" value={fmt(t.listening)} />
          <Stat label="Bài đọc" value={fmt(t.reading)} />
          <Stat label="Bài viết" value={fmt(t.writing)} />
          <Stat label="Luyện nói" value={`${fmt(t.speakingMinutes)} phút`} />
          <Stat
            label="Truyện tương tác"
            value={fmt(t.cinemaScenes)}
            hint={`${fmt(t.storiesCompleted)} truyện đã xong`}
          />
        </div>
      )}

      <SectionTitle>Hoạt động</SectionTitle>
      <Segmented
        value={range}
        onChange={setRange}
        options={[
          { value: '7', label: '7 ngày' },
          { value: '30', label: '30 ngày' },
        ]}
      />
      <p className="mt-2 px-1 text-caption text-muted">
        {fmt(periodMinutes, 1)} phút · {fmt(periodXp)} XP · {activeInPeriod}/{days.length} ngày có học · trung bình{' '}
        {fmt(periodMinutes / Math.max(1, days.length), 1)} phút/ngày
      </p>
      <ChartCard title="Số phút mỗi ngày" subtitle={`Mục tiêu ${data.goal} phút`}>
        <BarChart
          data={days.map((d) => ({ label: label(d.date), value: d.minutes, highlight: d.minutes >= data.goal }))}
          format={(v) => `${fmt(v, 1)}`}
          showEvery={range === '7' ? 1 : 5}
        />
      </ChartCard>
      <ChartCard title="XP mỗi ngày">
        <BarChart
          data={days.map((d) => ({ label: label(d.date), value: d.xp, highlight: d.date === s.today.date }))}
          showEvery={range === '7' ? 1 : 5}
        />
      </ChartCard>
      {period}

      <SectionTitle>Kỹ năng</SectionTitle>
      {s.skillLevels.length === 0 ? (
        <Empty
          icon={<GraduationCap className="size-8" />}
          action={
            <Button variant="secondary" onClick={() => navigate('/journey')}>
              Làm bài xếp lớp
            </Button>
          }
        >
          Chưa có trình độ kỹ năng. Làm bài đánh giá đầu vào để xem trình độ từng kỹ năng.
        </Empty>
      ) : (
        <Card>
          <RadarChart
            title="Trình độ kỹ năng (CEFR)"
            rings={CEFR_LEVELS.map((c, i) => ({ label: c, value: cefrRingFraction(i) }))}
            targetRing={target}
            axes={s.skillLevels.map((l) => ({
              key: l.skill,
              label: SKILL_LABELS[l.skill],
              value: cefrFraction(l.cefr, l.score),
            }))}
          />
          <ul className="mt-2 space-y-3">
            {s.skillLevels.map((l) => {
              const idx = CEFR_LEVELS.indexOf(l.cefr)
              const reached = idx >= target
              return (
                <li key={l.skill}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2">
                      <Chip tone="accent">{l.cefr}</Chip>
                      {SKILL_LABELS[l.skill]}
                      {l.estimated && <span className="text-caption text-faint">ước lượng</span>}
                    </span>
                    <span className="font-mono text-caption text-muted">
                      {reached ? 'Đạt mục tiêu' : `${Math.round(l.score)}% tới ${CEFR_LEVELS[idx + 1] ?? 'C2'}`}
                    </span>
                  </div>
                  <ProgressBar value={l.score / 100} tone={reached ? 'success' : 'accent'} />
                </li>
              )
            })}
            <li className="text-caption text-faint">Mục tiêu: B2 ở mọi kỹ năng ≈ IELTS 6.5 (vòng nét đứt).</li>
          </ul>
        </Card>
      )}
      {/* Lần đầu các biểu đồ xu hướng đều trống: ẩn, thẻ đầu trang đã nói cần làm gì */}
      {!firstRun && (
        <>
          <ChartCard title="Thời gian theo kỹ năng" subtitle={`Tổng ${fmt(skillTotal)} phút`}>
            <HBarChart
              data={SKILLS.map((k) => ({
                key: k,
                label: SKILL_LABELS[k],
                value: s.skillMinutes[k] ?? 0,
                sub: skillTotal > 0 ? `${fmt(((s.skillMinutes[k] ?? 0) / skillTotal) * 100)}%` : undefined,
              })).sort((a, b) => b.value - a.value)}
              format={(v) => `${fmt(v)} phút`}
              empty="Học bất kỳ kỹ năng nào để xem thời gian của bạn phân bổ ra sao."
            />
          </ChartCard>

          <SectionTitle>Xu hướng kết quả</SectionTitle>
          <ChartCard title="Tốc độ đọc" subtitle="từ / phút">
            <LineChart
              title="Tốc độ đọc theo thời gian"
              data={s.readingWpm.map((p, i) => ({ key: `${p.date}-${i}`, label: dm(p.date), value: p.wpm }))}
              format={(v) => `${fmt(v)}`}
              empty="Đọc xong một bài để bắt đầu biểu đồ này."
            />
          </ChartCard>
          <ChartCard title="Độ chính xác khi nghe" subtitle="%">
            <LineChart
              title="Độ chính xác khi nghe theo thời gian"
              domain={[0, 100]}
              data={s.listeningAccuracy.map((p, i) => ({
                key: `${p.date}-${i}`,
                label: dm(p.date),
                value: accuracy[i] ?? 0,
              }))}
              format={(v) => `${fmt(v)}%`}
              empty="Hoàn thành một bài nghe để bắt đầu biểu đồ này."
            />
          </ChartCard>
          <ChartCard title="Điểm bài viết" subtitle="AI ước lượng, 0–10">
            <LineChart
              title="Điểm bài viết theo thời gian"
              domain={[0, 10]}
              data={s.writingScores.map((p, i) => ({ key: `${p.date}-${i}`, label: dm(p.date), value: p.score }))}
              format={(v) => fmt(v, 1)}
              empty="Nộp bài viết có nhận xét để bắt đầu biểu đồ này."
            />
          </ChartCard>
        </>
      )}

      <SectionTitle>Thói quen</SectionTitle>
      <Card>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Lịch học</h3>
          <span className="text-caption text-muted">
            {data.summary.activeDays} ngày · {fmt(data.summary.minutes)} phút / {HEATMAP_WEEKS} tuần
          </span>
        </div>
        <Heatmap cols={data.cols} title={`Lịch học ${HEATMAP_WEEKS} tuần gần đây`} />
        {data.summary.minutes === 0 && (
          <p className="mt-2 text-caption text-muted">Lịch sẽ được tô màu khi bạn học – mỗi ô là một ngày.</p>
        )}
      </Card>

      <SectionTitle>Mục tiêu</SectionTitle>
      {data.goals.length === 0 ? (
        <Empty
          icon={<Flag className="size-8" />}
          action={
            <Button variant="secondary" onClick={() => navigate('/journey/roadmap')}>
              Đặt mục tiêu
            </Button>
          }
        >
          Chưa có mục tiêu. Đặt mục tiêu trong Kế hoạch 12 tuần để theo dõi tại đây.
        </Empty>
      ) : (
        <ul className="space-y-2">
          {data.goals.map((g) => {
            const done = goalDone(g)
            const overdue = !done && g.targetDate !== null && g.targetDate < today
            return (
              <li key={g.key}>
                <Card>
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex min-w-0 items-start gap-2 text-sm font-medium">
                      {done ? (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                      ) : (
                        <Flag className="mt-0.5 size-4 shrink-0 text-accent" />
                      )}
                      {g.title}
                    </span>
                    <Chip tone={done ? 'success' : 'neutral'}>{KIND_LABELS[g.kind]}</Chip>
                  </div>
                  {g.metric !== 'none' && g.targetValue > 0 && (
                    <div className="mt-2">
                      <ProgressBar value={g.currentValue / g.targetValue} tone={done ? 'success' : 'accent'} />
                      <div className="mt-1 flex justify-between font-mono text-caption text-muted">
                        <span>
                          {fmt(g.currentValue)} / {fmt(g.targetValue)} {GOAL_METRIC_LABELS[g.metric] ?? ''}
                        </span>
                        <span>{fmt(Math.min(100, (g.currentValue / g.targetValue) * 100))}%</span>
                      </div>
                    </div>
                  )}
                  {g.targetDate && (
                    <div
                      className={`mt-2 flex items-center gap-1.5 text-caption ${overdue ? 'text-warning' : 'text-faint'}`}
                    >
                      <CalendarClock className="size-3.5" /> Hạn: {dm(g.targetDate)}/{g.targetDate.slice(0, 4)}
                    </div>
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      {groups.length > 0 && <SectionTitle>Hoạt động gần đây</SectionTitle>}
      {groups.length === 0 ? null : (
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.day}>
              <div className="mb-1 px-1 text-caption font-semibold text-muted">
                {g.day === today ? 'Hôm nay' : `${weekday(g.day)}, ${dm(g.day)}`}
              </div>
              <ListCard>
                {g.items.map((a) => {
                  const Icon = ACTION_ICONS[a.action] ?? Sparkles
                  return (
                    <div key={a.key} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{a.title || actionLabel(a.action)}</span>
                        <span className="block text-caption text-faint">
                          {actionLabel(a.action)} · {new Date(a.createdAt).toTimeString().slice(0, 5)}
                          {a.minutes > 0 ? ` · ${fmt(a.minutes, 1)} phút` : ''}
                        </span>
                      </span>
                      {a.xp > 0 && <span className="shrink-0 font-mono text-caption text-accent">+{a.xp} XP</span>}
                    </div>
                  )
                })}
              </ListCard>
            </div>
          ))}
          {data.feed.length > shown && (
            <Button className="w-full" onClick={() => setShown((n) => n + PAGE)}>
              Xem thêm
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
