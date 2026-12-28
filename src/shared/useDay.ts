// Ngày hôm nay theo giờ máy, tự đổi khi qua nửa đêm hoặc khi mở lại app để từ hôm trước.
import { useSyncExternalStore } from 'react'
import { localDateKey } from '@core/dates'

type Target = { addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void }

function subscribe(onChange: () => void): () => void {
  const { window, document } = globalThis as unknown as { window: Target; document: Target }
  const timer = setInterval(onChange, 30_000)
  document.addEventListener('visibilitychange', onChange)
  window.addEventListener('focus', onChange)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onChange)
    window.removeEventListener('focus', onChange)
  }
}

export function useDay(): string {
  return useSyncExternalStore(subscribe, () => localDateKey(new Date()))
}
