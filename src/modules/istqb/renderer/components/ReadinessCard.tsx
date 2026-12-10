// Mức sẵn sàng cho kỳ thi thật: thang 4 mức, bằng chứng, rủi ro, LO cần ôn và việc nên làm tiếp (không hứa đỗ).
// Thiếu dữ liệu (chưa có đề chuẩn) là trạng thái trung tính, chữ xám; đủ dữ liệu thì giữ màu của mức (PLAN 2.8).
import { AlertTriangle, Gauge, HelpCircle, ListChecks, ScrollText } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, cx, IconButton, Modal } from '@/components/ui'
import type { Readiness, ReadinessResult } from '../../shared/analysis'
import { READINESS, READINESS_SCALE, readinessView } from '../labels'
import { useLoTitles } from '../loTitles'
import { CONFIDENCE } from './common'
import { Panel } from './kit'

const FILL: Record<Readiness, string> = {
  not_ready: 'bg-danger',
  borderline: 'bg-warning',
  approaching: 'bg-info',
  likely_ready: 'bg-success',
}
const TEXT: Record<Readiness, string> = {
  not_ready: 'text-danger',
  borderline: 'text-warning',
  approaching: 'text-info',
  likely_ready: 'text-success',
}

// Nút [?] mở giải thích thang mức sẵn sàng
export function ReadinessHelp() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton label="Mức sẵn sàng nghĩa là gì?" onClick={() => setOpen(true)} data-testid="istqb-readiness-help">
        <HelpCircle className="size-4" />
      </IconButton>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Mức sẵn sàng nghĩa là gì?"
        footer={
          <Button variant="primary" onClick={() => setOpen(false)}>
            Đã hiểu
          </Button>
        }
      >
        <div className="space-y-3 text-body">
          <p className="text-muted">
            App ước lượng từ 3 đề thi thử chuẩn 40 câu gần nhất, so với ngưỡng đạt 65%. Đây không phải điểm thi chính
            thức và không đảm bảo kết quả thi.
          </p>
          <ul className="space-y-2">
            {READINESS_SCALE.map((s) => (
              <li key={s} className="flex gap-3">
                <span className={cx('mt-2 size-2 shrink-0 rounded-full', FILL[s])} />
                <span>
                  <b className={TEXT[s]}>{READINESS[s].vi}</b> – {READINESS[s].hint}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted">Chưa làm đề chuẩn nào thì app ghi “Chưa đủ dữ liệu” thay vì đoán một mức.</p>
        </div>
      </Modal>
    </>
  )
}

// Thẻ mức sẵn sàng; compact rút gọn danh sách rủi ro và LO; range: "3 đề gần nhất 62–68%"
export function ReadinessCard({
  r,
  compact = false,
  range = null,
}: {
  r: ReadinessResult
  compact?: boolean
  range?: string | null
}) {
  const navigate = useNavigate()
  const titles = useLoTitles()
  const v = readinessView(r, range)
  const cov = r.coverage
  const losShown = compact ? 6 : 12

  if (v.insufficient)
    return (
      <Panel title="Mức sẵn sàng thi" icon={Gauge} tone="neutral" actions={<ReadinessHelp />} testId="istqb-readiness">
        <div className="space-y-2" data-testid="istqb-readiness-insufficient">
          <p className="text-body-lg font-semibold text-muted">{v.label}</p>
          <p className="text-body text-muted">
            Làm một đề thi thử chuẩn 40 câu trong đúng thời gian để app ước lượng mức sẵn sàng.
          </p>
          {cov.answered > 0 && (
            <p className="text-caption text-muted">
              Đã có câu trả lời cho {cov.answered}/{cov.total} mục tiêu học (LO).
            </p>
          )}
        </div>
      </Panel>
    )

  const at = READINESS_SCALE.indexOf(v.level)
  return (
    <Panel
      title="Mức sẵn sàng thi"
      icon={Gauge}
      tone={v.tone}
      subtitle="Từ 3 đề chuẩn gần nhất"
      actions={<ReadinessHelp />}
      testId="istqb-readiness"
    >
      <div className="space-y-4">
        <p className="text-body" data-testid="istqb-readiness-line">
          Sẵn sàng: <b className={TEXT[v.level]}>{v.label}</b>
          {v.range && <span className="text-muted"> · {v.range}</span>}
        </p>
        <div>
          {/* Mỗi bậc rộng theo chữ của nó để bốn nhãn luôn một hàng, kể cả trong cột hẹp của trang chủ */}
          <ol className="flex gap-1.5" aria-label="Thang mức sẵn sàng">
            {READINESS_SCALE.map((s, i) => (
              <li
                key={s}
                className="flex min-w-0 flex-auto flex-col gap-1"
                aria-current={i === at ? 'step' : undefined}
              >
                <span className={cx('h-1.5 rounded-full', i <= at ? FILL[v.level] : 'bg-surface-3')} />
                <span
                  className={cx(
                    'text-caption whitespace-nowrap',
                    i === at ? 'font-semibold text-text' : 'text-muted',
                    i === 3 && 'text-right',
                  )}
                >
                  {READINESS[s].vi}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
                  title={titles.get(lo) ? `${titles.get(lo)} – mở bài học` : 'Mở bài học'}
                >
                  {lo}
                </button>
              ))}
              {r.criticalLos.length > losShown && (
                <span className="self-center text-caption text-muted">+{r.criticalLos.length - losShown} LO</span>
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
                <li className="text-caption text-muted">+{r.risks.length - 4} rủi ro khác – xem ở Phân tích</li>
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

        <p className="text-caption text-muted">
          Đánh giá dựa trên các đề chuẩn đã làm trong app; không phải điểm thi chính thức và không đảm bảo kết quả thi.
        </p>
      </div>
    </Panel>
  )
}
