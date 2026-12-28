// Phía renderer của module journey: route và mục điều hướng
import { NAMES } from '@shared/names'
import { BookA, LayoutDashboard, Shapes, Map } from 'lucide-react'
import { lazy } from 'react'
import { sectionActiveFor } from '@/lib/navSections'
import type { ModuleRenderer } from '../../types.renderer'

const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))
const AssessmentPage = lazy(() => import('./pages/AssessmentPage'))
const JourneyPage = lazy(() => import('./pages/JourneyPage'))
const CoursePage = lazy(() => import('./pages/CoursePage'))
const CourseLessonPage = lazy(() => import('./pages/CourseLessonPage'))
const SkillsPage = lazy(() => import('./pages/SkillsPage'))
const SessionPage = lazy(() => import('./pages/SessionPage'))
const SessionCheckPage = lazy(() => import('./pages/SessionCheckPage'))
const ProgressPage = lazy(() => import('./pages/ProgressPage'))
const ProgressTopicPage = lazy(() => import('./pages/ProgressTopicPage'))
const ProgressMistakesPage = lazy(() => import('./pages/ProgressMistakesPage'))
const ProgressRetryPage = lazy(() => import('./pages/ProgressRetryPage'))

// Module renderer của journey
export const journeyRenderer: ModuleRenderer = {
  id: 'journey',
  routes: [
    { path: '/', Component: DashboardPage },
    { path: '/onboarding', Component: OnboardingPage },
    { path: '/assessment', Component: AssessmentPage },
    { path: '/journey', Component: JourneyPage },
    { path: '/journey/course', Component: CoursePage },
    { path: '/journey/course/:lessonId', Component: CourseLessonPage },
    { path: '/skills', Component: SkillsPage },
    { path: '/session', Component: SessionPage },
    { path: '/session/check', Component: SessionCheckPage },
    { path: '/progress', Component: ProgressPage },
    { path: '/progress/topic/:id', Component: ProgressTopicPage },
    { path: '/progress/mistakes', Component: ProgressMistakesPage },
    { path: '/progress/retry/:id', Component: ProgressRetryPage },
  ],
  nav: [
    { path: '/', label: NAMES.common.today, icon: LayoutDashboard, group: 'home', order: 0 },
    // Mục gộp Lộ trình: Hành trình · Giáo trình · Khóa video VOA là tab bên trong, đường dẫn cũ giữ nguyên
    {
      path: '/journey',
      label: NAMES.english.roadmap,
      icon: Map,
      group: 'home',
      order: 1,
      activeFor: sectionActiveFor('journey', '/journey'),
    },
    // Mục gộp Kỹ năng: trang tổng quan /skills, tab của 7 kỹ năng hiện ở trang chính từng kỹ năng
    {
      path: '/skills',
      label: NAMES.english.skills,
      icon: Shapes,
      group: 'home',
      order: 2,
      activeFor: sectionActiveFor('skills', '/skills'),
    },
  ],
  modeHome: {
    mode: 'english',
    path: '/',
    look: {
      order: 0,
      name: { en: 'English', vi: 'Tiếng Anh' },
      word: 'English',
      desc: { en: 'IELTS, vocabulary and the four skills', vi: 'IELTS, từ vựng và 4 kỹ năng' },
      tag: { en: 'IELTS and four skills', vi: 'IELTS và 4 kỹ năng' },
      icon: BookA,
      brand: { bg: '#0E426C', mark: '#7BC4F9', marks: [{ d: 'M50 204 C100 218 160 216 206 188', width: 14 }] },
    },
    // Khung theo chế độ (PLAN 3.3): Ctrl+R ôn thẻ, phím của màn ôn thẻ, Yêu thích chứa bài tiếng Anh
    shell: {
      search: { en: 'Search lessons, stories, words, pages…', vi: 'Tìm bài học, truyện, từ vựng, trang…' },
      review: { path: '/vocabulary/review', label: { en: 'Review cards due', vi: 'Ôn thẻ cần ôn' } },
      shortcuts: [
        { keys: ['Space'], en: 'Flip flashcard (in review)', vi: 'Lật thẻ (khi ôn)' },
        {
          keys: ['1', '2', '3', '4'],
          en: 'Rate card: Again / Hard / Good / Easy',
          vi: 'Chấm thẻ: Lại / Khó / Tốt / Dễ',
        },
      ],
      favorites: true,
    },
  },
}
