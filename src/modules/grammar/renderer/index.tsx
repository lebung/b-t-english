// Renderer của module grammar: route (mục gộp trong Kỹ năng)
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const KingdomPage = lazy(() => import('./pages/KingdomPage'))
const TopicPage = lazy(() => import('./pages/TopicPage'))

export const grammarRenderer: ModuleRenderer = {
  id: 'grammar',
  routes: [
    { path: '/grammar', Component: KingdomPage },
    { path: '/grammar/:id', Component: TopicPage },
  ],
  // Không có mục riêng trên thanh bên: nằm trong mục Kỹ năng (/skills)
  nav: [],
}
