// Phân tích năng lực: số liệu chính, xu hướng điểm, mức sẵn sàng, lỗ hổng, kiểu lỗi, hành vi, mức nắm vững theo LO
import {
  Activity,
  AlertOctagon,
  BarChart3,
  BookA,
  ClipboardCheck,
  FileSearch,
  Filter,
  GitCompareArrows,
  Layers,
  ListTree,
  Repeat2,
  Stethoscope,
  Table2,
  Target,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, cx, DateInput, ErrorState, LoadingBlock, PageHeader, Select } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import { langSplitText } from '../../shared/analysis'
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
import { Kpi, Meter, Panel, PASS_PCT, Swatch, TrendChart } from '../components/kit'
import { ReadinessCard } from '../components/ReadinessCard'
import { nonNativePref, startDiagnostic } from '../diagnostic'
import { useExamStart } from '../startGuard'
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

// Ô bảng tô màu theo tỉ lệ đúng
const heat = (v: number | null | undefined) =>
  v === null || v === undefined
    ? 'text-faint'
    : v >= PASS_PCT
      ? 'bg-success/15 text-success'
      : v >= 50
        ? 'bg-warning/15 text-warning'
        : 'bg-danger/15 text-danger'

// Trang phân tích các bài đã nộp
export default function IstqbDashboardPage() {
  const navigate = useNavigate()
  const titles = useLoTitles()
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
  const { data, error, reload } = useApi('istqb:dashboard', filter, [mode, from, to, last])
  // Dòng so điểm thi tiếng Việt với đề chuẩn còn lại (chuyển từ trang chủ, PLAN 2.3)
  const overview = useApi('istqb:overview', undefined, [])
  const [chapter, setChapter] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const guard = useExamStart()
  const [pick, setPick] = useState<string[]>([])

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
  const diagnose = async (los: string[], key = 'diag') => {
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
  const r = data.readiness
  const bh = data.behaviour
  const st = data.stats
  const los = data.los.filter((l) => !chapter || l.chapter === chapter)
  const recent = data.trend.slice(-10).reverse()
  const filtered = !!(mode || from || to || last)
  const loTrend = data.loTrend
    .filter((c) => c.trend !== 'insufficient')
    .sort((a, b) => TREND_ORDER.indexOf(a.trend) - TREND_ORDER.indexOf(b.trend))
  const loGroups = (['regressed', 'unchanged', 'improved', 'new'] as const)
    .map((t) => ({ t, items: loTrend.filter((c) => c.trend === t) }))
    .filter((g) => g.items.length > 0)
  const points = data.trend.map((a) => ({
    id: a.id,
    pct: a.pct,
    standard: a.mode === 'standard',
    passed: a.passed,
    title: `${modeLabel(a)} · ${a.score}/${a.max} (${a.pct}%) · ${dateVi(a.submittedAt)}`,
  }))

  return (
    <div className="space-y-6" data-testid="page-istqb-dashboard">
      {guard.dialog}
      <PageHeader
        icon={<BarChart3 />}
        title="Phân tích năng lực"
        subtitle="Điểm mạnh, điểm yếu và xu hướng từ chính các bài bạn đã làm. Mức hiểu là chỉ số học tập nội bộ, không phải điểm chính thức của ISTQB."
        actions={
          <>
            <Button
              size="sm"
              variant="primary"
              icon={<FileSearch className="size-4" />}
              loading={busy === 'gaps'}
              onClick={() => void report('gaps')}
              data-testid="istqb-report-gaps"
            >
              Báo cáo lỗ hổng kiến thức
            </Button>
            <Button
              size="sm"
              icon={<FileSearch className="size-4" />}
              loading={busy === 'readiness'}
              onClick={() => void report('readiness')}
            >
              Báo cáo mức sẵn sàng
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate('/istqb/reports')}>
              Các báo cáo đã lưu
            </Button>
          </>
        }
      />
      {err && <p className="text-body text-danger">{err}</p>}

      <div
        className="flex flex-wrap items-end gap-2 rounded-card border border-line bg-surface px-4 py-3"
        data-testid="istqb-dashboard-filter"
      >
        <span className="mr-1 flex h-10 items-center gap-1.5 text-body font-semibold text-muted">
          <Filter className="size-4" /> Lọc
        </span>
        <Select
          value={mode}
          onChange={(e) => setMode(e.target.value as ExamMode | '')}
          aria-label="Kiểu bài"
          className="w-48"
        >
          <option value="">Mọi kiểu bài</option>
          {Object.entries(MODE_VI).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select value={last} onChange={(e) => setLast(Number(e.target.value))} aria-label="Số bài" className="w-40">
          <option value={0}>Mọi bài</option>
          {[3, 5, 10, 20].map((n) => (
            <option key={n} value={n}>
              {n} bài gần nhất
            </option>
          ))}
        </Select>
        <label className="flex flex-col gap-1 text-caption text-muted">
          Từ ngày
          <DateInput value={from} onChange={setFrom} max={to || undefined} aria-label="Từ ngày" className="w-40" />
        </label>
        <label className="flex flex-col gap-1 text-caption text-muted">
          Đến ngày
          <DateInput value={to} onChange={setTo} min={from || undefined} aria-label="Đến ngày" className="w-40" />
        </label>
        {filtered && (
          <>
            <Button
              size="sm"
              variant="ghost"
              className="h-10"
              onClick={() => {
                setMode('')
                setFrom('')
                setTo('')
                setLast(0)
              }}
            >
              Bỏ lọc
            </Button>
            <span className="basis-full text-caption text-faint">
              Mức sẵn sàng luôn tính trên toàn bộ lịch sử, không theo bộ lọc.
            </span>
          </>
        )}
      </div>

      <div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="istqb-stats">
          <Kpi
            icon={ClipboardCheck}
            label="Số bài đã nộp"
            value={st.attempts}
            sub={`${st.standardAttempts} đề chuẩn 40 câu`}
          />
          <Kpi
            icon={Target}
            label="Điểm TB đề chuẩn"
            value={pct(st.avgPct)}
            tone={st.avgPct === null ? 'neutral' : st.avgPct >= PASS_PCT ? 'success' : 'warning'}
            sub={`cao nhất ${pct(st.bestPct)} · gần nhất ${pct(st.latestPct)}`}
          />
          <Kpi
            icon={Activity}
            label={`Tỉ lệ đạt (≥ ${PASS_PCT}%)`}
            value={pct(st.passRate)}
            tone="info"
            sub={st.avgDurationSec === null ? 'chưa có đề chuẩn' : `TB ${mmss(st.avgDurationSec)} mỗi đề`}
          />
          <Kpi
            icon={TrendingUp}
            label="Mức cải thiện"
            value={
              st.improvementPerExam === null ? '–' : `${st.improvementPerExam > 0 ? '+' : ''}${st.improvementPerExam}`
            }
            delta={st.improvementPerExam !== null && <span className="text-caption text-muted">điểm %/đề</span>}
            tone={st.improvementPerExam === null ? 'neutral' : st.improvementPerExam > 0 ? 'success' : 'danger'}
            sub={`lần đầu ${pct(st.firstPct)} → gần nhất ${pct(st.latestPct)} · ${CONFIDENCE[st.confidence]}`}
          />
        </div>
        <p className="mt-2 text-caption text-faint">
          Điểm trung bình, cao nhất, tỉ lệ đạt và mức cải thiện chỉ tính đề chuẩn 40 câu: bài thích ứng, chẩn đoán và đề
          mẫu có bộ câu khác nhau nên không cộng chung được.
        </p>
        {!filtered && overview.data && langSplitText(overview.data.langSplit) && (
          <p className="mt-1 text-caption text-muted" data-testid="istqb-lang-split">
            {langSplitText(overview.data.langSplit)}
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
          <p className="text-body text-muted">Chưa có bài nào – đường ngưỡng đạt {PASS_PCT}% sẽ hiện khi có điểm.</p>
        ) : (
          <div className="pt-3 pb-1">
            <TrendChart points={points} onOpen={(id) => navigate(`/istqb/result/${id}`)} />
          </div>
        )}
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ReadinessCard r={r} range={filtered ? null : recentStandardRange(data.trend.slice().reverse())} />
        <div className="space-y-6">
          <Panel title="Theo chương và cấp K" icon={Layers}>
            <div className="space-y-0.5">
              {data.chapters.map((c) => (
                <Meter
                  key={c.key}
                  label={chapterLabel(c.key, 'short')}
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
            title="Thuật ngữ (luyện Glossary)"
            icon={BookA}
            tone="info"
            actions={
              <Button size="sm" onClick={() => navigate('/istqb/glossary')}>
                Luyện thuật ngữ
              </Button>
            }
            testId="istqb-dashboard-terminology"
          >
            <p className="font-display text-2xl font-semibold tabular-nums">{pct(data.terminology.pct)}</p>
            <p className="text-caption text-faint">
              {data.terminology.answered} câu · {data.terminology.termsPractised} thuật ngữ ·{' '}
              {CONFIDENCE[data.terminology.confidence]}
              {data.terminology.weakest.length > 0 &&
                ` · hay sai: ${data.terminology.weakest
                  .slice(0, 3)
                  .map((w) => w.name)
                  .join(', ')}`}
            </p>
          </Panel>
        </div>
      </div>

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
              {c.recurring && <Badge tone="danger">sai lặp lại qua nhiều phiên</Badge>}
              {c.misconception && <Badge tone="warning">{PATTERN_VI[c.misconception] ?? c.misconception}</Badge>}
              <span className="w-24 shrink-0 text-right text-caption tabular-nums">
                <b className="text-danger">{c.pct}%</b> <span className="text-faint">({c.answered} câu)</span>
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
          {data.patterns.length === 0 && <p className="text-body text-muted">Chưa có.</p>}
          <ul className="divide-y divide-line text-body">
            {data.patterns.slice(0, 8).map((p) => (
              <li key={p.kind} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <span className="flex items-center gap-2 text-caption">
                  <span className="text-muted tabular-nums">
                    {p.count} lần / {p.sessions} phiên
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
                {bh.avgTimeSec === null ? '–' : `${bh.avgTimeSec}s`}
              </dd>
              <dd className="text-caption text-faint">
                câu đúng {bh.avgTimeCorrectSec ?? '–'}s · câu sai {bh.avgTimeWrongSec ?? '–'}s
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Đổi đáp án</dt>
              <dd className="font-display text-subtitle font-semibold tabular-nums">{bh.changed}</dd>
              <dd className="text-caption text-faint">
                đúng→sai {bh.changedCorrectToWrong} · sai→đúng {bh.changedWrongToCorrect}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Áp lực cuối giờ</dt>
              <dd className="font-display text-subtitle font-semibold tabular-nums">{pct(bh.lateCorrectPct)}</dd>
              <dd className="text-caption text-faint">
                đúng ở 15% thời gian cuối ({bh.lateAnswered} câu) · trước đó {pct(bh.earlyCorrectPct)}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Bỏ trống / đoán nhanh</dt>
              <dd className="font-display text-subtitle font-semibold tabular-nums">
                {bh.skipped} / {bh.fastWrong}
              </dd>
              <dd className="text-caption text-faint">câu bỏ trống · câu K2/K3 sai dưới 20 giây</dd>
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
        <div className="grid gap-4 md:grid-cols-2">
          {loGroups.map(({ t, items }) => (
            <div key={t}>
              <div className="mb-1.5 flex items-center gap-2">
                <Badge tone={TREND_VI[t].tone}>{TREND_VI[t].vi}</Badge>
                <span className="text-caption text-faint">{items.length} LO</span>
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
                      {c.before.answered ? `${c.before.correct}/${c.before.answered}` : '–'} →{' '}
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
                    Chưa có bài nào.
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
                        <span className={cx('block rounded-control px-1 py-1 text-caption tabular-nums', heat(v))}>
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

      <Panel
        title="Theo mục syllabus"
        icon={ListTree}
        subtitle='Tỉ lệ đúng gộp các LO trong mục; mức "vững" của từng LO vẫn cần đủ bằng chứng ở bảng dưới'
      >
        <div className="-mx-1 max-h-[28rem] overflow-auto">
          <table className="w-full text-body" data-testid="istqb-topic-table">
            <thead className="sticky top-0 bg-surface text-left text-caption text-muted">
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
                    <td className="px-1" lang="en">
                      {t.title} <span className="text-caption text-faint">· {t.los.length} LO</span>
                    </td>
                    <td className="px-1 whitespace-nowrap tabular-nums">
                      {t.answered ? `${t.pct}% (${t.correct}/${t.answered})` : <span className="text-faint">–</span>}
                    </td>
                    <td className="px-1">
                      {t.answered ? <BandBadge band={t.shownBand} /> : <span className="text-faint">Chưa làm</span>}
                    </td>
                    <td className="px-1 text-caption text-muted">{CONFIDENCE[t.confidence]}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>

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
                <th className="px-1" />
                <th className="px-1 py-1.5 font-medium">LO</th>
                <th className="px-1 font-medium">Nội dung</th>
                <th className="px-1 font-medium">Đúng</th>
                <th className="px-1 font-medium" title="Đúng trên số câu bạn gặp lần đầu – kiểm chứng hiểu thật">
                  Câu mới
                </th>
                <th className="px-1 font-medium" title="Số bài khác nhau có câu thuộc LO này">
                  Phiên
                </th>
                <th className="px-1 font-medium" title="Mức nắm vững suy ra từ tỉ lệ đúng và bằng chứng">
                  Mức hiểu
                </th>
                <th className="px-1 font-medium" title="Càng nhiều câu và nhiều phiên thì kết luận càng chắc">
                  Độ tin cậy
                </th>
              </tr>
            </thead>
            <tbody>
              {los.map((l) => (
                <tr
                  key={l.lo}
                  className={cx('border-t border-line align-top', pick.includes(l.lo) && 'bg-accent/[0.06]')}
                >
                  <td className="px-1 py-1.5">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={pick.includes(l.lo)}
                      onChange={(e) =>
                        setPick((p) => (e.target.checked ? [...p, l.lo].slice(0, 8) : p.filter((x) => x !== l.lo)))
                      }
                      aria-label={`Chọn ${l.lo}`}
                    />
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
                    {l.answered ? `${l.correct}/${l.answered}` : '–'}
                  </td>
                  <td className="px-1 py-1.5 whitespace-nowrap tabular-nums">
                    {l.unseenAnswered ? `${l.unseenCorrect}/${l.unseenAnswered}` : '–'}
                  </td>
                  <td className="px-1 py-1.5 tabular-nums">{l.sessions || '–'}</td>
                  <td className="px-1 py-1.5">
                    {l.answered ? <BandBadge band={l.shownBand} /> : <span className="text-faint">Chưa làm</span>}
                    {l.gated && <div className="text-caption text-faint">điểm cao nhưng chưa đủ bằng chứng</div>}
                    {l.recurringError && <div className="text-caption text-danger">sai lặp lại qua nhiều phiên</div>}
                  </td>
                  <td className="px-1 py-1.5 text-caption text-muted">{CONFIDENCE[l.confidence]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-caption text-faint">{data.bands.map((b) => `${b.min}+: ${b.vi}`).join(' · ')}</p>
      </Panel>
    </div>
  )
}
