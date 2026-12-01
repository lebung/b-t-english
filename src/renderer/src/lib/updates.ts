// Self-update state in the window: mirrors the main-process UpdateService (initial fetch + 'update-status' pushes).
import { useEffect } from 'react'
import { create } from 'zustand'
import type { UpdateStatus } from '@shared/types'
import { api, toApiError } from './api'

interface UpdatesState {
  status: UpdateStatus | null
  /** Version whose banner the learner closed ("Later"); it comes back for the next version. */
  dismissed: string | null
  /** The learner clicked "Update" in this session, so a failure is shown instead of silently hiding. */
  attempted: boolean
  actionError: string | null
  setStatus(s: UpdateStatus): void
  dismiss(): void
  check(): Promise<void>
  install(): Promise<void>
}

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

/** Mount once (App): loads the current status and follows changes pushed by the main process. */
export function useUpdateSubscription() {
  const setStatus = useUpdates((s) => s.setStatus)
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
