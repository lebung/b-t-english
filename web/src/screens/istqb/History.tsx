// Lịch sử bài ISTQB đã nộp (mọi máy) như desktop HistoryPage: bộ lọc (loại bài, đạt/chưa đạt, chương, ngày, điểm),
// chênh lệch so với bài trước cùng loại, chọn bài để so sánh hoặc "lần đầu với lần gần nhất", và màn so sánh đầy đủ
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileSearch,
  GitCompare,
  Layers,
  Repeat2,
  Sparkles,
  Table2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AttemptSummary } from '@modules/istqb/shared/analysis'
import type { ExamMode } from '@modules/istqb/shared/types'
import type { ComparisonView, HistoryFilter } from '@modules/istqb/shared/views'
import { chapterLabel, kLabel } from '@shared/istqbLabels'
import { HISTORY_DELTA_TITLE, HISTORY_FIRST } from '@shared/istqbProgress'
import { isGradedMode, outcomeOf } from '@shared/istqbResult'
import { FilterBar } from '../../components/FilterBar'
import { ActionBar, Button, Card, Chip, Empty, Input, Notice, cx } from '../../components/ui'
import { scrollMainToTop } from '../../lib/scroll'
import { MODE_VI, modeLabel } from '../../lib/istqb'
import {
  Callout,
  ChangeBar,
  FilterChips,
  DateField,
  dateVi,
  Delta,
  mmss,
  Panel,
  PATTERN_VI,
  pct,
  softTone,
  toneOf,
} from '../../lib/istqb-analysis/kit'
import { newReportHref } from '../../lib/istqb-analysis/reports'
import {
  compareAttempts,
  CompareError,
  deltaVsPrevious,
  firstVsLatest,
  historyOf,
  MODE_OPTIONS,
} from '../../lib/istqb-analysis/views'
import { fmtDate, IstqbProgressTabs, useIstqb, useRunning } from './parts'
import { useApp } from '../../store'

const TREND_VI = {
  improved: 'Tiến bộ',
  unchanged: 'Không đổi',
  regressed: 'Giảm',
  new: 'Mới kiểm tra',
  insufficient: 'Chưa đủ dữ liệu',
}
const PSTATUS_VI = { resolved: 'Đã hết', persistent: 'Còn lặp lại', new: 'Mới xuất hiện', improving: 'Giảm dần' }

// Số phần trăm từ ô nhập (rỗng = không lọc)
const numOf = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Math.min(100, Math.round(Number(v)) || 0)))

// Dòng chênh lệch cuối − đầu của bảng số liệu
function DiffRow({ a, b }: { a: AttemptSummary; b: AttemptSummary }) {
  const cell = (x: number | null | undefined, y: number | null | undefined, unit = '', lowerIsBetter = false) => {
    if (x === null || x === undefined || y === null || y === undefined) return <td className="px-1.5 text-faint">–</td>
    const d = y - x
    const good = lowerIsBetter ? d < 0 : d > 0
    return (
      <td className={cx('px-1.5 tabular-nums', d === 0 ? 'text-muted' : good ? 'text-success' : 'text-danger')}>
        {d > 0 ? '+' : ''}
        {d}
        {unit}
      </td>
    )
  }
  return (
    <tr className="border-t-2 border-line-strong font-semibold" data-testid="istqb-compare-diff">
      <td className="sticky left-0 bg-surface py-1.5 pr-2">Chênh lệch</td>
      {cell(a.pct, b.pct, '%')}
      {cell(a.correct, b.correct)}
      {cell(a.wrong, b.wrong, '', true)}
      {cell(Math.round(a.durationSec / 60), Math.round(b.durationSec / 60), ' ph', true)}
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

// Màn so sánh các bài đã chọn (desktop HistoryPage phần so sánh)
function CompareView({ cmp, onBack }: { cmp: ComparisonView; onBack: () => void }) {
  const navigate = useNavigate()
  const first = cmp.attempts[0]!
  const lastA = cmp.attempts[cmp.attempts.length - 1]!
  const fixed = cmp.patterns.filter((p) => p.status === 'resolved' || p.status === 'improving')
  const persisting = cmp.patterns.filter((p) => p.status === 'persistent' || p.status === 'new')
  const loImproved = cmp.loChanges.filter((c) => c.trend === 'improved')
  const loWorse = cmp.loChanges.filter(
    (c) => c.trend === 'regressed' || (c.trend === 'unchanged' && c.after.correct < c.after.answered),
  )
  const byId = new Map(cmp.behaviour.map((b) => [b.id, b.behaviour]))
  const memById = new Map(cmp.memory.map((m) => [m.id, m]))
  return (
    <section className="space-y-3 pb-4" data-testid="istqb-comparison">
      <div className="flex items-center gap-2">
        <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={onBack}>
          Danh sách
        </Button>
        <h2 className="min-w-0 flex-1 truncate font-display text-body-lg font-semibold">
          So sánh {cmp.attempts.length} bài
        </h2>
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

      <Panel
        title="Thay đổi nổi bật"
        icon={Layers}
        subtitle={`${modeLabel(first)} ${dateVi(first.submittedAt)} → ${modeLabel(lastA)} ${dateVi(lastA.submittedAt)} · thanh mờ là bài đầu`}
      >
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-display text-title font-semibold tabular-nums">
            <span className="text-faint">{first.pct}%</span> → {lastA.pct}%
          </span>
          <Delta value={lastA.pct - first.pct} unit=" điểm phần trăm" className="text-body" />
          <span className="basis-full text-body text-muted">
            sai {first.wrong} → {lastA.wrong} · thời gian {mmss(first.durationSec)} → {mmss(lastA.durationSec)}
          </span>
        </div>
        {[1, 2, 3, 4, 5, 6].map((c) => (
          <ChangeBar
            key={c}
            label={chapterLabel(c)}
            before={first.chapters[String(c)]}
            after={lastA.chapters[String(c)]}
          />
        ))}
        <div className="my-2 border-t border-line" />
        {(['K1', 'K2', 'K3'] as const).map((k) => (
          <ChangeBar key={k} label={kLabel(k)} before={first.kLevels[k]} after={lastA.kLevels[k]} />
        ))}
      </Panel>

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
            <li key={p.kind} className="flex items-center gap-2">
              <span className="min-w-0 flex-1">{PATTERN_VI[p.kind] ?? p.kind}</span>
              <span className="tabular-nums text-muted">
                {p.before} → {p.after}
              </span>
              <Chip tone="success">{PSTATUS_VI[p.status]}</Chip>
            </li>
          ))}
          {loImproved.map((c) => (
            <li key={c.lo} className="flex flex-wrap items-center gap-x-2">
              <span className="w-20 shrink-0 font-medium tabular-nums">{c.lo}</span>
              <span className="flex-1 tabular-nums text-muted">
                {c.before.correct}/{c.before.answered} → {c.after.correct}/{c.after.answered}
              </span>
              {!c.validatedWithNewQuestions && <Chip tone="warning">chưa kiểm chứng bằng câu mới</Chip>}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Vẫn lặp lại hoặc mới xuất hiện" icon={Repeat2} tone="danger" subtitle="Cần tiếp tục ôn">
        {persisting.length + loWorse.length === 0 && <p className="text-body text-muted">Không có lỗi nào lặp lại.</p>}
        <ul className="space-y-1 text-body">
          {persisting.map((p) => (
            <li key={p.kind} className="flex items-center gap-2 py-0.5">
              <span className="min-w-0 flex-1">{PATTERN_VI[p.kind] ?? p.kind}</span>
              <span className="tabular-nums text-muted">
                {p.before} → {p.after}
              </span>
              <Chip tone={p.status === 'new' ? 'warning' : 'danger'}>{PSTATUS_VI[p.status]}</Chip>
            </li>
          ))}
          {loWorse.map((c) => (
            <li key={c.lo}>
              <button
                type="button"
                onClick={() => navigate(`/istqb/learn/${c.lo}`)}
                className="flex min-h-11 w-full items-center gap-2 rounded-control text-left active:bg-surface-2"
              >
                <span className="w-20 shrink-0 font-medium tabular-nums text-accent">{c.lo}</span>
                <span className="flex-1 tabular-nums text-muted">
                  {c.before.correct}/{c.before.answered} → {c.after.correct}/{c.after.answered}
                </span>
                <span className="text-caption">{TREND_VI[c.trend]}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Bảng số liệu" icon={Table2} subtitle="Vuốt ngang để xem hết các cột">
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-max min-w-full text-body">
            <thead className="text-left text-caption text-muted">
              <tr>
                <th className="sticky left-0 bg-surface py-1.5 pr-2 font-medium">Bài</th>
                <th className="px-1.5 font-medium">Điểm</th>
                <th className="px-1.5 font-medium">Đúng</th>
                <th className="px-1.5 font-medium">Sai</th>
                <th className="px-1.5 font-medium">Thời gian</th>
                {[1, 2, 3, 4, 5, 6].map((c) => (
                  <th key={c} className="px-1.5 font-medium">
                    Ch.{c}
                  </th>
                ))}
                <th className="px-1.5 font-medium">K1</th>
                <th className="px-1.5 font-medium">K2</th>
                <th className="px-1.5 font-medium">K3</th>
                <th className="px-1.5 font-medium">TB/câu</th>
              </tr>
            </thead>
            <tbody>
              {cmp.attempts.map((a) => (
                <tr key={a.id} className="border-t border-line tabular-nums">
                  <td className="sticky left-0 bg-surface py-1.5 pr-2 text-caption whitespace-nowrap">
                    {modeLabel(a)}
                    <span className="block text-faint">{dateVi(a.submittedAt)}</span>
                  </td>
                  <td className="px-1.5">{a.pct}%</td>
                  <td className="px-1.5">
                    {a.correct}/{a.max}
                  </td>
                  <td className="px-1.5">{a.wrong}</td>
                  <td className="px-1.5">{mmss(a.durationSec)}</td>
                  {[1, 2, 3, 4, 5, 6].map((c) => (
                    <td key={c} className="px-1.5">
                      {pct(a.chapters[String(c)])}
                    </td>
                  ))}
                  <td className="px-1.5">{pct(a.kLevels.K1)}</td>
                  <td className="px-1.5">{pct(a.kLevels.K2)}</td>
                  <td className="px-1.5">{pct(a.kLevels.K3)}</td>
                  <td className="px-1.5">{a.avgTimeSec}s</td>
                </tr>
              ))}
              {cmp.attempts.length >= 2 && <DiffRow a={first} b={lastA} />}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Hành vi làm bài" icon={Table2} tone="info" testId="istqb-compare-behaviour">
        <div className="space-y-2">
          {cmp.attempts.map((a) => {
            const b = byId.get(a.id)
            const m = memById.get(a.id)
            if (!b) return null
            return (
              <div key={a.id} className="rounded-card bg-surface-2 p-3 text-body">
                <div className="mb-1.5 font-semibold">
                  {modeLabel(a)} · {dateVi(a.submittedAt)}
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-caption">
                  <div>
                    <dt className="text-muted">Thời gian làm</dt>
                    <dd className="tabular-nums">{mmss(a.durationSec)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">TB/câu (đúng / sai)</dt>
                    <dd className="tabular-nums">
                      {b.avgTimeSec}s ({b.avgTimeCorrectSec ?? '–'}s / {b.avgTimeWrongSec ?? '–'}s)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Đổi đáp án (đ→s / s→đ)</dt>
                    <dd className="tabular-nums">
                      {b.changed} ({b.changedCorrectToWrong} / {b.changedWrongToCorrect})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Bỏ trống · sai nhanh</dt>
                    <dd className="tabular-nums">
                      {b.skipped} · {b.fastWrong}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-muted">Đúng ở 15% thời gian cuối</dt>
                    <dd>
                      {b.pressure.lateAnswered
                        ? `${pct(b.pressure.lateCorrectPct)} (${b.pressure.lateAnswered} câu) – trước đó ${pct(b.pressure.earlyCorrectPct)}`
                        : 'không có câu nào'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-muted">Câu đã gặp / câu mới</dt>
                    <dd className="flex flex-wrap items-center gap-1.5">
                      {m && m.repeated ? `${pct(m.repeatPct)} / ${pct(m.newPct)}` : `– / ${pct(m?.newPct)}`}
                      {m?.possibleMemorisation && <Chip tone="warning">có thể nhớ câu</Chip>}
                    </dd>
                  </div>
                </dl>
              </div>
            )
          })}
        </div>
      </Panel>

      <Panel title="Mục tiêu học (LO), bài đầu → bài cuối" icon={Layers} tone="neutral">
        <div className="space-y-1 text-body">
          {cmp.loChanges
            .filter((c) => c.trend !== 'insufficient' || c.after.answered)
            .map((c) => (
              <div key={c.lo} className="flex gap-2">
                <span className="w-20 shrink-0 tabular-nums">{c.lo}</span>
                <span className="flex-1 tabular-nums text-muted">
                  {c.before.correct}/{c.before.answered} → {c.after.correct}/{c.after.answered}
                </span>
                <span className="text-caption">{TREND_VI[c.trend]}</span>
              </div>
            ))}
        </div>
      </Panel>

      <ActionBar className="block">
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          icon={<FileSearch className="size-5" />}
          onClick={() =>
            navigate(
              newReportHref(
                'comparison',
                cmp.attempts.map((a) => a.id),
              ),
            )
          }
        >
          Báo cáo so sánh
        </Button>
      </ActionBar>
    </section>
  )
}

// Lịch sử là trang đầu của tab Tiến độ (PLAN UX 3.6), hàng trang con Lịch sử · Phân tích · Báo cáo ở đầu
export default function IstqbHistory() {
  return (
    <>
      <IstqbProgressTabs />
      <HistoryBody />
    </>
  )
}

function HistoryBody() {
  const lang = useApp((s) => s.lang)
  const navigate = useNavigate()
  const { attempts } = useIstqb()
  const running = useRunning()
  const [mode, setMode] = useState<ExamMode | ''>('')
  const [passed, setPassed] = useState<'' | 'yes' | 'no'>('')
  const [chapter, setChapter] = useState(0)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [minPct, setMinPct] = useState('')
  const [maxPct, setMaxPct] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [cmpIds, setCmpIds] = useState<string[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const filter: HistoryFilter = useMemo(
    () => ({
      ...(mode ? { mode } : {}),
      ...(passed ? { passed: passed === 'yes' } : {}),
      ...(chapter ? { chapter } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...(numOf(minPct) !== undefined ? { minPct: numOf(minPct) } : {}),
      ...(numOf(maxPct) !== undefined ? { maxPct: numOf(maxPct) } : {}),
    }),
    [mode, passed, chapter, from, to, minPct, maxPct],
  )
  const list = useMemo(() => historyOf(attempts, filter), [attempts, filter])
  const total = useMemo(() => attempts.filter((a) => a.status === 'submitted').length, [attempts])
  const filtered = Object.keys(filter).length > 0
  const cmp = useMemo(() => {
    if (!cmpIds) return null
    try {
      return compareAttempts(attempts, cmpIds)
    } catch {
      return null
    }
  }, [attempts, cmpIds])

  const compare = (ids: string[]) => {
    setErr(null)
    try {
      compareAttempts(attempts, ids)
      setPicked(ids)
      setCmpIds(ids)
      scrollMainToTop()
    } catch (e) {
      setErr(e instanceof CompareError ? e.message : String(e))
    }
  }
  const reset = () => {
    setMode('')
    setPassed('')
    setChapter(0)
    setFrom('')
    setTo('')
    setMinPct('')
    setMaxPct('')
  }

  if (cmp) return <CompareView cmp={cmp} onBack={() => setCmpIds(null)} />

  const pair = firstVsLatest(list)
  const filterText = [
    mode ? MODE_VI[mode] : '',
    passed ? (passed === 'yes' ? 'Đạt' : 'Chưa đạt') : '',
    chapter ? `Có câu chương ${chapter}` : '',
    from || to ? `${from || '…'} → ${to || '…'}` : '',
    minPct || maxPct ? `${minPct || 0}–${maxPct || 100}%` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="space-y-3 pb-4" data-testid="page-istqb-history">
      {/* Chưa có bài nào thì không hiện hàng lọc và nút so sánh (p-istqb-15) */}
      {total > 0 && (
        <FilterBar
          title="Lọc lịch sử"
          summary={filterText}
          active={filtered}
          onClear={reset}
          resultText={`Xem ${list.length} bài`}
          testId="istqb-history-filter"
        >
          <FilterChips<ExamMode | ''>
            label="Loại bài"
            value={mode}
            onChange={setMode}
            options={[{ value: '', label: 'Mọi loại bài' }, ...MODE_OPTIONS]}
          />
          <FilterChips<'' | 'yes' | 'no'>
            label="Kết quả"
            value={passed}
            onChange={setPassed}
            options={[
              { value: '', label: 'Đạt và chưa đạt' },
              { value: 'yes', label: 'Đạt' },
              { value: 'no', label: 'Chưa đạt' },
            ]}
          />
          <FilterChips<number>
            label="Có câu thuộc chương"
            value={chapter}
            onChange={setChapter}
            options={[
              { value: 0, label: 'Mọi chương' },
              ...[1, 2, 3, 4, 5, 6].map((c) => ({ value: c, label: chapterLabel(c, 'code') })),
            ]}
          />
          <div className="flex gap-2">
            <DateField label="Từ ngày" value={from} onChange={setFrom} max={to || undefined} />
            <DateField label="Đến ngày" value={to} onChange={setTo} min={from || undefined} />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <Input
                label="Điểm từ (%)"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                placeholder="0"
                value={minPct}
                onChange={(e) => setMinPct(e.target.value)}
              />
            </div>
            <div className="flex-1">
              <Input
                label="Đến (%)"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                placeholder="100"
                value={maxPct}
                onChange={(e) => setMaxPct(e.target.value)}
              />
            </div>
          </div>
        </FilterBar>
      )}
      {pair && (
        <Button
          className="w-full"
          icon={<GitCompare className="size-4" />}
          onClick={() => compare(pair)}
          data-testid="istqb-first-vs-latest"
        >
          So sánh lần đầu với lần gần nhất
        </Button>
      )}
      {err && <Notice tone="danger">{err}</Notice>}

      {list.length === 0 ? (
        <Empty
          icon={<ClipboardList className="size-8" />}
          action={
            filtered ? (
              <Button onClick={reset}>Bỏ lọc</Button>
            ) : running ? (
              <Button variant="primary" onClick={() => navigate('/istqb/exam')}>
                Làm tiếp bài đang dở
              </Button>
            ) : (
              <Button variant="primary" onClick={() => navigate('/istqb/practice')}>
                Làm bài đầu tiên
              </Button>
            )
          }
        >
          {filtered
            ? 'Không có bài nào khớp bộ lọc. Thử nới điều kiện lọc.'
            : total
              ? 'Không có bài nào.'
              : 'Chưa có bài nào. Bài làm trên máy tính hiện ở đây sau khi đồng bộ.'}
        </Empty>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-2 text-caption text-muted">
            <span>{list.length} bài · mới nhất ở trên</span>
            <span>{HISTORY_DELTA_TITLE}</span>
          </div>
          <ul className="divide-y divide-line">
            {list.map((a, idx) => {
              const d = deltaVsPrevious(list, idx)
              const on = picked.includes(a.id)
              return (
                <li key={a.id} className={cx('flex items-center', on && 'bg-accent/[0.06]')}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label="Chọn để so sánh"
                    onClick={() => setPicked((p) => (on ? p.filter((x) => x !== a.id) : [...p, a.id]))}
                    className="flex h-full min-h-16 w-12 shrink-0 items-center justify-center"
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
                    onClick={() => navigate(`/istqb/result/${a.id}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-2 text-left active:bg-surface-2"
                    data-testid="istqb-history-row"
                  >
                    <span
                      className={cx(
                        'flex size-11 shrink-0 items-center justify-center rounded-control font-display text-body font-semibold tabular-nums',
                        // Bài luyện không tô đỏ/xanh theo ngưỡng đạt (PLAN UX 2.6)
                        softTone(isGradedMode(a.mode) ? toneOf(a.pct) : 'info'),
                      )}
                    >
                      {a.pct}%
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-body font-semibold tabular-nums">
                          {a.score}/{a.max}
                        </span>
                        {isGradedMode(a.mode) && (
                          <Chip tone={a.passed ? 'success' : 'danger'}>{outcomeOf(a).label}</Chip>
                        )}
                        <Chip tone="accent">{modeLabel(a)}</Chip>
                      </span>
                      <span className="mt-0.5 block text-caption tabular-nums text-muted">
                        đúng {a.correct} · sai {a.wrong} · bỏ {a.skipped} · {mmss(a.durationSec)}
                      </span>
                      <span className="block text-caption text-muted">{fmtDate(a.submittedAt, lang)}</span>
                    </span>
                    {d === null ? (
                      <span className="shrink-0 text-caption text-muted">{HISTORY_FIRST}</span>
                    ) : (
                      <Delta value={d} unit="%" />
                    )}
                    <ChevronRight className="size-4 shrink-0 text-muted max-[359px]:hidden" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {picked.length > 0 && (
        <ActionBar className="block">
          <div className="flex flex-1 items-center gap-2">
            <Button
              variant="ghost"
              aria-label="Bỏ chọn"
              icon={<X className="size-4" />}
              onClick={() => setPicked([])}
            />
            <Button
              variant="primary"
              className="flex-1"
              icon={<GitCompare className="size-4" />}
              disabled={picked.length < 2}
              onClick={() => compare(picked)}
              data-testid="istqb-compare"
            >
              {picked.length < 2 ? 'Chọn thêm 1 bài để so sánh' : `So sánh ${picked.length} bài`}
            </Button>
          </div>
        </ActionBar>
      )}
    </div>
  )
}
