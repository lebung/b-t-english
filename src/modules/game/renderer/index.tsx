// Renderer của module game: Tiến độ (/stats) và Phiêu lưu (/game)
import { NAMES } from '@shared/names'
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
  // Mục gộp "Tiến độ": tab Tổng quan (/stats) · Phiêu lưu (/game) · Huấn luyện AI (/coach), đường dẫn giữ nguyên
  nav: [
    {
      path: '/stats',
      label: NAMES.english.progress,
      icon: BarChart3,
      group: 'home',
      order: 5,
      activeFor: sectionActiveFor('progress', '/stats'),
    },
  ],
}
