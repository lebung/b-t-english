// Manifest renderer của module tutor: route (mục gộp trong Kỹ năng)
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const TutorPage = lazy(() => import('./pages/TutorPage'))

export const tutorRenderer: ModuleRenderer = {
  id: 'tutor',
  routes: [
    { path: '/tutor', Component: TutorPage },
    { path: '/tutor/:id', Component: TutorPage },
  ],
  // Không có mục riêng trên thanh bên: nằm trong mục Kỹ năng (/skills)
  nav: [],
}
