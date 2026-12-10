// Trạng thái đồng bộ của máy tính cho thanh trên và Cài đặt (PLAN UX 3.4): mô hình, câu và đơn vị "việc" chung
// với điện thoại ở @shared/syncStatus; file này chỉ đọc SyncStatusView của main và mạng của cửa sổ.
// Không đổi cách đồng bộ. Lỗi mạng của main được coi như ngoại tuyến, giống điện thoại.
import type { SyncStatusView } from '@shared/kernelContract'
import { syncStatusModel, type SyncModel } from '@shared/syncStatus'

export { formatSyncTime, type SyncKind } from '@shared/syncStatus'

type Lang = 'vi' | 'en'

export type SyncStatus = SyncModel

/**
 * Lỗi mạng do main ghi vào last_error (cloudMessage('network') ở src/main/kernel/cloud/client.ts). Lỗi này được
 * coi như ngoại tuyến, giống app điện thoại. Test tests/renderer/sync-status.test.ts giữ hai chuỗi khớp nhau.
 */
export const NETWORK_ERROR_VI = 'Không kết nối được máy chủ. Kiểm tra Internet.'

/** "n việc chờ gửi" – nhãn số việc dùng chung cho bảng Đồng bộ và Cài đặt. */
export const pendingLabel = (n: number, lang: Lang) =>
  lang === 'vi' ? `${n} việc chờ gửi` : `${n} ${n === 1 ? 'item' : 'items'} waiting`

/** Câu chính không kèm "· Thử lại" (dùng khi đã có nút Thử lại ngay cạnh). */
export const statusHeadline = (st: SyncStatus) => (st.kind === 'failed' ? st.text.split(' · ')[0] : st.text)

/**
 * Trạng thái đồng bộ từ sync:status. Chưa đăng nhập (hoặc chưa đọc được) thì null: thanh trên không hiện gì.
 * `pending` của main đã là số việc (SyncService.pendingActions), cùng cách đếm với điện thoại.
 */
export function syncStatusOf(
  v: Pick<SyncStatusView, 'signedIn' | 'running' | 'lastError' | 'lastSyncAt' | 'pending'> | null | undefined,
  online: boolean,
  lang: Lang = 'vi',
  now: Date = new Date(),
): SyncStatus | null {
  if (!v?.signedIn) return null
  return syncStatusModel(
    {
      online,
      syncing: v.running,
      hasError: !!v.lastError,
      networkError: v.lastError === NETWORK_ERROR_VI,
      pending: v.pending,
      lastSyncAt: v.lastSyncAt ?? null,
    },
    lang,
    now,
  )
}
