// Cài đặt điện thoại (PLAN UX 3.8): hộp xác nhận Đăng xuất và ghi chú của banner bản mới
import { describe, expect, it } from 'vitest'
import { signOutLines, unfinishedExams } from '../../web/src/lib/signOut'
import { latestIosRelease, releaseNotes, shouldShowUpdate } from '../../web/src/lib/update'

describe('sign-out confirmation', () => {
  it('lists pending work, unfinished exams and the network need', () => {
    const lines = signOutLines({ pending: 3, online: false, exams: ['Bài thi ISTQB'] })
    expect(lines).toHaveLength(3)
    expect(lines[0]).toMatch(/^3 việc chưa gửi vẫn được giữ/)
    expect(lines[1]).toBe('Bài thi đang làm dở sẽ bị xóa: Bài thi ISTQB.')
    expect(lines[2]).toMatch(/ngoại tuyến.*cần có mạng/)
  })

  it('says nothing is lost when the queue is empty and no exam is open', () => {
    const lines = signOutLines({ pending: 0, online: true, exams: [] })
    expect(lines).toEqual([
      'Mọi việc đã gửi lên máy chủ, không mất gì.',
      'Đăng nhập lại cần có mạng và mã gửi qua email.',
    ])
    expect(signOutLines({ pending: 1, online: true, exams: [] }, 'en')[0]).toMatch(/^1 unsent change stays/)
  })

  it('finds unfinished ISTQB and OCP runs from the keys signOut clears', () => {
    const store: Record<string, string> = {
      'lq.istqb.run.u1': JSON.stringify({ status: 'in_progress', items: [] }),
      'lq.cert.run.u1': JSON.stringify({ ids: ['q1'] }),
      'lq.istqb.run.u2': JSON.stringify({ status: 'submitted', items: [] }),
      'lq.cert.run.u2': '{hỏng',
    }
    const get = (k: string) => store[k] ?? null
    expect(unfinishedExams(get, 'u1')).toEqual(['Bài thi ISTQB', 'Bài thi thử OCP'])
    expect(unfinishedExams(get, 'u2')).toEqual([])
    expect(unfinishedExams(get, null)).toEqual([])
  })
})

describe('update banner notes', () => {
  const body =
    '- Cài đặt chia nhóm\n- Đăng xuất có xác nhận\n\nBản iOS 2.1.0 cho AltStore. Thêm nguồn: https://x/altstore.json'

  it('reads the notes ios_publish.py writes before the AltStore paragraph', () => {
    expect(releaseNotes({ body })).toEqual(['Cài đặt chia nhóm', 'Đăng xuất có xác nhận'])
    expect(releaseNotes({ body: 'Bản iOS 2.1.0 cho AltStore. Thêm nguồn: x' })).toEqual([])
    expect(releaseNotes({ body: '## Mới\r\n\r\n1. A\r\n* B' })).toEqual(['Mới', 'A', 'B'])
    expect(releaseNotes({ body: 'a\nb\nc\nd\ne\nf' })).toHaveLength(5)
    expect(releaseNotes(null)).toEqual([])
  })

  it('returns version and notes, and shows each version once', async () => {
    const ok = (async () => new Response(JSON.stringify({ name: 'iOS 2.1.0', body }))) as unknown as typeof fetch
    expect(await latestIosRelease(ok)).toEqual({
      version: '2.1.0',
      notes: ['Cài đặt chia nhóm', 'Đăng xuất có xác nhận'],
    })
    expect(shouldShowUpdate('2.1.0', '2.0.0', null)).toBe(true)
    expect(shouldShowUpdate('2.1.0', '2.0.0', '2.1.0')).toBe(false)
    expect(shouldShowUpdate('2.2.0', '2.0.0', '2.1.0')).toBe(true)
    expect(shouldShowUpdate('2.0.0', '2.0.0', null)).toBe(false)
    expect(shouldShowUpdate(null, '2.0.0', null)).toBe(false)
  })
})
