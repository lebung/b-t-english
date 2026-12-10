// Một mô hình trạng thái đồng bộ cho hai nền tảng (PLAN UX 3.4/3.5): điện thoại và máy tính ra cùng câu, cùng số việc
import { describe, expect, it } from 'vitest'
import { pendingActions, syncStatusModel } from '@shared/syncStatus'
import { NETWORK_ERROR_VI, syncStatusOf } from '@/lib/syncStatus'

const now = new Date(2026, 11, 10, 21, 0)
const last = new Date(2026, 11, 10, 20, 15).toISOString()
const reviews = (n: number) => Array.from({ length: n }, () => ({ tbl: 'review_logs', data: {} }))

describe('syncStatusModel dùng chung', () => {
  const cases: {
    name: string
    online: boolean
    running: boolean
    err: 'none' | 'network' | 'server'
    pending: number
  }[] = [
    { name: 'đã đồng bộ', online: true, running: false, err: 'none', pending: 0 },
    { name: 'đang đồng bộ', online: true, running: true, err: 'none', pending: 2 },
    { name: 'còn việc chờ', online: true, running: false, err: 'none', pending: 3 },
    { name: 'ngoại tuyến có việc', online: false, running: false, err: 'none', pending: 2 },
    { name: 'ngoại tuyến không việc', online: false, running: false, err: 'none', pending: 0 },
    { name: 'lỗi mạng coi là ngoại tuyến', online: true, running: false, err: 'network', pending: 1 },
    { name: 'lỗi máy chủ', online: true, running: false, err: 'server', pending: 1 },
  ]
  for (const c of cases) {
    it(`hai nền tảng cùng câu: ${c.name}`, () => {
      // Điện thoại gọi đúng hàm này (web/src/lib/syncStatus.ts, lỗi mạng là chuỗi 'network', số việc từ hàng đợi)
      const phone = syncStatusModel(
        {
          online: c.online,
          syncing: c.running,
          hasError: c.err !== 'none',
          networkError: c.err === 'network',
          pending: pendingActions(reviews(c.pending)),
          lastSyncAt: last,
        },
        'vi',
        now,
      )
      const desk = syncStatusOf(
        {
          signedIn: true,
          running: c.running,
          lastError: c.err === 'none' ? null : c.err === 'network' ? NETWORK_ERROR_VI : 'Máy chủ lỗi',
          lastSyncAt: last,
          pending: c.pending,
        },
        c.online,
        'vi',
        now,
      )
      expect(desk).not.toBeNull()
      expect(desk!.text).toBe(phone.text)
      expect(desk!.kind).toBe(phone.kind)
      expect(desk!.pending).toBe(phone.pending)
      expect(desk!.last).toBe(phone.last)
    })
  }

  it('câu chuẩn', () => {
    const base = { online: true, syncing: false, hasError: false, networkError: false, pending: 0, lastSyncAt: last }
    expect(syncStatusModel(base, 'vi', now).text).toBe('Đã đồng bộ lúc 20:15')
    expect(syncStatusModel({ ...base, online: false, pending: 2 }, 'vi', now).text).toBe(
      'Đã lưu trên máy · 2 việc sẽ gửi khi có mạng',
    )
    expect(syncStatusModel({ ...base, hasError: true }, 'vi', now).text).toBe('Chưa gửi được · Thử lại')
    expect(syncStatusModel({ ...base, lastSyncAt: null }, 'vi', now).text).toBe('Chưa đồng bộ lần nào')
  })
})
