import { MISTAKE_RESET, patternId } from './evidence'

interface Row {
  tbl: string
  row_key: string
  data: Record<string, unknown>
  deleted: boolean
  client_updated_at: string
}

// Trước khi ghi đè bộ đếm, tìm lượt của bản cũ và loại ID máy chủ đã nhận.
// Chỉ đọc phần sau con trỏ, không tự dịch con trỏ chung.
export async function mergePendingMistakes(client: { json<T>(path: string): Promise<T> }, cursor: number, rows: Row[]) {
  const pending = new Map<string, string>()
  for (const r of rows)
    if (
      r.tbl === 'evidence_events' &&
      !r.deleted &&
      typeof r.data.mistake === 'string' &&
      r.data.source !== MISTAKE_RESET
    )
      pending.set(r.row_key, r.data.mistake)
  if (!pending.size) return
  const counters = rows.filter((r) => r.tbl === 'learner_mistakes' && !r.deleted)
  if (!counters.length) return
  // Gửi sự kiện trước tổng để khi đứt lô, lần sau vẫn nhận diện được ID.
  rows.sort((a, b) => Number(a.tbl === 'learner_mistakes') - Number(b.tbl === 'learner_mistakes'))
  const remote = new Map<string, Row>()
  for (;;) {
    const path =
      '/rest/v1/sync_rows?select=tbl,row_key,data,deleted,client_updated_at,seq&seq=gt.' +
      cursor +
      '&tbl=eq.learner_mistakes&order=seq.asc&limit=1000'
    const page = await client.json<(Row & { seq: number })[]>(path)
    const before = cursor
    for (const r of page) {
      cursor = Math.max(cursor, Number(r.seq))
      if (r.deleted) continue
      if (r.tbl === 'learner_mistakes') remote.set(r.row_key, r)
    }
    if (!(cursor > before)) break
  }
  if (!remote.size) return
  // Bản sao lưu có thể xếp hàng lại cả ID trước con trỏ.
  const ids = [...pending.keys()]
  for (let i = 0; i < ids.length; i += 40) {
    const keys = ids
      .slice(i, i + 40)
      .map((id) => encodeURIComponent(JSON.stringify(id)))
      .join(',')
    let seq = 0
    for (;;) {
      const page = await client.json<{ row_key: string; seq: number }[]>(
        `/rest/v1/sync_rows?select=row_key,seq&tbl=eq.evidence_events&row_key=in.(${keys})&seq=gt.${seq}&order=seq.asc&limit=40`,
      )
      const before = seq
      for (const r of page) {
        pending.delete(r.row_key)
        seq = Math.max(seq, Number(r.seq))
      }
      if (!(seq > before) || !pending.size) break
    }
  }
  const counts = new Map<string, number>()
  for (const hash of pending.values()) counts.set(hash, (counts.get(hash) ?? 0) + 1)
  for (const r of counters) {
    const prev = remote.get(r.row_key)
    const added = counts.get(patternId(r.row_key)) ?? 0
    if (!prev) continue
    const old = Number(prev.data.count) || 0
    const count = Math.max(Number(r.data.count), old + added)
    const newer = Date.parse(prev.client_updated_at) >= Date.parse(r.client_updated_at)
    if (newer) r.client_updated_at = new Date(Date.parse(prev.client_updated_at) + 1).toISOString()
    const projected = Math.max(Number(r.data.evidence_count) || 0, (Number(prev.data.evidence_count) || 0) + added)
    r.data = { ...(newer ? prev.data : r.data), count, evidence_count: projected }
  }
}
