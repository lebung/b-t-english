// Trạng thái mạng dùng chung cho máy tính và điện thoại (PLAN 1.9): hook useOnline() và một trạng thái nút
// "Cần mạng" giống nhau (nút bị khóa, ghi lý do). GĐ2 dùng ở 2.6, GĐ3 ở 3.5 và 3.7.
import { useSyncExternalStore } from 'react'
import { NAMES, type Lang } from './names'

/** Phần window cần dùng (test truyền bản giả). */
export interface OnlineEnv {
  navigator?: { onLine?: boolean }
  addEventListener(type: 'online' | 'offline', fn: () => void): void
  removeEventListener(type: 'online' | 'offline', fn: () => void): void
}

const env = (): OnlineEnv | undefined => (globalThis as { window?: OnlineEnv }).window

/** Đang có mạng không. Không biết (không có navigator) thì coi như có mạng. */
export function readOnline(w: OnlineEnv | undefined = env()): boolean {
  return w?.navigator?.onLine !== false
}

/** Theo dõi sự kiện online/offline; trả hàm hủy. */
export function subscribeOnline(onChange: () => void, w: OnlineEnv | undefined = env()): () => void {
  if (!w) return () => undefined
  w.addEventListener('online', onChange)
  w.addEventListener('offline', onChange)
  return () => {
    w.removeEventListener('online', onChange)
    w.removeEventListener('offline', onChange)
  }
}

/** true khi có mạng; tự cập nhật khi mất hoặc có lại mạng. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => subscribeOnline(cb),
    () => readOnline(),
    () => true,
  )
}

/**
 * Trạng thái nút cần mạng: khi ngoại tuyến thì khóa nút và ghi lý do "Cần mạng" (title cho chuột,
 * note để hiện cạnh nút trên điện thoại). Có mạng thì không đổi gì.
 */
export function needsNetwork(online: boolean, lang: Lang = 'vi'): { disabled: boolean; title?: string; note?: string } {
  if (online) return { disabled: false }
  const label = NAMES.common.needsNetwork[lang]
  const offline = NAMES.common.offline[lang]
  return { disabled: true, title: label, note: `${label} · ${offline}` }
}
