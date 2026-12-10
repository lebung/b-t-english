// Phía renderer của mode ISTQB: route, sidebar, thanh trên
import {
  BarChart3,
  BookA,
  BookCheck,
  Database,
  FileSearch,
  GraduationCap,
  History,
  MessageCircleQuestion,
} from 'lucide-react'
import { lazy } from 'react'
import { MODE_ACCENTS } from '@shared/modeAccents'
import type { ModuleRenderer } from '../../types.renderer'
import { IstqbBadge } from './components/IstqbBadge'

const HomePage = lazy(() => import('./pages/HomePage'))
const ExamPage = lazy(() => import('./pages/ExamPage'))
const ResultPage = lazy(() => import('./pages/ResultPage'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const BankPage = lazy(() => import('./pages/BankPage'))
const GlossaryPage = lazy(() => import('./pages/GlossaryPage'))
const LearnPage = lazy(() => import('./pages/LearnPage'))
const LessonPage = lazy(() => import('./pages/LessonPage'))
const TutorPage = lazy(() => import('./pages/TutorPage'))

// Module renderer của mode ISTQB
export const istqbRenderer: ModuleRenderer = {
  id: 'istqb',
  routes: [
    { path: '/istqb', Component: HomePage },
    { path: '/istqb/exam/:id', Component: ExamPage, layout: 'focus' },
    { path: '/istqb/result/:id', Component: ResultPage },
    { path: '/istqb/history', Component: HistoryPage },
    { path: '/istqb/dashboard', Component: DashboardPage },
    { path: '/istqb/reports', Component: ReportsPage },
    { path: '/istqb/reports/:id', Component: ReportsPage },
    { path: '/istqb/bank', Component: BankPage },
    { path: '/istqb/glossary', Component: GlossaryPage },
    { path: '/istqb/learn', Component: LearnPage },
    { path: '/istqb/learn/:lo', Component: LessonPage },
    { path: '/istqb/tutor', Component: TutorPage },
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
      order: 5,
      mode: 'istqb',
    },
    {
      path: '/istqb/learn',
      label: { en: 'Lessons', vi: 'Bài học' },
      icon: GraduationCap,
      group: 'home',
      order: 2,
      mode: 'istqb',
    },
    {
      path: '/istqb/glossary',
      label: { en: 'Glossary', vi: 'Thuật ngữ' },
      icon: BookA,
      group: 'home',
      order: 3,
      mode: 'istqb',
    },
    {
      path: '/istqb/tutor',
      label: { en: 'Tutor', vi: 'Gia sư' },
      icon: MessageCircleQuestion,
      group: 'home',
      order: 4,
      mode: 'istqb',
    },
  ],
  // ISTQB: xanh chàm, dấu tích hổ phách dưới B&T, tiêu đề Bahnschrift
  modeHome: {
    mode: 'istqb',
    path: '/istqb',
    TopBar: IstqbBadge,
    look: {
      order: 2,
      name: { en: 'ISTQB CTFL', vi: 'ISTQB CTFL' },
      word: 'ISTQB',
      desc: { en: 'Software testing exam prep', vi: 'Luyện thi kiểm thử phần mềm' },
      tag: { en: 'Software testing exam', vi: 'Luyện thi kiểm thử' },
      icon: BookCheck,
      accent: MODE_ACCENTS.istqb,
      brand: { bg: '#4B3FB8', mark: '#FFC857', marks: [{ d: 'M60 200 L88 222 L150 182', width: 16 }] },
      displayFont: "Bahnschrift, 'Segoe UI Variable Display', 'Segoe UI', sans-serif",
    },
  },
}
