// Phiêu lưu đọc trên điện thoại: thư viện bài đọc + bài AI, trình đọc, sách riêng (EPUB/TXT) theo chương
import { Route, Routes } from 'react-router-dom'
import BookPage from './BookPage'
import ChapterPage from './Chapter'
import ReadingLibrary from './Library'
import ReadingReader from './Reader'

export default function ReadingModule() {
  return (
    <Routes>
      <Route index element={<ReadingLibrary />} />
      <Route path="book/:id" element={<BookPage />} />
      <Route path="book/:id/:idx" element={<ChapterPage />} />
      <Route path=":id" element={<ReadingReader />} />
    </Routes>
  )
}
