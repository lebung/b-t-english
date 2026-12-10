// Một mô hình trạng thái đồng bộ cho hai nền tảng (PLAN UX 3.4 máy tính, 3.5 điện thoại): cùng câu, cùng đơn vị
// "việc", cùng thứ tự ưu tiên. Hàm thuần, không phụ thuộc Electron, DOM hay Node; mỗi nền tảng chỉ đọc dữ liệu
// có sẵn của mình rồi gọi syncStatusModel (web/src/lib/syncStatus.ts, src/renderer/src/lib/syncStatus.ts).
// Mất mạng là trạng thái bình thường: dữ liệu đã lưu trên máy, màu trung tính. Chỉ lỗi không do mạng mới là
// "Chưa gửi được · Thử lại".

export type SyncLang = 'vi' | 'en'

/**
 * ok: đã đồng bộ (hoặc chưa lần nào); syncing: đang chạy; pending: có mạng, còn việc chờ gửi;
 * offline: mất mạng hoặc không tới được máy chủ; failed: máy chủ từ chối hoặc lỗi.
 */
export type SyncKind = 'ok' | 'syncing' | 'pending' | 'offline' | 'failed'

export interface SyncModelInput {
  online: boolean
  syncing: boolean
  /** Có lỗi lần đồng bộ trước (bất kể loại). */
  hasError: boolean
  /** Lỗi đó là lỗi mạng (coi như ngoại tuyến). */
  networkError: boolean
  /** Số việc chờ gửi (đã đếm theo việc, không theo dòng). */
  pending: number
  /** Lần đồng bộ cuối (ISO) hoặc null nếu chưa lần nào. */
  lastSyncAt: string | null
}

export interface SyncModel {
  kind: SyncKind
  /** Số việc chờ gửi (cùng một số ở thanh trên/header, Cài đặt và Hôm nay). */
  pending: number
  /** Câu chuẩn của trạng thái. */
  text: string
  /** Dòng phụ: lần đồng bộ cuối. */
  last: string
  /** Màu: chỉ "failed" là cảnh báo; còn lại trung tính. */
  tone: 'neutral' | 'warning'
}

/** Một dòng chờ gửi tối thiểu để đếm việc (hàng đợi điện thoại). */
export interface PendingRowLike {
  tbl: string
  data: Record<string, unknown>
}

/** Số việc chờ gửi: một lượt ôn, một bài thi, một câu luyện, không phải số dòng (máy tính đếm cùng luật bằng SQL). */
export function pendingActions(queue: readonly PendingRowLike[]): number {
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

export const SYNC_MSG = {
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

/** Trạng thái đồng bộ chung. Lỗi mạng khi không đang chạy được coi như ngoại tuyến. */
export function syncStatusModel(s: SyncModelInput, lang: SyncLang = 'vi', now: Date = new Date()): SyncModel {
  const m = SYNC_MSG[lang]
  const pending = Math.max(0, s.pending)
  const time = s.lastSyncAt ? formatSyncTime(s.lastSyncAt, now) : ''
  const last = time ? m.last(time) : m.never
  const make = (kind: SyncKind, text: string): SyncModel => ({
    kind,
    pending,
    text,
    last,
    tone: kind === 'failed' ? 'warning' : 'neutral',
  })
  if (!s.online || (s.networkError && !s.syncing)) return make('offline', pending > 0 ? m.saved(pending) : m.offline)
  if (s.syncing) return make('syncing', m.syncing)
  // Phiên hết hạn được khung đăng nhập xử lý; mọi lỗi khác của máy chủ là "chưa gửi được"
  if (s.hasError) return make('failed', m.failed)
  if (pending > 0) return make('pending', m.pending(pending))
  return make('ok', time ? m.ok(time) : m.never)
}
