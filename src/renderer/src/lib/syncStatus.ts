// Trạng thái đồng bộ của máy tính cho thanh trên và Cài đặt (PLAN UX 3.4): cùng mô hình, cùng câu và cùng đơn vị
// "việc" với app điện thoại (web/src/lib/syncStatus.ts, việc 3.5). Máy tính không nhập được mã của web/ nên câu
// được chép nguyên văn ở đây; khi mô hình chuyển sang src/shared thì file này chỉ còn phần đọc SyncStatusView.
// Chỉ đọc dữ liệu có sẵn (sync:status và mạng của cửa sổ); không đổi cách đồng bộ. Mất mạng là trạng thái bình
// thường: dữ liệu đã lưu trên máy, màu trung tính. Chỉ lỗi không do mạng mới là "Chưa gửi được · Thử lại".
import type { SyncStatusView } from '@shared/kernelContract'

type Lang = 'vi' | 'en'

/**
 * ok: đã đồng bộ (hoặc chưa lần nào); syncing: đang chạy; pending: có mạng, còn việc chờ gửi;
 * offline: mất mạng hoặc không tới được máy chủ; failed: máy chủ từ chối hoặc lỗi.
 */
export type SyncKind = 'ok' | 'syncing' | 'pending' | 'offline' | 'failed'

export interface SyncStatus {
  kind: SyncKind
  /** Số việc chờ gửi (cùng một số ở thanh trên và Cài đặt). */
  pending: number
  /** Câu chuẩn của trạng thái. */
  text: string
  /** Dòng phụ: lần đồng bộ cuối. */
  last: string
  /** Màu: chỉ "failed" là cảnh báo; còn lại trung tính. */
  tone: 'neutral' | 'warning'
}

/**
 * Lỗi mạng do main ghi vào last_error (cloudMessage('network') ở src/main/kernel/cloud/client.ts). Lỗi này được
 * coi như ngoại tuyến, giống app điện thoại. Test tests/renderer/sync-status.test.ts giữ hai chuỗi khớp nhau.
 */
export const NETWORK_ERROR_VI = 'Không kết nối được máy chủ. Kiểm tra Internet.'

const pad = (n: number) => String(n).padStart(2, '0')

/** "20:15" nếu là hôm nay, "20:15 7/12" nếu ngày khác (giờ máy). */
export function formatSyncTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const same = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  return same ? hm : `${hm} ${d.getDate()}/${d.getMonth() + 1}`
}

const MSG = {
  vi: {
    ok: (t: string) => `Đã đồng bộ lúc ${t}`,
    never: 'Chưa đồng bộ lần nào',
    syncing: 'Đang đồng bộ…',
    saved: (n: number) => `Đã lưu trên máy · ${n} việc sẽ gửi khi có mạng`,
    pending: (n: number) => `Đã lưu trên máy · ${n} việc chờ gửi`,
    offline: 'Ngoại tuyến · vẫn học được, sẽ tự đồng bộ khi có mạng',
    failed: 'Chưa gửi được · Thử lại',
    last: (t: string) => `Lần đồng bộ cuối: ${t}`,
  },
  en: {
    ok: (t: string) => `Synced at ${t}`,
    never: 'Not synced yet',
    syncing: 'Syncing…',
    saved: (n: number) => `Saved on this device · ${n} ${n === 1 ? 'item' : 'items'} will upload when online`,
    pending: (n: number) => `Saved on this device · ${n} ${n === 1 ? 'item' : 'items'} waiting to upload`,
    offline: 'Offline · you can keep learning, sync resumes when online',
    failed: 'Could not upload · Retry',
    last: (t: string) => `Last sync: ${t}`,
  },
} as const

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
  const m = MSG[lang]
  const pending = Math.max(0, v.pending)
  const time = v.lastSyncAt ? formatSyncTime(v.lastSyncAt, now) : ''
  const last = time ? m.last(time) : m.never
  const make = (kind: SyncKind, text: string): SyncStatus => ({
    kind,
    pending,
    text,
    last,
    tone: kind === 'failed' ? 'warning' : 'neutral',
  })
  const netError = v.lastError === NETWORK_ERROR_VI
  if (!online || (netError && !v.running)) return make('offline', pending > 0 ? m.saved(pending) : m.offline)
  if (v.running) return make('syncing', m.syncing)
  if (v.lastError) return make('failed', m.failed)
  if (pending > 0) return make('pending', m.pending(pending))
  return make('ok', time ? m.ok(time) : m.never)
}
