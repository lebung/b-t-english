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
import { NAMES } from '@shared/names'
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
  // Thanh bên (PLAN 2.7): Hôm nay; nhóm Học: Bài học · Thuật ngữ · Gia sư; nhóm Luyện: Ngân hàng câu hỏi;
  // nhóm Tiến độ: Lịch sử · Phân tích · Báo cáo. Đường dẫn giữ nguyên; thứ tự 1–8 cũng là Ctrl+1–8.
  nav: [
    {
      path: '/istqb',
      label: NAMES.istqb.today,
      icon: BookCheck,
      group: 'home',
      order: 1,
      mode: 'istqb',
      activeFor: ['/istqb/exam'],
    },
    { path: '/istqb/learn', label: NAMES.istqb.lessons, icon: GraduationCap, group: 'learn', order: 2, mode: 'istqb' },
    { path: '/istqb/glossary', label: NAMES.istqb.glossary, icon: BookA, group: 'learn', order: 3, mode: 'istqb' },
    {
      path: '/istqb/tutor',
      label: NAMES.istqb.tutor,
      icon: MessageCircleQuestion,
      group: 'learn',
      order: 4,
      mode: 'istqb',
    },
    { path: '/istqb/bank', label: NAMES.istqb.bank, icon: Database, group: 'practice', order: 5, mode: 'istqb' },
    {
      path: '/istqb/history',
      label: NAMES.istqb.history,
      icon: History,
      group: 'progress',
      order: 6,
      mode: 'istqb',
      activeFor: ['/istqb/result'],
    },
    {
      path: '/istqb/dashboard',
      label: NAMES.istqb.analytics,
      icon: BarChart3,
      group: 'progress',
      order: 7,
      mode: 'istqb',
    },
    {
      path: '/istqb/reports',
      label: NAMES.istqb.reports,
      icon: FileSearch,
      group: 'progress',
      order: 8,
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
    // Khung theo chế độ (PLAN 3.3): phím của màn thi và trang kết quả; không có thẻ ôn, chưa có Yêu thích
    shell: {
      search: { en: 'Search ISTQB lessons, terms, questions…', vi: 'Tìm bài học, thuật ngữ, câu hỏi ISTQB…' },
      shortcuts: [
        {
          keys: ['A…D'],
          en: 'Choose an option (in an exam; 1…9 also work)',
          vi: 'Chọn phương án (khi làm bài; 1…9 cũng được)',
        },
        { keys: ['←', '→'], en: 'Previous / next question (in an exam)', vi: 'Câu trước / câu sau (khi làm bài)' },
        { keys: ['F'], en: 'Flag the question (in an exam)', vi: 'Đánh dấu câu (khi làm bài)' },
        { keys: ['J', 'K'], en: 'Next / previous question (in a result)', vi: 'Câu sau / câu trước (trang kết quả)' },
      ],
    },
  },
}
