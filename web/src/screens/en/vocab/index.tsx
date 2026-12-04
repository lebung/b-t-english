// Từ vựng trên điện thoại: kho từ, chi tiết/sửa/xoá, thêm từ, từ theo cấp, luyện tập, từ điển (ôn thẻ ở /review)
import { Route, Routes } from 'react-router-dom'
import VocabDictionary from './Dictionary'
import WordEditor from './Editor'
import VocabHome from './Home'
import VocabLevels from './Levels'
import VocabPractice from './Practice'
import WordPage from './WordPage'

export default function VocabModule() {
  return (
    <Routes>
      <Route index element={<VocabHome />} />
      <Route path="word/:key" element={<WordPage />} />
      <Route path="add" element={<WordEditor />} />
      <Route path="edit/:key" element={<WordEditor />} />
      <Route path="levels" element={<VocabLevels />} />
      <Route path="practice" element={<VocabPractice />} />
      <Route path="dictionary" element={<VocabDictionary />} />
    </Routes>
  )
}
