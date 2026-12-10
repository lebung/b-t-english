// "Mở gần đây" của bảng Ctrl+K (PLAN 3.3): các kết quả đã chọn gần nhất, lưu ở máy (không đồng bộ)
import type { SearchResult } from '@shared/types'

/** Khóa localStorage; giá trị là mảng JSON các kết quả, mới nhất trước */
export const PALETTE_RECENT_KEY = 'lq.palette.recent'
/** Số mục giữ lại */
export const PALETTE_RECENT_MAX = 6

const KINDS: SearchResult['kind'][] = [
  'reading',
  'listening',
  'story',
  'grammar',
  'vocab',
  'writing-prompt',
  'speaking-prompt',
  'page',
  'dictionary',
]

// Một mục đọc được: đủ trường chuỗi, kind biết trước, route trong app (bắt đầu bằng "/")
function valid(x: unknown): x is SearchResult {
  if (!x || typeof x !== 'object') return false
  const r = x as Record<string, unknown>
  return (
    KINDS.includes(r.kind as SearchResult['kind']) &&
    typeof r.id === 'string' &&
    typeof r.title === 'string' &&
    typeof r.subtitle === 'string' &&
    typeof r.route === 'string' &&
    r.route.startsWith('/') &&
    !r.route.startsWith('//')
  )
}

/** Đọc danh sách; giá trị hỏng hay lạ thì bỏ qua mục đó (hoặc trả rỗng), không ném lỗi */
export function readRecent(store: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null): SearchResult[] {
  try {
    const raw = store?.getItem(PALETTE_RECENT_KEY)
    if (!raw) return []
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list
      .filter(valid)
      .map(({ kind, id, title, subtitle, route }) => ({ kind, id, title, subtitle, route }))
      .slice(0, PALETTE_RECENT_MAX)
  } catch {
    return []
  }
}

/** Ghi một kết quả vừa mở lên đầu danh sách (trùng route thì dời lên), giữ tối đa PALETTE_RECENT_MAX */
export function pushRecent(
  r: SearchResult,
  store: Pick<Storage, 'getItem' | 'setItem'> | null = globalThis.localStorage ?? null,
): SearchResult[] {
  const item = { kind: r.kind, id: r.id, title: r.title, subtitle: r.subtitle, route: r.route }
  const next = [item, ...readRecent(store).filter((x) => x.route !== r.route)].slice(0, PALETTE_RECENT_MAX)
  try {
    store?.setItem(PALETTE_RECENT_KEY, JSON.stringify(next))
  } catch {
    // ổ đầy hay bị chặn: bỏ qua, chỉ mất mục gần đây
  }
  return next
}
