// Lộ trình vừa làm gần nhất của chế độ Lập trình (PLAN UX 5.1): Khóa Java hay Luyện thi OCP.
// Đọc dấu vết từ dữ liệu đã đồng bộ (mọi máy) và một khóa nhỏ trên máy ghi lúc mở bài (lq.code.lastTrack.v1,
// dạng { track, at }); không ghi gì vào dữ liệu đồng bộ, không đổi schema.
import { LAST_TRACK_KEY, latestTrack, parseTrackMark, type CodeTrack, type TrackMark } from '@shared/codeHome'
import type { SyncCache } from './sync'

/** activity_log và lesson_attempts của chế độ Lập trình → lộ trình. */
function trackOfRow(tbl: 'activity_log' | 'lesson_attempts', data: Record<string, unknown>): CodeTrack | null {
  const module = String(data.module ?? '')
  if (tbl === 'activity_log') {
    if (module !== 'code') return null
    return data.action === 'code_cert' ? 'cert' : 'course'
  }
  if (module === 'code-cert') return 'cert'
  return module === 'code' || module === 'code-placement' ? 'course' : null
}

/** Dấu vết mới nhất của mỗi lộ trình trong dữ liệu đã đồng bộ. */
export function syncedTrackMarks(cache: SyncCache | null): TrackMark[] {
  const latest: Partial<Record<CodeTrack, string>> = {}
  for (const tbl of ['activity_log', 'lesson_attempts'] as const) {
    for (const r of Object.values(cache?.rows[tbl] ?? {})) {
      if (r.deleted) continue
      const track = trackOfRow(tbl, r.data)
      const at = String(r.data.created_at ?? '')
      if (track && at && at > (latest[track] ?? '')) latest[track] = at
    }
  }
  return (Object.entries(latest) as [CodeTrack, string][]).map(([track, at]) => ({ track, at }))
}

interface KVLike {
  get(key: string): string | null
  set(key: string, value: string): void
}

/** Ghi nhớ lộ trình vừa mở trên máy này. */
export function noteTrack(kv: KVLike, track: CodeTrack, now = Date.now()) {
  try {
    kv.set(LAST_TRACK_KEY, JSON.stringify({ track, at: now }))
  } catch {
    // Không lưu được: trang Hôm nay dựa vào dữ liệu đã đồng bộ
  }
}

/** Lộ trình làm gần nhất: so dấu vết đã đồng bộ với khóa trên máy. */
export function lastCodeTrack(cache: SyncCache | null, kv: KVLike): CodeTrack | null {
  const local = parseTrackMark(kv.get(LAST_TRACK_KEY))
  return latestTrack([...syncedTrackMarks(cache), ...(local ? [local] : [])])
}
