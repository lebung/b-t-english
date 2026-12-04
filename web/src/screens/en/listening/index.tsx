// Phòng nghe trên điện thoại: thư viện bài nghe và trang luyện ba chặng (ý chính → chép → nói đuổi)
import { Route, Routes } from 'react-router-dom'
import ListeningLibrary from './Library'
import TrackPage from './Track'

export default function ListeningModule() {
  return (
    <Routes>
      <Route index element={<ListeningLibrary />} />
      <Route path=":id" element={<TrackPage />} />
    </Routes>
  )
}
