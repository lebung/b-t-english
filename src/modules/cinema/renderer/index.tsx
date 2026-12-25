// Phía renderer của cinema: route (mục gộp trong Kỹ năng)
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
  // Không có mục riêng trên thanh bên: nằm trong mục Kỹ năng (/skills)
  nav: [],
}
