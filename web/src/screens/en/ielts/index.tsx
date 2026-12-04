// Mảng IELTS thi thử trên điện thoại (gắn ở /ielts/*): trang chủ, đề thi thử, làm từng phần, kết quả, lịch sử
import { Navigate, Route, Routes } from 'react-router-dom'
import IeltsHistory from './History'
import IeltsHome from './Home'
import MockPage from './Mock'
import ResultPage from './Result'
import SectionPage from './Section'

export default function IeltsModule() {
  return (
    <Routes>
      <Route index element={<IeltsHome />} />
      <Route path="mock/:n" element={<MockPage />} />
      <Route path="test/:skill/:id" element={<SectionPage />} />
      <Route path="result/:key" element={<ResultPage />} />
      <Route path="history" element={<IeltsHistory />} />
      <Route path="*" element={<Navigate to="/ielts" replace />} />
    </Routes>
  )
}
