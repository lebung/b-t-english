// Renderer side of the ISTQB module: the ISTQB mode (CTFL v4.0.1 exam simulator) – routes, sidebar, top bar.
import { BarChart3, BookCheck, Database, FileSearch, History } from 'lucide-react'
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'
import { IstqbBadge } from './components/IstqbBadge'

const HomePage = lazy(() => import('./pages/HomePage'))
const ExamPage = lazy(() => import('./pages/ExamPage'))
const ResultPage = lazy(() => import('./pages/ResultPage'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const BankPage = lazy(() => import('./pages/BankPage'))

export const istqbRenderer: ModuleRenderer = {
  id: 'istqb',
  routes: [
    { path: '/istqb', Component: HomePage },
    { path: '/istqb/exam/:id', Component: ExamPage },
    { path: '/istqb/result/:id', Component: ResultPage },
    { path: '/istqb/history', Component: HistoryPage },
    { path: '/istqb/dashboard', Component: DashboardPage },
    { path: '/istqb/reports', Component: ReportsPage },
    { path: '/istqb/reports/:id', Component: ReportsPage },
    { path: '/istqb/bank', Component: BankPage },
  ],
  nav: [
    {
      path: '/istqb',
      label: { en: 'Mock exams', vi: 'Thi thử' },
      icon: BookCheck,
      group: 'home',
      order: 1,
      mode: 'istqb',
    },
    {
      path: '/istqb/dashboard',
      label: { en: 'Analytics', vi: 'Phân tích' },
      icon: BarChart3,
      group: 'progress',
      order: 1,
      mode: 'istqb',
    },
    {
      path: '/istqb/history',
      label: { en: 'History', vi: 'Lịch sử' },
      icon: History,
      group: 'progress',
      order: 2,
      mode: 'istqb',
    },
    {
      path: '/istqb/reports',
      label: { en: 'Reports', vi: 'Báo cáo' },
      icon: FileSearch,
      group: 'progress',
      order: 3,
      mode: 'istqb',
    },
    {
      path: '/istqb/bank',
      label: { en: 'Question bank', vi: 'Ngân hàng câu hỏi' },
      icon: Database,
      group: 'home',
      order: 2,
      mode: 'istqb',
    },
  ],
  modeHome: { mode: 'istqb', path: '/istqb', TopBar: IstqbBadge },
}
