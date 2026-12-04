// Ngữ pháp trên điện thoại: vương quốc chủ điểm, trang học và luyện (bài có sẵn + bài AI)
import { Route, Routes } from 'react-router-dom'
import GrammarKingdom from './Kingdom'
import GrammarTopic from './Topic'

export default function GrammarModule() {
  return (
    <Routes>
      <Route index element={<GrammarKingdom />} />
      <Route path="topic/:id" element={<GrammarTopic />} />
      <Route path=":id" element={<GrammarTopic />} />
    </Routes>
  )
}
