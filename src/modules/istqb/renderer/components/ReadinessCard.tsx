// Readiness for the real exam: level and confidence, the evidence it rests on, the remaining risks, the critical
// Learning Objectives to revise (linked to their lessons) and the recommended next actions. Never a promise.
import { useNavigate } from 'react-router-dom'
import { Badge, Card } from '@/components/ui'
import type { ReadinessResult } from '../../shared/analysis'
import { CONFIDENCE, READINESS } from './common'

export function ReadinessCard({ r, compact = false }: { r: ReadinessResult; compact?: boolean }) {
  const navigate = useNavigate()
  const cov = r.coverage
  return (
    <Card className="space-y-3" data-testid="istqb-readiness">
      <h2 className="font-display text-lg font-semibold">Mức sẵn sàng thi</h2>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={READINESS[r.level].tone}>{READINESS[r.level].vi}</Badge>
        <Badge>{CONFIDENCE[r.confidence]}</Badge>
        {cov && (
          <Badge tone={cov.answered < cov.total * 0.8 ? 'warning' : 'neutral'}>
            Phủ {cov.answered}/{cov.total} LO
          </Badge>
        )}
      </div>
      <div>
        <p className="text-xs font-semibold text-muted">Bằng chứng</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
          {r.evidence.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      </div>
      {r.risks.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted">Rủi ro còn lại</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-warning">
            {(compact ? r.risks.slice(0, 5) : r.risks).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      {r.criticalLos.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted">LO cần ôn gấp</p>
          <div className="mt-1 flex flex-wrap gap-1.5" data-testid="istqb-readiness-critical">
            {r.criticalLos.slice(0, compact ? 6 : 12).map((lo) => (
              <button
                key={lo}
                type="button"
                onClick={() => navigate(`/istqb/learn/${lo}`)}
                className="rounded-md border border-danger/40 px-2 py-0.5 text-xs text-danger hover:bg-danger/10"
                title="Mở bài học"
              >
                {lo}
              </button>
            ))}
            {r.criticalLos.length > (compact ? 6 : 12) && (
              <span className="text-xs text-faint">+{r.criticalLos.length - (compact ? 6 : 12)} LO</span>
            )}
          </div>
        </div>
      )}
      {r.actions?.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted">Nên làm tiếp</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm" data-testid="istqb-readiness-actions">
            {r.actions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ol>
        </div>
      )}
      <p className="text-xs text-faint">
        Đánh giá dựa trên các đề chuẩn đã làm trong app; không phải điểm thi chính thức và không đảm bảo kết quả thi.
      </p>
    </Card>
  )
}
