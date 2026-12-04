// VOA "Let's Learn English" trên điện thoại: danh sách bài theo Level, trang bài có video, lời thoại, từ mới
import { Route, Routes } from 'react-router-dom'
import VoaLessonPage from './VoaLesson'
import VoaList from './VoaList'

export default function VoaModule() {
  return (
    <Routes>
      <Route index element={<VoaList />} />
      <Route path=":id" element={<VoaLessonPage />} />
    </Routes>
  )
}
