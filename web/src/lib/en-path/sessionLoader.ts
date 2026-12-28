// Luật buổi học kéo theo giáo trình và kho từ (hơn 2 MB): tải riêng sau khi app đã hiện, không nằm trong gói mở đầu.
import { useEffect, useState } from 'react'
import type * as SessionModule from './session'

type Engine = typeof SessionModule
let engine: Engine | null = null
let loading: Promise<Engine> | null = null

export const sessionEngine = () => engine

// Tải một lần cho cả phiên; lỗi thì lần sau thử lại
export function loadSessionEngine(): Promise<Engine> {
  loading ??= import('./session').then(
    (m) => (engine = m),
    (e: unknown) => {
      loading = null
      throw e
    },
  )
  return loading
}

/** Luật buổi học cho màn hình: null khi đang tải; `failed` để màn hình dùng kế hoạch thường thay vì chờ mãi. */
export function useSessionEngine(enabled = true): { engine: Engine | null; failed: boolean } {
  const [state, setState] = useState({ engine, failed: false })
  useEffect(() => {
    if (!enabled || state.engine) return
    let live = true
    const load = () =>
      void loadSessionEngine().then(
        (m) => live && setState({ engine: m, failed: false }),
        () => live && setState({ engine: null, failed: true }),
      )
    load()
    // Lỗi vì mất mạng: có mạng lại thì tự tải
    window.addEventListener('online', load)
    return () => {
      live = false
      window.removeEventListener('online', load)
    }
  }, [enabled, state.engine])
  return state
}

export const loadMastery = () => import('./mastery')
