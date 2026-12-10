// Mảng Phiêu lưu (desktop module game): bản đồ + nhiệm vụ + thành tích. Thống kê chi tiết là tab Tiến độ (/stats)
import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

const GamePage = lazy(() => import('./GamePage'))

export default function AdventureModule() {
  return (
    <Routes>
      <Route index element={<GamePage />} />
      <Route path="stats" element={<Navigate to="/stats" replace />} />
      <Route path="*" element={<Navigate to="/adventure" replace />} />
    </Routes>
  )
}
