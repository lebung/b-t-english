// Manifest renderer của module vocabulary: route và điều hướng; dữ liệu qua kênh 'vocab:*'
import { NAMES } from '@shared/names'
import { Library } from 'lucide-react'
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const VocabularyPage = lazy(() => import('./pages/VocabularyPage'))
const ReviewPage = lazy(() => import('./pages/ReviewPage'))

export const vocabularyRenderer: ModuleRenderer = {
  id: 'vocabulary',
  routes: [
    { path: '/vocabulary', Component: VocabularyPage },
    { path: '/vocabulary/review', Component: ReviewPage },
    { path: '/vocabulary/*', Component: VocabularyPage },
  ],
  nav: [
    {
      path: '/vocabulary',
      label: NAMES.english.vocabulary,
      icon: Library,
      group: 'home',
      order: 3,
      badge: 'dueCards',
    },
  ],
}
