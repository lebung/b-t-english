import { SyncEngine } from '../../src/main/kernel/cloud/sync'
import fs from 'node:fs'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { AppDatabase } from '../../src/main/db/database'
import { MIGRATIONS, runMigrations, runModuleMigrations } from '../../src/main/db/migrations'
import { ISTQB_MIGRATIONS } from '../../src/modules/istqb/main/migrations'
import { readEvidence, recordEvidence } from '../../src/main/kernel/learner/evidence'
import { answer } from '@shared/evidence'
import { makeApp, tempDir } from '../helpers/kernel'
import { FAKE_ANON, FAKE_URL, FakeCloud } from '../helpers/fakeCloud'

const email = 'evidence@example.com'
const error = { category: 'grammar', pattern: 'past tense', example: 'private' }
const at = '2026-12-01T00:00:00.000Z'
async function machine(server: FakeCloud) {
  const app = await makeApp({ fetchImpl: server.fetch })
  app.kernel.cloud.configure(FAKE_URL, FAKE_ANON)
  await app.call('cloud:sendCode', { email })
  await app.call('cloud:verifyCode', { email, code: server.code(email) })
  await app.kernel.sync.syncNow()
  return app.kernel
}

it.each([false, true])('hai máy tăng 3 lên 5 khi ngoại tuyến, đảo thứ tự %s', async (reverse) => {
  const server = new FakeCloud()
  const a = await machine(server)
  a.db.run(
    "INSERT INTO learner_mistakes(category,pattern,pattern_key,count,last_seen_at) VALUES('grammar','past tense','grammar:past tense',3,?)",
    [at],
  )
  await a.sync.syncNow()
  const b = await machine(server)
  const [first, second] = reverse ? ([b, a] as const) : ([a, b] as const)
  server.down = true
  for (const k of [a, b]) {
    k.learner.recordMistake(error)
    expect(k.learner.mistakes()[0]?.count).toBe(4)
  }
  await expect(first.sync.syncNow()).rejects.toThrow()
  server.down = false
  // Máy chủ nhận lô rồi mất phản hồi.
  const rpc = first.cloud.rpc.bind(first.cloud)
  const spy = vi.spyOn(first.cloud, 'rpc').mockImplementationOnce(async (...args) => {
    await rpc(...args)
    throw new Error('mất phản hồi')
  })
  await expect(first.sync.syncNow()).rejects.toThrow('mất phản hồi')
  spy.mockRestore()
  for (const k of [first, second, first, second, first]) await k.sync.syncNow()
  expect(server.userRows(server.userId(email)).filter((r) => r.tbl === 'evidence_events')).toHaveLength(2)
  for (const k of [a, b]) {
    expect(k.learner.mistakes()[0]?.count).toBe(5)
    expect(k.db.value('SELECT COUNT(*) FROM xp_events')).toBe(0)
    const events = readEvidence(k.db)
    expect(events).toHaveLength(2)
    expect(JSON.stringify(events)).not.toContain('private')
    expect(() => k.db.run('UPDATE evidence_events SET score=1')).toThrow(/append-only/)
  }
  // Máy cũ thấy tổng đã chiếu, tăng một lần. Không cộng thêm lần nữa hai sự kiện.
  first.db.run('UPDATE learner_mistakes SET count=6')
  await first.sync.syncNow()
  await second.sync.syncNow()
  expect(second.learner.mistakes()[0]?.count).toBe(6)
  second.learner.recordMistake(error)
  await second.sync.syncNow()
  await first.sync.syncNow()
  expect(first.learner.mistakes()[0]?.count).toBe(7)
})

it('máy thiếu bảng như v1.47 vẫn đi qua dòng lạ, không xóa, nâng cấp kéo bù', async () => {
  const server = new FakeCloud()
  const k = await machine(server)
  const uid = server.userId(email)
  const db = await AppDatabase.open({ filePath: null })
  runMigrations(db, MIGRATIONS.slice(0, 5))
  const old = new SyncEngine({ ...k, db, userData: k.paths.userData })
  old.appVersion = '1.47.0'
  await old.syncNow()
  expect(JSON.parse(old.getState('sync_tables')!)).not.toContain('evidence_events')
  const data = { ...answer('reading', 'reading', 'read', 'p:1', 'p', 1), novel: 1, id: 'evt', at }
  server.serverWrite(uid, { tbl: 'evidence_events', row_key: 'evt', data })
  const seq = server.seq
  await old.syncNow()
  expect(Number(old.getState('cursor'))).toBe(seq)
  server.serverWrite(uid, {
    tbl: 'skill_levels',
    row_key: 'reading',
    data: { skill: 'reading', cefr: 'A1', score: 4, estimated: 0, source: 'progress', updated_at: at },
  })
  await old.syncNow()
  expect(db.value("SELECT score FROM skill_levels WHERE skill='reading'")).toBe(4)
  expect(server.userRows(uid).find((r) => r.tbl === 'evidence_events')).toMatchObject({ deleted: false, data })
  expect(server.pushes.flatMap((p) => p.rows).some((r) => r.tbl === 'evidence_events')).toBe(false)
  runMigrations(db)
  const upgraded = new SyncEngine({ ...k, db, userData: k.paths.userData })
  await upgraded.syncNow()
  expect(db.value('SELECT id FROM evidence_events')).toBe('evt')
  db.close()
})

it('nâng bản sao v5 và nhật ký ISTQB v3 giữ nguyên mọi cột cũ, có bản dự phòng', async () => {
  const dir = tempDir(),
    filePath = path.join(dir, 'copy.sqlite')
  const original = await AppDatabase.open({ filePath: null })
  runMigrations(original, MIGRATIONS.slice(0, 5))
  runModuleMigrations(original, 'istqb', ISTQB_MIGRATIONS.slice(0, 3))
  original.run("INSERT INTO vocabulary(word,word_key,created_at,updated_at) VALUES('hello','hello',?,?)", [at, at])
  original.run(
    "INSERT INTO istqb_term_answers(slug,direction,chosen,correct,created_at) VALUES('t','term2def','t',1,?)",
    [at],
  )
  original.run(
    "INSERT INTO learner_mistakes(category,pattern,pattern_key,count,last_seen_at) VALUES('g','abc','g:abc',3,?)",
    [at],
  )
  fs.writeFileSync(filePath, original.exportBytes())
  const db = await AppDatabase.open({ filePath })
  expect(runMigrations(db)).toEqual({ from: 5, to: 6 })
  runModuleMigrations(db, 'istqb', ISTQB_MIGRATIONS)
  for (const { name } of original.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('schema_migrations','module_migrations')",
  )) {
    const cols = original
      .all<{ name: string }>(`PRAGMA table_info(${name})`)
      .map((c) => '"' + c.name + '"')
      .join(',')
    const query = `SELECT ${cols} FROM ${name}`
    expect(db.all(query)).toEqual(original.all(query))
  }
  expect(fs.existsSync(filePath + '.pre-migration-v5')).toBe(true)
  expect(readEvidence(db)).toHaveLength(1)
  db.close()
  original.close()
})

it('sao lưu và khôi phục, xóa đúng chế độ, giữ hàng đợi chế độ khác', async () => {
  const server = new FakeCloud()
  const k = await machine(server)
  const draft = answer('reading', 'reading', 'read', 'p:1', 'p', 1)
  expect(recordEvidence(k.db, at, draft, 'a')).toBe(true)
  expect(recordEvidence(k.db, at, draft, 'a')).toBe(false)
  recordEvidence(k.db, at, draft, 'b')
  recordEvidence(k.db, at, answer('java', 'java', 'test', 'c', 'c', 1, 'junit', 'code'), 'c')
  expect(k.db.value("SELECT novel FROM evidence_events WHERE id='b'")).toBe(0)
  await k.sync.syncNow()
  const backup = k.data.createBackup()
  const restored = path.join(tempDir(), 'restore.sqlite')
  await k.data.restoreBackup(backup.file, restored)
  const db = await AppDatabase.open({ filePath: restored })
  expect(readEvidence(db)).toEqual(readEvidence(k.db))
  db.close()
  recordEvidence(k.db, at, draft, 'd')
  const { resetModeProgress } = await import('../../src/main/kernel/data/resetMode')
  await resetModeProgress(k, 'code')
  expect(k.sync.buildPushRows().rows.map((r) => r.row_key)).toContain('d')
  expect(
    server
      .userRows(server.userId(email))
      .filter((r) => r.tbl === 'evidence_events' && r.deleted)
      .map((r) => r.row_key),
  ).toEqual(['c'])
  expect(readEvidence(k.db)).toHaveLength(3)
  await resetModeProgress(k, 'english')
  expect(readEvidence(k.db)).toEqual([])
})

it('v5 và v6 cùng tăng, đứt sau lô sự kiện trước khi gửi tổng', async () => {
  const server = new FakeCloud()
  const k = await machine(server)
  k.db.run(
    "INSERT INTO learner_mistakes(category,pattern,pattern_key,count,last_seen_at) VALUES('grammar','past tense','grammar:past tense',3,?)",
    [at],
  )
  await k.sync.syncNow()
  const peer = await machine(server)
  const db = await AppDatabase.open({ filePath: null })
  runMigrations(db, MIGRATIONS.slice(0, 5))
  const old = new SyncEngine({ ...peer, db, userData: peer.paths.userData })
  old.appVersion = '1.47.0'
  await old.syncNow()
  expect(db.value('SELECT count FROM learner_mistakes')).toBe(3)
  k.learner.recordMistake(error)
  db.run('UPDATE learner_mistakes SET count=count+1')
  await old.syncNow()
  const rpc = k.cloud.rpc.bind(k.cloud)
  const spy = vi.spyOn(k.cloud, 'rpc').mockImplementationOnce(async (fn, args) => {
    const rows = (args!.rows as { tbl: string }[]).filter((r) => r.tbl === 'evidence_events')
    expect(rows).toHaveLength(1)
    await rpc(fn, { ...args, rows })
    throw new Error('đứt lô')
  })
  await expect(k.sync.syncNow()).rejects.toThrow('đứt lô')
  spy.mockRestore()
  await k.sync.syncNow()
  await old.syncNow()
  expect(db.value('SELECT count FROM learner_mistakes')).toBe(5)
  db.run('UPDATE learner_mistakes SET count=count+1')
  await old.syncNow()
  await k.sync.syncNow()
  expect(k.learner.mistakes()[0]?.count).toBe(6)
  expect(readEvidence(k.db)).toHaveLength(1)
  db.close()
})

it('ngữ pháp lưu từng câu cùng kết quả, nộp trùng không nhân XP, lỗi ghi hoàn tác cả lô', async () => {
  const { kernel: k, call } = await makeApp()
  const topic = k.content.grammar()[0]!
  const runId = crypto.randomUUID()
  const answers = topic.exercises.slice(0, 2).map((e, i) => ({ exerciseId: e.id, given: i ? e.answer : 'wrong' }))
  const submit = () => call('grammar:submit', { runId, topicId: topic.id, answers })
  k.db.exec(
    "CREATE TRIGGER fail_second BEFORE INSERT ON evidence_events WHEN NEW.id LIKE '%:1' BEGIN SELECT RAISE(ABORT, 'lỗi lưu'); END",
  )
  await expect(submit()).rejects.toThrow()
  expect(readEvidence(k.db)).toEqual([])
  expect(k.learner.mistakes()).toEqual([])
  expect(k.db.value('SELECT COUNT(*) FROM lesson_attempts')).toBe(0)
  k.db.exec('DROP TRIGGER fail_second')
  await submit()
  const xp = k.db.value('SELECT SUM(amount) FROM xp_events')
  expect(xp).toBeGreaterThan(0)
  await expect(submit()).rejects.toThrow(/submitted/)
  expect(k.db.value('SELECT SUM(amount) FROM xp_events')).toBe(xp)
  expect(readEvidence(k.db).map((e) => [e.outcome, e.novel])).toEqual([
    ['wrong', true],
    ['correct', true],
  ])
  expect(k.learner.mistakes()[0]?.count).toBe(1)
  expect(k.db.value('SELECT COUNT(*) FROM lesson_attempts')).toBe(1)
})

it('xóa ISTQB tại máy bỏ cả nhật ký, phục hồi chốt chống xóa', async () => {
  const { kernel: k } = await makeApp()
  const add = () =>
    k.db.run(
      "INSERT INTO istqb_term_answers(slug,direction,chosen,correct,created_at) VALUES('t','term2def','t',1,?)",
      [at],
    )
  add()
  const { resetModeProgress } = await import('../../src/main/kernel/data/resetMode')
  await resetModeProgress(k, 'istqb')
  expect(readEvidence(k.db)).toEqual([])
  add()
  expect(() => k.db.run('DELETE FROM istqb_term_answers')).toThrow(/append-only/)
})

it('nghe chỉ lấy dòng đã luyện và nộp lại cùng mã không cộng XP', async () => {
  const { kernel: k, call } = await makeApp()
  const send = () =>
    call('listening:submit', {
      runId: run,
      trackId: 'ls-a1-coffee-order',
      mode: 'shadow',
      correct: 1,
      total: 2,
      speed: 1,
      lines: [
        { line: 0, accuracy: 1, attempts: 1, measured: true },
        { line: 1, accuracy: 0, attempts: 0 },
      ],
    })
  const run = crypto.randomUUID()
  await send()
  const xp = k.progress.totalXp()
  await expect(send()).rejects.toThrow(/submitted/)
  expect(k.progress.totalXp()).toBe(xp)
  expect(k.db.value('SELECT COUNT(*) FROM evidence_events')).toBe(0)
  expect(readEvidence(k.db)).toMatchObject([{ method: 'speak', basis: 'measurement', novel: true }])
})

it('tăng tiếp sau khi đẩy, chưa kéo lượt của máy kia thì không nhầm lượt ấy là mốc cũ', async () => {
  const server = new FakeCloud()
  const a = await machine(server)
  const b = await machine(server)
  for (const k of [a, b]) k.learner.recordMistake(error)
  await a.sync.syncNow()
  await b.sync.push()
  b.learner.recordMistake(error)
  await b.sync.syncNow()
  await a.sync.syncNow()
  for (const k of [a, b]) {
    expect(k.learner.mistakes()[0]?.count).toBe(3)
    expect(readEvidence(k.db)).toHaveLength(3)
  }
})

it('xóa một lỗi rồi mắc lại thì đếm từ 1 trên cả hai máy; kéo sự kiện lỗi không tự đẩy ngược bộ đếm', async () => {
  const server = new FakeCloud()
  const a = await machine(server)
  const b = await machine(server)
  a.learner.recordMistake(error)
  a.learner.recordMistake(error)
  await a.sync.syncNow()
  await b.sync.syncNow()
  expect(b.learner.mistakes()[0]?.count).toBe(2)
  expect(b.db.value("SELECT COUNT(*) FROM sync_outbox WHERE tbl='learner_mistakes'")).toBe(0)
  await new Promise((r) => setTimeout(r, 5))
  b.learner.deleteMistake(b.learner.mistakes()[0]!.id)
  await b.sync.syncNow()
  await a.sync.syncNow()
  expect(a.learner.mistakes()).toEqual([])
  await new Promise((r) => setTimeout(r, 5))
  a.learner.recordMistake(error)
  expect(a.learner.mistakes()[0]?.count).toBe(1)
  await a.sync.syncNow()
  await b.sync.syncNow()
  expect(b.learner.mistakes()[0]?.count).toBe(1)
})

it('xóa một chế độ giữ dấu xóa bằng chứng đang chờ của chế độ khác', async () => {
  const server = new FakeCloud()
  const k = await machine(server)
  recordEvidence(k.db, at, answer('java', 'java', 'test', 'x:1', 'java:x', 1, 'junit', 'code'), 'code:0')
  recordEvidence(k.db, at, answer('grammar', 'grammar', 'choose', 'g:1', 'grammar:g', 1), 'en:0')
  await k.sync.syncNow()
  k.db.run("DELETE FROM evidence_events WHERE id='en:0'")
  const { resetModeLocally } = await import('../../src/main/kernel/data/resetMode')
  resetModeLocally(k, 'code', { dropOutbox: true })
  expect(k.db.all("SELECT nat_key FROM sync_outbox WHERE tbl='evidence_events'")).toEqual([{ nat_key: 'en:0' }])
})
