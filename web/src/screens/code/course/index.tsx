// Khoá Java (Exercism) trên điện thoại: bản đồ bài, xếp lớp, từng bài – route con dưới /code/course
import { Route, Routes } from 'react-router-dom'
import CourseMap from './CourseMap'
import Exercise from './Exercise'
import Placement from './Placement'

export default function CodeCourse() {
  return (
    <Routes>
      <Route index element={<CourseMap />} />
      <Route path="placement" element={<Placement />} />
      <Route path="ex/:slug" element={<Exercise />} />
      <Route path="*" element={<CourseMap />} />
    </Routes>
  )
}
