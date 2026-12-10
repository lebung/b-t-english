// Renderer của module game: Tiến độ (/stats) và Phiêu lưu (/game)
import { BarChart3 } from 'lucide-react'
import { lazy } from 'react'
import { sectionActiveFor } from '@/lib/navSections'
import type { ModuleRenderer } from '../../types.renderer'

const GamePage = lazy(() => import('./pages/GamePage'))
const StatsPage = lazy(() => import('./pages/StatsPage'))

export const gameRenderer: ModuleRenderer = {
  id: 'game',
  routes: [
    { path: '/game', Component: GamePage },
    { path: '/stats', Component: StatsPage },
  ],
  // Mục gộp "Tiến độ" (Q2): tab Tổng quan (/stats) · Phiêu lưu (/game) · Huấn luyện AI (/coach), đường dẫn giữ nguyên
  nav: [
    {
      path: '/stats',
      label: { en: 'Progress', vi: 'Tiến độ' },
      icon: BarChart3,
      group: 'progress',
      order: 30,
      activeFor: sectionActiveFor('progress', '/stats'),
    },
  ],
}
