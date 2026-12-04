// Xưởng viết trên điện thoại (như src/modules/writing của desktop): danh mục đề, trình soạn, kết quả, lịch sử
import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Empty, Spinner } from '../../../components/ui'
import Catalog from './Catalog'

const Editor = lazy(() => import('./Editor'))
const Result = lazy(() => import('./Result'))
const History = lazy(() => import('./History'))

export default function WritingModule() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      }
    >
      <Routes>
        <Route index element={<Catalog />} />
        <Route path="write" element={<Editor />} />
        <Route path="result/:key" element={<Result />} />
        <Route path="history" element={<History />} />
        <Route path="*" element={<Empty>Không tìm thấy trang này.</Empty>} />
      </Routes>
    </Suspense>
  )
}
