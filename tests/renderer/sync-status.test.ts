// Trạng thái đồng bộ của máy tính (PLAN UX 3.4): cùng bốn câu và cùng đơn vị "việc" với app điện thoại (3.5)
import { describe, expect, it } from 'vitest'
import { formatSyncTime, NETWORK_ERROR_VI, pendingLabel, statusHeadline, syncStatusOf } from '@/lib/syncStatus'

const now = new Date(2026, 11, 10, 21, 0)
const at = (h: number, m: number, day = 10) => new Date(2026, 11, day, h, m).toISOString()
const view = (p: Partial<Parameters<typeof syncStatusOf>[0] & object> = {}) => ({
  signedIn: true,
  running: false,
  lastError: null,
  lastSyncAt: at(20, 15),
  pending: 0,
  ...p,
})

describe('syncStatusOf', () => {
  it('chưa đăng nhập hoặc chưa đọc được: không hiện gì', () => {
    expect(syncStatusOf(null, true)).toBeNull()
    expect(syncStatusOf(view({ signedIn: false }), true)).toBeNull()
  })

  it('bốn câu chuẩn giống app điện thoại', () => {
    expect(syncStatusOf(view(), true, 'vi', now)).toMatchObject({ kind: 'ok', text: 'Đã đồng bộ lúc 20:15', tone: 'neutral' })
    expect(syncStatusOf(view({ running: true }), true, 'vi', now)?.text).toBe('Đang đồng bộ…')
    expect(syncStatusOf(view({ pending: 3 }), false, 'vi', now)).toMatchObject({
      kind: 'offline',
      pending: 3,
      text: 'Đã lưu trên máy · 3 việc sẽ gửi khi có mạng',
      tone: 'neutral',
    })
    const failed = syncStatusOf(view({ lastError: 'Máy chủ đang lỗi. Thử lại sau.' }), true, 'vi', now)
    expect(failed).toMatchObject({ kind: 'failed', text: 'Chưa gửi được · Thử lại', tone: 'warning' })
    expect(statusHeadline(failed!)).toBe('Chưa gửi được')
  })

  it('có mạng và còn việc chờ gửi: trung tính, cùng số việc', () => {
    expect(syncStatusOf(view({ pending: 2 }), true, 'vi', now)).toMatchObject({
      kind: 'pending',
      text: 'Đã lưu trên máy · 2 việc chờ gửi',
      tone: 'neutral',
    })
    expect(pendingLabel(2, 'vi')).toBe('2 việc chờ gửi')
    expect(pendingLabel(1, 'en')).toBe('1 item waiting')
  })

  // Chuỗi khớp cloudMessage('network') của main: tests/unit/desktop-sync-network.test.ts
  it('lỗi mạng của main là ngoại tuyến, không phải lỗi', () => {
    const st = syncStatusOf(view({ lastError: NETWORK_ERROR_VI }), true, 'vi', now)
    expect(st).toMatchObject({ kind: 'offline', text: 'Ngoại tuyến · vẫn học được, sẽ tự đồng bộ khi có mạng' })
    // Đang chạy lại thì hiện Đang đồng bộ
    expect(syncStatusOf(view({ lastError: NETWORK_ERROR_VI, running: true }), true, 'vi', now)?.kind).toBe(
      'syncing',
    )
  })

  it('chưa đồng bộ lần nào và lần đồng bộ cuối ngày khác', () => {
    expect(syncStatusOf(view({ lastSyncAt: null }), true, 'vi', now)).toMatchObject({
      text: 'Chưa đồng bộ lần nào',
      last: 'Chưa đồng bộ lần nào',
    })
    expect(syncStatusOf(view({ lastSyncAt: at(8, 5, 7), pending: 1 }), true, 'vi', now)?.last).toBe(
      'Lần đồng bộ cuối: 08:05 7/12',
    )
    expect(formatSyncTime('không phải ngày')).toBe('')
  })

  it('tiếng Anh', () => {
    expect(syncStatusOf(view(), true, 'en', now)?.text).toBe('Synced at 20:15')
    expect(syncStatusOf(view({ pending: 1 }), false, 'en', now)?.text).toBe(
      'Saved on this device · 1 item will upload when online',
    )
  })
})
