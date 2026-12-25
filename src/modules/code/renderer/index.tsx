// Phía renderer của mode Code: route, mục sidebar riêng và cấp độ riêng
import { NAMES } from '@shared/names'
import { Award, BarChart3, Code2, Map as MapIcon } from 'lucide-react'
import { lazy } from 'react'
import { MODE_ACCENTS } from '@shared/modeAccents'
import type { ModuleRenderer } from '../../types.renderer'
import { CodeLevel } from './components/CodeLevel'

const CoursePage = lazy(() => import('./pages/CoursePage'))
const ExercisePage = lazy(() => import('./pages/ExercisePage'))
const PlacementPage = lazy(() => import('./pages/PlacementPage'))
const CertPage = lazy(() => import('./pages/CertPage'))
const CertLessonPage = lazy(() => import('./pages/CertLessonPage'))
const CertPracticePage = lazy(() => import('./pages/CertPracticePage'))
const CertMockPage = lazy(() => import('./pages/CertMockPage'))
const CertMockRunPage = lazy(() => import('./pages/CertMockRunPage'))
const CertResultPage = lazy(() => import('./pages/CertResultPage'))
const CertHistoryPage = lazy(() => import('./pages/CertHistoryPage'))

// Module renderer của mode Code
export const codeRenderer: ModuleRenderer = {
  id: 'code',
  routes: [
    { path: '/code', Component: CoursePage },
    { path: '/code/placement', Component: PlacementPage },
    { path: '/code/cert', Component: CertPage },
    { path: '/code/cert/learn/:area', Component: CertLessonPage },
    // Luyện và làm bài thi thử chạy ở chế độ tập trung (PLAN 5.2), như màn thi ISTQB
    { path: '/code/cert/practice/:area', Component: CertPracticePage, layout: 'focus' },
    { path: '/code/cert/mock', Component: CertMockPage },
    { path: '/code/cert/mock/run', Component: CertMockRunPage, layout: 'focus' },
    { path: '/code/cert/result/:id', Component: CertResultPage },
    // Khai báo trước /code/:slug để không bị hiểu nhầm là slug bài tập
    { path: '/code/history', Component: CertHistoryPage },
    // Bài tập Java: không gian làm việc ở chế độ tập trung (PLAN 5.3)
    { path: '/code/:slug', Component: ExercisePage, layout: 'focus' },
  ],
  nav: [
    {
      path: '/code',
      label: NAMES.common.today,
      icon: MapIcon,
      group: 'home',
      order: 1,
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
    {
      path: '/code/history',
      label: NAMES.code.historyAnalytics,
      icon: BarChart3,
      group: 'home',
      order: 3,
      mode: 'code',
    },
  ],
  // Lập trình: xanh ngọc sâu, dấu nhắc ">_" dưới B&T; dùng font tiêu đề chung (mã nguồn vẫn dùng font code)
  modeHome: {
    mode: 'code',
    path: '/code',
    TopBar: CodeLevel,
    look: {
      order: 1,
      name: { en: 'Programming', vi: 'Lập trình' },
      word: 'Code',
      desc: { en: 'Java course, exercises and OCP certification', vi: 'Khóa Java, bài tập và chứng chỉ OCP' },
      tag: { en: 'Exercises and certificates', vi: 'Bài tập và chứng chỉ' },
      icon: Code2,
      accent: MODE_ACCENTS.code,
      brand: {
        bg: '#0D4F4C',
        mark: '#68DFD7',
        marks: [
          { d: 'M56 188 L80 204 L56 220', width: 14 },
          { d: 'M100 220 H150', width: 14 },
        ],
      },
    },
    // Khung theo chế độ (PLAN 3.3): không có thẻ ôn (Ctrl+R không kéo sang Tiếng Anh), chưa có Yêu thích
    shell: {
      search: { en: 'Search Java exercises, OCP topics, pages…', vi: 'Tìm bài tập Java, chủ đề OCP, trang…' },
      shortcuts: [
        { keys: ['Ctrl', 'Enter'], en: 'Run the tests (in an exercise)', vi: 'Chạy kiểm tra (trong bài tập)' },
      ],
    },
  },
}
