// Danh sách báo cáo và nút tạo báo cáo mới
import { FileText, Monitor, Plus, Send } from 'lucide-react'
import { useState } from 'react'
import { useSafeNavigate } from '@/lib/navigation'
import { Badge, Button, Card, EmptyState, ErrorState, FilterChips, LoadingBlock, Modal } from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, useAction, useApi } from '@/lib/api'
import type { CoachPeriod } from '../../types'
import { PERIOD_LABELS } from '../meta'
import { SourceBadge } from './shared'

type Filter = 'all' | CoachPeriod

const THIS_PERIOD: Record<CoachPeriod, { en: string; vi: string }> = {
  day: { en: 'Today', vi: 'Hôm nay' },
  week: { en: 'This week', vi: 'Tuần này' },
  month: { en: 'This month', vi: 'Tháng này' },
}

// Tab danh sách báo cáo
export function ReportsTab() {
  const L = useL()
  const tx = useTx()
  const fmt = useFormat()
  const navigate = useSafeNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [picking, setPicking] = useState(false)
  const list = useApi('coach:reports', filter === 'all' ? { limit: 100 } : { period: filter, limit: 100 }, [filter])
  const gen = useAction((period: CoachPeriod) => api('coach:generateReport', { period, offset: 0, useAi: true }))
  const generate = async (period: CoachPeriod) => {
    const r = await gen.run(period)
    if (r) navigate(`/coach/reports/${r.id}`)
  }

  return (
    <div data-testid="coach-reports">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <FilterChips<Filter>
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'all', label: L('All', 'Tất cả') },
            ...(['day', 'week', 'month'] as const).map((p) => ({ value: p, label: tx(PERIOD_LABELS[p]) })),
          ]}
        />
        {/* Một nút phụ mở hộp chọn kỳ (PLAN 4.3: một hàng lọc, nút tạo là nút phụ) */}
        <Button
          size="sm"
          icon={<Plus className="size-4" />}
          onClick={() => setPicking(true)}
          loading={gen.pending}
          data-testid="coach-generate-open"
        >
          {L('New report', 'Tạo báo cáo')}
        </Button>
      </div>
      <Modal open={picking} onClose={() => setPicking(false)} title={L('New report', 'Tạo báo cáo')}>
        <p className="mb-4 text-body text-muted">
          {L(
            'Pick the period to analyse. With an AI key each report uses one AI request.',
            'Chọn kỳ cần phân tích. Có khóa AI thì mỗi báo cáo dùng một lượt AI.',
          )}
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {(['day', 'week', 'month'] as const).map((p) => (
            <Button
              key={p}
              loading={gen.pending}
              data-testid={`coach-generate-${p}`}
              onClick={() => {
                setPicking(false)
                void generate(p)
              }}
            >
              {tx(THIS_PERIOD[p])}
            </Button>
          ))}
        </div>
      </Modal>
      {gen.error && (
        <div className="mb-4">
          <ErrorState error={gen.error} compact />
        </div>
      )}
      {list.error ? (
        <ErrorState error={list.error} onRetry={() => void list.reload()} />
      ) : !list.data ? (
        <LoadingBlock rows={4} />
      ) : list.data.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title={L('No reports yet', 'Chưa có báo cáo')}
          body={L(
            'Reports are created automatically on schedule, or create one now.',
            'Báo cáo được tạo tự động theo lịch, hoặc tạo ngay bây giờ.',
          )}
          action={
            <Button loading={gen.pending} onClick={() => void generate('week')} data-testid="coach-generate-empty">
              {L('Create this week’s report', 'Tạo báo cáo tuần này')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {list.data.map((r) => (
            <Card
              key={r.id}
              padding="sm"
              onClick={() => navigate(`/coach/reports/${r.id}`)}
              data-testid={`coach-report-${r.id}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
                    <Badge tone="accent">{tx(PERIOD_LABELS[r.period])}</Badge>
                    <span>{tx(r.label)}</span>
                    <span>
                      · {fmt.date(r.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-semibold">{r.headline || L('Report', 'Báo cáo')}</div>
                </div>
                <div className="flex items-center gap-2">
                  {r.delivered.includes('app') && (
                    <span title={L('Sent as Windows notification', 'Đã gửi thông báo Windows')}>
                      <Monitor className="size-4 text-faint" />
                    </span>
                  )}
                  {r.delivered.includes('telegram') && (
                    <span title={L('Sent to Telegram', 'Đã gửi Telegram')}>
                      <Send className="size-4 text-faint" />
                    </span>
                  )}
                  {r.appliedAt && <Badge tone="success">{L('Plan applied', 'Đã áp dụng')}</Badge>}
                  <SourceBadge source={r.source} />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
