// Trạng thái đồng bộ của điện thoại cho header, Cài đặt và dải báo mạng (PLAN UX 3.5).
// Mô hình và câu chung với máy tính ở @shared/syncStatus; file này chỉ đọc dữ liệu có sẵn trong store
// (online, syncing, error, hàng đợi, lastPullAt), không đổi cách đồng bộ.
import { pendingActions, syncStatusModel, type SyncKind, type SyncModel } from '@shared/syncStatus'
import type { PushRow } from './sync'

export { formatSyncTime, pendingActions, type SyncKind } from '@shared/syncStatus'

type Lang = 'vi' | 'en'

export interface SyncInput {
  online: boolean
  syncing: boolean
  error: string | null
  queue: readonly PushRow[]
  lastPullAt: string | null
}

export interface SyncStatus extends SyncModel {
  kind: SyncKind
  /** Hiện dải báo trong khung app (mất mạng hoặc chưa gửi được). */
  banner: boolean
}

/** Trạng thái đồng bộ từ dữ liệu có sẵn. Lỗi mạng ('network') được coi như ngoại tuyến. */
export function syncStatus(s: SyncInput, lang: Lang = 'vi', now: Date = new Date()): SyncStatus {
  const model = syncStatusModel(
    {
      online: s.online,
      syncing: s.syncing,
      hasError: !!s.error,
      networkError: s.error === 'network',
      pending: pendingActions(s.queue),
      lastSyncAt: s.lastPullAt,
    },
    lang,
    now,
  )
  return { ...model, banner: model.kind === 'offline' || model.kind === 'failed' }
}
