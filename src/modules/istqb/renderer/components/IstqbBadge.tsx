// Thanh trên của mode ISTQB: mức sẵn sàng từ các bài thi thử chuẩn gần nhất (không hứa đỗ)
import { BookCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApi } from '@/lib/api'
import { readinessView } from '../labels'
import { CONFIDENCE } from './common'

// Huy hiệu mức sẵn sàng trên thanh trên
export function IstqbBadge() {
  const navigate = useNavigate()
  const { data } = useApi('istqb:overview', undefined, [])
  if (!data) return null
  const r = data.readiness
  const v = readinessView(r)
  return (
    <button
      onClick={() => navigate('/istqb/dashboard')}
      className="flex w-48 shrink-0 items-center gap-2.5 text-left max-[700px]:w-auto"
      title={v.insufficient ? v.label : `Sẵn sàng: ${v.label} · ${CONFIDENCE[r.confidence]}`}
      data-testid="istqb-level"
    >
      <div className="flex size-9 items-center justify-center rounded-control bg-info/15 text-info">
        <BookCheck className="size-5" />
      </div>
      <div className="min-w-0 flex-1 max-[700px]:hidden">
        <div className="truncate text-caption font-semibold">ISTQB CTFL</div>
        <div className="truncate text-caption text-muted">
          {v.insufficient ? 'Chưa đủ dữ liệu' : `Sẵn sàng: ${v.label}`}
        </div>
      </div>
    </button>
  )
}
