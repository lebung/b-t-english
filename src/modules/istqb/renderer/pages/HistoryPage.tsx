// Every submitted attempt (immutable), with filters; pick two or more to compare – the comparison says first whether
// the attempts are comparable at all (mode, blueprint, LO overlap, K mix, repeated questions).
import { ArrowLeft, FileSearch, GitCompare } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, Section, Select } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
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

export default function IstqbHistoryPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<ExamMode | ''>('')
  const [passed, setPassed] = useState<'' | 'yes' | 'no'>('')
  const [chapter, setChapter] = useState(0)
  const filter = {
    ...(mode ? { mode } : {}),
    ...(passed ? { passed: passed === 'yes' } : {}),
    ...(chapter ? { chapter } : {}),
  }
  const { data, error, reload } = useApi('istqb:history', filter, [mode, passed, chapter])
  const [picked, setPicked] = useState<string[]>([])
  const [cmp, setCmp] = useState<ComparisonView | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const compare = async () => {
    setBusy('cmp')
    setErr(null)
    try {
      setCmp(await api('istqb:compare', { attemptIds: picked }))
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
                      {[1, 2, 3, 4, 5, 6].map((c) => (
                        <td key={c}>{pct(a.chapters[String(c)])}</td>
                      ))}
                      <td>{pct(a.kLevels.K1)}</td>
                      <td>{pct(a.kLevels.K2)}</td>
                      <td>{pct(a.kLevels.K3)}</td>
                      <td>{a.avgTimeSec}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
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
