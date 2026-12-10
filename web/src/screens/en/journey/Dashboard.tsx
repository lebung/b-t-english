// Hành trình (DashboardPage của desktop): kế hoạch hôm nay, kỹ năng, tiếp tục học, nhiệm vụ, tuần này
import {
  ArrowRight,
  CalendarCheck2,
  Compass,
  GraduationCap,
  History,
  Layers,
  Lightbulb,
  Map as MapIcon,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import type { GeneratedQuest } from '@core/game'
import { usePageTitle } from '../../../components/Page'
import {
  BarChart,
  Button,
  Card,
  Chip,
  Empty,
  ListCard,
  Notice,
  ProgressBar,
  SectionTitle,
  Spinner,
} from '../../../components/ui'
import { activityRows as actRows, dailyMinutesOf, questsOf, statsOf, xpRows } from '../../../lib/en-path/adventure'
import { phoneRoute } from '../../../lib/en-path/adventure-meta'
import {
  assessmentHistory,
  autoCompleteRows,
  continueItem,
  planItems,
  planStatusRows,
  profileOf,
  roadmapBrief,
  skillLevelsOf,
  summarizePlan,
  tipForDate,
  type PlanStatus,
} from '../../../lib/en-path/journey'
import { loadLibrary, loadSyllabus } from '../../../lib/en-path/journeyContent'
import { createPlanRows } from '../../../lib/en-path/journeyCore'
import { buildDeck, countDue } from '../../../lib/review'
import { kv, useApp } from '../../../store'
import { CefrChip, HelpButton, ModuleIcon, moduleLabel, PlanList, shortDate, SkillGrid, useLoad } from './parts'
import { NAMES } from '@shared/names'

const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

// Nhiệm vụ ngày đã chốt ở màn Phiêu lưu (chỉ đọc để hai màn khớp nhau)
function pinnedDaily(userId: string | null, today: string): GeneratedQuest[] | null {
  try {
    const v = JSON.parse(kv.get(`lq.adventure.daily.${userId ?? 'anon'}`) ?? 'null') as {
      day?: string
      quests?: GeneratedQuest[]
    } | null
    return v?.day === today && Array.isArray(v.quests) ? v.quests : null
  } catch {
    return null
  }
}

export default function Dashboard() {
  usePageTitle(NAMES.english.journey.vi, { back: '/' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const userId = useApp((s) => s.userId)
  const commit = useApp((s) => s.commit)
  const syncing = useApp((s) => s.syncing)
  const library = useLoad(loadLibrary)
  const course = useLoad(loadSyllabus)
  const tried = useRef<string | null>(null)
  const today = localDateKey()

  const data = useMemo(() => {
    if (!cache) return null
    const now = new Date()
    const date = localDateKey(now)
    const due = countDue(buildDeck(cache, now), now)
    const acts = actRows(cache)
    const levels = skillLevelsOf(cache)
    return {
      now,
      due,
      profile: profileOf(cache),
      plan: summarizePlan(date, planItems(cache, date)),
      skills: levels,
      cont: continueItem(cache),
      roadmap: roadmapBrief(cache, date),
      lastAssessment: assessmentHistory(cache)[0] ?? null,
      quests: questsOf(acts, xpRows(cache), {
        now,
        dailyMinutes: dailyMinutesOf(cache),
        dueCards: due,
        levels,
        pinnedDaily: pinnedDaily(userId, date),
      }).daily,
      week: statsOf(cache, now).last7,
    }
  }, [cache, userId])

  // Tạo kế hoạch hôm nay khi đã đồng bộ ít nhất một lần (tránh trùng với máy tính)
  const synced = !!cache?.lastPullAt
  const hasPlan = !!data?.plan.lessons.length
  useEffect(() => {
    if (!synced || hasPlan || !library.data || !course.data || !data || tried.current === today) return
    tried.current = today
    const rows = createPlanRows(
      useApp.getState().cache,
      { library: library.data.items, syllabus: course.data.syllabus, voa: library.data.voa },
      data.due,
      new Date(),
    )
    if (rows.length) commit(rows)
  }, [synced, hasPlan, library.data, course.data, data, commit, today])

  // Mục đã làm ở module khác hôm nay: tự đánh dấu xong
  useEffect(() => {
    if (!data) return
    const rows = autoCompleteRows(useApp.getState().cache, new Date(), data.due)
    if (rows.length) commit(rows)
  }, [data, commit])

  if (!data)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    )

  const setStatus = (key: string, status: PlanStatus) => {
    const { rows } = planStatusRows(useApp.getState().cache, key, status, new Date())
    if (rows.length) commit(rows)
  }

  const { plan, profile } = data
  const active = plan.lessons.filter((l) => l.status !== 'skipped')
  const allDone = plan.doneCount > 0 && plan.doneCount === active.length
  const tip = tipForDate(today)

  return (
    <div>
      <Card>
        <div className="flex items-center gap-2 text-footnote text-muted">
          <span className="flex-1">
            {profile.displayName ? `Chào ${profile.displayName}` : 'Hành trình tiếng Anh của bạn'}
          </span>
          <button
            type="button"
            onClick={() => navigate('/journey/onboarding')}
            className="-my-2 inline-flex min-h-11 items-center px-2 text-accent"
          >
            Sửa hồ sơ
          </button>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Trình độ</span>
          <CefrChip level={profile.overallCefr ?? data.skills[0]?.cefr ?? 'A1'} />
          <ArrowRight className="size-3.5 text-faint" />
          <span className="text-muted">mục tiêu</span>
          <CefrChip level={profile.targetCefr} tone="success" />
          {profile.targetIelts ? <Chip tone="accent">IELTS {profile.targetIelts.toFixed(1)}</Chip> : null}
          <span className="ml-auto text-caption text-faint">{profile.dailyMinutes} phút/ngày</span>
        </div>
      </Card>

      {!synced && (
        <div className="mt-3">
          {/* Chỉ nói "đang đồng bộ" khi đang chạy thật; mất mạng hay lỗi đã có dải báo của khung app (PLAN UX 3.5) */}
          <Notice>
            {syncing
              ? 'Đang đồng bộ lần đầu. Kế hoạch hôm nay sẽ được tạo sau khi đồng bộ xong.'
              : 'Kế hoạch hôm nay sẽ được tạo sau lần đồng bộ đầu tiên.'}
          </Notice>
        </div>
      )}

      {(!data.lastAssessment || !data.roadmap) && (
        <div className="mt-3 space-y-2">
          {!data.lastAssessment && (
            <Card tone="accent" className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
                <Compass className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">Làm bài xếp lớp</div>
                <p className="text-caption text-muted">Khoảng 15 phút, xếp trình độ từng kỹ năng.</p>
              </div>
              <Button variant="primary" onClick={() => navigate('/journey/assessment')}>
                Làm
              </Button>
            </Card>
          )}
          {!data.roadmap && (
            <Card className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-surface-2 text-accent">
                <MapIcon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">Tạo kế hoạch 12 tuần</div>
                <p className="text-caption text-muted">Theo mục tiêu và sở thích của bạn.</p>
              </div>
              <Button onClick={() => navigate('/journey/roadmap?generate=1')}>Tạo</Button>
            </Card>
          )}
        </div>
      )}

      <SectionTitle
        action={
          data.roadmap?.weekTheme ? (
            <Chip tone="accent" className="max-w-[55%] truncate">
              <CalendarCheck2 className="size-3" /> Tuần {data.roadmap.currentWeek} · {data.roadmap.weekTheme}
            </Chip>
          ) : undefined
        }
      >
        Kế hoạch hôm nay
      </SectionTitle>
      {plan.lessons.length ? (
        <>
          <div className="mb-2 px-1">
            <div className="flex items-baseline justify-between text-caption text-muted">
              <span>
                Đã xong {plan.doneCount}/{active.length}
              </span>
              <span>khoảng {plan.totalMinutes} phút</span>
            </div>
            <ProgressBar
              className="mt-1.5"
              value={active.length ? plan.doneCount / active.length : 0}
              tone={allDone ? 'success' : 'accent'}
            />
          </div>
          <PlanList lessons={plan.lessons} pending={null} onStatus={setStatus} />
          {allDone && (
            <div className="mt-2 flex items-center gap-3 rounded-card border border-success/30 bg-success/10 p-3 text-sm">
              <Trophy className="size-5 shrink-0 text-success" />
              Hoàn thành kế hoạch! Luyện thêm bây giờ là điểm cộng.
            </div>
          )}
          <p className="mt-2 px-1 text-caption text-faint">
            Chạm vào bài để học. Nút tròn đánh dấu xong; mục đã làm ở mảng khác hôm nay sẽ tự được ghi nhận.
          </p>
        </>
      ) : library.error || course.error ? (
        <Card>
          <p className="text-sm text-muted">{library.error ?? course.error}</p>
          <Button
            className="mt-3"
            onClick={() => {
              library.reload()
              course.reload()
            }}
          >
            Thử lại
          </Button>
        </Card>
      ) : synced && (!library.data || !course.data) ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : (
        <Empty
          icon={<Sparkles className="size-8" />}
          action={<Button onClick={() => navigate('/journey/course')}>Vào giáo trình</Button>}
        >
          Chưa có bài nào hôm nay. Vào giáo trình để chọn bài bạn thích.
        </Empty>
      )}

      <Card className="mt-3 flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
          <GraduationCap className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Giáo trình A1 → C2</div>
          <p className="text-caption text-muted">Đủ các chương, kiểm tra vượt bài và cuối trình độ.</p>
        </div>
        <Button onClick={() => navigate('/journey/course')}>Mở</Button>
      </Card>

      <SectionTitle
        action={
          <Button size="sm" variant="ghost" onClick={() => navigate('/journey/assessment')}>
            {data.lastAssessment ? 'Kiểm tra lại' : 'Làm bài xếp lớp'}
          </Button>
        }
      >
        Kỹ năng của bạn
      </SectionTitle>
      <SkillGrid skills={data.skills} />

      <div className="mt-3 grid gap-3">
        <Card>
          <div className="mb-2 flex items-center gap-2 text-footnote font-semibold text-muted">
            <History className="size-4" /> Tiếp tục từ lần trước
          </div>
          {data.cont ? (
            <button
              type="button"
              onClick={() => data.cont && navigate(data.cont.route)}
              className="flex min-h-12 w-full items-center gap-3 rounded-control text-left active:bg-surface-2"
            >
              <ModuleIcon module={data.cont.module} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{data.cont.title}</span>
                <span className="text-caption text-faint">
                  {moduleLabel(data.cont.module)} · {shortDate(data.cont.at)}
                </span>
              </span>
              <ArrowRight className="size-4 text-faint" />
            </button>
          ) : (
            <p className="text-sm text-faint">Bài học gần đây của bạn sẽ hiện ở đây.</p>
          )}
        </Card>
        <Card>
          <div className="mb-2 flex items-center gap-2 text-footnote font-semibold text-muted">
            <Lightbulb className="size-4 text-warning" /> Mẹo hôm nay
          </div>
          <p className="text-sm leading-relaxed">{tip.vi}</p>
          <p className="mt-1 text-caption italic text-faint">{tip.en}</p>
        </Card>
      </div>

      <Card className="mt-3 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-control bg-success/15 text-success">
          <Layers className="size-5" />
        </span>
        <div className="flex-1">
          <div className="font-mono text-title font-semibold">{data.due}</div>
          <div className="text-caption text-muted">thẻ cần ôn</div>
        </div>
        <Button
          variant={data.due > 0 ? 'primary' : 'secondary'}
          onClick={() => navigate(data.due > 0 ? '/review' : '/vocab')}
        >
          {data.due > 0 ? 'Ôn ngay' : 'Kho từ'}
        </Button>
      </Card>

      <SectionTitle
        action={
          <HelpButton title="Nhiệm vụ hằng ngày">
            <p>Mỗi ngày có vài nhiệm vụ nhỏ theo thời gian học và kỹ năng yếu nhất của bạn.</p>
            <p>Tiến độ được đếm tự động từ các bài bạn làm. Phần thưởng XP được trao ở trang Phiêu lưu.</p>
          </HelpButton>
        }
      >
        <span className="inline-flex items-center gap-1.5">
          <Target className="size-4" /> Nhiệm vụ hằng ngày
        </span>
      </SectionTitle>
      {data.quests.length ? (
        <ListCard>
          {data.quests.map((q) => {
            const complete = q.completedAt !== null
            return (
              <button
                key={q.key}
                type="button"
                onClick={() => navigate(phoneRoute(q.route || '/'))}
                className="block min-h-12 w-full px-4 py-2.5 text-left active:bg-surface-2"
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className={complete ? 'text-muted line-through' : ''}>{q.titleVi}</span>
                  <Chip tone={complete ? 'success' : 'accent'}>+{q.xpReward} XP</Chip>
                </div>
                <ProgressBar
                  className="mt-1.5"
                  value={q.target ? q.progress / q.target : 0}
                  tone={complete ? 'success' : 'accent'}
                />
                <div className="mt-1 font-mono text-caption text-faint">
                  {q.progress}/{q.target}
                </div>
              </button>
            )
          })}
        </ListCard>
      ) : (
        <Card>
          <p className="text-sm text-faint">Hôm nay chưa có nhiệm vụ.</p>
        </Card>
      )}

      <SectionTitle>Tuần này (phút học)</SectionTitle>
      <Card>
        <BarChart
          data={data.week.map((d) => ({
            label: WD[new Date(`${d.date}T00:00:00`).getDay()] ?? '',
            value: d.minutes,
            highlight: d.date === today,
          }))}
          format={(v) => `${v}′`}
        />
        <p className="mt-2 text-caption text-faint">Mục tiêu mỗi ngày: {profile.dailyMinutes} phút.</p>
      </Card>

      {data.roadmap && (
        <button
          type="button"
          onClick={() => navigate('/journey/roadmap')}
          className="mt-3 block w-full rounded-card border border-line bg-surface p-4 text-left shadow-card active:bg-surface-2"
        >
          <div className="mb-1 flex items-center gap-2 text-footnote font-semibold text-muted">
            <MapIcon className="size-4" /> {NAMES.english.plan12w.vi}
          </div>
          <div className="font-semibold">{data.roadmap.headline || NAMES.english.plan12w.vi}</div>
          <ProgressBar
            className="mt-3"
            value={
              data.roadmap.totalWeeks
                ? Math.min(data.roadmap.currentWeek, data.roadmap.totalWeeks) / data.roadmap.totalWeeks
                : 0
            }
          />
          <div className="mt-1.5 text-caption text-faint">
            Tuần {data.roadmap.currentWeek}/{data.roadmap.totalWeeks}
          </div>
        </button>
      )}
    </div>
  )
}
