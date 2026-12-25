// Renderer của module listening: route (mục gộp trong Kỹ năng)
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const LibraryPage = lazy(() => import('./pages/LibraryPage'))
const PlayerPage = lazy(() => import('./pages/PlayerPage'))

export const listeningRenderer: ModuleRenderer = {
  id: 'listening',
  routes: [
    { path: '/listening', Component: LibraryPage },
    { path: '/listening/:id', Component: PlayerPage },
  ],
  // Không có mục riêng trên thanh bên: nằm trong mục Kỹ năng (/skills)
  nav: [],
}
