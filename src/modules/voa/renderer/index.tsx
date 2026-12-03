// Phía renderer của VOA: khóa video A1–A2
import { Clapperboard } from 'lucide-react'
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
  nav: [
    {
      path: '/voa',
      label: { en: 'Video course A1–A2', vi: 'Khóa video A1–A2' },
      icon: Clapperboard,
      group: 'skills',
      order: 9,
    },
  ],
}
