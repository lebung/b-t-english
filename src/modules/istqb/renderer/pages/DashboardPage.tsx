// Analytics over the stored attempts (filterable by date and kind): headline numbers, mastery per Learning Objective
// (with the evidence gates and confidence), chapter / K-level / LO trends, recurring error patterns, the current
// critical gaps, the score trend and readiness. Reports and targeted diagnostics are started from here.
import { ArrowLeft, FileSearch, Stethoscope } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  LoadingBlock,
  PageHeader,
  Section,
  Select,
  StatTile,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import { BandBadge, CONFIDENCE, dateVi, mmss, MODE_VI, PATTERN_VI, pct, STRENGTH_VI } from '../components/common'
import { ReadinessCard } from '../components/ReadinessCard'
import { nonNativePref, startDiagnostic } from '../diagnostic'

const TREND_VI = {
  improved: { vi: 'Tiến bộ', tone: 'success' },
  regressed: { vi: 'Đi xuống', tone: 'danger' },
  unchanged: { vi: 'Không đổi', tone: 'neutral' },
  new: { vi: 'Mới làm', tone: 'info' },
  insufficient: { vi: 'Chưa đủ dữ liệu', tone: 'neutral' },
} as const
const TREND_ORDER = ['regressed', 'unchanged', 'improved', 'new', 'insufficient']

export default function IstqbDashboardPage() {
  const navigate = useNavigate()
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
  const [chapter, setChapter] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [pick, setPick] = useState<string[]>([])

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={5} />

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
  const diagnose = async (los: string[], key = 'diag') => {
    setBusy(key)
    setErr(null)
    try {
      navigate(`/istqb/exam/${await startDiagnostic(los, nonNativePref())}`)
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

  return (
    <div className="mx-auto max-w-6xl" data-testid="page-istqb-dashboard">
      <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/istqb')}>
        ISTQB
      </Button>
      <PageHeader
        title="Phân tích kết quả"
        subtitle="Mức hiểu là chỉ số học tập nội bộ, không phải điểm chính thức của ISTQB. Mức 'vững' trở lên chỉ hiện khi có ít nhất 3 phiên, đủ câu mới và không sai lặp lại."
        actions={
          <>
            <Button
              size="sm"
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
      {err && <p className="mb-4 text-sm text-danger">{err}</p>}

      <div className="mb-4 flex flex-wrap items-end gap-2" data-testid="istqb-dashboard-filter">
        <Select
          value={mode}
          onChange={(e) => setMode(e.target.value as ExamMode | '')}
          aria-label="Kiểu bài"
          className="w-52"
        >
          <option value="">Mọi kiểu bài</option>
          {Object.entries(MODE_VI).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select value={last} onChange={(e) => setLast(Number(e.target.value))} aria-label="Số bài" className="w-44">
          <option value={0}>Mọi bài</option>
          {[3, 5, 10, 20].map((n) => (
            <option key={n} value={n}>
              {n} bài gần nhất
            </option>
          ))}
        </Select>
        <label className="text-xs text-muted">
          Từ ngày
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Từ ngày" />
        </label>
        <label className="text-xs text-muted">
          Đến ngày
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Đến ngày" />
        </label>
        {filtered && (
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setMode('')
                setFrom('')
                setTo('')
                setLast(0)
              }}
            >
              Bỏ lọc
            </Button>
            <span className="text-xs text-faint">Mức sẵn sàng luôn tính trên toàn bộ lịch sử, không theo bộ lọc.</span>
          </>
        )}
      </div>

      <div className="mb-2 grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="istqb-stats">
        <StatTile label="Số bài đã nộp" value={st.attempts} sub={`${st.standardAttempts} đề chuẩn 40 câu`} />
        <StatTile
          label="Điểm TB đề chuẩn"
          value={pct(st.avgPct)}
          sub={`cao nhất ${pct(st.bestPct)} · gần nhất ${pct(st.latestPct)}`}
        />
        <StatTile
          label="Tỉ lệ đạt (≥ 65%)"
          value={pct(st.passRate)}
          sub={st.avgDurationSec === null ? 'chưa có đề chuẩn' : `TB ${mmss(st.avgDurationSec)} mỗi đề`}
        />
        <StatTile
          label="Mức cải thiện"
          value={
            st.improvementPerExam === null
              ? '–'
              : `${st.improvementPerExam > 0 ? '+' : ''}${st.improvementPerExam} điểm %/đề`
          }
          sub={`lần đầu ${pct(st.firstPct)} → gần nhất ${pct(st.latestPct)} · ${CONFIDENCE[st.confidence]}`}
        />
      </div>
      <div className="mb-2 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card
          className="col-span-2 flex flex-wrap items-center gap-3 p-4 md:col-span-4"
          data-testid="istqb-dashboard-terminology"
        >
          <div className="flex-1">
            <p className="text-xs font-semibold text-muted">Độ chính xác thuật ngữ (luyện Glossary)</p>
            <p className="font-display text-2xl font-semibold">{pct(data.terminology.pct)}</p>
            <p className="text-xs text-faint">
              {data.terminology.answered} câu · {data.terminology.termsPractised} thuật ngữ ·{' '}
              {CONFIDENCE[data.terminology.confidence]}
              {data.terminology.weakest.length > 0 &&
                ` · hay sai: ${data.terminology.weakest
                  .slice(0, 3)
                  .map((w) => w.name)
                  .join(', ')}`}
            </p>
          </div>
          <Button size="sm" onClick={() => navigate('/istqb/glossary')}>
            Luyện thuật ngữ
          </Button>
        </Card>
      </div>
      <p className="mb-6 text-xs text-faint">
        Điểm trung bình, cao nhất, tỉ lệ đạt và mức cải thiện chỉ tính đề chuẩn 40 câu: bài thích ứng, chẩn đoán và đề
        mẫu có bộ câu khác nhau nên không cộng chung được.
      </p>

      <Section
        title="Lỗ hổng nghiêm trọng hiện tại"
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
      >
        <Card className="space-y-2 text-sm" data-testid="istqb-critical">
          {data.critical.length === 0 && (
            <p className="text-muted">
              Chưa có LO nào đủ bằng chứng để xếp vào lỗ hổng nghiêm trọng (cần ít nhất 2 câu đã làm cho một LO).
            </p>
          )}
          {data.critical.map((c) => (
            <div
              key={c.lo}
              className="flex flex-wrap items-baseline gap-2 border-b border-line pb-2 last:border-0 last:pb-0"
            >
              <span className="font-semibold">{c.lo}</span>
              <span className="flex-1 text-xs text-muted">{c.text}</span>
              <span>
                {c.pct}% ({c.answered} câu)
              </span>
              <button
                type="button"
                className="text-xs text-accent hover:underline"
                onClick={() => navigate(`/istqb/learn/${c.lo}`)}
                data-testid="istqb-critical-lesson"
              >
                Xem bài học
              </button>
              {c.recurring && <Badge tone="danger">sai lặp lại qua nhiều phiên</Badge>}
              {c.misconception && <Badge tone="warning">{PATTERN_VI[c.misconception] ?? c.misconception}</Badge>}
            </div>
          ))}
        </Card>
      </Section>

      <div className="mb-6 grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <ReadinessCard r={r} />
        <div className="space-y-4">
          <Card className="space-y-1 text-sm">
            <div className="text-sm font-semibold text-muted">Theo chương và cấp K</div>
            {data.chapters.map((c) => (
              <div key={c.key} className="flex justify-between gap-2">
                <span>Chương {c.key}</span>
                <span className={c.answered && c.pct < 65 ? 'text-danger' : ''}>
                  {c.answered ? `${c.pct}% (${c.correct}/${c.answered})` : '–'}
                </span>
              </div>
            ))}
            <div className="my-1 border-t border-line" />
            {data.kLevels.map((k) => (
              <div key={k.key} className="flex justify-between gap-2 text-muted">
                <span>{k.key}</span>
                <span>{k.answered ? `${k.pct}% · ${CONFIDENCE[k.confidence]}` : '–'}</span>
              </div>
            ))}
          </Card>
          <Card className="space-y-2 text-sm">
            <div className="text-sm font-semibold text-muted">Kiểu lỗi lặp lại</div>
            {data.patterns.length === 0 && <p className="text-muted">Chưa có.</p>}
            {data.patterns.slice(0, 8).map((p) => (
              <div
                key={p.kind}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 last:border-0 last:pb-0"
              >
                <span className="font-medium">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <span className="flex items-center gap-2 text-xs">
                  <span className="text-muted">
                    {p.count} lần / {p.sessions} phiên
                  </span>
                  <Badge
                    tone={p.strength === 'confirmed' ? 'danger' : p.strength === 'probable' ? 'warning' : 'neutral'}
                  >
                    {STRENGTH_VI[p.strength]}
                  </Badge>
                </span>
              </div>
            ))}
          </Card>
        </div>
      </div>

      <Section title="Hành vi làm bài">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="istqb-behaviour">
          <StatTile
            label="Thời gian TB mỗi câu"
            value={bh.avgTimeSec === null ? '–' : `${bh.avgTimeSec}s`}
            sub={`câu đúng ${bh.avgTimeCorrectSec ?? '–'}s · câu sai ${bh.avgTimeWrongSec ?? '–'}s`}
          />
          <StatTile
            label="Đổi đáp án"
            value={bh.changed}
            sub={`đúng→sai ${bh.changedCorrectToWrong} · sai→đúng ${bh.changedWrongToCorrect}`}
          />
          <StatTile
            label="Áp lực cuối giờ"
            value={pct(bh.lateCorrectPct)}
            sub={`đúng ở 15% thời gian cuối (${bh.lateAnswered} câu) · trước đó ${pct(bh.earlyCorrectPct)}`}
          />
          <StatTile
            label="Bỏ trống / đoán nhanh"
            value={`${bh.skipped} / ${bh.fastWrong}`}
            sub="câu bỏ trống · câu K2/K3 sai dưới 20 giây"
          />
        </div>
        {(bh.repeatedlySkipped.length > 0 || bh.oftenChanged.length > 0) && (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {bh.repeatedlySkipped.length > 0 && (
              <Card className="space-y-1 text-sm">
                <div className="text-sm font-semibold text-muted">Câu bị bỏ trống nhiều lần</div>
                {bh.repeatedlySkipped.map((x) => (
                  <div key={x.qid} className="flex justify-between gap-2">
                    <span className="font-mono text-xs">{x.qid}</span>
                    <span className="text-muted">
                      {x.lo} · {x.times} lần
                    </span>
                  </div>
                ))}
              </Card>
            )}
            {bh.oftenChanged.length > 0 && (
              <Card className="space-y-1 text-sm">
                <div className="text-sm font-semibold text-muted">Câu hay đổi đáp án</div>
                {bh.oftenChanged.map((x) => (
                  <div key={x.qid} className="flex justify-between gap-2">
                    <span className="font-mono text-xs">{x.qid}</span>
                    <span className="text-muted">
                      {x.lo} · đổi {x.times} lần
                    </span>
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}
      </Section>

      <Section title="Điểm qua các bài">
        <Card className="p-4" data-testid="istqb-trend">
          {data.trend.length === 0 ? (
            <p className="text-sm text-muted">Chưa có bài nào.</p>
          ) : (
            <div className="relative h-48 pl-9">
              {[0, 50, 65, 100].map((y) => (
                <div
                  key={y}
                  className={
                    y === 65
                      ? 'absolute inset-x-0 border-t border-dashed border-warning'
                      : 'absolute inset-x-0 border-t border-line'
                  }
                  style={{ bottom: `calc(${y}% * 0.86)` }}
                >
                  <span className={`absolute -top-2 left-0 text-[10px] ${y === 65 ? 'text-warning' : 'text-faint'}`}>
                    {y}%
                  </span>
                </div>
              ))}
              <div className="relative flex h-full items-end gap-2 overflow-x-auto pl-1">
                {data.trend.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    title={`${MODE_VI[a.mode]} · ${a.score}/${a.max} (${a.pct}%) · ${dateVi(a.submittedAt)}`}
                    onClick={() => navigate(`/istqb/result/${a.id}`)}
                    className="group flex h-full w-8 shrink-0 flex-col items-center justify-end"
                  >
                    <span className="mb-0.5 text-[10px] text-muted group-hover:text-ink">{a.pct}</span>
                    <span
                      className={
                        a.mode === 'standard'
                          ? a.passed
                            ? 'w-full rounded-t bg-success'
                            : 'w-full rounded-t bg-danger/80'
                          : 'w-full rounded-t bg-surface-3'
                      }
                      style={{ height: `calc(${Math.max(2, a.pct)}% * 0.86)` }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>
        <p className="mt-1 text-xs text-faint">
          Cột màu: đề chuẩn (xanh = đạt, đỏ = chưa đạt); cột xám: bài luyện/chẩn đoán. Vạch vàng: ngưỡng đạt 65%. Bấm
          vào cột để mở bài.
        </p>
      </Section>

      <Section title="Theo chương và cấp K qua từng bài (10 bài gần nhất)">
        <Card className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="istqb-chapter-trend">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1">Ngày</th>
                <th>Kiểu</th>
                <th>Tổng</th>
                {['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'K1', 'K2', 'K3'].map((h) => (
                  <th key={h}>{h}</th>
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
                  <td className="py-1.5 text-xs whitespace-nowrap">{dateVi(a.submittedAt)}</td>
                  <td className="text-xs whitespace-nowrap text-muted">{MODE_VI[a.mode]}</td>
                  <td className="font-semibold">{a.pct}%</td>
                  {['1', '2', '3', '4', '5', '6', 'K1', 'K2', 'K3'].map((k) => {
                    const v = (k.startsWith('K') ? a.kLevels[k] : a.chapters[k]) ?? null
                    return (
                      <td key={k} className={v === null ? 'text-faint' : v < 65 ? 'text-danger' : 'text-success'}>
                        {pct(v)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Section>

      <Section title="Xu hướng theo Learning Objective (3 bài gần nhất so với các bài trước)">
        <Card className="space-y-1 text-sm" data-testid="istqb-lo-trend">
          {data.loTrend.length === 0 && (
            <p className="text-muted">Cần ít nhất 4 bài đã nộp (trong bộ lọc hiện tại) để thấy xu hướng theo LO.</p>
          )}
          {data.loTrend.length > 0 && loTrend.length === 0 && (
            <p className="text-muted">Mỗi LO cần ít nhất 2 câu ở cả hai giai đoạn mới kết luận được xu hướng.</p>
          )}
          {loTrend.map((c) => (
            <div key={c.lo} className="flex flex-wrap items-baseline gap-2">
              <Badge tone={TREND_VI[c.trend].tone}>{TREND_VI[c.trend].vi}</Badge>
              <span className="font-semibold">{c.lo}</span>
              <span className="flex-1 text-xs text-muted">{c.text}</span>
              <span className="text-xs">
                {c.before.answered ? `${c.before.correct}/${c.before.answered}` : '–'} →{' '}
                {`${c.after.correct}/${c.after.answered}`}
              </span>
              {c.trend === 'improved' && (
                <span className={c.validatedWithNewQuestions ? 'text-xs text-success' : 'text-xs text-warning'}>
                  {c.validatedWithNewQuestions ? 'đã kiểm chứng bằng câu mới' : 'chưa kiểm chứng – có thể do nhớ câu'}
                </span>
              )}
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Theo mục syllabus (topic)">
        <Card className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="istqb-topic-table">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1">Mục</th>
                <th>Chủ đề</th>
                <th>Đúng</th>
                <th>Mức</th>
                <th>Độ tin cậy</th>
              </tr>
            </thead>
            <tbody>
              {data.topics
                .filter((t) => !chapter || t.key.startsWith(`${chapter}.`))
                .map((t) => (
                  <tr key={t.key} className="border-t border-line">
                    <td className="py-1.5 font-mono text-xs">{t.key}</td>
                    <td lang="en">
                      {t.title} <span className="text-xs text-faint">· {t.los.length} LO</span>
                    </td>
                    <td className="whitespace-nowrap">
                      {t.answered ? `${t.pct}% (${t.correct}/${t.answered})` : <span className="text-faint">–</span>}
                    </td>
                    <td>
                      {t.answered ? <BandBadge band={t.shownBand} /> : <span className="text-faint">Chưa làm</span>}
                    </td>
                    <td className="text-xs text-muted">{CONFIDENCE[t.confidence]}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>
        <p className="mt-1 text-xs text-faint">
          Mức theo mục chỉ là tỉ lệ đúng gộp các LO trong mục; mức "vững" trở lên của từng LO vẫn cần đủ bằng chứng ở
          bảng dưới.
        </p>
      </Section>

      <Section
        title="Theo Learning Objective"
        actions={
          <div className="flex gap-2">
            <Select value={chapter} onChange={(e) => setChapter(Number(e.target.value))} aria-label="Chương">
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
          </div>
        }
      >
        <Card className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="istqb-lo-table">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th />
                <th className="py-1">LO</th>
                <th>Nội dung</th>
                <th>Đúng</th>
                <th>Câu mới</th>
                <th>Phiên</th>
                <th>Mức hiểu</th>
                <th>Độ tin cậy</th>
              </tr>
            </thead>
            <tbody>
              {los.map((l) => (
                <tr key={l.lo} className="border-t border-line align-top">
                  <td className="py-1.5 pr-2">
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
                  <td className="py-1.5 pr-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      className="hover:text-accent hover:underline"
                      onClick={() => navigate(`/istqb/learn/${l.lo}`)}
                      title="Mở bài học của LO này"
                    >
                      {l.lo}
                    </button>{' '}
                    <span className="text-xs text-muted">K{l.k}</span>
                  </td>
                  <td className="max-w-md py-1.5 pr-3 text-xs text-muted">{l.text}</td>
                  <td className="whitespace-nowrap">{l.answered ? `${l.correct}/${l.answered}` : '–'}</td>
                  <td className="whitespace-nowrap">
                    {l.unseenAnswered ? `${l.unseenCorrect}/${l.unseenAnswered}` : '–'}
                  </td>
                  <td>{l.sessions || '–'}</td>
                  <td>
                    {l.answered ? <BandBadge band={l.shownBand} /> : <span className="text-faint">Chưa làm</span>}
                    {l.gated && <div className="text-[11px] text-faint">điểm cao nhưng chưa đủ bằng chứng</div>}
                    {l.recurringError && <div className="text-[11px] text-danger">sai lặp lại qua nhiều phiên</div>}
                  </td>
                  <td className="text-xs text-muted">{CONFIDENCE[l.confidence]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <p className="mt-2 text-xs text-faint">{data.bands.map((b) => `${b.min}+: ${b.vi}`).join(' · ')}</p>
      </Section>
    </div>
  )
}
