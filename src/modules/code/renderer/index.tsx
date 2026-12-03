// Renderer side of the Code module: the programming mode (Java, Exercism track) – routes, its own sidebar
// entries and its own level in the top bar.
import { Award, Code2, Compass, Map as MapIcon } from 'lucide-react'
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
  // Programming: terminal green, a ">_" prompt under B&T, monospaced headings.
  modeHome: {
    mode: 'code',
    path: '/code',
    TopBar: CodeLevel,
    look: {
      order: 1,
      name: { en: 'Programming', vi: 'Lập trình' },
      word: 'Code',
      desc: { en: 'Exercises, roadmap and certificates', vi: 'Bài tập, lộ trình và chứng chỉ' },
      tag: { en: 'Exercises and certificates', vi: 'Bài tập và chứng chỉ' },
      icon: Code2,
      accent: { dark: '#5BD6A0', light: '#0B7A4B' },
      brand: {
        bg: '#0E7A4E',
        mark: '#8AF0BD',
        marks: [
          { d: 'M56 188 L80 204 L56 220', width: 14 },
          { d: 'M100 220 H150', width: 14 },
        ],
      },
      displayFont: "'Cascadia Code', 'Cascadia Mono', Consolas, 'Segoe UI Variable Display', monospace",
    },
  },
}
