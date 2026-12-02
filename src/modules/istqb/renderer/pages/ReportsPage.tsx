// Saved assessment reports (never overwritten: a regenerated report is a new version) and one report with its full
// audit trail – attempts and questions used, syllabus/scoring/criteria versions, AI provider, model and prompt.
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, Section } from '@/components/ui'
import { Button } from '@/components/ui'
import { useApi } from '@/lib/api'
import type { AssessmentReport, ExplanationReport, ReportView } from '../../shared/views'
import { CONFIDENCE, dateVi, PATTERN_VI, STRENGTH_VI } from '../components/common'

const KIND_VI: Record<string, string> = {
  attempt: 'Đánh giá một bài',
  comparison: 'So sánh nhiều bài',
  gaps: 'Lỗ hổng kiến thức',
  readiness: 'Mức sẵn sàng thi',
  explanation: 'Giải thích câu hỏi',
}
const SEV_TONE = { critical: 'danger', high: 'warning', medium: 'info' } as const

function Assessment({ d }: { d: AssessmentReport }) {
  return (
    <div className="space-y-4">
      <Card className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Badge>{CONFIDENCE[d.confidence]}</Badge>
        </div>
        <p className="whitespace-pre-line">{d.summaryVi}</p>
        <p className="text-sm">
          <b>Mức sẵn sàng:</b> {d.readinessVi}
        </p>
      </Card>
      {d.weaknesses.length > 0 && (
        <Section title="Điểm yếu (có bằng chứng)">
          <Card className="space-y-2 text-sm">
            {d.weaknesses.map((w) => (
              <div key={w.lo} className="flex gap-2">
                <Badge tone={SEV_TONE[w.severity]}>{w.lo}</Badge>
                <span>{w.evidenceVi}</span>
              </div>
            ))}
          </Card>
        </Section>
      )}
      <Section title="Điểm mạnh đã được kiểm chứng">
        <Card className="space-y-2 text-sm">
          {d.strengths.length === 0 ? (
            <p className="text-muted">
              Chưa có LO nào đủ bằng chứng (nhiều phiên, câu mới, không sai lặp lại) để xác nhận là điểm mạnh.
            </p>
          ) : (
            d.strengths.map((s) => (
              <div key={s.lo} className="flex gap-2">
                <Badge tone="success">{s.lo}</Badge>
                <span>{s.evidenceVi}</span>
              </div>
            ))
          )}
        </Card>
      </Section>
      {d.patterns.length > 0 && (
        <Section title="Kiểu lỗi">
          <Card className="space-y-2 text-sm">
            {d.patterns.map((p) => (
              <div key={p.kind} className="flex gap-2">
                <span className="font-semibold">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <Badge>{STRENGTH_VI[p.strength]}</Badge>
                <span className="text-muted">{p.evidenceVi}</span>
              </div>
            ))}
          </Card>
        </Section>
      )}
      <Section title="Việc nên làm tiếp">
        <Card className="space-y-2 text-sm">
          {d.recommendations.map((r, i) => (
            <div key={i}>
              <b>{r.actionVi}</b> {r.los.length > 0 && <span className="text-muted">({r.los.join(', ')})</span>}
              <div className="text-muted">{r.whyVi}</div>
            </div>
          ))}
        </Card>
      </Section>
      {d.limitationsVi.length > 0 && (
        <Section title="Giới hạn của đánh giá này">
          <Card>
            <ul className="list-disc space-y-1 pl-5 text-sm text-warning">
              {d.limitationsVi.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
    </div>
  )
}

function Explanation({ d }: { d: ExplanationReport }) {
  return (
    <Card className="space-y-2 text-sm">
      <p>
        <b>Khái niệm:</b> {d.conceptVi}
      </p>
      <p>
        <b>Vì sao đúng:</b> {d.whyCorrectVi}
      </p>
      <ul className="space-y-1">
        {Object.entries(d.optionsVi).map(([k, v]) => (
          <li key={k}>
            <b className="uppercase">{k}.</b> {v}
          </li>
        ))}
      </ul>
      <p>
        <b>Hiểu nhầm:</b> {d.misconceptionVi}
      </p>
      <p className="text-muted">
        Syllabus {d.syllabusRef} · {d.exampleVi}
      </p>
    </Card>
  )
}

function Audit({ r }: { r: ReportView }) {
  return (
    <Card className="space-y-1 text-xs text-muted" data-testid="istqb-report-audit">
      <div className="font-semibold text-text">Thông tin kiểm toán</div>
      <div>
        Báo cáo #{r.id} · phiên bản {r.version} của "{KIND_VI[r.kind]}" · tạo lúc {dateVi(r.createdAt)}
      </div>
      <div>
        Syllabus {r.syllabusVersion} · chấm điểm {r.scoringVersion} · tiêu chí {r.criteriaVersion}
      </div>
      <div>
        AI: {r.provider === 'rules' ? 'không dùng AI (diễn giải theo quy tắc)' : `${r.provider} / ${r.model}`} · prompt{' '}
        {r.promptId} v{r.promptVersion}
      </div>
      <div>
        Dựa trên {r.attemptIds.length} bài và {r.questionIds.length} câu hỏi (phiên bản cụ thể).
      </div>
    </Card>
  )
}

function ReportDetail({ id }: { id: number }) {
  const { data, error } = useApi('istqb:reportGet', { id }, [id])
  if (error) return <ErrorState error={error} />
  if (!data) return <LoadingBlock />
  return (
    <div className="space-y-4" data-testid="istqb-report-detail">
      <h1 className="font-display text-2xl font-semibold">{KIND_VI[data.kind]}</h1>
      {data.kind === 'explanation' ? (
        <Explanation d={data.data as ExplanationReport} />
      ) : (
        <Assessment d={data.data as AssessmentReport} />
      )}
      <Audit r={data} />
    </div>
  )
}

export default function IstqbReportsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, error } = useApi('istqb:reports', {}, [])
  return (
    <div className="mx-auto max-w-5xl" data-testid="page-istqb-reports">
      <Button
        variant="ghost"
        size="sm"
        icon={<ArrowLeft className="size-4" />}
        onClick={() => navigate(id ? '/istqb/reports' : '/istqb/dashboard')}
      >
        {id ? 'Các báo cáo' : 'Phân tích'}
      </Button>
      {id ? (
        <ReportDetail id={Number(id)} />
      ) : (
        <>
          <PageHeader
            title="Báo cáo đã lưu"
            subtitle="Mỗi lần tạo lại là một phiên bản mới; phiên bản cũ được giữ nguyên."
          />
          {error && <ErrorState error={error} />}
          {data && data.length === 0 && (
            <EmptyState title="Chưa có báo cáo" body="Tạo báo cáo từ trang kết quả bài thi hoặc trang Phân tích." />
          )}
          <div className="space-y-2">
            {data?.map((r) => (
              <Card key={r.id} onClick={() => navigate(`/istqb/reports/${r.id}`)} className="space-y-1 py-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge>{KIND_VI[r.kind]}</Badge>
                  <span className="text-muted">v{r.version}</span>
                  <span className="ml-auto text-xs text-muted">
                    {dateVi(r.createdAt)} · {r.provider === 'rules' ? 'theo quy tắc' : r.model}
                  </span>
                </div>
                <p className="line-clamp-2 text-sm text-muted">{r.summary}</p>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
