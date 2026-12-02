// ISTQB mode home: the CTFL v4.0.1 exam facts, the four kinds of practice (standard mock exam, adaptive practice,
// diagnostic on weak LOs, imported official sample exams), readiness with its confidence, and recent attempts.
import { BarChart3, BookCheck, ClipboardList, FileText, History, PlayCircle, Stethoscope, Target } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, Section, StatTile, Toggle } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import { CONFIDENCE, dateVi, MODE_VI, READINESS } from '../components/common'
import { startDiagnostic } from '../diagnostic'

export default function IstqbHomePage() {
  const navigate = useNavigate()
  const { data, error, reload } = useApi('istqb:overview', undefined, [])
  const [nonNative, setNonNative] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const start = async (mode: ExamMode, extra: { size?: number; sampleSet?: string } = {}) => {
    setBusy(mode + (extra.sampleSet ?? ''))
    setErr(null)
    try {
      const id =
        mode === 'diagnostic'
          ? await startDiagnostic([], nonNative)
          : (await api('istqb:start', { mode, nonNative, ...extra })).attemptId
      navigate(`/istqb/exam/${id}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={4} />
  const r = data.readiness

  return (
    <div className="mx-auto max-w-6xl" data-testid="page-istqb">
      <PageHeader
        icon={<BookCheck />}
        title="ISTQB CTFL v4.0.1"
        subtitle={`Thi thử và đánh giá theo syllabus ${data.syllabus.version} (${data.syllabus.date}) – ${data.exam.questions} câu, đạt ${data.exam.passScore}/${data.exam.questions}, ${data.exam.minutes} phút (${data.exam.minutesNonNative} phút nếu thi bằng ngôn ngữ không phải tiếng mẹ đẻ).`}
        actions={
          <>
            <Button size="sm" icon={<BarChart3 className="size-4" />} onClick={() => navigate('/istqb/dashboard')}>
              Phân tích
            </Button>
            <Button size="sm" icon={<History className="size-4" />} onClick={() => navigate('/istqb/history')}>
              Lịch sử
            </Button>
          </>
        }
      />

      {data.inProgress && (
        <Card className="mb-6 flex flex-wrap items-center gap-3 border-accent/50">
          <PlayCircle className="size-5 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Bài đang làm dở: {data.inProgress.title}</div>
            <div className="text-xs text-muted">Bắt đầu {dateVi(data.inProgress.startedAt)}</div>
          </div>
          <Button
            variant="primary"
            onClick={() => navigate(`/istqb/exam/${data.inProgress!.attemptId}`)}
            data-testid="istqb-resume"
          >
            Làm tiếp
          </Button>
        </Card>
      )}

      <div className="mb-6 grid gap-4 md:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">Bắt đầu</h2>
            <label className="flex items-center gap-2 text-sm text-muted">
              <Toggle checked={nonNative} onChange={setNonNative} label="Thêm 25% thời gian" />
              Thêm 25% thời gian (không phải tiếng mẹ đẻ)
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-4">
              <div className="flex items-center gap-2 font-semibold">
                <ClipboardList className="size-4" /> Đề thi thử chuẩn
              </div>
              <p className="mt-1 text-sm text-muted">
                40 câu theo đúng phân bổ chương và cấp K của ISTQB, ưu tiên câu bạn chưa gặp. Dùng để đo mức sẵn sàng.
              </p>
              <Button
                className="mt-3"
                variant="primary"
                loading={busy === 'standard'}
                disabled={!!data.inProgress || data.standardMissing.length > 0}
                onClick={() => void start('standard')}
                data-testid="istqb-start-standard"
              >
                Thi thử 40 câu
              </Button>
              {data.standardMissing.length > 0 && (
                <p className="mt-2 text-xs text-warning">Ngân hàng câu hỏi chưa đủ cho đề chuẩn.</p>
              )}
            </div>
            <div className="rounded-xl border border-line p-4">
              <div className="flex items-center gap-2 font-semibold">
                <Target className="size-4" /> Luyện thích ứng
              </div>
              <p className="mt-1 text-sm text-muted">
                20 câu dồn vào LO yếu và LO chưa làm. Không phải đề thi thử – điểm không dùng để dự đoán kết quả thi.
              </p>
              <Button
                className="mt-3"
                loading={busy === 'adaptive'}
                disabled={!!data.inProgress}
                onClick={() => void start('adaptive', { size: 20 })}
                data-testid="istqb-start-adaptive"
              >
                Luyện 20 câu
              </Button>
            </div>
            <div className="rounded-xl border border-line p-4">
              <div className="flex items-center gap-2 font-semibold">
                <Stethoscope className="size-4" /> Chẩn đoán điểm yếu
              </div>
              <p className="mt-1 text-sm text-muted">
                Chỉ dùng câu bạn chưa từng làm, cho các LO yếu nhất – để kiểm chứng bạn đã thật sự hiểu hay chỉ nhớ câu.
              </p>
              <Button
                className="mt-3"
                loading={busy === 'diagnostic'}
                disabled={!!data.inProgress || data.attempts === 0}
                onClick={() => void start('diagnostic')}
                data-testid="istqb-start-diagnostic"
              >
                Làm bài chẩn đoán
              </Button>
            </div>
            <div className="rounded-xl border border-line p-4">
              <div className="flex items-center gap-2 font-semibold">
                <FileText className="size-4" /> Đề mẫu chính thức ISTQB
              </div>
              <p className="mt-1 text-sm text-muted">
                Nhập từ file/ảnh đề mẫu trên máy bạn (không đóng gói, không đồng bộ). Đã nhập:{' '}
                {data.sampleSets.length
                  ? data.sampleSets.map((s) => `${s.set} (${s.questions} câu)`).join(', ')
                  : 'chưa có'}
                .
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.sampleSets.map((s) => (
                  <Button
                    key={s.set}
                    size="sm"
                    loading={busy === `sample${s.set}`}
                    disabled={!!data.inProgress}
                    onClick={() => void start('sample', { sampleSet: s.set })}
                  >
                    Đề {s.set}
                  </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={() => navigate('/istqb/bank')}>
                  Nhập câu hỏi
                </Button>
              </div>
            </div>
          </div>
          {err && (
            <p className="text-sm text-danger" data-testid="istqb-error">
              {err}
            </p>
          )}
        </Card>

        <Card className="space-y-3" data-testid="istqb-readiness">
          <h2 className="font-display text-lg font-semibold">Mức sẵn sàng thi</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={READINESS[r.level].tone}>{READINESS[r.level].vi}</Badge>
            <Badge>{CONFIDENCE[r.confidence]}</Badge>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {r.evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          {r.risks.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-warning">
              {r.risks.slice(0, 5).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-faint">
            Đánh giá dựa trên các đề chuẩn đã làm trong app; không phải điểm thi chính thức và không đảm bảo kết quả
            thi.
          </p>
        </Card>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Bài đã nộp" value={data.attempts} />
        <StatTile
          label="Câu luyện tập đã duyệt"
          value={data.bank.approved - data.bank.official}
          sub="Câu B&T, không phải câu chính thức"
        />
        <StatTile label="Câu chờ duyệt" value={data.bank.pendingReview} sub={`${data.bank.flagged} câu bị gắn cờ`} />
        <StatTile label="Câu đề mẫu đã nhập" value={data.bank.official} sub="Chỉ lưu trên máy này" />
      </div>

      <Section title="Theo chương">
        <div className="grid gap-3 md:grid-cols-3">
          {data.chapters.map((c) => (
            <Card key={c.n} className="space-y-1">
              <div className="text-xs font-semibold text-muted">Chương {c.n}</div>
              <div className="font-semibold">{c.title}</div>
              <div className="text-xs text-muted">
                {c.los} LO · {c.questions} câu trong ngân hàng
              </div>
              <div className="text-sm">
                {c.stat ? (
                  <>
                    Đúng {c.stat.correct}/{c.stat.answered} ({c.stat.pct}%) ·{' '}
                    <span className="text-muted">{CONFIDENCE[c.stat.confidence]}</span>
                  </>
                ) : (
                  <span className="text-faint">Chưa có dữ liệu</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section
        title="Bài gần đây"
        actions={
          <Button size="sm" variant="ghost" onClick={() => navigate('/istqb/history')}>
            Xem tất cả
          </Button>
        }
      >
        {data.recent.length === 0 ? (
          <p className="text-sm text-muted">Chưa có bài nào.</p>
        ) : (
          <div className="space-y-2">
            {data.recent.map((a) => (
              <Card
                key={a.id}
                onClick={() => navigate(`/istqb/result/${a.id}`)}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <Badge>{MODE_VI[a.mode]}</Badge>
                <span className="font-semibold">
                  {a.score}/{a.max} ({a.pct}%)
                </span>
                <Badge tone={a.passed ? 'success' : 'danger'}>{a.passed ? 'Đạt' : 'Chưa đạt'}</Badge>
                <span className="ml-auto text-xs text-muted">{dateVi(a.submittedAt)}</span>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <p className="text-xs text-faint">
        Nội dung dựa trên ISTQB® CTFL Syllabus v{data.syllabus.version}. {data.syllabus.copyright} Câu hỏi luyện tập do
        B&T biên soạn, không phải câu hỏi chính thức của ISTQB.
      </p>
    </div>
  )
}
