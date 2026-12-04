// Phòng nói trên điện thoại (/speaking/*): các route con như desktop SpeakingApp
import { Navigate, Route, Routes } from 'react-router-dom'
import History from './History'
import Home from './Home'
import Practice from './Practice'
import PronLesson from './PronLesson'
import PronPath from './PronPath'

export default function SpeakingModule() {
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="practice/:id" element={<Practice />} />
      <Route path="pronunciation" element={<PronPath />} />
      <Route path="pronunciation/:lessonId" element={<PronLesson />} />
      <Route path="history" element={<History />} />
      <Route path="*" element={<Navigate to="/speaking" replace />} />
    </Routes>
  )
}
