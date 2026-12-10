// Huấn luyện AI trên điện thoại: thói quen học, báo cáo AI, hỏi đáp, lịch thông báo (như trang Coach của desktop)
import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

const Overview = lazy(() => import('./Overview'))
const ReportsPage = lazy(() => import('./Reports'))
const ReportDetail = lazy(() => import('./ReportDetail'))
const Ask = lazy(() => import('./Ask'))
const Schedule = lazy(() => import('./Schedule'))

export default function CoachModule() {
  return (
    <Routes>
      <Route index element={<Overview />} />
      <Route path="reports" element={<ReportsPage />} />
      <Route path="reports/:key" element={<ReportDetail />} />
      <Route path="ask" element={<Ask />} />
      <Route path="schedule" element={<Schedule />} />
      <Route path="*" element={<Navigate to="/coach" replace />} />
    </Routes>
  )
}
