// Thói quen học (OverviewTab của desktop). Vai của trang (PLAN UX 4.3): nhận định AI và thói quen; mọi con số
// tổng và lịch học nằm ở Tiến độ, không lặp ở đây. Chọn kỳ và chuyển kỳ gộp một hàng.
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  Sparkles,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import { hourLabel, moduleLabel, SKILL_LABELS } from '@modules/coach/renderer/meta'
import { usePageTitle } from '../../../components/Page'
import { BarChart, Button, Card, Chip, cx, Empty, Notice, SectionTitle, Sheet } from '../../../components/ui'
import { StatStrip } from '../../../components/NextStep'
import {
  coachReportList,
  coachSignals,
  habitStats,
  type CoachPeriod,
  type HabitStats,
} from '../../../lib/en-path/coach'
import { useApp } from '../../../store'
import { CoachTabs, createReport, HBars, PERIODS, RecommendationList, reportPath, SourceChip } from './parts'
import { NAMES } from '@shared/names'
import { coachHasEnoughData, coachWarmupText, PROGRESS_ROLE_TEXT, studyModuleMix } from '@shared/progressRoles'
import { nextStep } from '../../../lib/en-path/journey'

const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default function Overview() {
  usePageTitle(NAMES.english.coach.vi, { back: '/learn' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const [period, setPeriod] = useState<CoachPeriod>('week')
  const [offset, setOffset] = useState(0)
  const [help, setHelp] = useState(false)
  const [pick, setPick] = useState(false)
  const data = useMemo(() => {
    const now = new Date()
    const today = localDateKey(now)
    const sig = coachSignals(cache, now)
    const stats = habitStats(sig, period, offset, today)
    return {
      stats,
      activeDaysAllTime: sig.activeDays.length,
      next: nextStep(cache, now),
    }
  }, [cache, period, offset])
  const s = data.stats
  const empty = s.activeDays === 0 && s.appMinutes < 1
  // Kỳ hiện tại chưa có gì: một câu giải thích và một hành động thay cho 8 ô số 0 (PLAN 3.7)
  const firstRun = empty && offset === 0
  // Người mới (dưới 3 ngày học): chưa nhận định, không cảnh báo "0% kế hoạch" (PLAN 4.3, d-en-home-12)
  const enough = coachHasEnoughData(data.activeDaysAllTime)
  const T = PROGRESS_ROLE_TEXT.vi

  return (
    <div>
      <CoachTabs />
      {/* Một hàng: kỳ trước · chọn kỳ (Ngày/Tuần/Tháng trong Sheet) · kỳ sau */}
      <div className="flex items-center justify-between gap-1" data-testid="coach-period">
        <button
          type="button"
          aria-label="Kỳ trước"
          onClick={() => setOffset((o) => o - 1)}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
        >
          <ChevronLeft className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => setPick(true)}
          aria-haspopup="dialog"
          aria-label={`Kỳ: ${s.label.vi}. Đổi kỳ`}
          className="inline-flex min-h-11 min-w-0 items-center gap-1 rounded-control px-2 text-body font-semibold active:bg-surface-2"
        >
          <span className="truncate">{s.label.vi}</span>
          <ChevronDown className="size-4 shrink-0 text-muted" />
        </button>
        <button
          type="button"
          aria-label="Kỳ sau"
          disabled={offset >= 0}
          onClick={() => setOffset((o) => Math.min(0, o + 1))}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2 disabled:opacity-30"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <Sheet open={pick} onClose={() => setPick(false)} title="Xem theo">
        <ul role="radiogroup" aria-label="Xem theo" className="divide-y divide-line">
          {PERIODS.map((p) => (
            <li key={p.value}>
              <button
                type="button"
                role="radio"
                aria-checked={p.value === period}
                onClick={() => {
                  setPeriod(p.value)
                  setOffset(0)
                  setPick(false)
                }}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-1 text-left active:bg-surface-2"
              >
                <span className={cx(p.value === period && 'font-semibold text-accent')}>{p.label}</span>
                {p.value === period && <Check className="size-4 text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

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
          <Insight period={period} offset={offset} stats={s} />

          {!enough && (
            <Card className="mt-3" data-testid="coach-warmup">
              <p className="text-body text-muted">{coachWarmupText(data.activeDaysAllTime)}</p>
              <Button className="mt-3" onClick={() => navigate(data.next.route)}>
                Học bài tiếp theo
              </Button>
            </Card>
          )}

          {/* Ba số chỉ có ở thói quen; phút học, XP, lịch học xem ở Tiến độ (một nguồn số liệu) */}
          {!empty && (
            <StatStrip
              className="mt-3"
              testId="coach-habit"
              items={[
                { label: 'Ngày có học', value: `${s.activeDays}/${s.elapsedDays}` },
                { label: 'Buổi học', value: s.studySessions.count },
                { label: 'Độ đều đặn', value: `${s.consistency}/100` },
              ]}
            />
          )}
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
            <button
              type="button"
              onClick={() => setHelp(true)}
              className="inline-flex min-h-11 items-center gap-1.5 px-1 text-caption text-muted"
            >
              <CircleHelp className="size-4" /> Các con số này nghĩa là gì?
            </button>
            <Link
              to="/stats"
              data-testid="coach-see-stats"
              className="inline-flex min-h-11 items-center gap-1.5 px-1 text-caption font-semibold text-accent"
            >
              <BarChart3 className="size-4" /> {T.seeStats}
            </Link>
          </div>

          {empty ? (
            <div className="mt-4">
              <Empty icon={<Sparkles className="size-10" />}>
                Kỳ này chưa có dữ liệu thói quen. Chọn kỳ khác bằng mũi tên ở trên.
              </Empty>
            </div>
          ) : (
            enough && <Charts s={s} />
          )}
        </>
      )}

      <Sheet open={help} onClose={() => setHelp(false)} title="Giải thích số liệu">
        <dl className="space-y-3 text-body">
          <div>
            <dt className="font-semibold">Ngày có học</dt>
            <dd className="text-muted">Số ngày có ít nhất một bài làm xong trong kỳ, trên số ngày đã qua của kỳ.</dd>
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
            <dt className="font-semibold">Phút học, XP, lịch học</dt>
            <dd className="text-muted">Xem ở Tiến độ – mọi con số tổng nằm ở một nơi.</dd>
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
          {report.advice.summary && <p className="mb-3 mt-1 text-body text-muted">{report.advice.summary}</p>}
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
        <p className="text-body text-muted">
          Chưa có phân tích cho kỳ này. Hãy để AI đọc thói quen của bạn và gợi ý bước tiếp theo.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" className="flex-auto" loading={busy} onClick={() => void generate()}>
          {online ? (report ? 'AI phân tích lại' : 'Phân tích bằng AI') : 'Phân tích theo quy tắc'}
        </Button>
        {report && (
          <Button variant="secondary" className="flex-auto" onClick={() => navigate(reportPath(report.key))}>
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
                className="flex items-start gap-2 rounded-card border border-line bg-surface p-3 text-body"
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
          <p className="mt-2 text-body text-muted">Giờ học nhiều nhất: {s.preferredHours.map(hourLabel).join(', ')}</p>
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
          data={studyModuleMix(s.moduleMix).map((m) => ({
            key: m.module,
            label: coachModuleVi(m.module),
            value: m.studyMinutes,
          }))}
        />
      </Card>
      {s.weakestSkills.length > 0 && (
        <p className="mt-2 px-1 text-body text-muted">
          Kỹ năng yếu nhất: {s.weakestSkills.map((k) => SKILL_LABELS[k].vi).join(', ')} – chiếm{' '}
          {Math.round(s.weakSkillShare * 100)}% thời gian học của bạn.
        </p>
      )}
    </>
  )
}
