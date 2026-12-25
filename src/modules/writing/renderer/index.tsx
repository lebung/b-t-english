// Manifest renderer của module writing: route (mục gộp trong Kỹ năng)
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const WritingPage = lazy(() => import('./pages/WritingPage'))
const ResultPage = lazy(() => import('./pages/ResultPage'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))

export const writingRenderer: ModuleRenderer = {
  id: 'writing',
  routes: [
    { path: '/writing', Component: WritingPage },
    { path: '/writing/history', Component: HistoryPage },
    { path: '/writing/result/:id', Component: ResultPage },
  ],
  // Không có mục riêng trên thanh bên: nằm trong mục Kỹ năng (/skills)
  nav: [],
}
