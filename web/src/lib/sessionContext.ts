// Trạng thái nhẹ cho thanh Buổi học trên điện thoại: nhớ chặng người học vừa mở từ buổi
// để thanh chỉ hiện khi bài được mở từ buổi và đường dẫn khớp chặng.
import { create } from 'zustand'
import { stripRouteQuery } from '@shared/sessionUi'
import { kv } from '../store'

const STORAGE_KEY = 'lq.session.activeLeg'

export interface ActiveSessionLeg {
  key: string
  route: string
}

function readStored(): ActiveSessionLeg | null {
  try {
    const raw = kv.get(STORAGE_KEY)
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
    if (!leg) kv.set(STORAGE_KEY, '')
    else kv.set(STORAGE_KEY, JSON.stringify({ key: leg.key, route: stripRouteQuery(leg.route) }))
  } catch {
    /* bỏ qua nếu không ghi được */
  }
}

interface SessionUiState {
  activeLeg: ActiveSessionLeg | null
  setActiveLeg(leg: ActiveSessionLeg | null): void
  clearActiveLeg(): void
}

export const useSessionUi = create<SessionUiState>((set) => ({
  activeLeg: readStored(),
  setActiveLeg(leg) {
    const clean = leg ? { key: leg.key, route: stripRouteQuery(leg.route) } : null
    writeStored(clean)
    set({ activeLeg: clean })
  },
  clearActiveLeg() {
    writeStored(null)
    set({ activeLeg: null })
  },
}))
