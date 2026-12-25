// Manifest renderer của module speaking: route (mục gộp trong Kỹ năng)
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'

const SpeakingApp = lazy(() => import('./SpeakingApp'))

export const speakingRenderer: ModuleRenderer = {
  id: 'speaking',
  routes: [{ path: '/speaking/*', Component: SpeakingApp }],
  // Không có mục riêng trên thanh bên: nằm trong mục Kỹ năng (/skills)
  nav: [],
}
