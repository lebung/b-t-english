import { expect, it } from 'vitest'
import {
  applyRows,
  emptyCache,
  enqueue,
  flushQueue,
  pullChanges,
  PULL_TABLES,
  type RestClient,
  type PushRow,
} from '../../web/src/lib/sync'
import { evidenceRows, mistakeCounts, prepareEvidence, readEvidence, withMistakes } from '../../web/src/lib/evidence'
import { deleteMistakeRows } from '../../web/src/lib/en-path/tutor'
import { withoutMode } from '../../web/src/lib/reset'
import { answer, patternKey } from '@shared/evidence'
import { mergePendingMistakes } from '@shared/mistakeSync'
import { rowOf } from '../../web/src/lib/progress'

const now = new Date('2026-12-01T00:00:00Z')
const mistake = { category: 'grammar', pattern: 'tense' }
const key = patternKey(mistake.category, mistake.pattern)
const initial = rowOf('learner_mistakes', key, { pattern_key: key, count: 3 }, now)
const start = applyRows(emptyCache('u'), [initial])

it('mất phản hồi, hai máy ngoại tuyến, cùng lỗi và không ghi thêm XP', async () => {
  const a = withMistakes(start, [mistake], now)
  const b = withMistakes(start, [mistake], now)
  for (const [one, two] of [
    [a, b],
    [b, a],
  ] as const) {
    let cache = start
    let lost = true
    const client: RestClient = {
      json: async <T>() => [] as T,
      rpc: async <T>(_fn: string, args?: Record<string, unknown>) => {
        cache = applyRows(cache, args!.rows as PushRow[])
        if (lost) {
          lost = false
          throw new Error('đứt mạng')
        }
        return 1 as T
      },
    }
    const { remaining } = await flushQueue(client, enqueue([], one), null, 1)
    expect(remaining).toHaveLength(2)
    await flushQueue(client, remaining, null, 1)
    await flushQueue(client, two, null, 1)
    expect(readEvidence(cache)).toHaveLength(2)
    expect(mistakeCounts(cache)(key, 4)).toBe(5)
    expect(cache.rows.xp_events).toBeUndefined()
  }
})

it('1.47 đã tăng từ 3 lên 4 trước máy mới, gửi lại không thành 6', async () => {
  const batch = withMistakes(start, [mistake], now)
  const stale = { ...initial, data: { ...initial.data, count: 4 }, seq: 1 }
  const records = [stale] as (PushRow & { seq: number })[]
  const server = {
    json: async <T>(path: string) =>
      records.filter((r) => path.includes('tbl=eq.' + r.tbl) && r.seq > Number(/gt\.(\d+)/.exec(path)?.[1])) as T,
  }
  await mergePendingMistakes(server, 0, batch)
  expect(batch.find((r) => r.tbl === 'learner_mistakes')?.data.count).toBe(5)
  records.push(...batch.map((r, i) => ({ ...r, seq: 2 + i })))
  const retry = batch.map((r) => (r.tbl === 'learner_mistakes' ? { ...r, data: { ...r.data, count: 4 } } : r))
  await mergePendingMistakes(server, 0, retry)
  expect(retry.find((r) => r.tbl === 'learner_mistakes')?.data.count).toBe(5)
})

it('cờ mới lưu cùng nhật ký, không đổi khi kéo bù hay nộp trùng', () => {
  const make = (id: string) =>
    rowOf(
      'lesson_attempts',
      id,
      {
        module: 'code-cert',
        content_ref: 'q:q1',
        details: JSON.stringify({ area: 'oop', correct: true }),
        created_at: now.toISOString(),
      },
      now,
    )
  const first = applyRows(start, prepareEvidence(start, [make('one')]))
  const second = applyRows(first, prepareEvidence(first, [make('two')]))
  expect(readEvidence(second).map((e) => [e.target, e.novel])).toEqual([
    ['ocp:oop', true],
    ['ocp:oop', false],
  ])
  expect(second.rows.evidence_events).toBeUndefined()
  const event = evidenceRows(second, [answer('java', 'java', 'test', 'ex', 'java:oop', 1, 'junit', 'code')], now)
  const cache = applyRows(second, event)
  expect(prepareEvidence(cache, event)).toEqual([])
  expect(withoutMode(cache, event, 'code').queue).toEqual([])
  expect(readEvidence(withoutMode(cache, event, 'code').cache)).toEqual([])
  expect(readEvidence(withoutMode(cache, event, 'english').cache)).toHaveLength(3)
})

it('PWA cũ lọc bảng lạ, nâng cấp kéo bù từ 0 không lùi con trỏ', async () => {
  const old = PULL_TABLES.filter((t) => t !== 'evidence_events')
  const cache = { ...emptyCache('u'), tables: old, cursor: 10 }
  const paths: string[] = []
  const client: RestClient = {
    json: async <T>(path: string) => {
      paths.push(path)
      const data = evidenceRows(null, [answer('course', 'reading', 'read', 'a', 'b', 1)], now)
      if (!path.includes('tbl=in.(evidence_events)')) return [] as T
      return (
        path.includes('gt.0&') ? [{ ...data[0], seq: 3 }] : path.includes('gt.3&') ? [{ ...data[0], seq: 5 }] : []
      ) as T
    },
    rpc: async () => {
      throw new Error('không đẩy')
    },
  }
  await pullChanges(client, cache, { tables: old })
  expect(paths[0]).not.toContain('evidence_events')
  const result = await pullChanges(client, cache)
  expect(paths[1]).toContain('seq=gt.0&tbl=in.(evidence_events)')
  expect(paths[2]).toContain('seq=gt.3&tbl=in.(evidence_events)')
  expect(readEvidence(result.cache)).toHaveLength(2)
  expect(result.cache.cursor).toBe(10)
})

it('xóa một lỗi rồi mắc lại thì đếm từ 1, không sống lại tổng cũ', () => {
  const t = (s: number) => new Date(now.getTime() + s * 1000)
  let cache = applyRows(start, withMistakes(start, [mistake, mistake], t(1)))
  expect(mistakeCounts(cache)(key, Number(cache.rows.learner_mistakes![key]!.data.count))).toBe(5)
  cache = applyRows(cache, deleteMistakeRows(cache, key, t(2)))
  expect(cache.rows.learner_mistakes![key]).toBeUndefined()
  cache = applyRows(cache, withMistakes(cache, [mistake], t(3)))
  expect(cache.rows.learner_mistakes![key]!.data.count).toBe(1)
  expect(mistakeCounts(cache)(key, 1)).toBe(1)
})
