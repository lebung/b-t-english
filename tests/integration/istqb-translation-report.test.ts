// "Báo dịch chưa ổn" ở bản máy tính: IPC xếp một dòng istqb_translation_reports vào hàng đợi đồng bộ, cùng dạng với
// dòng của app điện thoại (translationReportRow), không đổi schema, không lưu bảng cục bộ, giữ qua lần đăng nhập đầu
import { describe, expect, it } from 'vitest'
import { PUSH_ONLY_TABLES } from '../../src/main/kernel/cloud/sync'
import { translationReportRow } from '../../src/modules/istqb/main/translationReport'
import { FAKE_ANON, FAKE_URL, FakeCloud } from '../helpers/fakeCloud'
import { makeApp } from '../helpers/kernel'

const EMAIL = 'lan@example.com'
const HASH = '0a1b2c3d'

// Dòng điện thoại tạo ra (web/src/lib/istqb.ts translationReportRow), chép lại để so cùng hình dạng
const phoneShape = {
  tbl: 'istqb_translation_reports',
  data: ['created_at', 'hash', 'issue', 'note', 'qid'],
}

async function signedIn(
  server: FakeCloud,
  beforeSignIn?: (call: (c: string, p?: unknown) => Promise<unknown>) => unknown,
) {
  const app = await makeApp({ fetchImpl: server.fetch })
  app.kernel.cloud.configure(FAKE_URL, FAKE_ANON)
  if (beforeSignIn) await beforeSignIn(app.call)
  await app.call('cloud:sendCode', { email: EMAIL })
  await app.call('cloud:verifyCode', { email: EMAIL, code: server.code(EMAIL) })
  return app
}

const reports = (server: FakeCloud) =>
  server.userRows(server.userId(EMAIL)).filter((r) => r.tbl === 'istqb_translation_reports')

describe('ISTQB – report a weak translation (desktop)', () => {
  it('builds the same row as the phone app, with a desktop key and a trimmed note', () => {
    const row = translationReportRow(
      { qid: 'q-12', hash: HASH, issue: 'term', note: `  ${'x'.repeat(600)}  ` },
      new Date('2026-12-10T08:00:00.000Z'),
      () => 'u-1',
    )
    expect(row.tbl).toBe(phoneShape.tbl)
    expect(PUSH_ONLY_TABLES.has(row.tbl)).toBe(true)
    expect(row.row_key).toBe('desktop:u-1')
    expect(Object.keys(row.data).sort()).toEqual(phoneShape.data)
    expect(row.data).toMatchObject({ qid: 'q-12', hash: HASH, issue: 'term', created_at: '2026-12-10T08:00:00.000Z' })
    expect(row.data.note).toHaveLength(500)
    expect(row).toMatchObject({ deleted: false, client_updated_at: '2026-12-10T08:00:00.000Z' })
  })

  it('queues the report in the sync outbox and pushes it on the next sync, without a local table', async () => {
    const server = new FakeCloud()
    const app = await signedIn(server)
    await app.call('sync:now')
    const r = await app.call('istqb:reportTranslation', { qid: 'q-7', hash: HASH, issue: 'hint', note: 'Lộ đáp án' })
    expect(r).toEqual({ queued: true })
    expect(app.kernel.sync.pendingCount()).toBe(1)
    expect(
      app.kernel.db.value("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'istqb_translation_reports'"),
    ).toBeUndefined()
    await app.call('sync:now')
    expect(app.kernel.sync.pendingCount()).toBe(0)
    const rows = reports(server)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.row_key).toMatch(/^desktop:[0-9a-f-]{36}$/)
    expect(rows[0]?.deleted).toBe(false)
    expect(rows[0]?.data).toMatchObject({ qid: 'q-7', hash: HASH, issue: 'hint', note: 'Lộ đáp án' })
    // Không đẩy lại, kéo về cũng không tạo gì trên máy
    await app.call('sync:now')
    expect(reports(server)).toHaveLength(1)
    expect(app.kernel.sync.pendingCount()).toBe(0)
  })

  it('a report made before signing in survives the first sync (join) and reaches the account', async () => {
    const server = new FakeCloud()
    const app = await signedIn(server, (call) =>
      call('istqb:reportTranslation', { qid: 'q-1', hash: HASH, issue: 'meaning' }),
    )
    await app.call('sync:now')
    const rows = reports(server)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.data).toMatchObject({ qid: 'q-1', issue: 'meaning', note: '' })
  })

  it('rejects bad input and refuses to queue rows of ordinary tables', async () => {
    const app = await makeApp()
    await expect(app.call('istqb:reportTranslation', { qid: 'q-1', hash: 'nope', issue: 'meaning' })).rejects.toThrow()
    await expect(app.call('istqb:reportTranslation', { qid: 'q-1', hash: HASH, issue: 'answer' })).rejects.toThrow()
    await expect(
      app.call('istqb:reportTranslation', { qid: 'q-1', hash: HASH, issue: 'meaning', note: 'x'.repeat(501) }),
    ).rejects.toThrow()
    expect(() =>
      app.kernel.sync.enqueuePushOnly({
        tbl: 'vocabulary',
        row_key: 'x',
        data: {},
        deleted: false,
        client_updated_at: new Date().toISOString(),
      }),
    ).toThrow()
    expect(app.kernel.sync.pendingCount()).toBe(0)
  })
})
