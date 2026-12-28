// Xoá quá trình học của một chế độ (trên máy và trên tài khoản), và xoá tài khoản; không sao lưu
import { MODE_TABLES, moduleInMode, serverResetFilters, SHARED_MODULE_TABLES } from '../../../shared/resetScope'
import type { AppMode } from '../../../shared/types'
import type { Kernel } from '../index'

// Bảng không bao giờ xoá khi xoá tài khoản: cấu trúc CSDL và cấu hình máy (địa chỉ máy chủ, khoá AI)
const KEEP_ON_ACCOUNT_DELETE = new Set(['schema_migrations', 'module_migrations', 'app_settings', 'ai_settings'])

export interface ResetResult {
  mode: AppMode
  /** Đã xoá cả trên tài khoản online (false khi chưa đăng nhập). */
  cloud: boolean
  /** Số dòng đã xoá trên máy này. */
  localRows: number
}

const existing = (k: Kernel) =>
  new Set(k.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name))

// Đánh dấu xoá các dòng của chế độ trên server: máy khác kéo về và tự xoá theo
export async function resetModeOnServer(k: Kernel, mode: AppMode): Promise<void> {
  const now = k.now().toISOString()
  for (const params of serverResetFilters(mode)) {
    const q = params.map(([key, v]) => `${encodeURIComponent(key)}=${encodeURIComponent(v)}`).join('&')
    await k.cloud.request(`/rest/v1/sync_rows?${q}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', prefer: 'return=minimal' },
      // device_id rỗng: máy đã đẩy dòng gốc cũng phải áp dụng dấu xoá (máy bỏ qua dòng do chính nó đẩy)
      body: JSON.stringify({ deleted: true, data: {}, client_updated_at: now, device_id: null }),
    })
  }
}

// Chỉ mở khóa nhật ký khi chính người dùng yêu cầu xóa, trong giao dịch.
function allowReset(k: Kernel) {
  const guards = k.db.all<{ name: string; sql: string }>(
    "SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name GLOB 'istqb_*_no_delete'",
  )
  for (const g of guards) k.db.exec(`DROP TRIGGER "${g.name.replaceAll('"', '""')}"`)
  return () => {
    for (const g of guards) k.db.exec(g.sql)
  }
}

// Xoá dữ liệu chế độ trên máy; trả số dòng đã xoá
export function resetModeLocally(k: Kernel, mode: AppMode, opts: { dropOutbox: boolean }): number {
  const have = existing(k)
  return k.db.transaction(() => {
    const restore = mode === 'istqb' ? allowReset(k) : null
    let n = 0
    const dates = k.db
      .all<{ date: string }>(have.has('daily_stats') ? 'SELECT date FROM daily_stats' : 'SELECT 1 WHERE 0')
      .map((r) => r.date)
    for (const t of MODE_TABLES[mode]) if (have.has(t)) n += k.db.run(`DELETE FROM ${t}`).changes
    for (const t of SHARED_MODULE_TABLES) {
      if (!have.has(t)) continue
      const mods = k.db.all<{ module: string }>(`SELECT DISTINCT module FROM ${t}`).map((r) => r.module)
      const hit = mods.filter((m) => moduleInMode(mode, m))
      if (hit.length) n += k.db.run(`DELETE FROM ${t} WHERE module IN (${hit.map(() => '?').join(', ')})`, hit).changes
    }
    if (have.has('evidence_events')) {
      // Bỏ hàng chờ của đúng chế độ này (cả dấu xóa do lệnh dưới sinh ra), giữ dấu xóa đang chờ của chế độ khác
      const drop = opts.dropOutbox && have.has('sync_outbox')
      if (drop)
        k.db.run(
          "DELETE FROM sync_outbox WHERE tbl='evidence_events' AND nat_key IN (SELECT id FROM evidence_events WHERE mode=?)",
          [mode],
        )
      const last = drop ? (k.db.value<number>('SELECT MAX(id) FROM sync_outbox') ?? 0) : 0
      n += k.db.run('DELETE FROM evidence_events WHERE mode=?', [mode]).changes
      if (drop) k.db.run("DELETE FROM sync_outbox WHERE tbl='evidence_events' AND id>?", [last])
    }
    // Giữ hàng chờ và ánh xạ ID của chế độ chưa xóa.
    for (const t of [...MODE_TABLES[mode], ...SHARED_MODULE_TABLES]) {
      const shared = (SHARED_MODULE_TABLES as readonly string[]).includes(t)
      const missing = shared && have.has(t) ? ` AND local_id NOT IN (SELECT CAST(id AS TEXT) FROM ${t})` : ''
      if (opts.dropOutbox && have.has('sync_outbox')) k.db.run('DELETE FROM sync_outbox WHERE tbl=?' + missing, [t])
      if (opts.dropOutbox && have.has('sync_map')) k.db.run('DELETE FROM sync_map WHERE tbl=?' + missing, [t])
    }
    // Chuỗi ngày, XP theo ngày tính lại từ phần còn lại (chế độ khác vẫn giữ ngày học của nó)
    if (mode !== 'english') k.progress.recomputeDerived(dates)
    restore?.()
    return n
  })
}

// Xoá quá trình học của chế độ: server trước (lỗi mạng thì dừng, chưa xoá gì trên máy), rồi máy này
export async function resetModeProgress(k: Kernel, mode: AppMode): Promise<ResetResult> {
  const cloud = k.cloud.isSignedIn()
  if (cloud) await resetModeOnServer(k, mode)
  const localRows = resetModeLocally(k, mode, { dropOutbox: cloud })
  k.push('data-changed', { module: 'reset', what: mode })
  return { mode, cloud, localRows }
}

// Xoá sạch dữ liệu học trên máy (mọi chế độ), giữ cấu trúc và cấu hình máy
export function wipeLocalData(k: Kernel): void {
  const tables = [...existing(k)].filter((t) => !KEEP_ON_ACCOUNT_DELETE.has(t) && !t.startsWith('sqlite_'))
  k.db.exec('PRAGMA foreign_keys = OFF')
  try {
    k.db.transaction(() => {
      const restore = allowReset(k)
      for (const t of tables) k.db.run(`DELETE FROM ${t}`)
      restore()
      // Cài đặt học tập (chế độ, mục tiêu…) về mặc định; giữ cờ cấu hình máy chủ
      k.db.run("DELETE FROM app_settings WHERE key NOT LIKE 'flag:cloud.%'")
    })
  } finally {
    k.db.exec('PRAGMA foreign_keys = ON')
  }
}

// Xoá tài khoản: máy chủ xoá dữ liệu và tài khoản đăng nhập, rồi xoá sạch máy này và đăng xuất
export async function deleteAccount(k: Kernel): Promise<void> {
  if (k.cloud.isSignedIn()) await k.cloud.invoke('account', { action: 'delete' })
  wipeLocalData(k)
  k.sync.resetAfterCloudDelete()
  await k.cloud.signOut().catch(() => undefined)
  k.push('data-changed', { module: 'reset', what: 'account' })
}
