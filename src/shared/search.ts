// Luật tìm kiếm thuần dùng chung (máy tính và điện thoại): bỏ dấu tiếng Việt, hạ chữ thường, xếp khớp đầu từ lên trước
import type { AppMode } from './types'

// Bỏ dấu tiếng Việt và hạ chữ thường ("Hải đăng" → "hai dang", "Đọc" → "doc")
export function normalizeSearchText(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim()
}

// Ký tự ngay trước cụm khớp có phải ranh giới từ không
const isWordBoundary = (ch: string | undefined) => !ch || /[\s\-_/:.,()[\]]/.test(ch)

/**
 * Mức khớp của một chuỗi với truy vấn đã chuẩn hóa (0 = không khớp; càng cao càng ưu tiên):
 * 4: bằng nhau, 3: đầu chuỗi, 2: đầu một từ (hỗ trợ cả cụm nhiều từ), 1: nằm giữa từ.
 */
export function matchScore(text: string, normQuery: string): number {
  if (!normQuery) return 0
  const norm = normalizeSearchText(text)
  if (!norm) return 0
  if (norm === normQuery) return 4
  if (norm.startsWith(normQuery)) return 3
  let idx = norm.indexOf(normQuery)
  while (idx >= 0) {
    if (isWordBoundary(norm[idx - 1])) return 2
    idx = norm.indexOf(normQuery, idx + 1)
  }
  return norm.includes(normQuery) ? 1 : 0
}

export interface SearchableItem {
  id: string
  kind: string
  mode: AppMode | null
  title: string
  subtitle?: string
  route: string
  /** Chuỗi chính (mặc định là `title`); khớp ở đây được nhân đôi điểm so với `secondary` */
  primary?: string[]
  /** Chuỗi phụ (từ khóa, nghĩa, chủ đề, mã bài…) */
  secondary?: string[]
}

export interface RankedSearchResult<T extends SearchableItem = SearchableItem> {
  item: T
  score: number
}

// Tìm và xếp hạng: khớp đầu từ và tiêu đề lên trước; giới hạn mỗi loại để nguồn lớn không che nguồn khác
export function searchItems<T extends SearchableItem>(
  items: readonly T[],
  query: string,
  opts: { perKind?: number; max?: number } = {},
): RankedSearchResult<T>[] {
  const q = normalizeSearchText(query)
  if (!q) return []
  const perKind = opts.perKind ?? 8
  const max = opts.max ?? 60
  const scored: RankedSearchResult<T>[] = []
  for (const item of items) {
    const primaryFields = item.primary?.length ? item.primary : [item.title]
    let bestPrimary = 0
    for (const f of primaryFields) {
      const sc = matchScore(f, q)
      if (sc > bestPrimary) bestPrimary = sc
    }
    let bestSecondary = 0
    if (item.secondary?.length) {
      for (const f of item.secondary) {
        const sc = matchScore(f, q)
        if (sc > bestSecondary) bestSecondary = sc
      }
    }
    const score = bestPrimary > 0 ? bestPrimary * 2 : bestSecondary
    if (score > 0) scored.push({ item, score })
  }
  scored.sort(
    (a, b) =>
      b.score - a.score || a.item.title.length - b.item.title.length || a.item.title.localeCompare(b.item.title),
  )
  const counts = new Map<string, number>()
  const out: RankedSearchResult<T>[] = []
  for (const entry of scored) {
    if (out.length >= max) break
    const k = entry.item.kind
    const c = counts.get(k) ?? 0
    if (c >= perKind) continue
    counts.set(k, c + 1)
    out.push(entry)
  }
  return out
}

// Tách kết quả thành hai nhóm: chế độ đang dùng (+ trang dùng chung mode=null) và chế độ khác
export function groupByActiveMode<T extends { mode: AppMode | null }>(
  items: readonly T[],
  activeMode: AppMode,
  otherMax = 12,
): { current: T[]; other: T[] } {
  const current: T[] = []
  const other: T[] = []
  for (const item of items) {
    if (item.mode === null || item.mode === activeMode) current.push(item)
    else if (other.length < otherMax) other.push(item)
  }
  return { current, other }
}
