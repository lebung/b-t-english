// Danh sách báo cáo coach (ReportsTab của desktop). PLAN UX 4.3 (p-shell-core-19): một nút phụ 'Tạo báo cáo' mở Sheet
// chọn kỳ; bộ lọc chỉ hiện khi có từ 2 báo cáo, đặt sát danh sách.
import { CheckCircle2, ChevronRight, FileText, Plus, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Chip, Empty, Notice, SectionTitle, Segmented, Sheet } from '../../../components/ui'
import { coachReportList, type CoachPeriod } from '../../../lib/en-path/coach'
import { useApp } from '../../../store'
import { CoachTabs, createReport, PERIOD_VI, PERIODS, reportPath, SourceChip } from './parts'
import { NAMES } from '@shared/names'
import { useOnline } from '@shared/useOnline'
import { PROGRESS_ROLE_TEXT } from '@shared/progressRoles'

type Filter = 'all' | CoachPeriod

const CURRENT_VI: Record<CoachPeriod, string> = { day: 'Hôm nay', week: 'Tuần này', month: 'Tháng này' }

const when = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('vi-VN', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Danh sách báo cáo; dùng lại ở /reports (không có thanh tab coach). */
export function ReportsList({ tabs = true }: { tabs?: boolean }) {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const online = useOnline()
  const [filter, setFilter] = useState<Filter>('all')
  const [busy, setBusy] = useState<CoachPeriod | null>(null)
  const [pick, setPick] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const all = useMemo(() => coachReportList(cache), [cache])
  const list = filter === 'all' ? all : all.filter((r) => r.period === filter)
  const T = PROGRESS_ROLE_TEXT.vi

  const generate = async (p: CoachPeriod) => {
    setPick(false)
    setBusy(p)
    setWarning(null)
    try {
      const res = await createReport(p, 0)
      if (res.warning) setWarning(res.warning)
      else navigate(reportPath(res.key))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      {tabs && <CoachTabs />}
      {warning && (
        <div className="mb-3">
          <Notice tone="warning">{warning} Đã lưu báo cáo theo quy tắc.</Notice>
        </div>
      )}
      {all.length === 0 ? (
        <Empty
          icon={<FileText className="size-10" />}
          title="Chưa có báo cáo"
          description={T.reportsEmpty.replace('Chưa có báo cáo. ', '')}
          primary={
            <Button
              variant="primary"
              loading={busy === 'week'}
              disabled={busy !== null}
              onClick={() => void generate('week')}
            >
              {T.reportThisWeek}
            </Button>
          }
          secondary={<p className="text-caption text-faint">{online ? T.reportUsesAi : T.reportOffline}</p>}
        />
      ) : (
        <>
          <SectionTitle
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus className="size-4" />}
                loading={busy !== null}
                disabled={busy !== null}
                onClick={() => setPick(true)}
                data-testid="coach-report-create"
              >
                {T.createReport}
              </Button>
            }
          >
            {T.reportsHave}
          </SectionTitle>
          {all.length >= 2 && (
            <div className="mb-3">
              <Segmented
                label="Lọc báo cáo theo kỳ"
                value={filter}
                options={[{ value: 'all' as Filter, label: 'Tất cả' }, ...PERIODS]}
                onChange={setFilter}
              />
            </div>
          )}
          <div className="space-y-2">
            {list.length === 0 ? (
              <p className="px-1 text-body text-muted">
                Chưa có báo cáo theo {PERIOD_VI[filter as CoachPeriod]?.toLowerCase()}.
              </p>
            ) : (
              list.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => navigate(reportPath(r.key))}
                  className="flex w-full items-center gap-3 rounded-card border border-line bg-surface p-4 text-left shadow-card active:bg-surface-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-caption text-faint">
                      <Chip tone="accent">{PERIOD_VI[r.period]}</Chip>
                      <span>{r.label.vi}</span>
                      <span>· {when(r.createdAt)}</span>
                    </div>
                    <div className="mt-1 line-clamp-2 font-semibold">{r.advice.headline || 'Báo cáo'}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <SourceChip source={r.source} />
                      {r.appliedAt && (
                        <Chip tone="success">
                          <CheckCircle2 className="size-3" /> Đã áp dụng
                        </Chip>
                      )}
                      {r.delivered.includes('telegram') && (
                        <Chip>
                          <Send className="size-3" /> Telegram
                        </Chip>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-faint" />
                </button>
              ))
            )}
          </div>
        </>
      )}
      <Sheet open={pick} onClose={() => setPick(false)} title={T.createReportTitle}>
        <ul className="divide-y divide-line">
          {PERIODS.map((p) => (
            <li key={p.value}>
              <button
                type="button"
                onClick={() => void generate(p.value)}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-1 text-left active:bg-surface-2"
              >
                <span>{CURRENT_VI[p.value]}</span>
                <ChevronRight className="size-4 text-faint" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-caption text-muted">{online ? T.reportUsesAi : T.reportOffline}</p>
      </Sheet>
    </div>
  )
}

export default function ReportsPage() {
  usePageTitle(`${NAMES.english.coachReports.vi} · ${NAMES.english.coach.vi}`, { back: '/coach' })
  return <ReportsList />
}
