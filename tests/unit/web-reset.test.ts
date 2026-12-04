// Xoá quá trình học trên điện thoại: chỉ đúng chế độ, cả cache lẫn hàng đợi; lệnh máy chủ giống desktop
import { describe, expect, it } from 'vitest'
import { serverResetFilters } from '../../src/shared/resetScope'
import { resetModeOnServer, rowInMode, withoutMode } from '../../web/src/lib/reset'
import { applyRows, emptyCache, type PushRow } from '../../web/src/lib/sync'

const row = (tbl: string, key: string, data: Record<string, unknown>): PushRow => ({
  tbl,
  row_key: key,
  data,
  deleted: false,
  client_updated_at: '2026-12-01T00:00:00.000Z',
})

const ROWS = [
  row('vocabulary', 'apple', { word_key: 'apple' }),
  row('activity_log', 'd:1', { module: 'vocabulary', action: 'word_saved' }),
  row('activity_log', 'd:2', { module: 'istqb', action: 'istqb_exam' }),
  row('activity_log', 'd:3', { module: 'code-cert', action: 'code_cert' }),
  row('istqb_attempts', 'd:4', { id: 'a1' }),
  row('lesson_attempts', 'd:5', { module: 'code', content_ref: 'loops' }),
]

describe('phone reset per mode', () => {
  it('classifies rows by mode', () => {
    expect(rowInMode('istqb', 'istqb_attempts', {})).toBe(true)
    expect(rowInMode('istqb', 'activity_log', { module: 'istqb' })).toBe(true)
    expect(rowInMode('istqb', 'activity_log', { module: 'grammar' })).toBe(false)
    expect(rowInMode('english', 'activity_log', { module: 'grammar' })).toBe(true)
    expect(rowInMode('english', 'activity_log', { module: 'code' })).toBe(false)
    expect(rowInMode('code', 'activity_log', { module: 'code-placement' })).toBe(true)
    expect(rowInMode('code', 'vocabulary', {})).toBe(false)
  })

  it('removes only the chosen mode from the cache and the offline queue', () => {
    const cache = applyRows(emptyCache('u'), ROWS)
    const queue = [row('activity_log', 'q:1', { module: 'istqb' }), row('vocabulary', 'q:2', { word_key: 'pear' })]
    const out = withoutMode(cache, queue, 'istqb')
    expect(Object.keys(out.cache.rows.activity_log!)).toEqual(['d:1', 'd:3'])
    expect(out.cache.rows.istqb_attempts).toEqual({})
    expect(Object.keys(out.cache.rows.vocabulary!)).toEqual(['apple'])
    expect(out.queue.map((r) => r.row_key)).toEqual(['q:2'])
    const en = withoutMode(cache, [], 'english')
    expect(en.cache.rows.vocabulary).toEqual({})
    expect(Object.keys(en.cache.rows.activity_log!)).toEqual(['d:2', 'd:3'])
    expect(Object.keys(en.cache.rows.lesson_attempts!)).toEqual(['d:5'])
  })

  it('tombstones the same rows on the server as the desktop, with no device so every device applies it', async () => {
    const calls: { path: string; init?: RequestInit }[] = []
    const client = {
      request: async (path: string, init?: RequestInit) => (
        calls.push({ path, init }),
        new Response(null, { status: 204 })
      ),
    }
    await resetModeOnServer(client, 'code', new Date('2026-12-04T00:00:00.000Z'))
    expect(calls).toHaveLength(serverResetFilters('code').length)
    const url = new URL(`https://x${calls[1]!.path}`)
    expect(url.searchParams.get('data->>module')).toBe('in.("code","code-cert","code-placement")')
    expect(calls.every((c) => c.init?.method === 'PATCH')).toBe(true)
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({
      deleted: true,
      data: {},
      client_updated_at: '2026-12-04T00:00:00.000Z',
      device_id: null,
    })
    const en = new URL(
      `https://x/?${serverResetFilters('english')[1]!
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&')}`,
    )
    expect(en.searchParams.get('or')).toBe(
      '(data->>module.is.null,data->>module.not.in.("istqb","code","code-cert","code-placement"))',
    )
  })
})
