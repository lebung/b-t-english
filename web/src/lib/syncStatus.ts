// Một mô hình trạng thái đồng bộ cho header, Cài đặt và dải báo mạng (PLAN UX 3.5).
// Chỉ đọc dữ liệu có sẵn trong store (online, syncing, error, hàng đợi, lastPullAt); không đổi cách đồng bộ.
// Mất mạng là trạng thái bình thường: dữ liệu đã lưu trên máy, màu trung tính. Chỉ lỗi không do mạng
// mới là "Chưa gửi được · Thử lại".
import type { PushRow } from './sync'

type Lang = 'vi' | 'en'

/**
 * ok: đã đồng bộ (hoặc chưa lần nào); syncing: đang chạy; pending: có mạng, còn việc chờ gửi;
 * offline: mất mạng hoặc không tới được máy chủ; failed: máy chủ từ chối hoặc lỗi.
 */
export type SyncKind = 'ok' | 'syncing' | 'pending' | 'offline' | 'failed'

export interface SyncInput {
  online: boolean
  syncing: boolean
  error: string | null
  queue: readonly PushRow[]
  lastPullAt: string | null
}

export interface SyncStatus {
  kind: SyncKind
  /** Số việc chờ gửi (cùng một số ở header, Cài đặt và Hôm nay). */
  pending: number
  /** Câu chuẩn của trạng thái. */
  text: string
  /** Dòng phụ: lần đồng bộ cuối. */
  last: string
  /** Màu: chỉ "failed" là cảnh báo; còn lại trung tính. */
  tone: 'neutral' | 'warning'
  /** Hiện dải báo trong khung app (mất mạng hoặc chưa gửi được). */
  banner: boolean
}

/** Số việc chờ gửi: một lượt ôn, một bài thi, một câu luyện, không phải số dòng. */
export function pendingActions(queue: readonly PushRow[]): number {
  const n = queue.filter(
    (r) =>
      r.tbl === 'review_logs' ||
      r.tbl === 'istqb_attempts' ||
      r.tbl === 'istqb_term_answers' ||
      (r.tbl === 'lesson_attempts' && r.data.module !== 'istqb'),
  ).length
  // Số liệu thói quen (coach_*) ghi ngầm, không tính là việc chờ gửi
  return n || queue.filter((r) => !r.tbl.startsWith('coach_')).length
}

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

/** Trạng thái đồng bộ từ dữ liệu có sẵn. Lỗi mạng ('network') được coi như ngoại tuyến. */
export function syncStatus(s: SyncInput, lang: Lang = 'vi', now: Date = new Date()): SyncStatus {
  const m = MSG[lang]
  const pending = pendingActions(s.queue)
  const time = s.lastPullAt ? formatSyncTime(s.lastPullAt, now) : ''
  const last = time ? m.last(time) : m.never
  const make = (kind: SyncKind, text: string, banner = false): SyncStatus => ({
    kind,
    pending,
    text,
    last,
    tone: kind === 'failed' ? 'warning' : 'neutral',
    banner,
  })
  const netError = s.error === 'network'
  if (!s.online || (netError && !s.syncing)) return make('offline', pending > 0 ? m.saved(pending) : m.offline, true)
  if (s.syncing) return make('syncing', m.syncing)
  // Phiên hết hạn được khung đăng nhập xử lý; mọi lỗi khác của máy chủ là "chưa gửi được"
  if (s.error) return make('failed', m.failed, true)
  if (pending > 0) return make('pending', m.pending(pending))
  return make('ok', time ? m.ok(time) : m.never)
}
