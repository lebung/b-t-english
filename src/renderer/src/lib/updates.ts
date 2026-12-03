// Trạng thái tự cập nhật trong cửa sổ: phản chiếu UpdateService ở main (lấy ban đầu + push 'update-status')
import { useEffect } from 'react'
import { create } from 'zustand'
import type { UpdateStatus } from '@shared/types'
import { api, toApiError } from './api'

interface UpdatesState {
  status: UpdateStatus | null
  /** Phiên bản mà học viên đã đóng banner (Later); bản kế sẽ hiện lại */
  dismissed: string | null
  /** Học viên đã bấm Update trong phiên này nên lỗi được hiện thay vì ẩn */
  attempted: boolean
  actionError: string | null
  setStatus(s: UpdateStatus): void
  dismiss(): void
  check(): Promise<void>
  install(): Promise<void>
}

// Hook trả trạng thái cập nhật và thao tác
export const useUpdates = create<UpdatesState>((set, get) => ({
  status: null,
  dismissed: null,
  attempted: false,
  actionError: null,
  setStatus: (status) => set({ status }),
  dismiss: () => set({ dismissed: get().status?.version ?? null }),
  async check() {
    set({ actionError: null })
    try {
      set({ status: await api('update:check') })
    } catch (err) {
      set({ actionError: toApiError(err).message })
    }
  },
  async install() {
    set({ attempted: true, actionError: null })
    try {
      set({ status: await api('update:install') })
    } catch (err) {
      set({ actionError: toApiError(err).message })
    }
  },
}))

// Mount một lần (App): lấy trạng thái hiện tại và theo dõi thay đổi từ main
export function useUpdateSubscription() {
  const setStatus = useUpdates((s) => s.setStatus)
  // Lấy trạng thái cập nhật ban đầu và theo dõi push
  useEffect(() => {
    if (!window.lq) return
    let alive = true
    api('update:status')
      .then((s) => alive && setStatus(s))
      .catch(() => undefined)
    const off = window.lq.on('update-status', (s) => {
      if (s && typeof s === 'object' && 'state' in s) setStatus(s as UpdateStatus)
    })
    return () => {
      alive = false
      off()
    }
  }, [setStatus])
}
