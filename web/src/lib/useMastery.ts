// Nạp chậm luật tiến độ & sửa lỗi qua loadMastery() trong sessionLoader.ts (không kéo luật nặng vào gói mở đầu).
// Có nút thử lại và tự thử lại khi có mạng trở lại.
import { useCallback, useEffect, useState } from 'react'
import { loadMastery } from './en-path/sessionLoader'

type MasteryEngine = Awaited<ReturnType<typeof loadMastery>>

let cachedEngine: MasteryEngine | null = null

export function useMasteryEngine(enabled = true): {
  engine: MasteryEngine | null
  failed: boolean
  retry: () => void
} {
  const [state, setState] = useState<{ engine: MasteryEngine | null; failed: boolean }>({
    engine: cachedEngine,
    failed: false,
  })
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => {
    setState((prev) => ({ engine: prev.engine, failed: false }))
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!enabled || cachedEngine) {
      if (cachedEngine && !state.engine) setState({ engine: cachedEngine, failed: false })
      return
    }
    let live = true
    const run = () => {
      void loadMastery().then(
        (m) => {
          cachedEngine = m
          if (live) setState({ engine: m, failed: false })
        },
        () => {
          if (live) setState({ engine: null, failed: true })
        },
      )
    }
    run()
    window.addEventListener('online', run)
    return () => {
      live = false
      window.removeEventListener('online', run)
    }
  }, [enabled, attempt, state.engine])

  return { engine: state.engine, failed: state.failed, retry }
}
