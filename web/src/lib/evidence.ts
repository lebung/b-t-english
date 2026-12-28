import {
  production,
  mistakeDraft,
  mistakeTotal,
  MISTAKE_RESET,
  patternId,
  patternKey,
  stamp,
  type Draft,
  type MistakeStats,
} from '@shared/evidence'
import { fromRow, logEvidence, logTables, markNovel } from '@shared/evidenceLogs'
import type { PushRow, SyncCache } from './sync'
import { jsonCol, rowOf } from './progress'

export function readEvidence(cache: SyncCache) {
  const stored = Object.values(cache.rows.evidence_events ?? {})
    .filter((r) => !r.deleted)
    .map((r) => fromRow(r.data))
  return [
    ...stored,
    ...logTables.flatMap((tbl) =>
      Object.values(cache.rows[tbl] ?? {}).flatMap((r) => (r.deleted ? [] : logEvidence(tbl, r.row_key, r.data))),
    ),
  ]
}

export function evidenceRows(
  cache: SyncCache | null,
  drafts: Draft[],
  now: Date,
  run: string = crypto.randomUUID(),
): PushRow[] {
  if (!drafts.length) return []
  const seen = new Set<string>()
  for (const r of Object.values(cache?.rows.evidence_events ?? {}))
    if (!r.deleted) seen.add(r.data.source + ':' + r.data.ref)
  if (drafts.some((d) => d.source === 'reading')) {
    for (const r of Object.values(cache?.rows.reading_history ?? {})) {
      if (r.deleted) continue
      for (const d of drafts)
        if (
          d.source === 'reading' &&
          d.ref.slice(0, d.ref.lastIndexOf(':')) === r.data.passage_id &&
          Number(d.ref.split(':').at(-1)) < Number(r.data.quiz_total)
        )
          seen.add(d.source + ':' + d.ref)
    }
  }
  return drafts.map((d, i) => {
    const id = run + ':' + i
    const key = d.source + ':' + d.ref
    const e = stamp(d, id, now.toISOString(), !seen.has(key))
    seen.add(key)
    return rowOf('evidence_events', id, e, now)
  })
}

function mistakeStats(cache: SyncCache | null) {
  const stats = new Map<string, MistakeStats>()
  const events = Object.values(cache?.rows.evidence_events ?? {}).flatMap(({ deleted, data }) =>
    deleted || typeof data.mistake !== 'string' ? [] : [{ data, mistake: data.mistake }],
  )
  // Lỗi đã xóa khỏi danh sách: chỉ đếm các lượt sau mốc xóa gần nhất
  const resets = new Map<string, string>()
  for (const { data, mistake } of events)
    if (data.source === MISTAKE_RESET && String(data.at) > (resets.get(mistake) ?? ''))
      resets.set(mistake, String(data.at))
  for (const { data, mistake } of events) {
    if (data.source === MISTAKE_RESET || String(data.at) <= (resets.get(mistake) ?? '')) continue
    const s = stats.get(mistake) ?? { total: 0, baseline: 0 }
    s.total++
    s.baseline = Math.max(s.baseline, Number(data.baseline) || 0)
    stats.set(mistake, s)
  }
  return (key: string) => stats.get(patternId(key)) ?? { total: 0, baseline: 0 }
}
export function mistakeCounts(cache: SyncCache | null) {
  const stats = mistakeStats(cache)
  return (key: string, count: number) => mistakeTotal(stats(key), count)
}

// Cùng lô với kết quả và bộ đếm tương thích 1.47.
export function withMistakes(
  cache: SyncCache | null,
  list: { category: string; pattern: string; example?: string; correction?: string; draft?: Draft }[],
  now: Date,
  run?: string,
) {
  const byKey = new Map<string, PushRow>()
  const stats = mistakeStats(cache)
  const drafts: Draft[] = []
  const increments = new Map<string, number>()
  for (const m of list) {
    if (!m.pattern.trim()) continue
    const key = patternKey(m.category, m.pattern)
    const prev = cache?.rows.learner_mistakes?.[key]
    const count = mistakeTotal(stats(key), Number(prev?.data.count) || 0)
    const added = (increments.get(key) ?? 0) + 1
    increments.set(key, added)
    const projected = Math.max(stats(key).total, Number(prev?.data.evidence_count) || 0)
    drafts.push(mistakeDraft(key, stats(key), count, projected, m.draft))
    const row = rowOf(
      'learner_mistakes',
      key,
      {
        ...prev?.data,
        category: m.category.slice(0, 40),
        pattern: m.pattern.slice(0, 200),
        pattern_key: key,
        example: (m.example ?? '').slice(0, 300),
        correction: (m.correction ?? '').slice(0, 300),
        count: count + added,
        evidence_count: projected + added,
        last_seen_at: now.toISOString(),
      },
      now,
    )
    if (prev && Date.parse(prev.client_updated_at) >= now.getTime())
      row.client_updated_at = new Date(Date.parse(prev.client_updated_at) + 1).toISOString()
    byKey.set(key, row)
  }
  return [...byKey.values(), ...evidenceRows(cache, drafts, now, run)]
}

// Chỉ đóng dấu trên lô mới tại máy ghi, không tính lại khi kéo hoặc gửi lại.
export function prepareEvidence(cache: SyncCache, rows: PushRow[]): PushRow[] {
  // Nộp lại cùng lô: bỏ cả XP và lỗi trùng.
  for (const r of rows) {
    if (r.deleted) continue
    if (
      ['lesson_attempts', 'listening_history', 'review_logs', 'istqb_term_answers', 'istqb_check_answers'].includes(
        r.tbl,
      ) &&
      cache.rows[r.tbl]?.[r.row_key]
    )
      return []
    if (r.tbl === 'istqb_attempts' && cache.rows.istqb_attempts?.[r.row_key]?.data.status === 'submitted') return []
    if (r.tbl === 'lesson_attempts' && r.data.module === 'ielts') {
      const section = (d: Record<string, unknown>) =>
        jsonCol<{ result?: { mockId?: string; skill?: string } }>(d.details, {}).result
      const x = section(r.data)
      if (
        x?.mockId &&
        Object.values(cache.rows.lesson_attempts ?? {}).some((a) => {
          if (a.data.module !== 'ielts' || a.deleted) return false
          const prior = section(a.data)
          return prior?.mockId === x.mockId && prior?.skill === x.skill
        })
      )
        return []
    }
    if (
      r.tbl === 'lesson_attempts' &&
      r.data.module === 'code-cert' &&
      String(r.data.content_ref).startsWith('mock:') &&
      Object.values(cache.rows.lesson_attempts ?? {}).some(
        (a) => !a.deleted && a.data.module === 'code-cert' && a.data.content_ref === r.data.content_ref,
      )
    )
      return []
  }
  if (rows.some((r) => r.tbl === 'evidence_events' && !r.deleted && cache.rows.evidence_events?.[r.row_key])) return []
  const extras: PushRow[] = []
  for (const r of rows) {
    if (r.deleted) continue
    const d = r.data
    if (r.tbl === 'writing_submissions' && !cache.rows.writing_submissions?.[r.row_key]) {
      extras.push(
        ...evidenceRows(
          cache,
          [production('writing', String(d.prompt_id ?? 'free'), 'self', null)],
          new Date(r.client_updated_at),
          r.row_key,
        ),
      )
    }
    if (
      r.tbl === 'writing_submissions' &&
      typeof d.self_corrected_text === 'string' &&
      cache.rows.writing_submissions?.[r.row_key]?.data.self_corrected_text !== d.self_corrected_text
    )
      extras.push(
        ...evidenceRows(
          cache,
          [{ ...production('writing', String(d.prompt_id ?? 'free'), 'self', null), source: 'revision' }],
          new Date(r.client_updated_at),
        ),
      )
    if (
      r.tbl === 'assessment_answers' &&
      (d.skill === 'writing' || d.skill === 'speaking') &&
      cache.rows.assessment_answers?.[r.row_key]?.data.response !== d.response
    ) {
      const response = jsonCol<Record<string, unknown>>(d.response, {})
      extras.push(
        ...evidenceRows(
          cache,
          [
            {
              ...production(
                d.skill,
                String(d.item_id) + (typeof response.taskRef === 'number' ? ':' + response.taskRef : ''),
                response.method === 'ai' ? 'ai' : 'self',
                Number(response.score),
              ),
              source: 'placement',
            },
          ],
          new Date(r.client_updated_at),
        ),
      )
    }
  }
  return [...rows, ...extras].map((row) => {
    if (row.deleted) return row
    const { tbl, data: d } = row
    if (tbl === 'assessment_answers' || tbl === 'istqb_term_answers' || tbl === 'istqb_check_answers') {
      const novel = !Object.values(cache.rows[tbl] ?? {}).some(
        (r) =>
          !r.deleted &&
          (tbl === 'assessment_answers'
            ? r.data.item_id === d.item_id
            : tbl === 'istqb_check_answers'
              ? r.data.report_key === d.report_key
              : r.data.slug === d.slug && r.data.direction === d.direction),
      )
      return { ...row, data: { ...d, novel: Number(novel) } }
    }
    if (tbl !== 'lesson_attempts' && tbl !== 'listening_history') return row
    const seen = new Set<string>()
    for (const r of Object.values(cache.rows[tbl] ?? {})) {
      if (r.deleted || r.data.module !== d.module || r.data.track_id !== d.track_id) continue
      for (const e of logEvidence(tbl, r.row_key, r.data)) seen.add(e.source + ':' + e.ref)
    }
    const x = jsonCol<Record<string, unknown>>(d.details, {})
    const details = markNovel(tbl, String(d.module ?? d.mode), String(d.content_ref ?? d.track_id), x, seen)
    return details === x ? row : { ...row, data: { ...d, details: JSON.stringify(details) } }
  })
}
