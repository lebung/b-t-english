// Analytics over all submitted attempts: mastery per Learning Objective (with the evidence gates and confidence),
// chapters, K-levels, recurring error patterns, the score trend and readiness. Reports are generated from here.
import { ArrowLeft, FileSearch, Stethoscope } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, Section, Select } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import { BandBadge, CONFIDENCE, dateVi, MODE_VI, PATTERN_VI, READINESS, STRENGTH_VI } from '../components/common'

export default function IstqbDashboardPage() {
  const navigate = useNavigate()
  const { data, error, reload } = useApi('istqb:dashboard', undefined, [])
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
  const diagnose = async () => {
    setBusy('diag')
    setErr(null)
    try {
      const v = await api('istqb:start', { mode: 'diagnostic', nonNative: true, focusLos: pick })
      navigate(`/istqb/exam/${v.attemptId}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  const r = data.readiness
  const los = data.los.filter((l) => !chapter || l.chapter === chapter)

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

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card className="space-y-2">
          <div className="text-sm font-semibold text-muted">Mức sẵn sàng</div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={READINESS[r.level].tone}>{READINESS[r.level].vi}</Badge>
            <Badge>{CONFIDENCE[r.confidence]}</Badge>
          </div>
          <ul className="list-disc pl-5 text-xs text-muted">
            {[...r.evidence, ...r.risks].slice(0, 6).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Card>
        <Card className="space-y-1 text-sm">
          <div className="text-sm font-semibold text-muted">Theo chương</div>
          {data.chapters.map((c) => (
            <div key={c.key} className="flex justify-between">
              <span>Chương {c.key}</span>
              <span>{c.answered ? `${c.pct}% (${c.correct}/${c.answered})` : '–'}</span>
            </div>
          ))}
          {data.kLevels.map((k) => (
            <div key={k.key} className="flex justify-between text-muted">
              <span>{k.key}</span>
              <span>{k.answered ? `${k.pct}% · ${CONFIDENCE[k.confidence]}` : '–'}</span>
            </div>
          ))}
        </Card>
        <Card className="space-y-2 text-sm">
          <div className="text-sm font-semibold text-muted">Kiểu lỗi lặp lại</div>
          {data.patterns.length === 0 && <p className="text-muted">Chưa có.</p>}
          {data.patterns.slice(0, 8).map((p) => (
            <div key={p.kind} className="space-y-1 border-b border-line pb-2 last:border-0 last:pb-0">
              <div className="font-medium">{PATTERN_VI[p.kind] ?? p.kind}</div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted">
                  {p.count} lần / {p.sessions} phiên
                </span>
                <Badge tone={p.strength === 'confirmed' ? 'danger' : p.strength === 'probable' ? 'warning' : 'neutral'}>
                  {STRENGTH_VI[p.strength]}
                </Badge>
              </div>
            </div>
          ))}
        </Card>
      </div>

      <Section title="Điểm qua các bài">
        <Card className="flex h-40 items-end gap-1.5 overflow-x-auto" data-testid="istqb-trend">
          {data.trend.length === 0 && <p className="text-sm text-muted">Chưa có bài nào.</p>}
          {data.trend.map((a) => (
            <button
              key={a.id}
              type="button"
              title={`${MODE_VI[a.mode]} · ${a.pct}% · ${dateVi(a.submittedAt)}`}
              onClick={() => navigate(`/istqb/result/${a.id}`)}
              className="relative flex h-full w-6 shrink-0 items-end"
            >
              <span
                className={
                  a.mode === 'standard'
                    ? a.passed
                      ? 'w-full rounded-t bg-success'
                      : 'w-full rounded-t bg-danger'
                    : 'w-full rounded-t bg-surface-3'
                }
                style={{ height: `${Math.max(4, a.pct)}%` }}
              />
              <span className="absolute inset-x-0 border-t border-dashed border-warning" style={{ bottom: '65%' }} />
            </button>
          ))}
        </Card>
        <p className="mt-1 text-xs text-faint">
          Cột màu: đề chuẩn (xanh = đạt, đỏ = chưa đạt); cột xám: bài luyện/chẩn đoán. Vạch vàng: ngưỡng 65%.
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
              onClick={() => void diagnose()}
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
                  <td className="py-1.5">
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
                  <td className="py-1.5 font-semibold whitespace-nowrap">
                    {l.lo} <span className="text-xs text-muted">K{l.k}</span>
                  </td>
                  <td className="max-w-md text-xs text-muted">{l.text}</td>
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
