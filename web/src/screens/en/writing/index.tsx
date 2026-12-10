// Xưởng viết trên điện thoại (như src/modules/writing của desktop): danh mục đề, trình soạn, kết quả, lịch sử
import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { LoadingState, NotFoundState } from '../../../components/ui'
import Catalog from './Catalog'

const Editor = lazy(() => import('./Editor'))
const Result = lazy(() => import('./Result'))
const History = lazy(() => import('./History'))

export default function WritingModule() {
  return (
    <Suspense fallback={<LoadingState />}>
      <Routes>
        <Route index element={<Catalog />} />
        <Route path="write" element={<Editor />} />
        <Route path="result/:key" element={<Result />} />
        <Route path="history" element={<History />} />
        <Route
          path="*"
          element={<NotFoundState title="Không tìm thấy trang" backTo="/writing" backLabel="Về Xưởng viết" />}
        />
      </Routes>
    </Suspense>
  )
}
