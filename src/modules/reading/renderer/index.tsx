// Phía renderer của module đọc: route và mục điều hướng
import { BookOpen } from 'lucide-react'
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const LibraryPage = lazy(() => import('./pages/LibraryPage'))
const ReaderPage = lazy(() => import('./pages/ReaderPage'))
const BookPage = lazy(() => import('./pages/BookPage'))
const BookChapterPage = lazy(() => import('./pages/BookChapterPage'))

// Module renderer của đọc
export const readingRenderer: ModuleRenderer = {
  id: 'reading',
  routes: [
    { path: '/reading', Component: LibraryPage },
    { path: '/reading/:id', Component: ReaderPage },
    { path: '/reading/book/:id', Component: BookPage },
    { path: '/reading/book/:id/:idx', Component: BookChapterPage },
  ],
  nav: [
    {
      path: '/reading',
      label: { en: 'Reading Adventure', vi: 'Phiêu lưu đọc' },
      icon: BookOpen,
      group: 'skills',
      order: 12,
    },
  ],
}
