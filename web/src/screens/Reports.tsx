// Báo cáo huấn luyện viên: dùng lại danh sách báo cáo của AI Coach (tạo báo cáo, chi tiết, áp dụng kế hoạch)
import { Compass } from 'lucide-react'
import { lazy } from 'react'
import { NAMES } from '@shared/names'
import { usePageTitle } from '../components/Page'
import { RowLink } from '../components/ui'

// Tải cùng phần AI Coach khi mở (không nằm trong gói khởi động)
const ReportsList = lazy(() => import('./en/coach/Reports').then((m) => ({ default: m.ReportsList })))

export function Reports() {
  usePageTitle(NAMES.english.coachReports.vi, { back: '/learn' })
  return (
    <div>
      <div className="mb-3 overflow-hidden rounded-card border border-line bg-surface shadow-card">
        <RowLink to="/coach">
          <span className="flex items-center gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
              <Compass className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{NAMES.english.coach.vi}</span>
              <span className="block text-caption text-muted">Thói quen học, hỏi AI, lịch nhắc</span>
            </span>
          </span>
        </RowLink>
      </div>
      <ReportsList tabs={false} />
    </div>
  )
}
