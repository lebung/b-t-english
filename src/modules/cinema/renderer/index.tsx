// Phía renderer của cinema: route và mục điều hướng
import { Clapperboard } from 'lucide-react'
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const CinemaLibraryPage = lazy(() => import('./pages/LibraryPage'))
const PlayerPage = lazy(() => import('./pages/PlayerPage'))

// Module renderer của cinema
export const cinemaRenderer: ModuleRenderer = {
  id: 'cinema',
  routes: [
    { path: '/cinema', Component: CinemaLibraryPage },
    { path: '/cinema/:id', Component: PlayerPage },
  ],
  nav: [
    {
      path: '/cinema',
      label: { en: 'Interactive stories', vi: 'Truyện tương tác' },
      icon: Clapperboard,
      group: 'play',
      order: 21,
    },
  ],
}
