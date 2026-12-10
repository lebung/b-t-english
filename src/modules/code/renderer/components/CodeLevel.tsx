// Tiến độ khóa Java trên thanh trên
import { Code2 } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { TopBarIndicator } from '@/components/shell/TopBarIndicator'
import { useL } from '@/i18n'
import { useApi } from '@/lib/api'

const EVENT = 'code-progress'

// Báo thanh trên tải lại cấp lập trình (sau khi hoàn thành hoặc xếp lớp)
export const notifyCodeProgress = () => window.dispatchEvent(new Event(EVENT))

// Tiến độ khóa Java trên thanh trên (PLAN UX 3.4): chỉ một chỉ báo, cấp và XP đã có ở Hôm nay
export function CodeLevel() {
  const L = useL()
  const navigate = useNavigate()
  const { data, reload } = useApi('code:progress', undefined, [])
  useEffect(() => {
    const on = () => void reload()
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [reload])
  if (!data) return null
  const done = data.done + data.known
  return (
    <TopBarIndicator
      icon={<Code2 />}
      iconClass="bg-info/15 text-info"
      label={L('Java course', 'Khóa Java')}
      value={L(`${done}/${data.total} done`, `${done}/${data.total} bài`)}
      title={L(
        `Java course: ${done} of ${data.total} lessons done`,
        `Khóa Java: đã xong ${done}/${data.total} bài`,
      )}
      onClick={() => navigate('/code')}
      testId="code-level"
    />
  )
}
