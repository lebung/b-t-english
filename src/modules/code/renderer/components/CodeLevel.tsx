// Programming level and XP in the top bar (programming mode), refreshed when an exercise is completed.
import { Code2 } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ProgressBar } from '@/components/ui'
import { useL } from '@/i18n'
import { useApi } from '@/lib/api'

const EVENT = 'code-progress'

/** Tells the top bar to reload the programming level (after a completion or a placement). */
export const notifyCodeProgress = () => window.dispatchEvent(new Event(EVENT))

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
  return (
    <button
      onClick={() => navigate('/code')}
      className="flex w-44 shrink-0 items-center gap-2.5 text-left max-[700px]:w-auto"
      title={`${data.xpIntoLevel}/${data.xpForNextLevel} XP`}
      data-testid="code-level"
    >
      <div className="flex size-9 items-center justify-center rounded-xl bg-info/15 text-sm font-bold text-info">
        {data.level}
      </div>
      <div className="min-w-0 flex-1 max-[700px]:hidden">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1 truncate font-semibold">
            <Code2 className="size-3.5" /> Java
          </span>
          <span className="text-muted">
            {data.done + data.known}/{data.total} {L('done', 'bài')}
          </span>
        </div>
        <ProgressBar value={data.xpIntoLevel} max={data.xpForNextLevel} className="mt-1 h-1.5" />
      </div>
    </button>
  )
}
