// Renderer side of the Code module (learn programming, Java first): routes and the navigation entry.
import { Coffee } from 'lucide-react'
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const CoursePage = lazy(() => import('./pages/CoursePage'))
const LessonPage = lazy(() => import('./pages/LessonPage'))

export const codeRenderer: ModuleRenderer = {
  id: 'code',
  routes: [
    { path: '/code', Component: CoursePage },
    { path: '/code/:id', Component: LessonPage },
  ],
  nav: [
    {
      path: '/code',
      label: { en: 'Learn Java', vi: 'Lập trình Java' },
      icon: Coffee,
      group: 'skills',
      order: 18,
    },
  ],
}
