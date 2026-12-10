// Hành trình trên điện thoại: trang Hành trình, thiết lập, xếp lớp, kế hoạch 12 tuần, giáo trình Sprigo
import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

const Dashboard = lazy(() => import('./Dashboard'))
const Onboarding = lazy(() => import('./Onboarding'))
const Assessment = lazy(() => import('./Assessment'))
const Roadmap = lazy(() => import('./Roadmap'))
const Course = lazy(() => import('./Course'))
const Lesson = lazy(() => import('./Lesson'))
const UnitTest = lazy(() => import('./UnitTest'))

export default function JourneyModule() {
  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="onboarding" element={<Onboarding />} />
      <Route path="assessment" element={<Assessment />} />
      <Route path="roadmap" element={<Roadmap />} />
      <Route path="course" element={<Course />} />
      <Route path="course/:id" element={<Lesson />} />
      <Route path="test" element={<UnitTest />} />
      <Route path="*" element={<Navigate to="/journey" replace />} />
    </Routes>
  )
}
