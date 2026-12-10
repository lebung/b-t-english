// Mô hình trạng thái đồng bộ của điện thoại (PLAN UX 3.5): bốn câu chuẩn, một con số "việc",
// mất mạng là trung tính, chỉ lỗi máy chủ mới là cảnh báo
import { describe, expect, it } from 'vitest'
import type { PushRow } from '../../web/src/lib/sync'
import { formatSyncTime, pendingActions, syncStatus, type SyncInput } from '../../web/src/lib/syncStatus'

const row = (tbl: string, data: Record<string, unknown> = {}): PushRow => ({
  tbl,
  row_key: `${tbl}-${Math.random()}`,
  data,
  deleted: false,
  client_updated_at: '2026-12-07T09:00:00.000Z',
})

const NOW = new Date(2026, 11, 7, 20, 30)
const LAST = new Date(2026, 11, 7, 20, 15).toISOString()
const base: SyncInput = { online: true, syncing: false, error: null, queue: [], lastPullAt: LAST }

describe('pendingActions', () => {
  it('counts learning actions, not rows', () => {
    const q = [row('review_logs'), row('review_schedules'), row('xp_events'), row('istqb_attempts')]
    expect(pendingActions(q)).toBe(2)
  })
  it('ISTQB lesson_attempts duplicate istqb_attempts and are not counted twice', () => {
    expect(pendingActions([row('istqb_attempts'), row('lesson_attempts', { module: 'istqb' })])).toBe(1)
    expect(pendingActions([row('lesson_attempts', { module: 'code' })])).toBe(1)
  })
  it('falls back to non-coach rows; coach_* habit rows never count', () => {
    expect(pendingActions([row('account_prefs'), row('coach_habits')])).toBe(1)
    expect(pendingActions([row('coach_habits')])).toBe(0)
  })
})

describe('formatSyncTime', () => {
  it('shows only HH:MM today and adds the day otherwise', () => {
    expect(formatSyncTime(LAST, NOW)).toBe('20:15')
    expect(formatSyncTime(new Date(2026, 11, 6, 8, 5).toISOString(), NOW)).toBe('08:05 6/12')
    expect(formatSyncTime('not a date', NOW)).toBe('')
  })
})

describe('syncStatus', () => {
  it('synced: "Đã đồng bộ lúc 20:15", neutral, no banner', () => {
    const st = syncStatus(base, 'vi', NOW)
    expect(st).toMatchObject({ kind: 'ok', text: 'Đã đồng bộ lúc 20:15', tone: 'neutral', banner: false, pending: 0 })
    expect(syncStatus(base, 'en', NOW).text).toBe('Synced at 20:15')
  })
  it('never synced', () => {
    expect(syncStatus({ ...base, lastPullAt: null }, 'vi', NOW).text).toBe('Chưa đồng bộ lần nào')
  })
  it('syncing: "Đang đồng bộ…"', () => {
    expect(syncStatus({ ...base, syncing: true }, 'vi', NOW)).toMatchObject({ kind: 'syncing', text: 'Đang đồng bộ…' })
  })
  it('offline with pending work: saved on device, neutral, banner, same number', () => {
    const st = syncStatus({ ...base, online: false, queue: [row('review_logs'), row('review_logs')] }, 'vi', NOW)
    expect(st).toMatchObject({
      kind: 'offline',
      pending: 2,
      text: 'Đã lưu trên máy · 2 việc sẽ gửi khi có mạng',
      tone: 'neutral',
      banner: true,
    })
  })
  it('offline without pending work still says learning continues, never "Offline" in Vietnamese', () => {
    const st = syncStatus({ ...base, online: false }, 'vi', NOW)
    expect(st.kind).toBe('offline')
    expect(st.text).toMatch(/^Ngoại tuyến/)
    expect(st.last).toBe('Lần đồng bộ cuối: 20:15')
  })
  it('a network error is treated as offline, not as a failure', () => {
    const st = syncStatus({ ...base, error: 'network', queue: [row('review_logs')] }, 'vi', NOW)
    expect(st).toMatchObject({ kind: 'offline', tone: 'neutral', text: 'Đã lưu trên máy · 1 việc sẽ gửi khi có mạng' })
  })
  it('server error: "Chưa gửi được · Thử lại", warning tone, banner', () => {
    const st = syncStatus({ ...base, error: 'server', queue: [row('review_logs')] }, 'vi', NOW)
    expect(st).toMatchObject({ kind: 'failed', text: 'Chưa gửi được · Thử lại', tone: 'warning', banner: true, pending: 1 })
  })
  it('online with work waiting: neutral, no banner', () => {
    const st = syncStatus({ ...base, queue: [row('istqb_attempts')] }, 'vi', NOW)
    expect(st).toMatchObject({ kind: 'pending', text: 'Đã lưu trên máy · 1 việc chờ gửi', tone: 'neutral', banner: false })
  })
  it('offline wins over syncing and errors; syncing wins over a stale error', () => {
    expect(syncStatus({ ...base, online: false, syncing: true, error: 'server' }, 'vi', NOW).kind).toBe('offline')
    expect(syncStatus({ ...base, syncing: true, error: 'server' }, 'vi', NOW).kind).toBe('syncing')
  })
})
