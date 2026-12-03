// Kiểm soát token cho chat dài: chỉ vài lượt cuối gửi nguyên văn, cũ hơn thành tóm tắt

export interface HistoryMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
}

export interface WindowOptions {
  /** Số tin tối đa gửi nguyên văn */
  window?: number
  /** Tóm tắt đã lưu, bao phủ các tin có id <= summarizedUptoId */
  summary?: string
  summarizedUptoId?: number
  maxSummaryChars?: number
  /** Tin quá dài bị cắt trước khi gửi */
  maxMessageChars?: number
}

export interface HistoryWindow {
  recent: { role: 'user' | 'assistant'; content: string }[]
  /** Tóm tắt đưa vào system prompt ('' khi cả chat còn vừa) */
  summary: string
  droppedCount: number
  /** Tin bị bỏ chưa được tóm tắt đã lưu bao phủ (ứng viên tóm tắt lần sau) */
  unsummarized: HistoryMessage[]
  /** Id tin bị bỏ mới nhất (0 nếu không bỏ tin nào) */
  lastDroppedId: number
}

export const HISTORY_WINDOW = 12
export const SUMMARY_MAX_CHARS = 900
// Tóm tắt lại khi đủ ngần này tin bị bỏ chưa được bao phủ
export const SUMMARY_REFRESH_AFTER = 8

// Gọn khoảng trắng và cắt chuỗi quá dài kèm dấu …
export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

export const compressLine = (m: HistoryMessage, max = 110) =>
  `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${clip(m.content, max)}`

// Tách lịch sử thành tin gửi nguyên văn, tóm tắt và phần chưa được tóm tắt
export function windowHistory(messages: HistoryMessage[], opts: WindowOptions = {}): HistoryWindow {
  const size = Math.max(2, opts.window ?? HISTORY_WINDOW)
  const maxSummary = opts.maxSummaryChars ?? SUMMARY_MAX_CHARS
  const maxMsg = opts.maxMessageChars ?? 1200
  const sorted = [...messages].sort((a, b) => a.id - b.id)
  let start = Math.max(0, sorted.length - size)
  // API chat yêu cầu lịch sử mở đầu bằng lượt của học viên
  while (start < sorted.length && sorted[start]?.role === 'assistant') start++
  const dropped = sorted.slice(0, start)
  const kept = sorted.slice(start)
  const upto = opts.summarizedUptoId ?? 0
  const stored = opts.summary?.trim() ?? ''
  const unsummarized = dropped.filter((m) => m.id > upto)

  let summary = ''
  if (dropped.length) {
    const lines = unsummarized.map((m) => compressLine(m))
    const budget = maxSummary - (stored ? stored.length + 1 : 0)
    const picked: string[] = []
    let used = 0
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i] as string
      if (used + line.length + 1 > budget) break
      picked.unshift(line)
      used += line.length + 1
    }
    const joined = [stored, ...picked].filter(Boolean).join('\n')
    // Tóm tắt dài hơn ngân sách thì bị cắt (clip làm phẳng xuống dòng, chấp nhận được)
    summary = joined.length <= maxSummary ? joined : clip(joined, maxSummary)
  }

  return {
    recent: kept.map((m) => ({ role: m.role, content: clip(m.content, maxMsg) })),
    summary,
    droppedCount: dropped.length,
    unsummarized,
    lastDroppedId: dropped.at(-1)?.id ?? 0,
  }
}
