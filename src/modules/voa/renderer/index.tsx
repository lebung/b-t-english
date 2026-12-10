// Phía renderer của VOA: khóa video A1–A2
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const VoaPage = lazy(() => import('./pages/VoaPage'))
const VoaLessonPage = lazy(() => import('./pages/VoaLessonPage'))

// Module renderer của VOA
export const voaRenderer: ModuleRenderer = {
  id: 'voa',
  routes: [
    { path: '/voa', Component: VoaPage },
    { path: '/voa/:id', Component: VoaLessonPage },
  ],
  // Không có mục riêng trên thanh bên: Khóa video VOA là một tab của mục Hành trình (Q2)
  nav: [],
}
