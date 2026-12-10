// Truyện tương tác (trang /cinema của desktop) trên điện thoại: thư viện và trình phát theo cảnh
import { Route, Routes } from 'react-router-dom'
import StoryLibrary from './Library'
import StoryPlayer from './Player'

export default function StoriesModule() {
  return (
    <Routes>
      <Route index element={<StoryLibrary />} />
      <Route path=":id" element={<StoryPlayer />} />
    </Routes>
  )
}
