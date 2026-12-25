// Xóa quá trình học theo chế độ trên điện thoại: đánh dấu xóa trên máy chủ, gỡ khỏi cache và hàng đợi
import { MODE_TABLES, moduleInMode, serverResetFilters, SHARED_MODULE_TABLES } from '@shared/resetScope'
import type { AppMode } from '@shared/types'
import type { PushRow, SyncCache } from './sync'

/** Phần SupabaseClient cần cho việc xóa (test truyền bản giả). */
export interface ResetClient {
  request(path: string, init?: RequestInit): Promise<Response>
}

// Dòng (cache hoặc hàng đợi) có thuộc chế độ đang xóa không
export function rowInMode(mode: AppMode, tbl: string, data: Record<string, unknown> | null | undefined): boolean {
  if (tbl === 'evidence_events') return data?.mode === mode
  if (MODE_TABLES[mode].includes(tbl)) return true
  return (SHARED_MODULE_TABLES as readonly string[]).includes(tbl) && moduleInMode(mode, data?.module)
}

// Cache và hàng đợi sau khi bỏ mọi dòng của chế độ
export function withoutMode(cache: SyncCache, queue: PushRow[], mode: AppMode): { cache: SyncCache; queue: PushRow[] } {
  const rows: SyncCache['rows'] = {}
  for (const [tbl, table] of Object.entries(cache.rows)) {
    const kept = Object.fromEntries(Object.entries(table).filter(([, r]) => !rowInMode(mode, tbl, r.data)))
    rows[tbl] = kept
  }
  return { cache: { ...cache, rows }, queue: queue.filter((r) => !rowInMode(mode, r.tbl, r.data)) }
}

// Đánh dấu xóa trên máy chủ (cùng bộ lọc với desktop): máy khác kéo về và tự xóa theo
export async function resetModeOnServer(client: ResetClient, mode: AppMode, now: Date): Promise<void> {
  for (const params of serverResetFilters(mode)) {
    const q = params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
    await client.request(`/rest/v1/sync_rows?${q}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', prefer: 'return=minimal' },
      body: JSON.stringify({ deleted: true, data: {}, client_updated_at: now.toISOString(), device_id: null }),
    })
  }
}

// Khóa bộ nhớ trình duyệt của bài đang làm dở, theo chế độ
export const runKeys = (mode: AppMode, userId: string): string[] =>
  mode === 'istqb' ? [`lq.istqb.run.${userId}`] : mode === 'code' ? [`lq.cert.run.${userId}`] : [`lq.tutor.${userId}`]
