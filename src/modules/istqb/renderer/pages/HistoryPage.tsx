// Every submitted attempt (immutable), with filters; pick two or more to compare – the comparison says first whether
// the attempts are comparable at all (mode, blueprint, LO overlap, K mix, repeated questions).
import { ArrowLeft, FileSearch, GitCompare } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  PageHeader,
  Section,
  Select,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import type { AttemptSummary } from '../../shared/analysis'
import type { ComparisonView } from '../../shared/views'
import { dateVi, mmss, MODE_VI, PATTERN_VI, pct } from '../components/common'

const TREND_VI = {
  improved: 'Tiến bộ',
  unchanged: 'Không đổi',
  regressed: 'Giảm',
  new: 'Mới kiểm tra',
  insufficient: 'Chưa đủ dữ liệu',
}
const PSTATUS_VI = { resolved: 'Đã hết', persistent: 'Còn lặp lại', new: 'Mới xuất hiện', improving: 'Giảm dần' }

/** Exam behaviour per attempt: time, answer changes, accuracy late in the exam, and repeated vs. new questions. */
function BehaviourTable({ cmp }: { cmp: ComparisonView }) {
  const byId = new Map(cmp.behaviour.map((b) => [b.id, b.behaviour]))
  const memById = new Map(cmp.memory.map((m) => [m.id, m]))
  return (
    <Card className="overflow-x-auto" data-testid="istqb-compare-behaviour">
      <div className="mb-2 text-sm font-semibold">Hành vi làm bài</div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-1">Bài</th>
            <th>Thời gian làm</th>
            <th>TB/câu</th>
            <th>TB câu đúng / sai</th>
            <th title="Tổng số câu đổi đáp án (đúng→sai / sai→đúng)">Đổi đáp án</th>
            <th>Bỏ trống</th>
            <th title="Độ chính xác của câu trả lời trong 15% thời gian cuối, so với trước đó">
              Đúng ở 15% thời gian cuối
            </th>
            <th title="Câu K2/K3 trả lời sai dưới 20 giây">Sai nhanh</th>
            <th title="Độ chính xác trên câu đã gặp so với câu mới">Câu đã gặp / mới</th>
          </tr>
        </thead>
        <tbody>
          {cmp.attempts.map((a) => {
            const b = byId.get(a.id)
            const m = memById.get(a.id)
            if (!b) return null
            return (
              <tr key={a.id} className="border-t border-line">
                <td className="py-1">
                  {MODE_VI[a.mode]} · {dateVi(a.submittedAt)}
                </td>
                <td>{mmss(a.durationSec)}</td>
                <td>{b.avgTimeSec}s</td>
                <td>
                  {b.avgTimeCorrectSec ?? '–'}s / {b.avgTimeWrongSec ?? '–'}s
                </td>
                <td>
                  {b.changed} ({b.changedCorrectToWrong} / {b.changedWrongToCorrect})
                </td>
                <td>{b.skipped}</td>
                <td>
                  {b.pressure.lateAnswered
                    ? `${pct(b.pressure.lateCorrectPct)} (${b.pressure.lateAnswered} câu) – trước đó ${pct(b.pressure.earlyCorrectPct)}`
                    : 'không có câu nào'}
                </td>
                <td>{b.fastWrong}</td>
                <td>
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
    </Card>
  )
}

/** Last minus first; for wrong answers and time a negative change is the better one. */
function DiffRow({ a, b }: { a: AttemptSummary; b: AttemptSummary }) {
  const cell = (x: number | null | undefined, y: number | null | undefined, unit = '', lowerIsBetter = false) => {
    if (x === null || x === undefined || y === null || y === undefined) return <td className="text-faint">–</td>
    const d = y - x
    const good = lowerIsBetter ? d < 0 : d > 0
    return (
      <td className={d === 0 ? 'text-muted' : good ? 'text-success' : 'text-danger'}>
        {d > 0 ? '+' : ''}
        {d}
        {unit}
      </td>
    )
  }
  return (
    <tr className="border-t-2 border-line font-semibold" data-testid="istqb-compare-diff">
      <td className="py-1">Chênh lệch (cuối − đầu)</td>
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
  const [err, setErr] = useState<string | null>(null)

  const compare = async (ids: string[] = picked, key = 'cmp') => {
    setBusy(key)
    setErr(null)
    try {
      setPicked(ids)
      setCmp(await api('istqb:compare', { attemptIds: ids }))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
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

  // First vs latest: standard mock exams when there are two (comparable), otherwise any two attempts in the list.
  const firstVsLatest = () => {
    const list = data ?? []
    const std = list.filter((a) => a.mode === 'standard')
    const pool = std.length >= 2 ? std : list
    if (pool.length >= 2) void compare([pool[pool.length - 1]!.id, pool[0]!.id], 'first')
  }

  return (
    <div className="mx-auto max-w-6xl" data-testid="page-istqb-history">
      <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/istqb')}>
        ISTQB
      </Button>
      <PageHeader
        title="Lịch sử bài thi"
        subtitle="Bài đã nộp được lưu nguyên trạng, không sửa hay xóa được. Chọn từ 2 bài để so sánh."
        actions={
          <>
            <Select value={mode} onChange={(e) => setMode(e.target.value as ExamMode | '')} aria-label="Loại bài">
              <option value="">Mọi loại bài</option>
              {Object.entries(MODE_VI).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select
              value={passed}
              onChange={(e) => setPassed(e.target.value as '' | 'yes' | 'no')}
              aria-label="Kết quả"
            >
              <option value="">Đạt và chưa đạt</option>
              <option value="yes">Đạt</option>
              <option value="no">Chưa đạt</option>
            </Select>
            <Select value={chapter} onChange={(e) => setChapter(Number(e.target.value))} aria-label="Chương">
              <option value={0}>Mọi chương</option>
              {[1, 2, 3, 4, 5, 6].map((c) => (
                <option key={c} value={c}>
                  Có câu chương {c}
                </option>
              ))}
            </Select>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-2" data-testid="istqb-history-filter">
        <label className="text-xs text-muted">
          Từ ngày
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Từ ngày" />
        </label>
        <label className="text-xs text-muted">
          Đến ngày
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Đến ngày" />
        </label>
        <label className="text-xs text-muted">
          Điểm từ (%)
          <Input
            type="number"
            min={0}
            max={100}
            className="w-24"
            value={minPct}
            onChange={(e) => setMinPct(e.target.value)}
            aria-label="Điểm từ"
          />
        </label>
        <label className="text-xs text-muted">
          đến (%)
          <Input
            type="number"
            min={0}
            max={100}
            className="w-24"
            value={maxPct}
            onChange={(e) => setMaxPct(e.target.value)}
            aria-label="Điểm đến"
          />
        </label>
        <Button
          size="sm"
          icon={<GitCompare className="size-4" />}
          disabled={(data?.length ?? 0) < 2}
          loading={busy === 'first'}
          onClick={firstVsLatest}
          data-testid="istqb-first-vs-latest"
        >
          So sánh lần đầu với lần gần nhất
        </Button>
      </div>
      {error && <ErrorState error={error} onRetry={() => void reload()} />}
      {!data ? (
        !error && <LoadingBlock />
      ) : data.length === 0 ? (
        <EmptyState title="Chưa có bài nào" body="Làm một đề thi thử để bắt đầu theo dõi tiến bộ." />
      ) : (
        <div className="space-y-2">
          {data.map((a) => (
            <Card key={a.id} className="flex flex-wrap items-center gap-3 py-3">
              <input
                type="checkbox"
                className="size-4"
                checked={picked.includes(a.id)}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                aria-label="Chọn để so sánh"
              />
              <Badge>{MODE_VI[a.mode]}</Badge>
              <button
                type="button"
                className="font-semibold hover:underline"
                onClick={() => navigate(`/istqb/result/${a.id}`)}
              >
                {a.score}/{a.max} ({a.pct}%)
              </button>
              <Badge tone={a.passed ? 'success' : 'danger'}>{a.passed ? 'Đạt' : 'Chưa đạt'}</Badge>
              <span className="text-xs text-muted">
                sai {a.wrong} · bỏ {a.skipped} · {mmss(a.durationSec)}
              </span>
              <span className="ml-auto text-xs text-muted">{dateVi(a.submittedAt)}</span>
            </Card>
          ))}
        </div>
      )}

      {picked.length >= 2 && (
        <div className="sticky bottom-4 mt-4 flex justify-end gap-2">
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
      )}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}

      {cmp && (
        <Section
          title="So sánh"
          className="mt-6"
          actions={
            <Button
              size="sm"
              icon={<FileSearch className="size-4" />}
              loading={busy === 'report'}
              onClick={() => void report()}
            >
              Báo cáo so sánh
            </Button>
          }
        >
          <div className="space-y-4" data-testid="istqb-comparison">
            {cmp.pairs.map((p) => (
              <Card key={p.b} className={p.result.comparable ? '' : 'border-warning/50'}>
                <div className="font-semibold">
                  {p.result.comparable ? 'Hai bài so sánh được trực tiếp' : 'Hạn chế khi so sánh'}
                </div>
                <p className="text-xs text-muted">
                  Chung {Math.round(p.result.loOverlap * 100)}% LO · {p.result.sharedQuestions} câu lặp lại
                </p>
                {p.result.limitations.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-warning">
                    {p.result.limitations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="py-1">Bài</th>
                    <th>Điểm</th>
                    <th>Đúng</th>
                    <th>Sai</th>
                    <th>Thời gian</th>
                    {[1, 2, 3, 4, 5, 6].map((c) => (
                      <th key={c}>Ch.{c}</th>
                    ))}
                    <th>K1</th>
                    <th>K2</th>
                    <th>K3</th>
                    <th>TB/câu</th>
                  </tr>
                </thead>
                <tbody>
                  {cmp.attempts.map((a) => (
                    <tr key={a.id} className="border-t border-line">
                      <td className="py-1">
                        {MODE_VI[a.mode]} · {dateVi(a.submittedAt)}
                      </td>
                      <td>{a.pct}%</td>
                      <td>
                        {a.correct}/{a.max}
                      </td>
                      <td>{a.wrong}</td>
                      <td>{mmss(a.durationSec)}</td>
                      {[1, 2, 3, 4, 5, 6].map((c) => (
                        <td key={c}>{pct(a.chapters[String(c)])}</td>
                      ))}
                      <td>{pct(a.kLevels.K1)}</td>
                      <td>{pct(a.kLevels.K2)}</td>
                      <td>{pct(a.kLevels.K3)}</td>
                      <td>{a.avgTimeSec}s</td>
                    </tr>
                  ))}
                  {cmp.attempts.length >= 2 && (
                    <DiffRow a={cmp.attempts[0]!} b={cmp.attempts[cmp.attempts.length - 1]!} />
                  )}
                </tbody>
              </table>
            </Card>
            <BehaviourTable cmp={cmp} />
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="space-y-1 text-sm">
                <div className="mb-1 font-semibold">Learning Objective (bài đầu → bài cuối)</div>
                {cmp.loChanges
                  .filter((c) => c.trend !== 'insufficient' || c.after.answered)
                  .map((c) => (
                    <div key={c.lo} className="flex gap-2">
                      <span className="w-20 shrink-0">{c.lo}</span>
                      <span className="flex-1 text-muted">
                        {c.before.correct}/{c.before.answered} → {c.after.correct}/{c.after.answered}
                      </span>
                      <span>{TREND_VI[c.trend]}</span>
                      {c.trend === 'improved' && !c.validatedWithNewQuestions && (
                        <Badge tone="warning">chưa kiểm chứng bằng câu mới</Badge>
                      )}
                    </div>
                  ))}
              </Card>
              <Card className="space-y-1 text-sm">
                <div className="mb-1 font-semibold">Kiểu lỗi</div>
                {cmp.patterns.length === 0 && <p className="text-muted">Không có lỗi được gắn nhãn.</p>}
                {cmp.patterns.map((p) => (
                  <div key={p.kind} className="flex gap-2">
                    <span className="flex-1">{PATTERN_VI[p.kind] ?? p.kind}</span>
                    <span className="text-muted">
                      {p.before} → {p.after}
                    </span>
                    <span>{PSTATUS_VI[p.status]}</span>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        </Section>
      )}
    </div>
  )
}
