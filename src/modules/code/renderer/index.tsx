// Renderer side of the Code module: the programming mode (Java, Exercism track) – routes, its own sidebar
// entries and its own level in the top bar.
import { Award, Compass, Map as MapIcon } from 'lucide-react'
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'
import { CodeLevel } from './components/CodeLevel'

const CoursePage = lazy(() => import('./pages/CoursePage'))
const ExercisePage = lazy(() => import('./pages/ExercisePage'))
const PlacementPage = lazy(() => import('./pages/PlacementPage'))
const CertPage = lazy(() => import('./pages/CertPage'))
const CertLessonPage = lazy(() => import('./pages/CertLessonPage'))
const CertPracticePage = lazy(() => import('./pages/CertPracticePage'))
const CertMockPage = lazy(() => import('./pages/CertMockPage'))
const CertResultPage = lazy(() => import('./pages/CertResultPage'))

export const codeRenderer: ModuleRenderer = {
  id: 'code',
  routes: [
    { path: '/code', Component: CoursePage },
    { path: '/code/placement', Component: PlacementPage },
    { path: '/code/cert', Component: CertPage },
    { path: '/code/cert/learn/:area', Component: CertLessonPage },
    { path: '/code/cert/practice/:area', Component: CertPracticePage },
    { path: '/code/cert/mock', Component: CertMockPage },
    { path: '/code/cert/result/:id', Component: CertResultPage },
    { path: '/code/:slug', Component: ExercisePage },
  ],
  nav: [
    {
      path: '/code',
      label: { en: 'Java course', vi: 'Lộ trình Java' },
      icon: MapIcon,
      group: 'home',
      order: 1,
      mode: 'code',
    },
    {
      path: '/code/placement',
      label: { en: 'Placement', vi: 'Xếp lớp' },
      icon: Compass,
      group: 'progress',
      order: 2,
      mode: 'code',
    },
    {
      path: '/code/cert',
      label: { en: 'OCP certification', vi: 'Chứng chỉ OCP' },
      icon: Award,
      group: 'home',
      order: 2,
      mode: 'code',
    },
  ],
  modeHome: { mode: 'code', path: '/code', TopBar: CodeLevel },
}
