// Trạng thái nhẹ cho thanh Buổi học trên máy tính: nhớ chặng người học vừa mở từ buổi,
// và bộ đếm sessionTick để thanh buổi học/màn buổi học tự tải lại khi thay đổi.
import { create } from 'zustand'
import { stripRouteQuery } from '@shared/sessionUi'

const STORAGE_KEY = 'lq.session.activeLeg'

export interface ActiveSessionLeg {
  key: string
  route: string
}

function readStored(): ActiveSessionLeg | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ActiveSessionLeg>
    if (typeof parsed.key === 'string' && typeof parsed.route === 'string') {
      return { key: parsed.key, route: stripRouteQuery(parsed.route) }
    }
    return null
  } catch {
    return null
  }
}

function writeStored(leg: ActiveSessionLeg | null) {
  try {
    if (!leg) sessionStorage.removeItem(STORAGE_KEY)
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ key: leg.key, route: stripRouteQuery(leg.route) }))
  } catch {
    /* bỏ qua trong chế độ riêng tư */
  }
}

interface SessionUiState {
  activeLeg: ActiveSessionLeg | null
  sessionTick: number
  setActiveLeg(leg: ActiveSessionLeg | null): void
  clearActiveLeg(): void
  bumpSession(): void
}

export const useSessionUi = create<SessionUiState>((set) => ({
  activeLeg: readStored(),
  sessionTick: 0,
  setActiveLeg(leg) {
    const clean = leg ? { key: leg.key, route: stripRouteQuery(leg.route) } : null
    writeStored(clean)
    set({ activeLeg: clean })
  },
  clearActiveLeg() {
    writeStored(null)
    set({ activeLeg: null })
  },
  bumpSession() {
    set((s) => ({ sessionTick: s.sessionTick + 1 }))
  },
}))
