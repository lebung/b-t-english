// Mọi bài đã nộp (bất biến), có bộ lọc; chọn từ hai bài để so sánh và thấy rõ phần thay đổi
import { NAMES } from '@shared/names'
import {
  CheckCircle2,
  ChevronRight,
  FileSearch,
  GitCompare,
  History,
  Layers,
  Repeat2,
  Sparkles,
  Table2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  cx,
  DateInput,
  EmptyState,
  ErrorState,
  FilterBar,
  Input,
  LoadingBlock,
  NetLabel,
  PageHeader,
  Select,
  useNet,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import type { AttemptSummary } from '../../shared/analysis'
import type { ComparisonView } from '../../shared/views'
import { dateVi, LoName, mmss, MODE_VI, modeLabel, PATTERN_VI, pct } from '../components/common'
import { Callout, Delta, Panel, PASS_PCT, softTone, toneOf } from '../components/kit'
import { chapterLabel, isGradedMode, kLabel, outcomeLabel } from '../labels'

const TREND_VI = {
  improved: 'Tiến bộ',
  unchanged: 'Không đổi',
  regressed: 'Giảm',
  new: 'Mới kiểm tra',
  insufficient: 'Chưa đủ dữ liệu',
}
const PSTATUS_VI = { resolved: 'Đã hết', persistent: 'Còn lặp lại', new: 'Mới xuất hiện', improving: 'Giảm dần' }

// Hành vi thi mỗi bài: thời gian, lần đổi đáp án, độ chính xác cuối bài, câu lặp
function BehaviourTable({ cmp }: { cmp: ComparisonView }) {
  const byId = new Map(cmp.behaviour.map((b) => [b.id, b.behaviour]))
  const memById = new Map(cmp.memory.map((m) => [m.id, m]))
  return (
    <Panel title="Hành vi làm bài" icon={Table2} tone="info" testId="istqb-compare-behaviour">
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full text-body">
          <thead className="text-left text-caption text-muted">
            <tr>
              <th className="px-1 py-1.5 font-medium">Bài</th>
              <th className="px-1 font-medium">Thời gian làm</th>
              <th className="px-1 font-medium">TB/câu</th>
              <th className="px-1 font-medium">TB câu đúng / sai</th>
              <th className="px-1 font-medium" title="Tổng số câu đổi đáp án (đúng→sai / sai→đúng)">
                Đổi đáp án
              </th>
              <th className="px-1 font-medium">Bỏ trống</th>
              <th
                className="px-1 font-medium"
                title="Độ chính xác của câu trả lời trong 15% thời gian cuối, so với trước đó"
              >
                Đúng ở 15% thời gian cuối
              </th>
              <th className="px-1 font-medium" title="Câu K2/K3 trả lời sai dưới 20 giây">
                Sai nhanh
              </th>
              <th className="px-1 font-medium" title="Độ chính xác trên câu đã gặp so với câu mới">
                Câu đã gặp / mới
              </th>
            </tr>
          </thead>
          <tbody>
            {cmp.attempts.map((a) => {
              const b = byId.get(a.id)
              const m = memById.get(a.id)
              if (!b) return null
              return (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-1 py-1.5 whitespace-nowrap">
                    {modeLabel(a)} · {dateVi(a.submittedAt)}
                  </td>
                  <td className="px-1 tabular-nums">{mmss(a.durationSec)}</td>
                  <td className="px-1 tabular-nums">{b.avgTimeSec}s</td>
                  <td className="px-1 tabular-nums">
                    {b.avgTimeCorrectSec ?? '–'}s / {b.avgTimeWrongSec ?? '–'}s
                  </td>
                  <td className="px-1 tabular-nums">
                    {b.changed} ({b.changedCorrectToWrong} / {b.changedWrongToCorrect})
                  </td>
                  <td className="px-1 tabular-nums">{b.skipped}</td>
                  <td className="px-1">
                    {b.pressure.lateAnswered
                      ? `${pct(b.pressure.lateCorrectPct)} (${b.pressure.lateAnswered} câu) – trước đó ${pct(b.pressure.earlyCorrectPct)}`
                      : 'không có câu nào'}
                  </td>
                  <td className="px-1 tabular-nums">{b.fastWrong}</td>
                  <td className="px-1">
                    {m && m.repeated ? `${pct(m.repeatPct)} / ${pct(m.newPct)}` : `– / ${pct(m?.newPct)}`}
                    {m?.possibleMemorisation && (
                      <Badge tone="warning" className="ml-1">
                        có thể nhớ câu
                      </Badge>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

// Cuối trừ đầu; với câu sai và thời gian, giảm là tốt hơn
function DiffRow({ a, b }: { a: AttemptSummary; b: AttemptSummary }) {
  const cell = (x: number | null | undefined, y: number | null | undefined, unit = '', lowerIsBetter = false) => {
    if (x === null || x === undefined || y === null || y === undefined) return <td className="px-1 text-faint">–</td>
    const d = y - x
    const good = lowerIsBetter ? d < 0 : d > 0
    return (
      <td className={cx('px-1 tabular-nums', d === 0 ? 'text-muted' : good ? 'text-success' : 'text-danger')}>
        {d > 0 ? '+' : ''}
        {d}
        {unit}
      </td>
    )
  }
  return (
    <tr className="border-t-2 border-line-strong font-semibold" data-testid="istqb-compare-diff">
      <td className="px-1 py-1.5">Chênh lệch (cuối − đầu)</td>
      {cell(a.pct, b.pct, ' điểm %')}
      {cell(a.correct, b.correct)}
      {cell(a.wrong, b.wrong, '', true)}
      {cell(Math.round(a.durationSec / 60), Math.round(b.durationSec / 60), ' phút', true)}
      {[1, 2, 3, 4, 5, 6].map((c) => (
        <Fragment key={c}>{cell(a.chapters[String(c)], b.chapters[String(c)])}</Fragment>
      ))}
      {cell(a.kLevels.K1, b.kLevels.K1)}
      {cell(a.kLevels.K2, b.kLevels.K2)}
      {cell(a.kLevels.K3, b.kLevels.K3)}
      {cell(a.avgTimeSec, b.avgTimeSec, 's', true)}
    </tr>
  )
}

// Một dòng trước → sau: hai thanh mảnh và chip chênh lệch
function ChangeBar({
  label,
  title,
  before,
  after,
}: {
  label: string
  title?: string
  before: number | null | undefined
  after: number | null | undefined
}) {
  const bar = (v: number | null | undefined, faded: boolean) => (
    <span className="relative block h-1.5 rounded-full bg-surface-3">
      {v !== null && v !== undefined && (
        <span
          className={cx(
            'absolute inset-y-0 left-0 rounded-full',
            faded ? 'bg-faint/60' : v >= PASS_PCT ? 'bg-success' : v >= 50 ? 'bg-warning' : 'bg-danger',
          )}
          style={{ width: `${Math.max(2, v)}%` }}
        />
      )}
      <span className="absolute -inset-y-0.5 w-px bg-text/40" style={{ left: `${PASS_PCT}%` }} />
    </span>
  )
  const d = before !== null && before !== undefined && after !== null && after !== undefined ? after - before : null
  return (
    <div className="grid grid-cols-[minmax(0,7rem)_minmax(4rem,1fr)_auto] items-center gap-3 py-1" title={title}>
      <span className="truncate text-body">{label}</span>
      <span className="space-y-1">
        {bar(before, true)}
        {bar(after, false)}
      </span>
      <span className="flex w-36 items-center justify-end gap-2 text-caption tabular-nums">
        <span className="text-faint">{pct(before)}</span>→<span className="font-semibold">{pct(after)}</span>
        <Delta value={d} />
      </span>
    </div>
  )
}

// Trang lịch sử các bài đã nộp và so sánh
export default function IstqbHistoryPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<ExamMode | ''>('')
  const [passed, setPassed] = useState<'' | 'yes' | 'no'>('')
  const [chapter, setChapter] = useState(0)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [minPct, setMinPct] = useState('')
  const [maxPct, setMaxPct] = useState('')
  const num = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Math.min(100, Math.round(Number(v)) || 0)))
  const filter = {
    ...(mode ? { mode } : {}),
    ...(passed ? { passed: passed === 'yes' } : {}),
    ...(chapter ? { chapter } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(num(minPct) !== undefined ? { minPct: num(minPct) } : {}),
    ...(num(maxPct) !== undefined ? { maxPct: num(maxPct) } : {}),
  }
  const { data, error, reload } = useApi('istqb:history', filter, [mode, passed, chapter, from, to, minPct, maxPct])
  const [picked, setPicked] = useState<string[]>([])
  const [cmp, setCmp] = useState<ComparisonView | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const net = useNet()
  const [err, setErr] = useState<string | null>(null)
  const filtered = !!(mode || passed || chapter || from || to || minPct || maxPct)
  // Bài đang dở: nút ở trạng thái trống là "Làm tiếp", không dẫn tới trang có nút bắt đầu bị chặn
  const running = useApi('istqb:overview', undefined, []).data?.inProgress ?? null
  // Đã từng có bài: giữ hàng lọc (và bảng "Bộ lọc" đang mở) cả lúc kết quả lọc tạm rỗng
  const [hasAny, setHasAny] = useState(false)
  useEffect(() => {
    if (data?.length) setHasAny(true)
  }, [data])

  // Chạy so sánh các bài đã chọn
  const compare = async (ids: string[] = picked, key = 'cmp') => {
    setBusy(key)
    setErr(null)
    try {
      setPicked(ids)
      setCmp(await api('istqb:compare', { attemptIds: ids }))
      requestAnimationFrame(() => document.getElementById('istqb-compare-section')?.scrollIntoView({ block: 'start' }))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  // Tạo báo cáo từ các bài đã chọn
  const report = async () => {
    setBusy('report')
    try {
      const r = await api('istqb:report', { kind: 'comparison', attemptIds: picked })
      navigate(`/istqb/reports/${r.id}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }

  // Đầu so với mới nhất: hai bài thi chuẩn nếu có, nếu không thì hai bài bất kỳ
  const firstVsLatest = () => {
    const list = data ?? []
    const std = list.filter((a) => a.mode === 'standard')
    const pool = std.length >= 2 ? std : list
    if (pool.length >= 2) void compare([pool[pool.length - 1]!.id, pool[0]!.id], 'first')
  }

  const first = cmp?.attempts[0]
  const lastA = cmp && cmp.attempts.length >= 2 ? cmp.attempts[cmp.attempts.length - 1] : undefined
  const fixed = cmp?.patterns.filter((p) => p.status === 'resolved' || p.status === 'improving') ?? []
  const persisting = cmp?.patterns.filter((p) => p.status === 'persistent' || p.status === 'new') ?? []
  const loImproved = cmp?.loChanges.filter((c) => c.trend === 'improved') ?? []
  const loWorse =
    cmp?.loChanges.filter(
      (c) => c.trend === 'regressed' || (c.trend === 'unchanged' && c.after.correct < c.after.answered),
    ) ?? []

  return (
    <div className="space-y-6" data-testid="page-istqb-history">
      <PageHeader
        icon={<History />}
        title={NAMES.istqb.history.vi}
        subtitle="Bài đã nộp được lưu nguyên trạng, không sửa hay xóa được. Chọn từ 2 bài để so sánh."
        actions={
          (data?.length ?? 0) >= 2 && (
            <Button
              icon={<GitCompare className="size-4" />}
              loading={busy === 'first'}
              onClick={firstVsLatest}
              data-testid="istqb-first-vs-latest"
            >
              So sánh lần đầu với lần gần nhất
            </Button>
          )
        }
      />
      {/* Hàng lọc dùng chung (PLAN 2.7, d-istqb-13): hai ô chọn một hàng; chương, khoảng ngày, khoảng điểm trong "Bộ lọc".
          Chưa có bài nào thì không hiện. */}
      {(filtered || hasAny || (data?.length ?? 0) > 0) && (
        <FilterBar
          className="mb-0"
          testId="istqb-history-filter"
          moreActive={[chapter, from, to, minPct || maxPct].filter(Boolean).length}
          selects={[
            <Select
              key="mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as ExamMode | '')}
              aria-label="Loại bài"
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
              key="passed"
              value={passed}
              onChange={(e) => setPassed(e.target.value as '' | 'yes' | 'no')}
              aria-label="Kết quả"
              className="w-44"
            >
              <option value="">Đạt và chưa đạt</option>
              <option value="yes">Đạt</option>
              <option value="no">Chưa đạt</option>
            </Select>,
            <label key="chapter" className="flex flex-col gap-1 text-caption text-muted">
              Chương
              <Select value={chapter} onChange={(e) => setChapter(Number(e.target.value))} aria-label="Chương">
                <option value={0}>Mọi chương</option>
                {[1, 2, 3, 4, 5, 6].map((c) => (
                  <option key={c} value={c}>
                    Có câu chương {c}
                  </option>
                ))}
              </Select>
            </label>,
            <label key="from" className="flex flex-col gap-1 text-caption text-muted">
              Từ ngày
              <DateInput
                value={from}
                onChange={setFrom}
                max={to || undefined}
                aria-label="Từ ngày"
                className="w-full"
              />
            </label>,
            <label key="to" className="flex flex-col gap-1 text-caption text-muted">
              Đến ngày
              <DateInput value={to} onChange={setTo} min={from || undefined} aria-label="Đến ngày" className="w-full" />
            </label>,
            <div key="score" className="flex items-end gap-2">
              <label className="flex flex-1 flex-col gap-1 text-caption text-muted">
                Điểm từ (%)
                <Input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="0"
                  value={minPct}
                  onChange={(e) => setMinPct(e.target.value)}
                  aria-label="Điểm từ"
                />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-caption text-muted">
                đến (%)
                <Input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="100"
                  value={maxPct}
                  onChange={(e) => setMaxPct(e.target.value)}
                  aria-label="Điểm đến"
                />
              </label>
            </div>,
          ]}
          count={
            filtered && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setMode('')
                  setPassed('')
                  setChapter(0)
                  setFrom('')
                  setTo('')
                  setMinPct('')
                  setMaxPct('')
                }}
              >
                Bỏ lọc
              </Button>
            )
          }
        />
      )}

      {error && <ErrorState error={error} onRetry={() => void reload()} />}
      {!data ? (
        !error && <LoadingBlock />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<History />}
          title={filtered ? 'Không có bài nào khớp bộ lọc' : 'Chưa có bài nào'}
          body={filtered ? 'Thử nới điều kiện lọc.' : 'Làm một đề thi thử để bắt đầu theo dõi tiến bộ.'}
          action={
            !filtered &&
            (running ? (
              <Button variant="primary" onClick={() => navigate(`/istqb/exam/${running.attemptId}`)}>
                Làm tiếp bài đang dở
              </Button>
            ) : (
              <Button variant="primary" onClick={() => navigate('/istqb')}>
                Làm bài đầu tiên
              </Button>
            ))
          }
        />
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-2 text-caption text-muted">
            <span>{data.length} bài · mới nhất ở trên</span>
            <span>Thay đổi so với lần trước cùng loại</span>
          </div>
          {/* Cả hàng mở bài (d-istqb-14); ô chọn so sánh là vùng riêng 32px nằm trên lớp bấm của hàng */}
          <ul className="divide-y divide-line">
            {data.map((a, idx) => {
              const prev = data.slice(idx + 1).find((x) => x.mode === a.mode)
              const on = picked.includes(a.id)
              const outcome = outcomeLabel(a)
              return (
                <li
                  key={a.id}
                  className={cx(
                    'relative flex flex-wrap items-center gap-3 py-2 pr-3 pl-2 transition-colors hover:bg-surface-2',
                    on && 'bg-accent/[0.06]',
                  )}
                  data-testid="istqb-history-row"
                >
                  <label className="relative z-10 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-control">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={on}
                      onChange={(e) =>
                        setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))
                      }
                      aria-label="Chọn để so sánh"
                    />
                  </label>
                  <span
                    className={cx(
                      'flex size-11 shrink-0 items-center justify-center rounded-control font-display text-body font-semibold tabular-nums',
                      // Bài luyện không mang màu đạt/trượt (PLAN 2.6, d-istqb-19)
                      softTone(isGradedMode(a.mode) ? toneOf(a.pct) : 'info'),
                    )}
                  >
                    {a.pct}%
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="font-semibold tabular-nums outline-none after:absolute after:inset-0 after:rounded-control focus-visible:after:ring-2 focus-visible:after:ring-accent"
                        onClick={() => navigate(`/istqb/result/${a.id}`)}
                        aria-label={`Mở bài ${modeLabel(a)} ngày ${dateVi(a.submittedAt)}: ${a.score}/${a.max} câu (${a.pct}%)`}
                      >
                        {a.score}/{a.max} câu
                      </button>
                      {outcome && <Badge tone={outcome.tone}>{outcome.vi}</Badge>}
                      <Badge>{modeLabel(a)}</Badge>
                    </div>
                    <div className="mt-0.5 text-caption text-muted tabular-nums">
                      đúng {a.correct} · sai {a.wrong} · bỏ {a.skipped} · {mmss(a.durationSec)}
                    </div>
                  </div>
                  {prev ? (
                    <Delta value={a.pct - prev.pct} unit=" điểm %" />
                  ) : (
                    <span className="text-caption text-muted">lần đầu</span>
                  )}
                  <span className="w-24 text-right text-caption text-muted">{dateVi(a.submittedAt)}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {picked.length >= 2 && (
        <div className="sticky bottom-4 z-10 flex justify-center">
          <div className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-2 shadow-[var(--shadow-flyout)]">
            <span className="text-body">
              Đã chọn <b>{picked.length}</b> bài
            </span>
            <Button size="sm" variant="ghost" icon={<X className="size-4" />} onClick={() => setPicked([])}>
              Bỏ chọn
            </Button>
            <Button
              variant="primary"
              icon={<GitCompare className="size-4" />}
              loading={busy === 'cmp'}
              onClick={() => void compare()}
              data-testid="istqb-compare"
            >
              So sánh {picked.length} bài
            </Button>
          </div>
        </div>
      )}
      {err && <ErrorState compact error={err} />}

      {cmp && (
        <section id="istqb-compare-section" className="scroll-mt-4 space-y-4" data-testid="istqb-comparison">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-subtitle font-semibold">So sánh {cmp.attempts.length} bài</h2>
            <Button
              size="sm"
              icon={<FileSearch className="size-4" />}
              loading={busy === 'report'}
              onClick={() => void report()}
              disabled={net.disabled}
              title={net.title}
            >
              <NetLabel online={net.online}>Báo cáo so sánh</NetLabel>
            </Button>
          </div>

          {cmp.pairs.map((p) => (
            <Callout
              key={p.b}
              tone={p.result.comparable ? 'success' : 'warning'}
              icon={p.result.comparable ? CheckCircle2 : TriangleAlert}
              title={p.result.comparable ? 'Hai bài so sánh được trực tiếp' : 'Hạn chế khi so sánh'}
            >
              <p className="text-caption text-muted">
                Chung {Math.round(p.result.loOverlap * 100)}% LO · {p.result.sharedQuestions} câu lặp lại
              </p>
              {p.result.limitations.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-warning">
                  {p.result.limitations.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              )}
            </Callout>
          ))}

          {first && lastA && (
            <Panel
              title="Thay đổi nổi bật (bài đầu → bài cuối)"
              icon={Layers}
              subtitle={`${modeLabel(first)} ${dateVi(first.submittedAt)} → ${modeLabel(lastA)} ${dateVi(lastA.submittedAt)} · thanh mờ là bài đầu`}
            >
              <div className="mb-4 flex flex-wrap items-center gap-4">
                <span className="font-display text-title font-semibold tabular-nums">
                  <span className="text-faint">{first.pct}%</span> → {lastA.pct}%
                </span>
                <Delta value={lastA.pct - first.pct} unit=" điểm %" className="text-body" />
                <span className="text-body text-muted">
                  sai {first.wrong} → {lastA.wrong} · thời gian {mmss(first.durationSec)} → {mmss(lastA.durationSec)}
                </span>
              </div>
              <div className="grid gap-x-8 md:grid-cols-2">
                <div>
                  {[1, 2, 3, 4, 5, 6].map((c) => (
                    <ChangeBar
                      key={c}
                      label={chapterLabel(c, 'short')}
                      title={chapterLabel(c)}
                      before={first.chapters[String(c)]}
                      after={lastA.chapters[String(c)]}
                    />
                  ))}
                </div>
                <div>
                  {(['K1', 'K2', 'K3'] as const).map((k) => (
                    <ChangeBar key={k} label={kLabel(k)} before={first.kLevels[k]} after={lastA.kLevels[k]} />
                  ))}
                </div>
              </div>
            </Panel>
          )}

          <div className="grid items-start gap-4 md:grid-cols-2">
            <Panel
              title="Đã khắc phục"
              icon={Sparkles}
              tone="success"
              subtitle="Kiểu lỗi giảm hoặc hết, LO trước sai nay đúng"
            >
              {fixed.length + loImproved.length === 0 && (
                <p className="text-body text-muted">Chưa có thay đổi tích cực rõ ràng.</p>
              )}
              <ul className="space-y-1.5 text-body">
                {fixed.map((p) => (
                  <li key={p.kind} className="flex gap-2">
                    <span className="flex-1">{PATTERN_VI[p.kind] ?? p.kind}</span>
                    <span className="text-muted tabular-nums">
                      {p.before} → {p.after}
                    </span>
                    <Badge tone="success">{PSTATUS_VI[p.status]}</Badge>
                  </li>
                ))}
                {loImproved.map((c) => (
                  <li key={c.lo} className="flex flex-wrap gap-2">
                    <span className="w-20 shrink-0 font-medium tabular-nums">{c.lo}</span>
                    <span className="flex-1 text-muted tabular-nums">
                      {c.before.correct}/{c.before.answered} → {c.after.correct}/{c.after.answered}
                    </span>
                    {!c.validatedWithNewQuestions && <Badge tone="warning">chưa kiểm chứng bằng câu mới</Badge>}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Vẫn lặp lại hoặc mới xuất hiện" icon={Repeat2} tone="danger" subtitle="Cần tiếp tục ôn">
              {persisting.length + loWorse.length === 0 && (
                <p className="text-body text-muted">Không có lỗi nào lặp lại.</p>
              )}
              <ul className="space-y-1.5 text-body">
                {persisting.map((p) => (
                  <li key={p.kind} className="flex gap-2">
                    <span className="flex-1">{PATTERN_VI[p.kind] ?? p.kind}</span>
                    <span className="text-muted tabular-nums">
                      {p.before} → {p.after}
                    </span>
                    <Badge tone={p.status === 'new' ? 'warning' : 'danger'}>{PSTATUS_VI[p.status]}</Badge>
                  </li>
                ))}
                {loWorse.map((c) => (
                  <li key={c.lo} className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="w-20 shrink-0 text-left font-medium tabular-nums hover:text-accent hover:underline"
                      onClick={() => navigate(`/istqb/learn/${c.lo}`)}
                    >
                      {c.lo}
                    </button>
                    <span className="flex-1 text-muted tabular-nums">
                      {c.before.correct}/{c.before.answered} → {c.after.correct}/{c.after.answered}
                    </span>
                    <span className="text-caption">{TREND_VI[c.trend]}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel title="Bảng số liệu" icon={Table2}>
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full text-body">
                <thead className="text-left text-caption text-muted">
                  <tr>
                    <th className="px-1 py-1.5 font-medium">Bài</th>
                    <th className="px-1 font-medium">Điểm</th>
                    <th className="px-1 font-medium">Đúng</th>
                    <th className="px-1 font-medium">Sai</th>
                    <th className="px-1 font-medium">Thời gian</th>
                    {[1, 2, 3, 4, 5, 6].map((c) => (
                      <th key={c} className="px-1 font-medium">
                        Ch.{c}
                      </th>
                    ))}
                    <th className="px-1 font-medium">K1</th>
                    <th className="px-1 font-medium">K2</th>
                    <th className="px-1 font-medium">K3</th>
                    <th className="px-1 font-medium">TB/câu</th>
                  </tr>
                </thead>
                <tbody>
                  {cmp.attempts.map((a) => (
                    <tr key={a.id} className="border-t border-line tabular-nums">
                      <td className="px-1 py-1.5 whitespace-nowrap">
                        {modeLabel(a)} · {dateVi(a.submittedAt)}
                      </td>
                      <td className="px-1">{a.pct}%</td>
                      <td className="px-1">
                        {a.correct}/{a.max}
                      </td>
                      <td className="px-1">{a.wrong}</td>
                      <td className="px-1">{mmss(a.durationSec)}</td>
                      {[1, 2, 3, 4, 5, 6].map((c) => (
                        <td key={c} className="px-1">
                          {pct(a.chapters[String(c)])}
                        </td>
                      ))}
                      <td className="px-1">{pct(a.kLevels.K1)}</td>
                      <td className="px-1">{pct(a.kLevels.K2)}</td>
                      <td className="px-1">{pct(a.kLevels.K3)}</td>
                      <td className="px-1">{a.avgTimeSec}s</td>
                    </tr>
                  ))}
                  {cmp.attempts.length >= 2 && (
                    <DiffRow a={cmp.attempts[0]!} b={cmp.attempts[cmp.attempts.length - 1]!} />
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
          <BehaviourTable cmp={cmp} />
          <Panel title="Mục tiêu học (LO), bài đầu → bài cuối" icon={Layers} tone="neutral">
            <div className="grid gap-x-8 gap-y-1 text-body md:grid-cols-2">
              {cmp.loChanges
                .filter((c) => c.trend !== 'insufficient' || c.after.answered)
                .map((c) => (
                  <div key={c.lo} className="flex min-w-0 items-baseline gap-2">
                    <LoName lo={c.lo} codeFirst className="flex-1" />
                    <span className="shrink-0 text-muted tabular-nums">
                      {c.before.correct}/{c.before.answered} → {c.after.correct}/{c.after.answered}
                    </span>
                    <span className="shrink-0">{TREND_VI[c.trend]}</span>
                  </div>
                ))}
            </div>
          </Panel>
        </section>
      )}
    </div>
  )
}
