// Renderer side of the IELTS mock-test module: routes and navigation entry.
import { GraduationCap } from 'lucide-react'
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const IeltsPage = lazy(() => import('./pages/IeltsPage'))
const SectionPage = lazy(() => import('./pages/SectionPage'))
const ResultPage = lazy(() => import('./pages/ResultPage'))
const MockPage = lazy(() => import('./pages/MockPage'))

export const ieltsRenderer: ModuleRenderer = {
  id: 'ielts',
  routes: [
    { path: '/ielts', Component: IeltsPage },
    { path: '/ielts/mock/:n', Component: MockPage },
    { path: '/ielts/test/:skill/:id', Component: SectionPage },
    { path: '/ielts/result/:attemptId', Component: ResultPage },
  ],
  nav: [
    {
      path: '/ielts',
      label: { en: 'IELTS mock tests', vi: 'Thi thử IELTS' },
      icon: GraduationCap,
      group: 'skills',
      order: 16,
    },
  ],
}
