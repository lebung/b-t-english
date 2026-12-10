// Thanh trên của mode ISTQB: chỉ một chỉ báo nhỏ là mức sẵn sàng từ các bài thi thử chuẩn gần nhất (không hứa đỗ).
// Cùng khuôn với chuỗi ngày Tiếng Anh và tiến độ khóa Java (PLAN UX 3.4).
import { BookCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBarIndicator } from '@/components/shell/TopBarIndicator'
import { useApi } from '@/lib/api'
import { readinessView } from '../labels'
import { CONFIDENCE } from './common'

// Mức sẵn sàng trên thanh trên; bấm mở Phân tích
export function IstqbBadge() {
  const navigate = useNavigate()
  const { data } = useApi('istqb:overview', undefined, [])
  if (!data) return null
  const r = data.readiness
  const v = readinessView(r)
  return (
    <TopBarIndicator
      icon={<BookCheck />}
      iconClass="bg-info/15 text-info"
      label="Sẵn sàng thi"
      value={v.insufficient ? 'Chưa đủ dữ liệu' : v.label}
      title={v.insufficient ? `Sẵn sàng thi: ${v.label}` : `Sẵn sàng thi: ${v.label} · ${CONFIDENCE[r.confidence]}`}
      onClick={() => navigate('/istqb/dashboard')}
      testId="istqb-level"
    />
  )
}
