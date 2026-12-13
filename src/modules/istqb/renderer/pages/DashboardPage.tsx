// Phân tích năng lực (PLAN 2.7, d-istqb-09): ba tab thay cho một trang 12 khối.
// - Tổng quan: dải số liệu, điểm qua các bài, mức sẵn sàng, thuật ngữ;
// - Theo chương và LO: chương và cấp K, xu hướng LO, bảng LO (mặc định ẩn LO chưa làm), chương qua từng bài, mục syllabus;
// - Lỗ hổng: lỗ hổng nghiêm trọng (nút chính Chẩn đoán), kiểu lỗi lặp lại, hành vi làm bài.
// Tab nằm trên đường dẫn (?tab=lo, ?tab=gaps) để quay lại đúng chỗ. Mỗi tab tối đa một nút chính.
import { NAMES } from '@shared/names'
import {
  Activity,
  AlertOctagon,
  BarChart3,
  BookA,
  FileSearch,
  GitCompareArrows,
  Layers,
  ListTree,
  Repeat2,
  Stethoscope,
  Table2,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { StatStrip, type StatStripItem } from '@/components/learning'
import {
  Badge,
  Button,
  cx,
  DateInput,
  EmptyState,
  ErrorState,
  FilterBar,
  LoadingBlock,
  NetLabel,
  PageHeader,
  Select,
  TabList,
  useNet,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import { langSplitText } from '../../shared/analysis'
import type { DashboardView } from '../../shared/views'
import {
  BandBadge,
  CONFIDENCE,
  dateVi,
  mmss,
  MODE_VI,
  modeLabel,
  PATTERN_VI,
  pct,
  STRENGTH_VI,
} from '../components/common'
import { Meter, Panel, PASS_PCT, Swatch, TrendChart } from '../components/kit'
import { ReadinessCard } from '../components/ReadinessCard'
import { nonNativePref, startDiagnostic } from '../diagnostic'
import { useExamStart } from '../startGuard'
import { sectionLabel } from '@shared/istqbLabels'
import { chapterLabel, kLabel, recentStandardRange } from '../labels'
import { useLoTitles } from '../loTitles'

const TREND_VI = {
  improved: { vi: 'Tiến bộ', tone: 'success' },
  regressed: { vi: 'Đi xuống', tone: 'danger' },
  unchanged: { vi: 'Không đổi', tone: 'neutral' },
  new: { vi: 'Mới làm', tone: 'info' },
  insufficient: { vi: 'Chưa đủ dữ liệu', tone: 'neutral' },
} as const
const TREND_ORDER = ['regressed', 'unchanged', 'improved', 'new', 'insufficient']

const DASHBOARD_TABS = [
  { value: 'overview', label: 'Tổng quan' },
  { value: 'lo', label: 'Theo chương và LO' },
  { value: 'gaps', label: 'Lỗ hổng' },
] as const
type DashboardTab = (typeof DASHBOARD_TABS)[number]['value']
/** Tab từ tham số ?tab=; giá trị lạ về Tổng quan */
const dashboardTab = (v: string | null): DashboardTab =>
  DASHBOARD_TABS.some((t) => t.value === v) ? (v as DashboardTab) : 'overview'

// Ô bảng tô màu theo tỉ lệ đúng
const heat = (v: number | null | undefined) =>
  v === null || v === undefined
    ? 'text-muted'
    : v >= PASS_PCT
      ? 'bg-success/15 text-success'
      : v >= 50
        ? 'bg-warning/15 text-warning'
        : 'bg-danger/15 text-danger'

type Busy = string | null
type Diagnose = (los: string[], key?: string) => Promise<void>

// Trang phân tích các bài đã nộp
export default function IstqbDashboardPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = dashboardTab(params.get('tab'))
  const [mode, setMode] = useState<ExamMode | ''>('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [last, setLast] = useState(0)
  const filter = {
    ...(mode ? { mode } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(last ? { last } : {}),
  }
  const { data, error, reload, loading } = useApi('istqb:dashboard', filter, [mode, from, to, last])
  // Dòng so điểm thi tiếng Việt với đề chuẩn còn lại (chuyển từ trang chủ, PLAN 2.3)
  const overview = useApi('istqb:overview', undefined, [])
  const [busy, setBusy] = useState<Busy>(null)
  const [err, setErr] = useState<string | null>(null)
  const guard = useExamStart()
  const net = useNet()

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={5} />

  // Tạo báo cáo lỗ hổng hoặc mức sẵn sàng
  const report = async (kind: 'gaps' | 'readiness') => {
    setBusy(kind)
    setErr(null)
    try {
      const r = await api('istqb:report', { kind, attemptIds: [] })
      navigate(`/istqb/reports/${r.id}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  // Bắt đầu chẩn đoán trên các LO yếu
  const diagnose: Diagnose = async (los, key = 'diag') => {
    setBusy(key)
    setErr(null)
    try {
      await guard.start(() => startDiagnostic(los, nonNativePref()))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  const filtered = !!(mode || from || to || last)
  const clear = () => {
    setMode('')
    setFrom('')
    setTo('')
    setLast(0)
  }
  // Trống thật sự (không lọc, đã tải xong): bỏ lọc xong còn số liệu cũ của bộ lọc thì chưa kết luận
  const empty = data.stats.attempts === 0 && !filtered && !loading

  return (
    <div className="space-y-6" data-testid="page-istqb-dashboard">
      {guard.dialog}
      <PageHeader
        icon={<BarChart3 />}
        title={NAMES.istqb.analytics.vi}
        subtitle="Điểm mạnh, điểm yếu và xu hướng từ chính các bài bạn đã làm. Mức hiểu là chỉ số học tập nội bộ, không phải điểm chính thức của ISTQB."
        actions={
          !empty && (
            <>
              <Button
                size="sm"
                icon={<FileSearch className="size-4" />}
                loading={busy === 'gaps'}
                onClick={() => void report('gaps')}
                disabled={net.disabled}
                title={net.title}
                data-testid="istqb-report-gaps"
              >
                <NetLabel online={net.online}>Báo cáo lỗ hổng kiến thức</NetLabel>
              </Button>
              <Button
                size="sm"
                icon={<FileSearch className="size-4" />}
                loading={busy === 'readiness'}
                onClick={() => void report('readiness')}
                disabled={net.disabled}
                title={net.title}
              >
                <NetLabel online={net.online}>Báo cáo mức sẵn sàng</NetLabel>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => navigate('/istqb/reports')}>
                Các báo cáo đã lưu
              </Button>
            </>
          )
        }
      />
      {err && <ErrorState compact error={err} />}

      {empty ? (
        <EmptyState
          icon={<BarChart3 />}
          title="Chưa có bài nào để phân tích"
          body="Làm một đề thi thử hoặc một bài luyện; điểm, mức sẵn sàng và lỗ hổng theo LO sẽ hiện ở đây."
          action={
            <Button variant="primary" onClick={() => navigate('/istqb')} data-testid="istqb-dashboard-start">
              Làm bài đầu tiên
            </Button>
          }
        />
      ) : (
        <>
          <TabList
            label="Phần của trang Phân tích"
            value={tab}
            onChange={(v) => setParams(v === 'overview' ? {} : { tab: v }, { replace: true })}
            items={DASHBOARD_TABS.map((t) => ({
              value: t.value,
              label: t.label,
              testId: `istqb-dashboard-tab-${t.value}`,
              ...(t.value === 'gaps' && data.critical.length > 0 ? { count: data.critical.length } : {}),
            }))}
          />
          {/* Hàng lọc chung cho cả ba tab: hai ô chọn, khoảng ngày nằm trong "Bộ lọc" */}
          <FilterBar
            className="mb-0"
            selects={[
              <Select
                key="mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as ExamMode | '')}
                aria-label="Kiểu bài"
                className="w-48"
              >
                <option value="">Mọi loại bài</option>
                {Object.entries(MODE_VI).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>,
              <Select
                key="last"
                value={last}
                onChange={(e) => setLast(Number(e.target.value))}
                aria-label="Số bài"
                className="w-44"
              >
                <option value={0}>Mọi bài</option>
                {[3, 5, 10, 20].map((n) => (
                  <option key={n} value={n}>
                    {n} bài gần nhất
                  </option>
                ))}
              </Select>,
              <DateField key="from" label="Từ ngày" value={from} onChange={setFrom} max={to || undefined} />,
              <DateField key="to" label="Đến ngày" value={to} onChange={setTo} min={from || undefined} />,
            ]}
            count={
              filtered && (
                <Button size="sm" variant="ghost" onClick={clear}>
                  Bỏ lọc
                </Button>
              )
            }
            chips={
              filtered &&
              tab === 'overview' && (
                <p className="text-caption text-muted">
                  Mức sẵn sàng luôn tính trên toàn bộ lịch sử, không theo bộ lọc.
                </p>
              )
            }
            testId="istqb-dashboard-filter"
            moreActive={(from ? 1 : 0) + (to ? 1 : 0)}
          />
          {tab === 'overview' && (
            <OverviewTab
              data={data}
              filtered={filtered}
              langSplit={!filtered && overview.data ? langSplitText(overview.data.langSplit) : null}
            />
          )}
          {tab === 'lo' && <LoTab data={data} busy={busy} diagnose={diagnose} />}
          {tab === 'gaps' && <GapsTab data={data} busy={busy} diagnose={diagnose} />}
        </>
      )}
    </div>
  )
}

// Ô ngày có nhãn, dùng trong bảng "Bộ lọc"
function DateField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  min?: string
  max?: string
}) {
  return (
    <label className="flex flex-col gap-1 text-caption text-muted">
      {label}
      <DateInput value={value} onChange={onChange} min={min} max={max} aria-label={label} className="w-full" />
    </label>
  )
}

// Tab Tổng quan: số liệu chính, điểm qua các bài, mức sẵn sàng, thuật ngữ
function OverviewTab({
  data,
  filtered,
  langSplit,
}: {
  data: DashboardView
  filtered: boolean
  langSplit: string | null
}) {
  const navigate = useNavigate()
  const st = data.stats
  const points = data.trend.map((a) => ({
    id: a.id,
    pct: a.pct,
    standard: a.mode === 'standard',
    passed: a.passed,
    title: `${modeLabel(a)} · ${a.score}/${a.max} (${a.pct}%) · ${dateVi(a.submittedAt)}`,
  }))
  // Chưa có đề chuẩn thì không bày ba ô chỉ có gạch ngang: một câu nói cần làm gì
  const items: StatStripItem[] = [
    { label: 'Bài đã nộp', value: st.attempts, sub: `${st.standardAttempts} đề chuẩn 40 câu` },
    ...(st.standardAttempts > 0
      ? [
          {
            label: 'Điểm TB đề chuẩn',
            value: pct(st.avgPct),
            tone: st.avgPct === null ? undefined : st.avgPct >= PASS_PCT ? ('success' as const) : ('warning' as const),
            sub: `cao nhất ${pct(st.bestPct)} · gần nhất ${pct(st.latestPct)}`,
          },
          {
            label: `Tỉ lệ đạt (≥ ${PASS_PCT}%)`,
            value: pct(st.passRate),
            sub: st.avgDurationSec === null ? undefined : `TB ${mmss(st.avgDurationSec)} mỗi đề`,
          },
          {
            label: 'Mức cải thiện',
            value:
              st.improvementPerExam === null
                ? 'Chưa đủ dữ liệu'
                : `${st.improvementPerExam > 0 ? '+' : ''}${st.improvementPerExam} điểm %/đề`,
            tone:
              st.improvementPerExam === null
                ? undefined
                : st.improvementPerExam > 0
                  ? ('success' as const)
                  : ('danger' as const),
            sub: st.improvementPerExam === null ? 'cần từ 2 đề chuẩn' : CONFIDENCE[st.confidence],
          },
        ]
      : []),
  ]
  return (
    <div className="space-y-6" data-testid="istqb-dashboard-overview">
      <div className="space-y-2">
        <StatStrip label="Số liệu chính" items={items} testId="istqb-stats" />
        <p className="text-caption text-muted">
          {st.standardAttempts > 0
            ? 'Điểm trung bình, tỉ lệ đạt và mức cải thiện chỉ tính đề chuẩn 40 câu: bài thích ứng, chẩn đoán và đề mẫu có bộ câu khác nhau nên không cộng chung được.'
            : 'Làm một đề thi thử chuẩn 40 câu để có điểm trung bình, tỉ lệ đạt và mức cải thiện (bài luyện có bộ câu khác nhau nên không cộng chung được).'}
        </p>
        {langSplit && (
          <p className="text-caption text-muted" data-testid="istqb-lang-split">
            {langSplit}
          </p>
        )}
      </div>

      <Panel
        title="Điểm qua các bài"
        icon={TrendingUp}
        subtitle="Bấm vào một điểm để mở bài"
        actions={
          <div className="flex flex-wrap gap-3">
            <Swatch tone="success" label="Đề chuẩn đạt" />
            <Swatch tone="danger" label="Đề chuẩn chưa đạt" />
            <Swatch tone="neutral" hollow label="Bài luyện/chẩn đoán" />
          </div>
        }
        testId="istqb-trend"
      >
        {points.length === 0 ? (
          <p className="text-body text-muted">Không có bài nào khớp bộ lọc.</p>
        ) : (
          <div className="pt-3 pb-1">
            <TrendChart points={points} onOpen={(id) => navigate(`/istqb/result/${id}`)} />
          </div>
        )}
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ReadinessCard r={data.readiness} range={filtered ? null : recentStandardRange(data.trend.slice().reverse())} />
        <Panel
          title="Thuật ngữ"
          icon={BookA}
          tone="info"
          actions={
            <Button size="sm" onClick={() => navigate('/istqb/glossary')}>
              Luyện thuật ngữ
            </Button>
          }
          testId="istqb-dashboard-terminology"
        >
          {data.terminology.answered === 0 ? (
            <p className="text-body text-muted">Chưa luyện thuật ngữ nào. Mỗi lượt 10 câu, khoảng 3 phút.</p>
          ) : (
            <>
              <p className="font-display text-subtitle font-semibold tabular-nums">{pct(data.terminology.pct)}</p>
              <p className="text-caption text-muted">
                {data.terminology.answered} câu · {data.terminology.termsPractised} thuật ngữ ·{' '}
                {CONFIDENCE[data.terminology.confidence]}
                {data.terminology.weakest.length > 0 &&
                  ` · hay sai: ${data.terminology.weakest
                    .slice(0, 3)
                    .map((w) => w.name)
                    .join(', ')}`}
              </p>
            </>
          )}
        </Panel>
      </div>
    </div>
  )
}

// Tab Theo chương và LO
function LoTab({ data, busy, diagnose }: { data: DashboardView; busy: Busy; diagnose: Diagnose }) {
  const navigate = useNavigate()
  const titles = useLoTitles()
  const [chapter, setChapter] = useState(0)
  const [pick, setPick] = useState<string[]>([])
  const [showUnseen, setShowUnseen] = useState(false)
  const inChapter = data.los.filter((l) => !chapter || l.chapter === chapter)
  const unseen = inChapter.filter((l) => !l.answered).length
  const los = showUnseen ? inChapter : inChapter.filter((l) => l.answered)
  const recent = data.trend.slice(-10).reverse()
  const loTrend = data.loTrend
    .filter((c) => c.trend !== 'insufficient')
    .sort((a, b) => TREND_ORDER.indexOf(a.trend) - TREND_ORDER.indexOf(b.trend))
  const loGroups = (['regressed', 'unchanged', 'improved', 'new'] as const)
    .map((t) => ({ t, items: loTrend.filter((c) => c.trend === t) }))
    .filter((g) => g.items.length > 0)

  return (
    <div className="space-y-6" data-testid="istqb-dashboard-lo">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Theo chương và cấp K" icon={Layers}>
          <div className="space-y-0.5">
            {data.chapters.map((c) => (
              // Tên chương tiếng Việt ở dòng dưới (PLAN 2.8): cột nhãn hẹp ở 1024 không cắt tên thành "Chương 2 Kiểm thử tr…"
              <Meter
                key={c.key}
                label={chapterLabel(c.key, 'short')}
                hint={chapterLabel(c.key, 'name')}
                title={chapterLabel(c.key)}
                value={c.answered ? c.pct : null}
                detail={c.answered ? `${c.correct}/${c.answered}` : undefined}
              />
            ))}
            <div className="my-2 border-t border-line" />
            {data.kLevels.map((k) => (
              <Meter
                key={k.key}
                label={kLabel(k.key)}
                value={k.answered ? k.pct : null}
                title={k.answered ? CONFIDENCE[k.confidence] : undefined}
                detail={k.answered ? `${k.correct}/${k.answered}` : undefined}
              />
            ))}
          </div>
        </Panel>

        <Panel
          title="Xu hướng theo mục tiêu học (LO)"
          icon={GitCompareArrows}
          subtitle="3 bài gần nhất so với các bài trước"
          testId="istqb-lo-trend"
        >
          {data.loTrend.length === 0 && (
            <p className="text-body text-muted">
              Cần ít nhất 4 bài đã nộp (trong bộ lọc hiện tại) để thấy xu hướng theo LO.
            </p>
          )}
          {data.loTrend.length > 0 && loTrend.length === 0 && (
            <p className="text-body text-muted">
              Mỗi LO cần ít nhất 2 câu ở cả hai giai đoạn mới kết luận được xu hướng.
            </p>
          )}
          <div className="space-y-4">
            {loGroups.map(({ t, items }) => (
              <div key={t}>
                <div className="mb-1.5 flex items-center gap-2">
                  <Badge tone={TREND_VI[t].tone}>{TREND_VI[t].vi}</Badge>
                  <span className="text-caption text-muted">{items.length} LO</span>
                </div>
                <ul className="space-y-1 text-body">
                  {items.map((c) => (
                    <li key={c.lo} className="flex flex-wrap items-baseline gap-x-2">
                      <button
                        type="button"
                        className="font-semibold tabular-nums hover:text-accent hover:underline"
                        onClick={() => navigate(`/istqb/learn/${c.lo}`)}
                      >
                        {c.lo}
                      </button>
                      <span className="text-caption tabular-nums">
                        {c.before.answered ? `${c.before.correct}/${c.before.answered}` : 'chưa làm'} →{' '}
                        {`${c.after.correct}/${c.after.answered}`}
                      </span>
                      {c.trend === 'improved' && (
                        <span
                          className={
                            c.validatedWithNewQuestions ? 'text-caption text-success' : 'text-caption text-warning'
                          }
                        >
                          {c.validatedWithNewQuestions
                            ? 'đã kiểm chứng bằng câu mới'
                            : 'chưa kiểm chứng – có thể do nhớ câu'}
                        </span>
                      )}
                      <span
                        className="basis-full truncate text-caption text-muted"
                        title={c.text}
                        lang={titles.get(c.lo) ? undefined : 'en'}
                      >
                        {titles.get(c.lo) ?? c.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel
        title="Theo mục tiêu học (LO)"
        icon={ListTree}
        subtitle="Chọn tối đa 8 LO để làm bài chẩn đoán bằng câu chưa gặp"
        actions={
          <>
            <Select
              value={chapter}
              onChange={(e) => setChapter(Number(e.target.value))}
              aria-label="Chương"
              className="w-36"
            >
              <option value={0}>Mọi chương</option>
              {[1, 2, 3, 4, 5, 6].map((c) => (
                <option key={c} value={c}>
                  Chương {c}
                </option>
              ))}
            </Select>
            <Button
              size="sm"
              variant="primary"
              icon={<Stethoscope className="size-4" />}
              disabled={!pick.length}
              title={pick.length ? undefined : 'Chọn LO trong bảng trước'}
              loading={busy === 'diag'}
              onClick={() => void diagnose(pick)}
            >
              Chẩn đoán {pick.length || ''} LO đã chọn
            </Button>
          </>
        }
      >
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full text-body" data-testid="istqb-lo-table">
            <thead className="text-left text-caption text-muted">
              <tr>
                <th className="px-1">
                  <span className="sr-only">Chọn</span>
                </th>
                <th className="px-1 py-1.5 font-medium">LO</th>
                <th className="px-1 font-medium">Nội dung</th>
                <th className="px-1 font-medium">Đúng</th>
                <th className="px-1 font-medium" title="Đúng trên số câu bạn gặp lần đầu – kiểm chứng hiểu thật">
                  Câu mới
                </th>
                <th className="px-1 font-medium" title="Số bài khác nhau có câu thuộc LO này">
                  Số bài
                </th>
                <th className="px-1 font-medium" title="Mức nắm vững suy ra từ tỉ lệ đúng và bằng chứng">
                  Mức hiểu
                </th>
                <th className="px-1 font-medium" title="Càng nhiều câu và nhiều bài thì kết luận càng chắc">
                  Độ tin cậy
                </th>
              </tr>
            </thead>
            <tbody>
              {los.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-1 py-2 text-muted">
                    Chưa làm câu nào{chapter ? ` của Chương ${chapter}` : ''}.
                  </td>
                </tr>
              )}
              {los.map((l) => (
                <tr
                  key={l.lo}
                  className={cx('border-t border-line align-top', pick.includes(l.lo) && 'bg-accent/[0.06]')}
                >
                  <td className="px-1 py-1">
                    <label className="flex size-8 cursor-pointer items-center justify-center">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={pick.includes(l.lo)}
                        onChange={(e) =>
                          setPick((p) => (e.target.checked ? [...p, l.lo].slice(0, 8) : p.filter((x) => x !== l.lo)))
                        }
                        aria-label={`Chọn ${l.lo}`}
                      />
                    </label>
                  </td>
                  <td className="px-1 py-1.5 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      className="tabular-nums hover:text-accent hover:underline"
                      onClick={() => navigate(`/istqb/learn/${l.lo}`)}
                      title="Mở bài học của LO này"
                    >
                      {l.lo}
                    </button>{' '}
                    <span className="text-caption font-normal text-muted">{kLabel(l.k)}</span>
                  </td>
                  <td className="max-w-md px-1 py-1.5" title={l.text} lang={titles.get(l.lo) ? undefined : 'en'}>
                    {titles.get(l.lo) ?? l.text}
                  </td>
                  <td className="px-1 py-1.5 whitespace-nowrap tabular-nums">
                    {l.answered ? `${l.correct}/${l.answered}` : <span className="text-muted">Chưa làm</span>}
                  </td>
                  <td className="px-1 py-1.5 whitespace-nowrap tabular-nums">
                    {l.unseenAnswered ? (
                      `${l.unseenCorrect}/${l.unseenAnswered}`
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </td>
                  <td className="px-1 py-1.5 tabular-nums">{l.sessions}</td>
                  <td className="px-1 py-1.5">
                    {l.answered ? <BandBadge band={l.shownBand} /> : <span className="text-muted">Chưa làm</span>}
                    {l.gated && <div className="text-caption text-muted">điểm cao nhưng chưa đủ bằng chứng</div>}
                    {l.recurringError && <div className="text-caption text-danger">sai lặp lại qua nhiều bài</div>}
                  </td>
                  <td className="px-1 py-1.5 text-caption text-muted">{CONFIDENCE[l.confidence]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {unseen > 0 || showUnseen ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowUnseen((v) => !v)}
              aria-pressed={showUnseen}
              data-testid="istqb-lo-show-unseen"
            >
              {showUnseen ? 'Ẩn LO chưa làm' : `Hiện ${unseen} LO chưa làm`}
            </Button>
          ) : (
            <span />
          )}
          <p className="text-caption text-muted">{data.bands.map((b) => `${b.min}+: ${b.vi}`).join(' · ')}</p>
        </div>
      </Panel>

      <Panel
        title="Theo chương và cấp K qua từng bài"
        icon={Table2}
        subtitle="10 bài gần nhất · ô xanh đạt ngưỡng, vàng sát ngưỡng, đỏ dưới 50%"
      >
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full text-body" data-testid="istqb-chapter-trend">
            <thead className="text-left text-caption text-muted">
              <tr>
                <th className="px-1 py-1.5 font-medium">Ngày</th>
                <th className="px-1 font-medium">Kiểu</th>
                <th className="px-1 font-medium">Tổng</th>
                {['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'K1', 'K2', 'K3'].map((h) => (
                  <th
                    key={h}
                    className="px-1 text-center font-medium"
                    title={h.startsWith('K') ? kLabel(h) : chapterLabel(h.slice(1))}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 && (
                <tr>
                  <td colSpan={12} className="py-2 text-muted">
                    Không có bài nào khớp bộ lọc.
                  </td>
                </tr>
              )}
              {recent.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-1 py-1.5 text-caption whitespace-nowrap">{dateVi(a.submittedAt)}</td>
                  <td className="px-1 text-caption whitespace-nowrap text-muted">{modeLabel(a)}</td>
                  <td className="px-1 font-semibold tabular-nums">{a.pct}%</td>
                  {['1', '2', '3', '4', '5', '6', 'K1', 'K2', 'K3'].map((k) => {
                    const v = (k.startsWith('K') ? a.kLevels[k] : a.chapters[k]) ?? null
                    return (
                      <td key={k} className="p-0.5 text-center">
                        <span
                          className={cx('block rounded-control px-1 py-1 text-caption tabular-nums', heat(v))}
                          title={v === null ? 'Bài này không có câu nào của mục này' : undefined}
                        >
                          {pct(v)}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Không còn khung cuộn riêng lồng trong trang (d-istqb-09) */}
      <Panel
        title="Theo mục syllabus"
        icon={ListTree}
        subtitle='Tỉ lệ đúng gộp các LO trong mục; mức "vững" của từng LO vẫn cần đủ bằng chứng ở bảng LO'
      >
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full text-body" data-testid="istqb-topic-table">
            <thead className="text-left text-caption text-muted">
              <tr>
                <th className="px-1 py-1.5 font-medium">Mục</th>
                <th className="px-1 font-medium">Chủ đề</th>
                <th className="px-1 font-medium">Đúng</th>
                <th className="px-1 font-medium">Mức</th>
                <th className="px-1 font-medium">Độ tin cậy</th>
              </tr>
            </thead>
            <tbody>
              {data.topics
                .filter((t) => !chapter || t.key.startsWith(`${chapter}.`))
                .map((t) => (
                  <tr key={t.key} className="border-t border-line">
                    <td className="px-1 py-1.5 font-mono text-caption">{t.key}</td>
                    <td className="px-1" title={t.title} lang={sectionLabel(t.key) === t.key ? 'en' : undefined}>
                      {sectionLabel(t.key) === t.key ? t.title : sectionLabel(t.key, 'name')}{' '}
                      <span className="text-caption text-muted">· {t.los.length} LO</span>
                    </td>
                    <td className="px-1 whitespace-nowrap tabular-nums">
                      {t.answered ? (
                        `${t.pct}% (${t.correct}/${t.answered})`
                      ) : (
                        <span className="text-muted">Chưa làm</span>
                      )}
                    </td>
                    <td className="px-1">{t.answered ? <BandBadge band={t.shownBand} /> : null}</td>
                    <td className="px-1 text-caption text-muted">{t.answered ? CONFIDENCE[t.confidence] : null}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}

// Tab Lỗ hổng: lỗ hổng nghiêm trọng, kiểu lỗi lặp lại, hành vi làm bài
function GapsTab({ data, busy, diagnose }: { data: DashboardView; busy: Busy; diagnose: Diagnose }) {
  const navigate = useNavigate()
  const titles = useLoTitles()
  const bh = data.behaviour
  return (
    <div className="space-y-6" data-testid="istqb-dashboard-gaps">
      <Panel
        title="Lỗ hổng nghiêm trọng hiện tại"
        icon={AlertOctagon}
        tone="danger"
        subtitle="LO có ít nhất 2 câu đã làm và tỉ lệ đúng thấp – ưu tiên ôn trước"
        actions={
          data.critical.length > 0 && (
            <Button
              size="sm"
              variant="primary"
              icon={<Stethoscope className="size-4" />}
              loading={busy === 'critical'}
              onClick={() =>
                void diagnose(
                  data.critical.slice(0, 5).map((c) => c.lo),
                  'critical',
                )
              }
              data-testid="istqb-diagnose-critical"
            >
              Chẩn đoán các lỗ hổng này
            </Button>
          )
        }
        testId="istqb-critical"
      >
        {data.critical.length === 0 && (
          <p className="text-body text-muted">
            Chưa có LO nào đủ bằng chứng để xếp vào lỗ hổng nghiêm trọng (cần ít nhất 2 câu đã làm cho một LO).
          </p>
        )}
        <ul className="divide-y divide-line">
          {data.critical.map((c) => (
            <li key={c.lo} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-body">
              <span className="w-20 shrink-0 text-caption text-muted tabular-nums">{c.lo}</span>
              <span className="min-w-[12rem] flex-1" title={c.text} lang={titles.get(c.lo) ? undefined : 'en'}>
                {titles.get(c.lo) ?? c.text}
              </span>
              {c.recurring && <Badge tone="danger">sai lặp lại qua nhiều bài</Badge>}
              {c.misconception && <Badge tone="warning">{PATTERN_VI[c.misconception] ?? c.misconception}</Badge>}
              <span className="w-24 shrink-0 text-right text-caption tabular-nums">
                <b className="text-danger">{c.pct}%</b> <span className="text-muted">({c.answered} câu)</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => navigate(`/istqb/learn/${c.lo}`)}
                data-testid="istqb-critical-lesson"
              >
                Xem bài học
              </Button>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel
          title="Kiểu lỗi lặp lại"
          icon={Repeat2}
          tone="warning"
          subtitle="Lỗi tư duy được nhận ra qua các câu sai"
        >
          {data.patterns.length === 0 && <p className="text-body text-muted">Chưa thấy kiểu lỗi nào lặp lại.</p>}
          <ul className="divide-y divide-line text-body">
            {data.patterns.slice(0, 8).map((p) => (
              <li key={p.kind} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <span className="flex items-center gap-2 text-caption">
                  <span className="text-muted tabular-nums">
                    {p.count} lần / {p.sessions} bài
                  </span>
                  <Badge
                    tone={p.strength === 'confirmed' ? 'danger' : p.strength === 'probable' ? 'warning' : 'neutral'}
                  >
                    {STRENGTH_VI[p.strength]}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Hành vi làm bài" icon={Activity} tone="info" testId="istqb-behaviour">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-body">
            <div>
              <dt className="text-caption text-muted">Thời gian TB mỗi câu</dt>
              <dd className="font-display text-subtitle font-semibold tabular-nums">
                {bh.avgTimeSec === null ? 'Chưa có dữ liệu' : `${bh.avgTimeSec}s`}
              </dd>
              {bh.avgTimeSec !== null && (
                <dd className="text-caption text-muted">
                  câu đúng {bh.avgTimeCorrectSec ?? '–'}s · câu sai {bh.avgTimeWrongSec ?? '–'}s
                </dd>
              )}
            </div>
            <div>
              <dt className="text-caption text-muted">Đổi đáp án</dt>
              <dd className="font-display text-subtitle font-semibold tabular-nums">{bh.changed}</dd>
              <dd className="text-caption text-muted">
                đúng→sai {bh.changedCorrectToWrong} · sai→đúng {bh.changedWrongToCorrect}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Áp lực cuối giờ</dt>
              <dd className="font-display text-subtitle font-semibold tabular-nums">
                {bh.lateCorrectPct === null ? 'Chưa có dữ liệu' : pct(bh.lateCorrectPct)}
              </dd>
              <dd className="text-caption text-muted">
                đúng ở 15% thời gian cuối ({bh.lateAnswered} câu)
                {bh.earlyCorrectPct !== null && ` · trước đó ${pct(bh.earlyCorrectPct)}`}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Bỏ trống / đoán nhanh</dt>
              <dd className="font-display text-subtitle font-semibold tabular-nums">
                {bh.skipped} / {bh.fastWrong}
              </dd>
              <dd className="text-caption text-muted">câu bỏ trống · câu K2/K3 sai dưới 20 giây</dd>
            </div>
          </dl>
          {(bh.repeatedlySkipped.length > 0 || bh.oftenChanged.length > 0) && (
            <div className="mt-4 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
              {bh.repeatedlySkipped.length > 0 && (
                <div className="space-y-1 text-body">
                  <div className="text-caption font-semibold text-muted">Câu bị bỏ trống nhiều lần</div>
                  {bh.repeatedlySkipped.map((x) => (
                    <div key={x.qid} className="flex justify-between gap-2">
                      <span className="truncate font-mono text-caption">{x.qid}</span>
                      <span className="shrink-0 text-caption text-muted">
                        {x.lo} · {x.times} lần
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {bh.oftenChanged.length > 0 && (
                <div className="space-y-1 text-body">
                  <div className="text-caption font-semibold text-muted">Câu hay đổi đáp án</div>
                  {bh.oftenChanged.map((x) => (
                    <div key={x.qid} className="flex justify-between gap-2">
                      <span className="truncate font-mono text-caption">{x.qid}</span>
                      <span className="shrink-0 text-caption text-muted">
                        {x.lo} · đổi {x.times} lần
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
