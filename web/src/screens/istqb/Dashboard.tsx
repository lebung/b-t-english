// Phân tích năng lực ISTQB trên điện thoại (desktop DashboardPage): bộ lọc, số liệu chính, xu hướng điểm, mức sẵn sàng,
// chương/K, thuật ngữ, lỗ hổng nghiêm trọng (chẩn đoán), kiểu lỗi, hành vi, xu hướng LO, bảng nhiệt, mục syllabus, bảng LO
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BookA,
  Check,
  ClipboardCheck,
  FileSearch,
  Filter,
  Gauge,
  GitCompareArrows,
  Layers,
  ListChecks,
  ListTree,
  Repeat2,
  ScrollText,
  Stethoscope,
  Table2,
  Target,
  TrendingUp,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CONFIDENCE_VI, type Readiness, type ReadinessResult } from '@modules/istqb/shared/analysis'
import {
  chapterLabel,
  ISTQB_TERMS,
  kLabel,
  READINESS_ORDER,
  READINESS_SCALE,
  readinessStatus,
  sectionLabel,
} from '@shared/istqbLabels'
import type { ExamMode } from '@modules/istqb/shared/types'
import type { DashboardFilter } from '@modules/istqb/shared/views'
import { usePageTitle } from '../../components/Page'
import { ActionBar, Button, Chip, Empty, Sheet, cx } from '../../components/ui'
import { terminologyAccuracy, termStats } from '../../lib/glossary'
import { MODE_VI, modeLabel } from '../../lib/istqb'
import {
  FilterChips,
  DateField,
  dateVi,
  dayVi,
  heat,
  Meter,
  mmss,
  Panel,
  PASS_PCT,
  PATTERN_VI,
  pct,
  softTone,
  STRENGTH_VI,
  toneOf,
  toneText,
  TrendChart,
  TrendLegend,
  type Tone,
} from '../../lib/istqb-analysis/kit'
import { newReportHref } from '../../lib/istqb-analysis/reports'
import { dashboardOf, diagnoseHref, MODE_OPTIONS, togglePick } from '../../lib/istqb-analysis/views'
import { useApp } from '../../store'
import { BandChip, loName, useIstqb } from './parts'

const TREND_VI = {
  improved: { vi: 'Tiến bộ', tone: 'success' },
  regressed: { vi: 'Đi xuống', tone: 'danger' },
  unchanged: { vi: 'Không đổi', tone: 'neutral' },
  new: { vi: 'Mới làm', tone: 'accent' },
  insufficient: { vi: 'Chưa đủ dữ liệu', tone: 'neutral' },
} as const
const TREND_ORDER = ['regressed', 'unchanged', 'improved', 'new', 'insufficient']

const READY_TONE: Record<Readiness, Tone> = {
  not_ready: 'danger',
  borderline: 'warning',
  approaching: 'info',
  likely_ready: 'success',
}
const SCALE = READINESS_ORDER
const FILL: Record<Readiness, string> = {
  not_ready: 'bg-danger',
  borderline: 'bg-warning',
  approaching: 'bg-info',
  likely_ready: 'bg-success',
}
const CHAPTERS = [1, 2, 3, 4, 5, 6]

// Ô số liệu có sắc thái
function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  tone = 'accent',
}: {
  icon: typeof Target
  label: string
  value: string | number
  sub?: string
  tone?: Tone
}) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface p-3">
      <div className="flex items-center gap-1.5 text-caption font-semibold text-muted">
        <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-control', softTone(tone))}>
          <Icon className="size-3.5" />
        </span>
        <span className="line-clamp-2 min-w-0 break-words">{label}</span>
      </div>
      <div
        className={cx('mt-1.5 font-display text-title font-semibold tabular-nums', tone !== 'accent' && toneText(tone))}
      >
        {value}
      </div>
      {sub && <div className="text-caption leading-snug text-faint">{sub}</div>}
    </div>
  )
}

// Thẻ mức sẵn sàng (desktop ReadinessCard): thang 4 mức, việc nên làm, LO cần ôn gấp, rủi ro, bằng chứng
export function ReadinessPanel({ r }: { r: ReadinessResult }) {
  const navigate = useNavigate()
  const status = readinessStatus(r)
  // Chưa có đề chuẩn: thang không tô màu nào, nhãn xám trung tính (PLAN 2.8)
  const at = status.insufficient ? -1 : SCALE.indexOf(r.level)
  return (
    <Panel
      title="Mức sẵn sàng thi"
      icon={Gauge}
      tone={status.insufficient ? 'neutral' : READY_TONE[r.level]}
      subtitle="Từ 3 đề chuẩn gần nhất"
      testId="istqb-readiness"
      help={
        <>
          <p>
            Mức sẵn sàng ước lượng từ các đề chuẩn 40 câu gần nhất, theo thang 4 mức:{' '}
            {SCALE.map((s) => READINESS_SCALE[s]).join(' · ')}. Ngưỡng đạt là 26/40 (65%). Không phải lời hứa đỗ.
          </p>
          <p>
            Độ tin cậy cho biết ước lượng chắc tới đâu: càng nhiều đề chuẩn và càng phủ nhiều LO thì càng tin cậy. Mức
            này luôn tính trên toàn bộ lịch sử, không theo bộ lọc.
          </p>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <div className="flex gap-1" aria-hidden>
            {SCALE.map((s, i) => (
              <span key={s} className={cx('h-1.5 flex-1 rounded-full', i <= at ? FILL[r.level] : 'bg-surface-3')} />
            ))}
          </div>
          <div className="mt-1 grid grid-cols-4 text-caption text-faint">
            {SCALE.map((s, i) => (
              <span
                key={s}
                className={cx(i === at && 'font-semibold text-text', i > 0 && 'text-center', i === 3 && 'text-right')}
              >
                {READINESS_SCALE[s]}
              </span>
            ))}
          </div>
        </div>
        {status.insufficient ? (
          <p className="text-sm text-muted" data-testid="istqb-readiness-level">
            {status.label}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip
              tone={
                ({ danger: 'danger', warning: 'warning', info: 'accent', success: 'success' } as const)[
                  READY_TONE[r.level] as 'danger' | 'warning' | 'info' | 'success'
                ]
              }
            >
              {status.label}
            </Chip>
            <Chip>{CONFIDENCE_VI[r.confidence]}</Chip>
            <Chip tone={r.coverage.answered < r.coverage.total * 0.8 ? 'warning' : 'neutral'}>
              Phủ {r.coverage.answered}/{r.coverage.total} LO
            </Chip>
          </div>
        )}
        {r.actions.length > 0 && (
          <div className="rounded-card bg-accent/10 p-3">
            <p className="flex items-center gap-1.5 text-caption font-semibold text-accent">
              <ListChecks className="size-4" /> Nên làm tiếp
            </p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm" data-testid="istqb-readiness-actions">
              {r.actions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ol>
          </div>
        )}
        {r.criticalLos.length > 0 && (
          <div>
            <p className="text-caption font-semibold text-muted">Mục tiêu học (LO) cần ôn gấp</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {r.criticalLos.slice(0, 12).map((lo) => (
                <button
                  key={lo}
                  type="button"
                  onClick={() => navigate(`/istqb/learn/${lo}`)}
                  className="min-h-11 rounded-control border border-danger/40 px-2.5 text-caption tabular-nums text-danger active:bg-danger/10"
                >
                  {lo}
                </button>
              ))}
              {r.criticalLos.length > 12 && (
                <span className="self-center text-caption text-faint">+{r.criticalLos.length - 12} LO</span>
              )}
            </div>
          </div>
        )}
        {!status.insufficient && r.risks.length > 0 && (
          <div>
            <p className="flex items-center gap-1.5 text-caption font-semibold text-muted">
              <AlertTriangle className="size-3.5 text-warning" /> Rủi ro còn lại
            </p>
            <ul className="mt-1 space-y-1 text-sm">
              {r.risks.map((e) => (
                <li key={e} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-warning" />
                  <span>{e}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <details className="rounded-control border border-line px-3 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-caption font-semibold text-muted">
            <ScrollText className="size-3.5" /> Bằng chứng ({r.evidence.length})
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
            {r.evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </details>
        <p className="text-caption text-faint">
          Đánh giá dựa trên các đề chuẩn đã làm trong app; không phải điểm thi chính thức và không đảm bảo kết quả thi.
        </p>
      </div>
    </Panel>
  )
}

export default function IstqbDashboard() {
  usePageTitle('Phân tích năng lực', { back: '/istqb' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const { attempts, done } = useIstqb()
  const [mode, setMode] = useState<ExamMode | ''>('')
  const [last, setLast] = useState(0)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [chapter, setChapter] = useState(0)
  const [pick, setPick] = useState<string[]>([])
  const filter: DashboardFilter = useMemo(
    () => ({
      ...(mode ? { mode } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...(last ? { last } : {}),
    }),
    [mode, from, to, last],
  )
  const terminology = useMemo(() => terminologyAccuracy(termStats(cache)), [cache])
  const data = useMemo(() => dashboardOf(attempts, filter, terminology), [attempts, filter, terminology])
  const filtered = !!(mode || from || to || last)

  if (!done.length)
    return (
      <Empty
        icon={<Activity className="size-8" />}
        action={
          <Button variant="primary" onClick={() => navigate('/istqb/practice')}>
            Làm bài đầu tiên
          </Button>
        }
      >
        Chưa có bài nào đã nộp để phân tích. Làm một đề thi thử hoặc bài luyện; bài làm trên máy tính cũng hiện ở đây
        sau khi đồng bộ.
      </Empty>
    )

  const st = data.stats
  const bh = data.behaviour
  const los = data.los.filter((l) => !chapter || l.chapter === chapter)
  const recent = data.trend.slice(-10).reverse()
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
  const filterText = [
    mode ? MODE_VI[mode] : '',
    last ? `${last} bài gần nhất` : '',
    from || to ? `${from || '…'} → ${to || '…'}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="space-y-3 pb-4" data-testid="page-istqb-dashboard">
      <p className="px-1 text-caption text-muted">
        Điểm mạnh, điểm yếu và xu hướng từ chính các bài bạn đã làm. Mức hiểu là chỉ số học tập nội bộ, không phải điểm
        chính thức của ISTQB.
      </p>

      <div className="flex items-center gap-2">
        <Button
          icon={<Filter className="size-4" />}
          onClick={() => setFilterOpen(true)}
          className="min-w-0 flex-1 justify-start"
          data-testid="istqb-dashboard-filter"
        >
          <span className="truncate">{filtered ? filterText : 'Lọc: mọi bài'}</span>
        </Button>
        {filtered && (
          <Button
            variant="ghost"
            aria-label="Bỏ lọc"
            icon={<X className="size-4" />}
            onClick={() => {
              setMode('')
              setLast(0)
              setFrom('')
              setTo('')
            }}
          />
        )}
      </div>
      {filtered && (
        <p className="px-1 text-caption text-faint">Mức sẵn sàng luôn tính trên toàn bộ lịch sử, không theo bộ lọc.</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="primary"
          icon={<FileSearch className="size-4" />}
          onClick={() => navigate(newReportHref('gaps'))}
          data-testid="istqb-report-gaps"
        >
          Báo cáo lỗ hổng
        </Button>
        <Button icon={<FileSearch className="size-4" />} onClick={() => navigate(newReportHref('readiness'))}>
          Báo cáo sẵn sàng
        </Button>
      </div>
      <button
        type="button"
        onClick={() => navigate('/istqb/reports')}
        className="min-h-11 w-full rounded-control text-sm font-semibold text-accent active:bg-surface-2"
      >
        Các báo cáo đã lưu
      </button>

      <div className="grid grid-cols-2 gap-2" data-testid="istqb-stats">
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
          label="Mức cải thiện (điểm %/đề)"
          value={
            st.improvementPerExam === null ? '–' : `${st.improvementPerExam > 0 ? '+' : ''}${st.improvementPerExam}`
          }
          tone={st.improvementPerExam === null ? 'neutral' : st.improvementPerExam > 0 ? 'success' : 'danger'}
          sub={`${pct(st.firstPct)} → ${pct(st.latestPct)} · ${CONFIDENCE_VI[st.confidence]}`}
        />
      </div>
      <p className="px-1 text-caption text-faint">
        Điểm trung bình, cao nhất, tỉ lệ đạt và mức cải thiện chỉ tính đề chuẩn 40 câu: bài thích ứng, chẩn đoán và đề
        mẫu có bộ câu khác nhau nên không cộng chung được.
      </p>

      <Panel title="Điểm qua các bài" icon={TrendingUp} subtitle="Chạm một điểm để mở bài" testId="istqb-trend">
        {points.length === 0 ? (
          <p className="text-sm text-muted">Không có bài nào trong bộ lọc này.</p>
        ) : (
          <>
            <TrendChart points={points} onOpen={(id) => navigate(`/istqb/result/${id}`)} />
            <TrendLegend />
          </>
        )}
      </Panel>

      <ReadinessPanel r={data.readiness} />

      <Panel
        title="Theo chương và cấp độ câu hỏi"
        icon={Layers}
        help={
          <>
            <p>Tỉ lệ đúng theo 6 chương của giáo trình và theo cấp độ câu hỏi. Vạch dọc là ngưỡng đạt 65%.</p>
            <p>
              {ISTQB_TERMS.kLevel}: K1 · Nhớ là nhớ định nghĩa, K2 · Hiểu là hiểu và giải thích, K3 · Áp dụng là áp
              dụng vào tình huống (thường là câu bài tập kỹ thuật kiểm thử). Câu bỏ trống tính sai.
            </p>
          </>
        }
      >
        {data.chapters.map((c) => (
          <Meter
            key={c.key}
            label={chapterLabel(c.key)}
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
            detail={k.answered ? `${k.correct}/${k.answered}` : undefined}
            hint={k.answered ? CONFIDENCE_VI[k.confidence] : undefined}
          />
        ))}
      </Panel>

      <Panel
        title="Thuật ngữ (luyện Glossary)"
        icon={BookA}
        tone="info"
        testId="istqb-dashboard-terminology"
        action={
          <Button className="w-full" onClick={() => navigate('/istqb/glossary')}>
            Luyện thuật ngữ
          </Button>
        }
      >
        <p className="font-display text-title font-semibold tabular-nums">{pct(data.terminology.pct)}</p>
        <p className="text-caption text-faint">
          {data.terminology.answered} câu · {data.terminology.termsPractised} thuật ngữ ·{' '}
          {CONFIDENCE_VI[data.terminology.confidence]}
          {data.terminology.weakest.length > 0 &&
            ` · hay sai: ${data.terminology.weakest
              .slice(0, 3)
              .map((w) => w.name)
              .join(', ')}`}
        </p>
      </Panel>

      <Panel
        title="Lỗ hổng nghiêm trọng hiện tại"
        icon={AlertOctagon}
        tone="danger"
        subtitle="LO có ít nhất 2 câu đã làm và tỉ lệ đúng thấp – ưu tiên ôn trước"
        testId="istqb-critical"
        action={
          data.critical.length > 0 && (
            <Button
              variant="primary"
              className="w-full"
              icon={<Stethoscope className="size-4" />}
              onClick={() => navigate(diagnoseHref(data.critical.slice(0, 5).map((c) => c.lo)))}
              data-testid="istqb-diagnose-critical"
            >
              Chẩn đoán các lỗ hổng này
            </Button>
          )
        }
        help={
          <p>
            Bài chẩn đoán chỉ dùng câu bạn chưa từng làm cho các LO đã chọn, để kiểm chứng bạn đã thật sự hiểu hay chỉ
            nhớ câu. “Sai lặp lại” nghĩa là LO đó sai ở ít nhất 2 phiên khác nhau.
          </p>
        }
      >
        {data.critical.length === 0 ? (
          <p className="text-sm text-muted">
            Chưa có LO nào đủ bằng chứng để xếp vào lỗ hổng nghiêm trọng (cần ít nhất 2 câu đã làm cho một LO).
          </p>
        ) : (
          <ul className="-mx-1 divide-y divide-line">
            {data.critical.map((c) => (
              <li key={c.lo}>
                <button
                  type="button"
                  onClick={() => navigate(`/istqb/learn/${c.lo}`)}
                  className="flex min-h-12 w-full items-start gap-3 rounded-control px-1 py-2.5 text-left active:bg-surface-2"
                  data-testid="istqb-critical-lesson"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold tabular-nums">{c.lo}</span>
                      {c.recurring && <Chip tone="danger">sai lặp lại</Chip>}
                      {c.misconception && <Chip tone="warning">{PATTERN_VI[c.misconception] ?? c.misconception}</Chip>}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-caption text-muted" lang="en">
                      {c.text}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-caption tabular-nums">
                    <b className="text-danger">{c.pct}%</b>
                    <span className="block text-faint">{c.answered} câu</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Kiểu lỗi lặp lại"
        icon={Repeat2}
        tone="warning"
        subtitle="Lỗi tư duy được nhận ra qua các câu sai"
        help={
          <p>
            “Đã xác nhận” là lỗi gặp ít nhất 3 lần trong từ 2 phiên trở lên; “có khả năng” là lặp lại nhưng chưa đủ;
            “giả thuyết” là mới gặp 1 lần – chưa coi là điểm yếu.
          </p>
        }
      >
        {data.patterns.length === 0 ? (
          <p className="text-sm text-muted">Chưa có.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {data.patterns.slice(0, 8).map((p) => (
              <li key={p.kind} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <span className="flex items-center gap-2 text-caption">
                  <span className="tabular-nums text-muted">
                    {p.count} lần / {p.sessions} phiên
                  </span>
                  <Chip
                    tone={p.strength === 'confirmed' ? 'danger' : p.strength === 'probable' ? 'warning' : 'neutral'}
                  >
                    {STRENGTH_VI[p.strength]}
                  </Chip>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Hành vi làm bài" icon={Activity} tone="info" testId="istqb-behaviour">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="text-caption text-muted">Thời gian TB mỗi câu</dt>
            <dd className="font-display text-subtitle font-semibold tabular-nums">
              {bh.avgTimeSec === null ? '–' : `${bh.avgTimeSec}s`}
            </dd>
            <dd className="text-caption text-faint">
              đúng {bh.avgTimeCorrectSec ?? '–'}s · sai {bh.avgTimeWrongSec ?? '–'}s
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
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            {bh.repeatedlySkipped.length > 0 && (
              <div className="space-y-1 text-sm">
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
              <div className="space-y-1 text-sm">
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

      <Panel
        title="Xu hướng theo mục tiêu học (LO)"
        icon={GitCompareArrows}
        subtitle="3 bài gần nhất so với các bài trước"
        testId="istqb-lo-trend"
        help={
          <p>
            “Đã kiểm chứng bằng câu mới” nghĩa là phần tiến bộ đến từ câu bạn chưa từng gặp (đúng từ 75% trở lên). Nếu
            chỉ đúng ở câu đã gặp, có thể bạn đang nhớ đáp án.
          </p>
        }
      >
        {data.loTrend.length === 0 && (
          <p className="text-sm text-muted">
            Cần ít nhất 4 bài đã nộp (trong bộ lọc hiện tại) để thấy xu hướng theo LO.
          </p>
        )}
        {data.loTrend.length > 0 && loTrend.length === 0 && (
          <p className="text-sm text-muted">Mỗi LO cần ít nhất 2 câu ở cả hai giai đoạn mới kết luận được xu hướng.</p>
        )}
        <div className="space-y-4">
          {loGroups.map(({ t, items }) => (
            <div key={t}>
              <div className="mb-1.5 flex items-center gap-2">
                <Chip tone={TREND_VI[t].tone}>{TREND_VI[t].vi}</Chip>
                <span className="text-caption text-faint">{items.length} LO</span>
              </div>
              <ul className="space-y-1 text-sm">
                {items.map((c) => (
                  <li key={c.lo}>
                    <button
                      type="button"
                      onClick={() => navigate(`/istqb/learn/${c.lo}`)}
                      className="flex min-h-11 w-full flex-wrap items-baseline gap-x-2 rounded-control px-1 py-1 text-left active:bg-surface-2"
                    >
                      <span className="basis-full font-semibold">{loName(c.lo).title}</span>
                      <span className="text-caption tabular-nums text-muted">{c.lo}</span>
                      <span className="text-caption tabular-nums">
                        {c.before.answered ? `${c.before.correct}/${c.before.answered}` : '–'} →{' '}
                        {`${c.after.correct}/${c.after.answered}`}
                      </span>
                      {c.trend === 'improved' && (
                        <span
                          className={cx('text-caption', c.validatedWithNewQuestions ? 'text-success' : 'text-warning')}
                        >
                          {c.validatedWithNewQuestions
                            ? 'đã kiểm chứng bằng câu mới'
                            : 'chưa kiểm chứng – có thể do nhớ câu'}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Chương và cấp độ câu hỏi qua từng bài"
        icon={Table2}
        subtitle="10 bài gần nhất · xanh đạt ngưỡng, vàng sát ngưỡng, đỏ dưới 50% · vuốt ngang để xem hết"
      >
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-max min-w-full text-sm" data-testid="istqb-chapter-trend">
            <thead className="text-left text-caption text-muted">
              <tr>
                <th className="sticky left-0 bg-surface py-1.5 pr-2 font-medium">Ngày</th>
                <th className="px-1 font-medium">Kiểu</th>
                <th className="px-1 font-medium">Tổng</th>
                {['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'K1', 'K2', 'K3'].map((h) => (
                  <th key={h} className="px-1 text-center font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recent.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="sticky left-0 bg-surface py-1.5 pr-2 text-caption whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => navigate(`/istqb/result/${a.id}`)}
                      className="min-h-11 min-w-11 font-semibold text-accent"
                    >
                      {dayVi(a.submittedAt)}
                    </button>
                  </td>
                  <td className="px-1 text-caption whitespace-nowrap text-muted">{modeLabel(a)}</td>
                  <td className="px-1 font-semibold tabular-nums">{a.pct}%</td>
                  {['1', '2', '3', '4', '5', '6', 'K1', 'K2', 'K3'].map((k) => {
                    const v = (k.startsWith('K') ? a.kLevels[k] : a.chapters[k]) ?? null
                    return (
                      <td key={k} className="p-0.5 text-center">
                        <span
                          className={cx('block min-w-10 rounded-control px-1 py-1 text-caption tabular-nums', heat(v))}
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

      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="group" aria-label="Chương">
        {[0, ...CHAPTERS].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={chapter === c}
            onClick={() => setChapter(c)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3.5 text-sm',
              chapter === c ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {c ? `Chương ${c}` : 'Mọi chương'}
          </button>
        ))}
      </div>

      <Panel
        title="Theo mục syllabus"
        icon={ListTree}
        subtitle="Tỉ lệ đúng gộp các LO trong mục; mức “vững” của từng LO vẫn cần đủ bằng chứng ở bảng dưới"
      >
        <ul className="-mx-1 divide-y divide-line" data-testid="istqb-topic-table">
          {data.topics
            .filter((t) => !chapter || t.key.startsWith(`${chapter}.`))
            .map((t) => (
              <li key={t.key} className="flex items-start gap-3 px-1 py-2">
                <span className="w-9 shrink-0 pt-0.5 font-mono text-caption text-muted">{t.key}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm">
                    {sectionLabel(t.key, 'name')} <span className="text-caption text-faint">· {t.los.length} LO</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-caption text-muted">
                    {t.answered ? <BandChip band={t.shownBand} /> : <span className="text-faint">Chưa làm</span>}
                    <span>{CONFIDENCE_VI[t.confidence]}</span>
                  </div>
                </div>
                <span
                  className={cx(
                    'shrink-0 text-right text-caption tabular-nums',
                    toneText(toneOf(t.answered ? t.pct : null)),
                  )}
                >
                  {t.answered ? (
                    <>
                      <b>{t.pct}%</b>
                      <span className="block text-faint">
                        {t.correct}/{t.answered}
                      </span>
                    </>
                  ) : (
                    '–'
                  )}
                </span>
              </li>
            ))}
        </ul>
      </Panel>

      <Panel
        title="Theo mục tiêu học (LO)"
        icon={ListTree}
        subtitle="Chạm ô vuông để chọn tối đa 8 LO, rồi làm bài chẩn đoán bằng câu chưa gặp"
        help={
          <>
            <p>
              <b>Đúng</b>: số câu đúng trên số câu đã làm. <b>Câu mới</b>: đúng trên câu chưa từng gặp – thước đo trung
              thực nhất. <b>Phiên</b>: số bài có câu của LO này.
            </p>
            <p>
              Mức hiểu điểm cao vẫn bị chặn ở “Khá” nếu chưa đủ bằng chứng (ít nhất 3 phiên, 4 câu mới, 6 câu đã làm).
            </p>
            <p>{data.bands.map((b) => `${b.min}+: ${b.vi}`).join(' · ')}</p>
          </>
        }
      >
        <ul className="-mx-1 divide-y divide-line" data-testid="istqb-lo-table">
          {los.map((l) => {
            const on = pick.includes(l.lo)
            const full = !on && pick.length >= 8
            return (
              <li key={l.lo} className={cx('flex items-start gap-1', on && 'bg-accent/[0.06]')}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={`Chọn ${l.lo} để chẩn đoán`}
                  disabled={full}
                  onClick={() => setPick((p) => togglePick(p, l.lo))}
                  className="flex size-11 shrink-0 items-center justify-center disabled:opacity-40"
                >
                  <span
                    className={cx(
                      'flex size-5 items-center justify-center rounded-control border',
                      on ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong',
                    )}
                  >
                    {on && <Check className="size-3.5" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/istqb/learn/${l.lo}`)}
                  className="min-w-0 flex-1 rounded-control py-2 pr-1 text-left active:bg-surface-2"
                >
                  <p className="line-clamp-2 text-sm font-semibold">{loName(l.lo).title}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-caption tabular-nums text-muted">{l.lo}</span>
                    <span className="text-caption text-muted">{kLabel(l.k)}</span>
                    {l.answered ? (
                      <BandChip band={l.shownBand} />
                    ) : (
                      <span className="text-caption text-faint">Chưa làm</span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-caption tabular-nums text-faint">
                    <span>Đúng {l.answered ? `${l.correct}/${l.answered}` : '–'}</span>
                    <span>Câu mới {l.unseenAnswered ? `${l.unseenCorrect}/${l.unseenAnswered}` : '–'}</span>
                    <span>Phiên {l.sessions || '–'}</span>
                    <span>{CONFIDENCE_VI[l.confidence]}</span>
                  </div>
                  {l.gated && <div className="text-caption text-faint">điểm cao nhưng chưa đủ bằng chứng</div>}
                  {l.recurringError && <div className="text-caption text-danger">sai lặp lại qua nhiều phiên</div>}
                </button>
              </li>
            )
          })}
        </ul>
      </Panel>

      {pick.length > 0 && (
        <ActionBar className="block">
          <div className="flex flex-1 items-center gap-2">
            <Button variant="ghost" aria-label="Bỏ chọn" icon={<X className="size-4" />} onClick={() => setPick([])} />
            <Button
              variant="primary"
              className="flex-1"
              icon={<Stethoscope className="size-4" />}
              onClick={() => navigate(diagnoseHref(pick))}
            >
              Chẩn đoán {pick.length} LO đã chọn
            </Button>
          </div>
        </ActionBar>
      )}

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Lọc dữ liệu phân tích">
        <div className="space-y-4">
          <FilterChips<ExamMode | ''>
            label="Kiểu bài"
            value={mode}
            onChange={setMode}
            options={[{ value: '', label: 'Mọi kiểu' }, ...MODE_OPTIONS]}
          />
          <FilterChips<number>
            label="Số bài"
            value={last}
            onChange={setLast}
            options={[
              { value: 0, label: 'Mọi bài' },
              ...[3, 5, 10, 20].map((n) => ({ value: n, label: `${n} bài gần nhất` })),
            ]}
          />
          <div className="flex gap-2">
            <DateField label="Từ ngày" value={from} onChange={setFrom} max={to || undefined} />
            <DateField label="Đến ngày" value={to} onChange={setTo} min={from || undefined} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => {
                setMode('')
                setLast(0)
                setFrom('')
                setTo('')
              }}
            >
              Bỏ lọc
            </Button>
            <Button variant="primary" onClick={() => setFilterOpen(false)}>
              Xem kết quả
            </Button>
          </div>
          <p className="text-caption text-faint">Mức sẵn sàng luôn tính trên toàn bộ lịch sử, không theo bộ lọc.</p>
        </div>
      </Sheet>
    </div>
  )
}
