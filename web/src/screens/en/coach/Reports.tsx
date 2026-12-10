// Danh sách báo cáo coach (ReportsTab của desktop): lọc theo kỳ, tạo báo cáo mới
import { CheckCircle2, ChevronRight, FileText, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Chip, Empty, Notice, Segmented } from '../../../components/ui'
import { coachReportList, type CoachPeriod } from '../../../lib/en-path/coach'
import { useApp } from '../../../store'
import { CoachTabs, createReport, PERIOD_VI, PERIODS, reportPath, SourceChip } from './parts'
import { NAMES } from '@shared/names'
import { useOnline } from '@shared/useOnline'

type Filter = 'all' | CoachPeriod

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
  const [warning, setWarning] = useState<string | null>(null)
  const all = useMemo(() => coachReportList(cache), [cache])
  const list = filter === 'all' ? all : all.filter((r) => r.period === filter)

  const generate = async (p: CoachPeriod) => {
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
      <Segmented
        value={filter}
        options={[{ value: 'all' as Filter, label: 'Tất cả' }, ...PERIODS]}
        onChange={setFilter}
      />
      <div className="mt-3 grid grid-cols-3 gap-2">
        {PERIODS.map((p) => (
          <Button
            key={p.value}
            size="md"
            variant={p.value === 'week' ? 'primary' : 'secondary'}
            loading={busy === p.value}
            disabled={busy !== null}
            onClick={() => void generate(p.value)}
            className="px-2"
          >
            + {p.label}
          </Button>
        ))}
      </div>
      <p className="mt-1 px-1 text-caption text-faint">
        {online
          ? 'Tạo báo cáo mới cho ngày, tuần hoặc tháng này (dùng 1 lượt AI).'
          : 'Đang ngoại tuyến: báo cáo mới được tạo theo quy tắc trên máy này, không dùng AI.'}
      </p>
      {warning && (
        <div className="mt-3">
          <Notice tone="warning">{warning} Đã lưu báo cáo theo quy tắc.</Notice>
        </div>
      )}
      <div className="mt-3 space-y-2">
        {list.length === 0 ? (
          <Empty icon={<FileText className="size-10" />}>
            Chưa có báo cáo. Bấm “+ Tuần” ở trên để AI tổng kết tuần này: bạn học gì, lúc nào và nên làm gì tiếp.
          </Empty>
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
    </div>
  )
}

export default function ReportsPage() {
  usePageTitle(`${NAMES.english.coachReports.vi} · ${NAMES.english.coach.vi}`, { back: '/coach' })
  return <ReportsList />
}
