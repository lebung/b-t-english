// Mức sẵn sàng cho kỳ thi thật: thang 4 mức, bằng chứng, rủi ro, LO cần ôn và việc nên làm tiếp (không hứa đỗ)
import { AlertTriangle, Gauge, ListChecks, ScrollText } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, cx } from '@/components/ui'
import type { Readiness, ReadinessResult } from '../../shared/analysis'
import { CONFIDENCE, READINESS } from './common'
import { Panel } from './kit'

const SCALE: Readiness[] = ['not_ready', 'borderline', 'approaching', 'likely_ready']
const SHORT: Record<Readiness, string> = {
  not_ready: 'Chưa',
  borderline: 'Sát ngưỡng',
  approaching: 'Gần',
  likely_ready: 'Có khả năng',
}
const FILL: Record<Readiness, string> = {
  not_ready: 'bg-danger',
  borderline: 'bg-warning',
  approaching: 'bg-info',
  likely_ready: 'bg-success',
}

// Thẻ mức sẵn sàng; compact rút gọn danh sách rủi ro và LO
export function ReadinessCard({ r, compact = false }: { r: ReadinessResult; compact?: boolean }) {
  const navigate = useNavigate()
  const cov = r.coverage
  const at = SCALE.indexOf(r.level)
  const losShown = compact ? 6 : 12
  return (
    <Panel
      title="Mức sẵn sàng thi"
      icon={Gauge}
      tone={READINESS[r.level].tone}
      subtitle="Từ 3 đề chuẩn gần nhất"
      testId="istqb-readiness"
    >
      <div className="space-y-4">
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
                {SHORT[s]}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={READINESS[r.level].tone}>{READINESS[r.level].vi}</Badge>
          <Badge>{CONFIDENCE[r.confidence]}</Badge>
          {cov && (
            <Badge tone={cov.answered < cov.total * 0.8 ? 'warning' : 'neutral'}>
              Phủ {cov.answered}/{cov.total} LO
            </Badge>
          )}
        </div>

        {r.actions?.length > 0 && (
          <div className="rounded-card bg-accent/10 p-3">
            <p className="flex items-center gap-1.5 text-caption font-semibold text-accent">
              <ListChecks className="size-4" /> Nên làm tiếp
            </p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-body" data-testid="istqb-readiness-actions">
              {r.actions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ol>
          </div>
        )}

        {r.criticalLos.length > 0 && (
          <div>
            <p className="text-caption font-semibold text-muted">LO cần ôn gấp</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="istqb-readiness-critical">
              {r.criticalLos.slice(0, losShown).map((lo) => (
                <button
                  key={lo}
                  type="button"
                  onClick={() => navigate(`/istqb/learn/${lo}`)}
                  className="rounded-control border border-danger/40 px-2 py-0.5 text-caption text-danger tabular-nums transition-colors hover:bg-danger/10"
                  title="Mở bài học"
                >
                  {lo}
                </button>
              ))}
              {r.criticalLos.length > losShown && (
                <span className="self-center text-caption text-faint">+{r.criticalLos.length - losShown} LO</span>
              )}
            </div>
          </div>
        )}

        {r.risks.length > 0 && (
          <div>
            <p className="flex items-center gap-1.5 text-caption font-semibold text-muted">
              <AlertTriangle className="size-3.5 text-warning" /> Rủi ro còn lại
            </p>
            <ul className="mt-1 space-y-1 text-body">
              {(compact ? r.risks.slice(0, 4) : r.risks).map((e) => (
                <li key={e} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-warning" />
                  <span>{e}</span>
                </li>
              ))}
              {compact && r.risks.length > 4 && (
                <li className="text-caption text-faint">+{r.risks.length - 4} rủi ro khác – xem ở Phân tích</li>
              )}
            </ul>
          </div>
        )}

        <details className="group rounded-control border border-line px-3 py-2" open={!compact}>
          <summary className="flex cursor-pointer items-center gap-1.5 text-caption font-semibold text-muted">
            <ScrollText className="size-3.5" /> Bằng chứng ({r.evidence.length})
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-body text-muted">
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
