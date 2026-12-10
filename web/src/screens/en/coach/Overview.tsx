// Tổng quan thói quen (OverviewTab của desktop): chọn kỳ, số liệu, nhận định AI, biểu đồ, lịch đều đặn
import { AlertTriangle, ChevronLeft, ChevronRight, CircleHelp, Clock, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addDays, localDateKey } from '@core/dates'
import { hourLabel, moduleLabel, SKILL_LABELS } from '@modules/coach/renderer/meta'
import { usePageTitle } from '../../../components/Page'
import {
  BarChart,
  Button,
  Card,
  Chip,
  cx,
  Empty,
  Notice,
  SectionTitle,
  Segmented,
  Sheet,
  Stat,
} from '../../../components/ui'
import {
  coachReportList,
  coachSignals,
  habitStats,
  heatmapDays,
  type CoachPeriod,
  type HabitStats,
} from '../../../lib/en-path/coach'
import { useApp } from '../../../store'
import {
  CoachTabs,
  createReport,
  DeltaText,
  HBars,
  Heatmap,
  PERIODS,
  RecommendationList,
  reportPath,
  SourceChip,
} from './parts'
import { NAMES } from '@shared/names'
import { nextStep } from '../../../lib/en-path/journey'

const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default function Overview() {
  usePageTitle(NAMES.english.coach.vi, { back: '/learn' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const [period, setPeriod] = useState<CoachPeriod>('week')
  const [offset, setOffset] = useState(0)
  const [help, setHelp] = useState(false)
  const data = useMemo(() => {
    const now = new Date()
    const today = localDateKey(now)
    const sig = coachSignals(cache, now)
    const stats = habitStats(sig, period, offset, today)
    const end = stats.to < today ? stats.to : today
    return {
      stats,
      today,
      end,
      heat: heatmapDays(cache, addDays(end, -7 * 17), end),
      goal: sig.profile.dailyMinutes,
      next: nextStep(cache, now),
    }
  }, [cache, period, offset])
  const s = data.stats
  const d = s.deltas
  const empty = s.activeDays === 0 && s.appMinutes < 1
  // Kỳ hiện tại chưa có gì: một câu giải thích và một hành động thay cho 8 ô số 0 (PLAN 3.7)
  const firstRun = empty && offset === 0

  return (
    <div>
      <CoachTabs />
      <Segmented
        value={period}
        options={PERIODS}
        onChange={(p) => {
          setPeriod(p)
          setOffset(0)
        }}
      />
      <div className="mt-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Kỳ trước"
          onClick={() => setOffset((o) => o - 1)}
          className="inline-flex size-11 items-center justify-center rounded-control text-muted active:bg-surface-2"
        >
          <ChevronLeft className="size-5" />
        </button>
        <span className="text-sm font-semibold">{s.label.vi}</span>
        <button
          type="button"
          aria-label="Kỳ sau"
          disabled={offset >= 0}
          onClick={() => setOffset((o) => Math.min(0, o + 1))}
          className="inline-flex size-11 items-center justify-center rounded-control text-muted active:bg-surface-2 disabled:opacity-30"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {firstRun ? (
        <div className="mt-2">
          <Empty
            icon={<Sparkles className="size-10" />}
            title="Chưa có số liệu kỳ này"
            description="Huấn luyện AI tự ghi lại bạn học lúc nào và học gì. Học 5 phút rồi quay lại để xem thói quen của bạn."
            primary={
              <Button variant="primary" onClick={() => navigate(data.next.route)}>
                Học 5 phút đầu tiên
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <Stat
              label="Thời gian học"
              value={`${Math.round(s.studyMinutes)} phút`}
              hint={<DeltaText delta={d?.studyMinutes} />}
            />
            <Stat
              label="Ngày có học"
              value={`${s.activeDays}/${s.elapsedDays}`}
              hint={<DeltaText delta={d?.activeDays} />}
            />
            <Stat
              label="Buổi học"
              value={s.studySessions.count}
              hint={`trung vị ${Math.round(s.studySessions.medianMinutes)} phút`}
            />
            <Stat
              label="Mở ứng dụng"
              value={`${Math.round(s.appMinutes)} phút`}
              hint={`${s.appSessions.count} phiên`}
            />
            <Stat label="Độ đều đặn" value={`${s.consistency}/100`} hint={<DeltaText delta={d?.consistency} />} />
            <Stat
              label="Độ chính xác"
              value={s.avgScore === null ? '—' : `${Math.round(s.avgScore * 100)}%`}
              hint={s.avgScore === null ? 'chưa có bài chấm điểm' : <DeltaText delta={d?.avgScore} unit=" đ" />}
            />
            <Stat
              label="Từ mới / lượt ôn"
              value={`${s.wordsSaved} / ${s.reviews}`}
              hint={`${s.reviewBacklog} thẻ cần ôn`}
            />
            <Stat
              label="Hoàn thành kế hoạch"
              value={s.plan.rate === null ? '—' : `${Math.round(s.plan.rate * 100)}%`}
              hint={`${s.plan.done}/${s.plan.total} bài · chuỗi ${s.streak.current} ngày`}
            />
          </div>
          <button
            type="button"
            onClick={() => setHelp(true)}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-caption text-muted"
          >
            <CircleHelp className="size-4" /> Các con số này nghĩa là gì?
          </button>

          <Insight period={period} offset={offset} stats={s} />

          {empty ? (
            <div className="mt-4">
              <Empty icon={<Sparkles className="size-10" />}>
                Kỳ này chưa có dữ liệu thói quen. Chọn kỳ khác bằng mũi tên ở trên.
              </Empty>
            </div>
          ) : (
            <Charts s={s} />
          )}
        </>
      )}

      <SectionTitle>Lịch đều đặn (17 tuần)</SectionTitle>
      <Card>
        <Heatmap days={data.heat} end={data.end} goal={data.goal} />
      </Card>

      <Sheet open={help} onClose={() => setHelp(false)} title="Giải thích số liệu">
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="font-semibold">Thời gian học</dt>
            <dd className="text-muted">
              Tổng phút của các bài đã làm xong (ôn thẻ, bài nghe, bài viết…), trên mọi máy.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Mở ứng dụng</dt>
            <dd className="text-muted">
              Thời gian bạn thực sự dùng app (có chạm, cuộn) – kể cả lúc chỉ xem. Lớn hơn nhiều so với thời gian học
              nghĩa là bạn mở app nhưng ít làm bài.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Buổi học</dt>
            <dd className="text-muted">Các bài cách nhau không quá 30 phút được gộp thành một buổi.</dd>
          </div>
          <div>
            <dt className="font-semibold">Độ đều đặn</dt>
            <dd className="text-muted">
              Điểm 0–100: 70% là tỷ lệ ngày có học, 30% là việc bạn bắt đầu học vào khung giờ ổn định.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Số trong ngoặc</dt>
            <dd className="text-muted">Chênh lệch so với kỳ trước (xanh là tăng, đỏ là giảm).</dd>
          </div>
        </dl>
      </Sheet>
    </div>
  )
}

// Tên phần trong biểu đồ thời gian theo bảng 4.7; phần ngoài bảng của coach không hiện khóa nội bộ
const MODULE_VI_EXTRA: Record<string, string> = {
  cinema: NAMES.english.stories.vi,
  coach: NAMES.english.coach.vi,
  game: NAMES.english.adventure.vi,
  dashboard: NAMES.english.today.vi,
  istqb: NAMES.mode.istqb.vi,
  code: NAMES.mode.code.vi,
  voa: NAMES.english.voa.vi,
  ielts: NAMES.english.ielts.vi,
}
function coachModuleVi(m: string): string {
  if (MODULE_VI_EXTRA[m]) return MODULE_VI_EXTRA[m]
  const vi = moduleLabel(m).vi
  return vi === m ? 'Khác' : vi
}

// Nhận định AI mới nhất của kỳ, nút tạo/phân tích lại
function Insight({ period, offset, stats }: { period: CoachPeriod; offset: number; stats: HabitStats }) {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const online = useApp((s) => s.online)
  const report = useMemo(
    () => coachReportList(cache).find((r) => r.period === period && r.periodKey === stats.key) ?? null,
    [cache, period, stats.key],
  )
  const [busy, setBusy] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const generate = async () => {
    setBusy(true)
    setWarning(null)
    try {
      const res = await createReport(period, offset)
      setWarning(res.warning)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="mt-3">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="size-4 text-accent" />
        <h2 className="flex-1 font-semibold">Nhận định của AI</h2>
        {report && <SourceChip source={report.source} />}
      </div>
      {warning && (
        <div className="mb-3">
          <Notice tone="warning">{warning} Đã lưu lời khuyên theo quy tắc.</Notice>
        </div>
      )}
      {report ? (
        <>
          <p className="font-semibold">{report.advice.headline}</p>
          {report.advice.summary && <p className="mb-3 mt-1 text-sm text-muted">{report.advice.summary}</p>}
          <RecommendationList items={report.advice.recommendations.slice(0, 3)} />
          {report.advice.bestStudyTimes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {report.advice.bestStudyTimes.map((t) => (
                <Chip key={t} tone="accent">
                  <Clock className="size-3" /> {t}
                </Chip>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted">
          Chưa có phân tích cho kỳ này. Hãy để AI đọc thói quen của bạn và gợi ý bước tiếp theo.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="flex-1" loading={busy} onClick={() => void generate()}>
          {online ? (report ? 'AI phân tích lại' : 'Phân tích bằng AI') : 'Phân tích theo quy tắc'}
        </Button>
        {report && (
          <Button variant="secondary" onClick={() => navigate(reportPath(report.key))}>
            Báo cáo đầy đủ
          </Button>
        )}
      </div>
    </Card>
  )
}

// Biểu đồ giờ học, thứ, mục và kỹ năng; danh sách điểm cần chú ý
function Charts({ s }: { s: HabitStats }) {
  return (
    <>
      {s.anomalies.length > 0 && (
        <>
          <SectionTitle>Điểm cần chú ý</SectionTitle>
          <ul className="space-y-2">
            {s.anomalies.map((a) => (
              <li
                key={a.code}
                className="flex items-start gap-2 rounded-card border border-line bg-surface p-3 text-sm"
              >
                <AlertTriangle
                  className={cx('mt-0.5 size-4 shrink-0', a.severity === 'warning' ? 'text-warning' : 'text-info')}
                />
                {a.vi}
              </li>
            ))}
          </ul>
        </>
      )}
      <SectionTitle>Bạn học vào giờ nào</SectionTitle>
      <Card>
        <BarChart
          data={s.hourHistogram.map((v, h) => ({ label: `${h}h`, value: v, highlight: s.preferredHours.includes(h) }))}
          format={(v) => `${Math.round(v)} phút`}
          showEvery={3}
        />
        {s.preferredHours.length > 0 && (
          <p className="mt-2 text-sm text-muted">Giờ học nhiều nhất: {s.preferredHours.map(hourLabel).join(', ')}</p>
        )}
      </Card>
      <SectionTitle>Các ngày trong tuần</SectionTitle>
      <Card>
        <BarChart
          data={s.weekdayMinutes.map((v, i) => ({
            label: WD[i] ?? '',
            value: v,
            highlight: s.preferredWeekdays.includes(i),
          }))}
          format={(v) => `${Math.round(v)} phút`}
        />
      </Card>
      <SectionTitle>Thời gian dành cho từng phần</SectionTitle>
      <Card>
        <HBars
          data={s.moduleMix.slice(0, 8).map((m) => ({
            key: m.module,
            label: coachModuleVi(m.module),
            value: Math.max(m.studyMinutes, m.appMinutes),
            sub: `${Math.round(m.studyMinutes)} phút học · ${Math.round(m.appMinutes)} phút mở`,
          }))}
        />
      </Card>
      <SectionTitle>Kỹ năng luyện tập so với kỹ năng yếu</SectionTitle>
      <Card>
        <HBars
          data={s.skillMix.map((m) => ({
            key: m.skill,
            label: `${SKILL_LABELS[m.skill].vi}${s.weakestSkills.includes(m.skill) ? ' ⚑' : ''}`,
            value: m.minutes,
            sub: `${Math.round(m.share * 100)}% thời gian học`,
            mark: s.weakestSkills.includes(m.skill),
          }))}
        />
        {s.weakestSkills.length > 0 && (
          <p className="mt-3 text-sm text-muted">
            ⚑ Yếu nhất: {s.weakestSkills.map((k) => SKILL_LABELS[k].vi).join(', ')} –{' '}
            {Math.round(s.weakSkillShare * 100)}% thời gian của bạn
          </p>
        )}
      </Card>
    </>
  )
}
