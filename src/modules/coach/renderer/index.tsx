// Phía renderer của module coach
import { lazy } from 'react'
import type { ModuleRenderer } from '../../types.renderer'
import { HabitTrackerMount } from './HabitTrackerMount'

const CoachPage = lazy(() => import('./pages/CoachPage'))

export const coachRenderer: ModuleRenderer = {
  id: 'coach',
  routes: [
    { path: '/coach', Component: CoachPage },
    { path: '/coach/reports', Component: CoachPage },
    { path: '/coach/reports/:id', Component: CoachPage },
    { path: '/coach/schedule', Component: CoachPage },
    { path: '/coach/ask', Component: CoachPage },
  ],
  // Không có mục riêng trên thanh bên: Huấn luyện AI là một tab của mục Tiến độ (Q2)
  nav: [],
  Background: HabitTrackerMount,
}
