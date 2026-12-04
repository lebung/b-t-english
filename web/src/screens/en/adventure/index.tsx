// Mảng Phiêu lưu (desktop module game): bản đồ + nhiệm vụ + thành tích, và trang Thống kê chi tiết
import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

const GamePage = lazy(() => import('./GamePage'))
const StatsPage = lazy(() => import('./StatsPage'))

export default function AdventureModule() {
  return (
    <Routes>
      <Route index element={<GamePage />} />
      <Route path="stats" element={<StatsPage />} />
      <Route path="*" element={<Navigate to="/adventure" replace />} />
    </Routes>
  )
}
