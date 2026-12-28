// Đồng bộ nhiều máy và sao lưu đám mây: hai kernel dùng chung một Supabase giả trong bộ nhớ
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Kernel } from '../../src/main/kernel'
import { SYNC_TABLE_MAP, SYNC_TABLES, NEVER_SYNCED } from '../../src/main/kernel/cloud/syncTables'
import { PUSH_BATCH, PUSH_MAX_CHARS } from '../../src/main/kernel/cloud/sync'
import { CONFIG_KEY, CONFIG_TABLE } from '../../src/main/kernel/cloud/configSync'
import { GlossaryService } from '../../src/modules/istqb/main/glossary'
import { IstqbService } from '../../src/modules/istqb/main/service'
import { V5_SYNC_TABLES_FROZEN } from '../../src/main/db/migrations/v5_sync_outbox'
import type { SyncStatusView } from '../../src/shared/kernelContract'
import { FAKE_ANON, FAKE_URL, FakeCloud } from '../helpers/fakeCloud'
import { makeApp, tempDir } from '../helpers/kernel'

const EMAIL = 'lan@example.com'
const GEMINI_KEY = 'AIzaSyFAKEKEY_abcdefghijklmnopqrstuv'
const BOT_TOKEN = '123456789:AAHfakeTokenForSync_abcdefghijk'

// Chờ ngắn để các tác vụ nền chạy
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms))

type App = Awaited<ReturnType<typeof makeApp>>

// Đăng nhập một máy vào tài khoản theo email
async function signIn(app: App, server: FakeCloud, email: string) {
  await app.call('cloud:sendCode', { email })
  await app.call('cloud:verifyCode', { email, code: server.code(email) })
}

// Sự kiện data-changed của đồng bộ mà renderer nhận được
function joinEvents(k: Kernel) {
  const events: { what: string; mode?: string; backup?: string | null }[] = []
  k.push = ((event: string, payload: unknown) => {
    if (event === 'data-changed') events.push(payload as { what: string })
  }) as Kernel['push']
  return events
}

// Một máy: kernel đăng nhập vào server giả, kèm hàm đồng bộ
async function device(
  server: FakeCloud,
  opts: {
    persistent?: boolean
    dir?: string
    now?: () => Date
    email?: string
    beforeSignIn?: (k: Kernel) => unknown
  } = {},
) {
  const relaunched: number[] = []
  let app: App | null = null
  app = await makeApp({
    fetchImpl: server.fetch,
    persistent: opts.persistent,
    dir: opts.dir,
    now: opts.now,
    host: {
      relaunch: () => {
        relaunched.push(Date.now())
        app?.kernel.db.close()
      },
    },
  })
  if (!app.kernel.cloud.config()) app.kernel.cloud.configure(FAKE_URL, FAKE_ANON)
  if (opts.beforeSignIn) {
    await opts.beforeSignIn(app.kernel)
    // Mốc đăng nhập phải sau phần học trước đó
    await tick()
  }
  if (!app.kernel.cloud.isSignedIn()) await signIn(app, server, opts.email ?? EMAIL)
  const a = app
  return {
    ...a,
    relaunched,
    k: a.kernel,
    sync: () => a.call<SyncStatusView>('sync:now'),
  }
}

// Các từ đã lưu, xếp theo khoá
const words = (k: Kernel) =>
  k.db.all<{ word_key: string; meaning_vi: string; notes: string }>(
    'SELECT word_key, meaning_vi, notes FROM vocabulary ORDER BY word_key',
  )
// Lưu một từ như người học làm
const save = (k: Kernel, word: string, meaningVi = '') => k.vocab.save({ word, meaningVi, sourceModule: 'manual' }).item
// id hàng của một từ theo khoá
const idOf = (k: Kernel, wordKey: string) =>
  Number(k.db.value('SELECT id FROM vocabulary WHERE word_key = ?', [wordKey]))
// Lịch ôn FSRS của một từ
const schedule = (k: Kernel, wordKey: string) =>
  k.db.get<Record<string, unknown>>(
    `SELECT s.state, s.due_at, s.stability, s.difficulty, s.reps, s.lapses, s.scheduled_days, s.last_review_at, s.learning_steps
     FROM review_schedules s JOIN vocabulary v ON v.id = s.vocab_id WHERE v.word_key = ?`,
    [wordKey],
  )
// Nhật ký hoạt động theo thứ tự cố định
const activities = (k: Kernel) =>
  k.db
    .all<{ action: string; created_at: string; minutes: number }>(
      'SELECT action, created_at, minutes FROM activity_log ORDER BY created_at, action, minutes',
    )
    .map((r) => `${r.created_at}|${r.action}|${r.minutes}`)
// Thống kê theo ngày
const dailyStats = (k: Kernel) =>
  k.db
    .all<{ date: string; minutes: number; xp: number; words_saved: number; reviews: number; skill_minutes: string }>(
      'SELECT * FROM daily_stats ORDER BY date',
    )
    .map((r) => ({
      date: r.date,
      minutes: Math.round(r.minutes * 100) / 100,
      xp: r.xp,
      words: r.words_saved,
      reviews: r.reviews,
      skills: Object.fromEntries(
        Object.entries(JSON.parse(r.skill_minutes) as Record<string, number>)
          .map(([s, m]) => [s, Math.round(m * 100) / 100])
          .sort(),
      ),
    }))

describe('sync – contract', () => {
  it('the frozen v5 triggers match the table spec, and secrets/derived tables are never synced', () => {
    for (const [tbl, pk, key] of V5_SYNC_TABLES_FROZEN) {
      const spec = SYNC_TABLE_MAP.get(tbl)
      expect(spec, tbl).toBeDefined()
      expect(spec?.pk).toBe(pk)
      expect(spec?.key ?? null).toBe(key)
    }
    for (const t of NEVER_SYNCED) expect(SYNC_TABLE_MAP.has(t), t).toBe(false)
    // Mỗi tham chiếu trỏ tới bảng đứng trước để áp dụng hàng kéo về trong một lượt
    SYNC_TABLES.forEach((s, i) => {
      for (const ref of s.refs ?? []) expect(SYNC_TABLES.findIndex((x) => x.tbl === ref.table)).toBeLessThan(i)
    })
  })

  it('captures nothing until the first sync and has sensible default settings', async () => {
    const { kernel, call } = await makeApp()
    save(kernel, 'quiet')
    expect(kernel.sync.pendingCount()).toBe(0)
    expect(await call('sync:settings')).toEqual({ autoSync: true, dailyCloudBackup: false })
    expect(await call('sync:settings', { dailyCloudBackup: true })).toEqual({ autoSync: true, dailyCloudBackup: true })
    expect(await call<SyncStatusView>('sync:status')).toMatchObject({ signedIn: false, active: false, pending: 0 })
  })
})

describe('sync – two devices', () => {
  it('registers the device and profile on sign-in', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    A.k.learner.updateProfile({ displayName: 'Lan' })
    await A.k.sync.upsertProfile()
    const dev = A.k.cloud.status().deviceId as string
    expect(server.devices.get(dev)).toMatchObject({
      user_id: server.userId(EMAIL),
      platform: 'windows',
      app_version: '1.0.0-test',
    })
    expect(server.devices.get(dev)?.name).toBe(A.k.sync.deviceName())
    expect(server.profiles.get(server.userId(EMAIL))?.display_name).toBe('Lan')
    const list = await A.call<{ id: string; current: boolean }[]>('cloud:devices')
    expect(list).toEqual([expect.objectContaining({ id: dev, current: true })])
  })

  it('words saved on A appear on B with their FSRS schedule; nothing is echoed back', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const B = await device(server)
    save(A.k, 'resilient', 'kiên cường')
    save(A.k, 'Thrive', 'phát triển mạnh')
    expect(A.k.sync.pendingCount()).toBe(0)
    const st = await A.sync()
    expect(st).toMatchObject({ active: true, pending: 0, lastError: null })
    expect(st.lastPushed).toBeGreaterThan(4)

    const rows = server.userRows(server.userId(EMAIL))
    const vocab = rows.find((r) => r.tbl === 'vocabulary' && r.row_key === 'resilient')
    expect(vocab?.data).toMatchObject({ word: 'resilient', word_key: 'resilient', meaning_vi: 'kiên cường' })
    const sched = rows.find((r) => r.tbl === 'review_schedules' && r.row_key === 'resilient')
    expect(sched?.data).toMatchObject({ word_key: 'resilient', state: 'new' })
    const devA = A.k.cloud.status().deviceId as string
    expect(rows.find((r) => r.tbl === 'activity_log')?.row_key).toMatch(new RegExp(`^${devA}:\\d+$`))
    expect(rows.find((r) => r.tbl === 'user_profile')?.row_key).toBe('singleton')

    await B.sync()
    expect(words(B.k)).toEqual(words(A.k))
    expect(schedule(B.k, 'thrive')).toEqual(schedule(A.k, 'thrive'))
    expect(B.k.vocab.dueCount()).toBe(2)
    // Hàng kéo về được áp dụng khi tắt trigger: không vào outbox, không đẩy lại
    expect(B.k.sync.pendingCount()).toBe(0)
    const pushesBefore = server.pushes.length
    const seqBefore = server.seq
    await B.sync()
    await A.sync()
    expect(server.pushes.length).toBe(pushesBefore)
    expect(server.seq).toBe(seqBefore)
  })

  it("a review on B updates A's schedule and log (foreign keys resolved by word_key)", async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const B = await device(server)
    save(A.k, 'resilient', 'kiên cường')
    await A.sync()
    await B.sync()
    B.k.vocab.review(idOf(B.k, 'resilient'), 3, 4000)
    expect(B.k.sync.pendingCount()).toBeGreaterThan(0)
    await B.sync()
    await A.sync()
    expect(schedule(A.k, 'resilient')).toEqual(schedule(B.k, 'resilient'))
    expect(schedule(A.k, 'resilient')?.reps).toBe(1)
    const logs = A.k.db.all<{ vocab_id: number; rating: number; duration_ms: number }>('SELECT * FROM review_logs')
    expect(logs).toEqual([expect.objectContaining({ vocab_id: idOf(A.k, 'resilient'), rating: 3, duration_ms: 4000 })])
    expect(A.k.vocab.dueCount()).toBe(B.k.vocab.dueCount())
  })

  it('counts pending work as learner actions, not rows (same unit "việc" as the phone app)', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    save(A.k, 'steady')
    save(A.k, 'brisk')
    await A.sync()
    // Chỉ lưu từ: không có lượt ôn/bài thi nào, đếm các dòng trừ số liệu thói quen
    save(A.k, 'calm')
    expect(A.k.sync.status().pending).toBeGreaterThan(0)
    await A.sync()
    // Hai lượt ôn ghi nhiều dòng (lịch ôn, nhật ký, XP, hoạt động) nhưng là 2 việc
    A.k.vocab.review(idOf(A.k, 'steady'), 3, 3000)
    A.k.vocab.review(idOf(A.k, 'brisk'), 4, 2000)
    expect(A.k.sync.pendingCount()).toBeGreaterThan(2)
    expect(A.k.sync.status().pending).toBe(2)
    expect(A.k.sync.pendingActions()).toBe(2)
    await A.sync()
    expect(A.k.sync.status().pending).toBe(0)
  })

  it('dòng kéo về bị lỗi được giữ lại và áp dụng ở lần kéo sau, không mất vì cursor đã đi tiếp', async () => {
    const server = new FakeCloud()
    const a = await device(server)
    const b = await device(server)
    await a.sync()
    await b.sync()
    b.k.db.exec("CREATE TRIGGER test_block BEFORE INSERT ON bookmarks BEGIN SELECT RAISE(ABORT, 'lỗi tạm'); END")
    a.k.db.run(
      "INSERT INTO bookmarks(kind, ref, title, created_at) VALUES ('reading','rd-1','Bài','2026-12-01T00:00:00Z')",
    )
    await a.sync()
    await b.sync()
    expect(b.k.db.value('SELECT COUNT(*) FROM bookmarks')).toBe(0)
    b.k.db.exec('DROP TRIGGER test_block')
    save(a.k, 'later')
    await a.sync()
    await b.sync()
    expect(b.k.db.value('SELECT COUNT(*) FROM bookmarks')).toBe(1)
    expect(b.k.db.value("SELECT value FROM sync_state WHERE key='failed'")).toBeFalsy()
  })

  it('append-only logs merge without duplicates and daily_stats are recomputed on both devices', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const B = await device(server)
    A.k.progress.record({ type: 'listening_done', module: 'listening', skill: 'listening', minutes: 10, score: 0.8 })
    save(A.k, 'curious')
    B.k.progress.record({ type: 'reading_done', module: 'reading', skill: 'reading', minutes: 7 })
    B.k.progress.record({ type: 'speaking_done', module: 'speaking', skill: 'speaking', minutes: 3 })
    const ownA = activities(A.k).length
    const ownB = activities(B.k).length
    await A.sync()
    await B.sync()
    await A.sync()
    await B.sync()
    await A.sync()
    expect(activities(A.k)).toHaveLength(ownA + ownB)
    expect(activities(A.k)).toEqual(activities(B.k))
    const xp = (k: Kernel) => Number(k.db.value('SELECT SUM(amount) FROM xp_events'))
    expect(xp(A.k)).toBe(xp(B.k))
    expect(A.k.progress.totalXp()).toBe(B.k.progress.totalXp())
    expect(dailyStats(A.k)).toEqual(dailyStats(B.k))
    const [day] = dailyStats(A.k)
    expect(day?.minutes).toBeCloseTo(10 + 7 + 3 + 0.3, 5)
    expect(day?.xp).toBe(xp(A.k))
    expect(day?.skills).toMatchObject({ listening: 10, reading: 7, speaking: 3 })
    expect(A.k.progress.gameState().streak).toEqual(B.k.progress.gameState().streak)
    const C = await device(server)
    await C.sync()
    expect(activities(C.k)).toEqual(activities(A.k))
    expect(dailyStats(C.k)).toEqual(dailyStats(A.k))
  })

  it('deletions propagate (word with its schedule and logs, bookmarks, favorites)', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const B = await device(server)
    save(A.k, 'ephemeral')
    save(A.k, 'stay')
    A.k.settings.addBookmark({ kind: 'reading', ref: 'p1', title: 'Passage', note: '', position: '' })
    A.k.settings.toggleFavorite('story', 's1', 'Story')
    await A.sync()
    await B.sync()
    B.k.vocab.review(idOf(B.k, 'ephemeral'), 4)
    await B.sync()
    await A.sync()
    expect(B.k.db.value('SELECT COUNT(*) FROM bookmarks')).toBe(1)
    expect(B.k.settings.isFavorite('story', 's1')).toBe(true)

    A.k.vocab.remove(idOf(A.k, 'ephemeral'))
    B.k.settings.removeBookmark(Number(B.k.db.value('SELECT id FROM bookmarks')))
    A.k.settings.toggleFavorite('story', 's1', 'Story')
    await A.sync()
    await B.sync()
    await A.sync()
    for (const k of [A.k, B.k]) {
      expect(words(k).map((w) => w.word_key)).toEqual(['stay'])
      expect(k.db.value('SELECT COUNT(*) FROM review_schedules')).toBe(1)
      expect(k.db.value('SELECT COUNT(*) FROM review_logs')).toBe(0)
      expect(k.db.value('SELECT COUNT(*) FROM bookmarks')).toBe(0)
      expect(k.settings.isFavorite('story', 's1')).toBe(false)
    }
    const rows = server.userRows(server.userId(EMAIL))
    expect(rows.find((r) => r.tbl === 'vocabulary' && r.row_key === 'ephemeral')?.deleted).toBe(true)
    expect(rows.find((r) => r.tbl === 'review_schedules' && r.row_key === 'ephemeral')?.deleted).toBe(true)
    expect(rows.filter((r) => r.tbl === 'review_logs').every((r) => r.deleted)).toBe(true)
  })

  it('conflicting edits: the newest edit wins whichever device pushes first', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const B = await device(server)
    save(A.k, 'resilient', 'kiên cường')
    await A.sync()
    await B.sync()

    A.k.vocab.update(idOf(A.k, 'resilient'), { notes: 'older edit on A' })
    await tick()
    B.k.vocab.update(idOf(B.k, 'resilient'), { notes: 'newer edit on B' })
    await B.sync()
    await A.sync()
    await B.sync()
    expect(words(A.k)[0]?.notes).toBe('newer edit on B')
    expect(words(B.k)[0]?.notes).toBe('newer edit on B')

    B.k.vocab.update(idOf(B.k, 'resilient'), { notes: 'older edit on B' })
    await tick()
    A.k.vocab.update(idOf(A.k, 'resilient'), { notes: 'newest edit on A' })
    await B.sync()
    await A.sync()
    await B.sync()
    expect(words(A.k)[0]?.notes).toBe('newest edit on A')
    expect(words(B.k)[0]?.notes).toBe('newest edit on A')

    // Sửa cục bộ sau bản từ xa vẫn còn sau lần kéo xảy ra trước khi đẩy
    B.k.vocab.update(idOf(B.k, 'resilient'), { notes: 'B remote' })
    await B.sync()
    await tick()
    A.k.vocab.update(idOf(A.k, 'resilient'), { notes: 'A local, newest' })
    await A.k.sync.pull()
    expect(words(A.k)[0]?.notes).toBe('A local, newest')
    await A.sync()
    await B.sync()
    expect(words(B.k)[0]?.notes).toBe('A local, newest')
  })

  it('profile, skills, goals, tutor chats and coach data follow the learner', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    A.k.learner.updateProfile({ displayName: 'Lan', dailyMinutes: 45, onboardingCompleted: true })
    A.k.learner.setSkillLevel({ skill: 'reading', cefr: 'B1', score: 62, source: 'self', estimated: true })
    A.k.learner.saveGoal({
      kind: 'short',
      title: 'IELTS 6.5',
      metric: 'none',
      targetValue: 0,
      targetDate: null,
      status: 'active',
    })
    const conv = A.k.db.run(
      "INSERT INTO tutor_conversations(mode, title, created_at, updated_at) VALUES ('free', 'Chat', 'x', 'x')",
    ).lastInsertRowid
    A.k.db.run("INSERT INTO tutor_messages(conversation_id, role, content, created_at) VALUES (?, 'user', 'Hi', 'x')", [
      conv,
    ])
    A.k.db.run(
      `INSERT INTO coach_sessions(id, started_at, last_active_at, date, start_hour, active_seconds) VALUES ('sess-1', 'a', 'b', '2026-11-05', 8, 600)`,
    )
    await A.sync()
    // B là máy mới cài: hồ sơ mặc định không được ghi đè hồ sơ thật của A
    const B = await device(server)
    await B.sync()
    expect(B.k.learner.profile()).toMatchObject({ displayName: 'Lan', dailyMinutes: 45 })
    expect(B.k.learner.skillLevels().find((s) => s.skill === 'reading')).toMatchObject({ cefr: 'B1', score: 62 })
    expect(B.k.learner.goals().map((g) => g.title)).toEqual(['IELTS 6.5'])
    const msgs = B.k.db.all<{ content: string; conversation_id: number }>('SELECT * FROM tutor_messages')
    expect(msgs).toEqual([
      expect.objectContaining({
        content: 'Hi',
        conversation_id: Number(B.k.db.value('SELECT id FROM tutor_conversations')),
      }),
    ])
    expect(B.k.db.value("SELECT active_seconds FROM coach_sessions WHERE id = 'sess-1'")).toBe(600)
    // Sửa hàng đến từ A vẫn giữ khoá của A trên server
    A.k.db.run("UPDATE coach_sessions SET active_seconds = 900 WHERE id = 'sess-1'")
    await A.sync()
    B.k.db.run("UPDATE coach_sessions SET active_seconds = 1200 WHERE id = 'sess-1'")
    await B.sync()
    await A.sync()
    expect(A.k.db.value("SELECT active_seconds FROM coach_sessions WHERE id = 'sess-1'")).toBe(1200)
    expect(server.userRows(server.userId(EMAIL)).filter((r) => r.tbl === 'coach_sessions')).toHaveLength(1)
  })

  it("a PC used before signing in switches to the account's progress and keeps a backup of what it had", async () => {
    const server = new FakeCloud()
    // Máy văn phòng: tiến độ thật của tài khoản
    const A = await device(server)
    A.k.learner.updateProfile({ displayName: 'Lan', dailyMinutes: 45, onboardingCompleted: true })
    A.k.learner.setSkillLevel({ skill: 'reading', cefr: 'B1', score: 62, source: 'self', estimated: true })
    save(A.k, 'resilient', 'kiên cường')
    A.k.progress.record({ type: 'listening_done', module: 'listening', skill: 'listening', minutes: 12, score: 0.9 })
    await A.sync()
    await tick()

    // Máy ở nhà: học khi chưa có tài khoản (sửa muộn hơn máy văn phòng) rồi mới đăng nhập
    const B = await device(server, {
      beforeSignIn: (k) => {
        k.learner.updateProfile({ displayName: 'Old home name', dailyMinutes: 10, onboardingCompleted: true })
        k.learner.setSkillLevel({ skill: 'reading', cefr: 'A1', score: 10, source: 'self', estimated: true })
        save(k, 'resilient', 'bản cũ ở nhà')
        save(k, 'homeonly', 'chỉ có ở nhà')
        k.progress.record({ type: 'reading_done', module: 'reading', skill: 'reading', minutes: 30 })
        // Bảng chưa đồng bộ (bản nháp code, ISTQB, sách) không có trên tài khoản nên phải giữ nguyên
        k.db.run("INSERT INTO code_drafts(slug, files, updated_at) VALUES ('hello', '[]', '2026-11-01T00:00:00.000Z')")
      },
    })
    const events = joinEvents(B.k)
    await B.sync()

    // Máy nhà giờ giống hệt tài khoản: hồ sơ, kỹ năng, từ, nhật ký học, XP và thống kê ngày
    expect(B.k.learner.profile()).toMatchObject({ displayName: 'Lan', dailyMinutes: 45 })
    expect(B.k.learner.skillLevels().find((s) => s.skill === 'reading')).toMatchObject({ cefr: 'B1', score: 62 })
    expect(words(B.k).map((w) => [w.word_key, w.meaning_vi])).toEqual([['resilient', 'kiên cường']])
    expect(activities(B.k)).toEqual(activities(A.k))
    expect(B.k.progress.totalXp()).toBe(A.k.progress.totalXp())
    expect(dailyStats(B.k)).toEqual(dailyStats(A.k))
    expect(B.k.sync.status().pending).toBe(0)
    expect(B.k.db.value('SELECT slug FROM code_drafts')).toBe('hello')
    expect(B.k.progress.quests().daily.length).toBeGreaterThan(0)

    // Renderer được báo đã thay dữ liệu, kèm bản sao lưu còn đủ dữ liệu cũ của máy nhà
    const join = events.find((e) => e.what === 'join')
    expect(join).toMatchObject({ mode: 'replaced', backup: expect.stringContaining('before-join') })
    const backup = B.k.data.listBackups().find((b) => b.name === join?.backup)
    expect(backup).toBeTruthy()
    expect((await B.k.data.validateBackup(backup!.file)).words).toBe(2)

    // Dữ liệu cũ của máy nhà không lọt lên tài khoản
    const rows = server.userRows(server.userId(EMAIL))
    expect(rows.some((r) => r.tbl === 'vocabulary' && r.row_key === 'homeonly')).toBe(false)
    expect(rows.find((r) => r.tbl === 'user_profile')?.data).toMatchObject({ display_name: 'Lan' })
    await A.sync()
    expect(words(A.k).map((w) => [w.word_key, w.meaning_vi])).toEqual([['resilient', 'kiên cường']])
    expect(activities(A.k)).toEqual(activities(B.k))

    // Sau đó đồng bộ hai chiều như thường
    await tick()
    B.k.learner.updateProfile({ dailyMinutes: 60 })
    save(B.k, 'together', 'cùng nhau')
    await B.sync()
    await A.sync()
    expect(A.k.learner.profile().dailyMinutes).toBe(60)
    expect(words(A.k).map((w) => w.word_key)).toEqual(['resilient', 'together'])
  })

  it("a new (empty) account takes this PC's progress instead of wiping it", async () => {
    const server = new FakeCloud()
    const B = await device(server, {
      beforeSignIn: (k) => {
        k.learner.updateProfile({ displayName: 'Lan', dailyMinutes: 20, onboardingCompleted: true })
        save(k, 'homeonly', 'chỉ có ở nhà')
        k.progress.record({ type: 'reading_done', module: 'reading', skill: 'reading', minutes: 15 })
      },
    })
    const before = activities(B.k)
    const events = joinEvents(B.k)
    await B.sync()

    expect(events.find((e) => e.what === 'join')).toMatchObject({ mode: 'uploaded', backup: null })
    expect(words(B.k).map((w) => w.word_key)).toEqual(['homeonly'])
    expect(activities(B.k)).toEqual(before)
    expect(B.k.data.listBackups().some((b) => b.name.includes('before-join'))).toBe(false)
    // Máy thứ hai nhận đủ tiến độ đó
    const C = await device(server)
    await C.sync()
    expect(words(C.k).map((w) => w.word_key)).toEqual(['homeonly'])
    expect(activities(C.k)).toEqual(before)
    expect(C.k.learner.profile()).toMatchObject({ displayName: 'Lan', dailyMinutes: 20 })
  })

  it('progress made after signing in is kept even when the first sync failed', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    save(A.k, 'resilient', 'kiên cường')
    await A.sync()
    const B = await device(server, { beforeSignIn: (k) => void save(k, 'oldhome', 'trước khi đăng nhập') })
    // Lần đồng bộ đầu lỗi mạng, người học vẫn học tiếp trên máy
    server.down = true
    await expect(B.sync()).rejects.toMatchObject({ ipc: { code: 'cloud_network' } })
    save(B.k, 'aftersignin', 'sau khi đăng nhập')
    B.k.progress.record({ type: 'speaking_done', module: 'speaking', skill: 'speaking', minutes: 9 })
    const studied = activities(B.k).filter((a) => a.includes('speaking'))
    expect(studied).toHaveLength(1)
    server.down = false
    await B.sync()

    // Phần học trước khi đăng nhập được thay, phần sau khi đăng nhập ở lại và lên tài khoản
    expect(words(B.k).map((w) => w.word_key)).toEqual(['aftersignin', 'resilient'])
    expect(activities(B.k).filter((a) => a.includes('speaking'))).toEqual(studied)
    await A.sync()
    expect(words(A.k).map((w) => w.word_key)).toEqual(['aftersignin', 'resilient'])
    expect(activities(A.k).filter((a) => a.includes('speaking'))).toEqual(studied)
    expect(dailyStats(A.k)).toEqual(dailyStats(B.k))
  })

  it('closing the app before the first sync finished never uploads the pre-sign-in data', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    save(A.k, 'resilient')
    await A.sync()
    const B = await device(server, { beforeSignIn: (k) => void save(k, 'oldhome') })
    server.down = true
    await expect(B.sync()).rejects.toBeTruthy()
    server.down = false
    expect(B.k.sync.status().pending).toBeGreaterThan(0)
    await B.k.sync.flushBeforeQuit(500)
    const rows = server.userRows(server.userId(EMAIL))
    expect(rows.some((r) => r.row_key === 'oldhome')).toBe(false)
    await B.sync()
    expect(words(B.k).map((w) => w.word_key)).toEqual(['resilient'])
  })

  it('joining pulls every account row even when the server returns short pages', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const list = Array.from({ length: 23 }, (_, i) => `word${String(i).padStart(2, '0')}`)
    for (const w of list) save(A.k, w)
    await A.sync()
    server.maxRows = 7
    const B = await device(server, { beforeSignIn: (k) => void save(k, 'guest') })
    await B.sync()
    expect(words(B.k).map((w) => w.word_key)).toEqual(list)
    save(A.k, 'later')
    await A.sync()
    await B.sync()
    expect(words(B.k).map((w) => w.word_key)).toEqual(['later', ...list])
  })

  it('switching accounts on one PC shows only the signed-in account, and switching back restores it', async () => {
    const server = new FakeCloud()
    const OTHER = 'minh@example.com'
    const P = await device(server)
    save(P.k, 'mine', 'của tôi')
    P.k.progress.record({ type: 'listening_done', module: 'listening', skill: 'listening', minutes: 11 })
    await P.sync()
    const mine = activities(P.k)
    const mineStats = dailyStats(P.k)

    // Máy khác học bằng tài khoản thứ hai
    const Q = await device(server, { email: OTHER })
    save(Q.k, 'other', 'của Minh')
    Q.k.progress.record({ type: 'reading_done', module: 'reading', skill: 'reading', minutes: 25 })
    await Q.sync()

    await P.call('cloud:signOut')
    await tick()
    await signIn(P, server, OTHER)
    await P.sync()
    expect(words(P.k).map((w) => w.word_key)).toEqual(['other'])
    expect(activities(P.k)).toEqual(activities(Q.k))

    await P.call('cloud:signOut')
    await tick()
    await signIn(P, server, EMAIL)
    await P.sync()
    expect(words(P.k).map((w) => [w.word_key, w.meaning_vi])).toEqual([['mine', 'của tôi']])
    expect(activities(P.k)).toEqual(mine)
    expect(dailyStats(P.k)).toEqual(mineStats)
    // Hai tài khoản không lẫn dữ liệu của nhau trên server
    const keys = (email: string) =>
      server
        .userRows(server.userId(email))
        .filter((r) => r.tbl === 'vocabulary')
        .map((r) => r.row_key)
    expect(keys(EMAIL)).toEqual(['mine'])
    expect(keys(OTHER)).toEqual(['other'])
  })

  it('an interrupted first sync still lets the account win on the next try', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    A.k.learner.updateProfile({ displayName: 'Lan', onboardingCompleted: true })
    await A.sync()
    await tick()
    const B = await device(server, {
      beforeSignIn: (k) => k.learner.updateProfile({ displayName: 'Home', onboardingCompleted: true }),
    })
    server.down = true
    await expect(B.sync()).rejects.toMatchObject({ ipc: { code: 'cloud_network' } })
    server.down = false
    await B.sync()
    expect(B.k.learner.profile().displayName).toBe('Lan')
    await A.sync()
    expect(A.k.learner.profile().displayName).toBe('Lan')
  })

  it("a fresh install's placeholder profile in the account never replaces a real one when joining", async () => {
    const server = new FakeCloud()
    const A = await device(server)
    await A.sync()
    const B = await device(server, {
      beforeSignIn: (k) => k.learner.updateProfile({ displayName: 'Lan', dailyMinutes: 30, onboardingCompleted: true }),
    })
    await B.sync()
    expect(B.k.learner.profile()).toMatchObject({ displayName: 'Lan', dailyMinutes: 30 })
    await A.sync()
    expect(A.k.learner.profile()).toMatchObject({ displayName: 'Lan', dailyMinutes: 30 })
  })

  it('applies rows written by the server bot / PWA (device_id null, own key prefix)', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    save(A.k, 'resilient')
    await A.sync()
    const uid = server.userId(EMAIL)
    const at = new Date(Date.now() + 1000).toISOString()
    server.serverWrite(uid, {
      tbl: 'review_logs',
      row_key: 'tg:4d1c',
      data: {
        word_key: 'resilient',
        rating: 3,
        state_before: 'new',
        elapsed_days: 0,
        scheduled_days: 2,
        duration_ms: 0,
        reviewed_at: at,
      },
      client_updated_at: at,
    })
    server.serverWrite(uid, {
      tbl: 'review_schedules',
      row_key: 'resilient',
      data: { word_key: 'resilient', state: 'review', due_at: '2026-12-01T00:00:00.000Z', reps: 1, scheduled_days: 2 },
      client_updated_at: at,
    })
    server.serverWrite(uid, { tbl: 'unknown_future_table', row_key: 'x', data: { a: 1 } })
    server.serverWrite(uid, { tbl: 'review_logs', row_key: 'web:orphan', data: { word_key: 'missing', rating: 1 } })
    await A.sync()
    expect(schedule(A.k, 'resilient')).toMatchObject({ state: 'review', due_at: '2026-12-01T00:00:00.000Z', reps: 1 })
    expect(A.k.db.all('SELECT rating, vocab_id FROM review_logs')).toEqual([
      { rating: 3, vocab_id: idOf(A.k, 'resilient') },
    ])
    expect(A.k.sync.pendingCount()).toBe(0)
  })

  it('never uploads secrets, settings, AI config or the Telegram chat memory', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    await A.call('ai:setKey', { provider: 'gemini', key: GEMINI_KEY })
    await A.call('ai:updateConfig', { tutorStyle: 'strict' })
    A.k.keys.set('telegram', BOT_TOKEN)
    await A.call('settings:update', { theme: 'light' })
    A.k.db.run(
      "INSERT INTO telegram_messages(chat_id, role, content, created_at) VALUES ('1', 'user', 'secret chat', 'x')",
    )
    save(A.k, 'resilient')
    await A.sync()
    A.k.settings.setFlag('somethingNew', 'x')
    await A.call('ai:updateConfig', { tutorStyle: 'friendly' })
    await A.sync()
    // Khoá và cài đặt chỉ nằm trong dòng cấu hình của tài khoản; mọi dòng dữ liệu khác không chứa chúng
    const all = [...server.rows.values()]
    const data = all.filter((r) => r.tbl !== CONFIG_TABLE)
    const dump =
      JSON.stringify(data) + JSON.stringify(server.pushes.map((p) => p.rows.filter((r) => r.tbl !== CONFIG_TABLE)))
    expect(dump).not.toContain(GEMINI_KEY)
    expect(dump).not.toContain(BOT_TOKEN)
    expect(JSON.stringify(all)).not.toContain('secret chat')
    for (const s of server.sessions) expect(JSON.stringify(all)).not.toContain(s.refresh)
    const tables = new Set(data.map((r) => r.tbl))
    for (const t of tables) expect(SYNC_TABLE_MAP.has(t), t).toBe(true)
    for (const t of NEVER_SYNCED) expect(tables.has(t), t).toBe(false)
    const cfg = all.filter((r) => r.tbl === CONFIG_TABLE)
    expect(cfg.map((r) => r.row_key)).toEqual([CONFIG_KEY])
  })

  it('carries settings and AI keys to another PC on sign-in, then keeps them in step', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    await A.call('ai:setKey', { provider: 'gemini', key: GEMINI_KEY })
    await A.call('ai:updateConfig', { tutorStyle: 'strict', geminiModel: 'gemini-3.5-flash-lite' })
    A.k.keys.set('telegram', BOT_TOKEN)
    await A.call('settings:update', { theme: 'light', dailyGoalXp: 120 })
    await A.sync()

    // Máy mới: chỉ đăng nhập là có lại khoá, model, giao diện
    const B = await device(server)
    expect(B.k.keys.get('gemini')).toBeNull()
    await B.sync()
    expect(B.k.keys.get('gemini')).toBe(GEMINI_KEY)
    expect(B.k.keys.get('telegram')).toBe(BOT_TOKEN)
    expect(B.k.settings.get()).toMatchObject({ theme: 'light', dailyGoalXp: 120 })
    const ai = B.k.db.get<{ tutor_style: string; gemini_model: string }>('SELECT * FROM ai_settings WHERE id = 1')
    expect(ai).toMatchObject({ tutor_style: 'strict', gemini_model: 'gemini-3.5-flash-lite' })
    expect(B.k.cloud.status().signedIn).toBe(true)

    // Đổi trên máy B thì máy A nhận ở lượt đồng bộ sau
    await tick(10)
    await B.call('settings:update', { theme: 'dark' })
    await B.sync()
    await A.sync()
    expect(A.k.settings.get().theme).toBe('dark')
    // Không đổi gì thì không đẩy lại
    const before = server.pushes.length
    await A.sync()
    expect(server.pushes.filter((p, i) => i >= before && p.rows.some((r) => r.tbl === CONFIG_TABLE))).toHaveLength(0)
  })

  it('pushes in batches of at most 500 rows and pulls in pages', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    // Lưu từng từ thay vì import: import hàng loạt không cấp XP/hoạt động mà ở đây cần các hàng đó
    for (let i = 0; i < 300; i++) save(A.k, `word${i}`, `nghĩa ${i}`)
    await A.sync()
    const fromA = server.pushes.filter((p) => p.device === A.k.cloud.status().deviceId)
    expect(fromA.length).toBeGreaterThan(1)
    for (const p of fromA) expect(p.rows.length).toBeLessThanOrEqual(PUSH_BATCH)
    const total = server.userRows(server.userId(EMAIL)).length
    expect(total).toBeGreaterThan(1000)
    const B = await device(server)
    server.requests.length = 0
    await B.sync()
    expect(server.requests.filter((r) => r.path === '/rest/v1/sync_rows').length).toBeGreaterThanOrEqual(2)
    expect(server.requests.find((r) => r.path === '/rest/v1/sync_rows')?.url).toBe(
      '/rest/v1/sync_rows?select=*&seq=gt.0&order=seq&limit=1000',
    )
    expect(words(B.k)).toHaveLength(300)
    expect(B.k.vocab.dueCount()).toBe(A.k.vocab.dueCount())
    // Thành tựu được suy ra: mở trên B từ lịch sử đã gộp, không bao giờ đồng bộ
    expect(B.k.db.value("SELECT COUNT(*) FROM achievements WHERE key = 'word-collector'")).toBe(1)
    expect(server.userRows(server.userId(EMAIL)).some((r) => r.tbl === 'achievements')).toBe(false)
  }, 60_000)

  it('is offline-safe: keeps changes, reports the error, catches up later', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    await A.sync()
    save(A.k, 'offline')
    server.down = true
    await expect(A.sync()).rejects.toMatchObject({ ipc: { code: 'cloud_network' } })
    const st = await A.call<SyncStatusView>('sync:status')
    expect(st.lastError).toMatch(/Internet/)
    expect(st.pending).toBeGreaterThan(0)
    expect(st.running).toBe(false)
    server.down = false
    const ok = await A.sync()
    expect(ok).toMatchObject({ lastError: null, pending: 0 })
    expect(server.userRows(server.userId(EMAIL)).some((r) => r.row_key === 'offline')).toBe(true)
  })

  it('"delete all cloud data" wipes the account on the server, signs out and stops capture', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    save(A.k, 'resilient')
    await A.sync()
    await A.call('cloud:createBackup')
    const uid = server.userId(EMAIL)
    const st = await A.call<{ signedIn: boolean }>('cloud:deleteMyData')
    expect(st.signedIn).toBe(false)
    expect(server.userRows(uid)).toHaveLength(0)
    expect([...server.devices.values()].filter((d) => d.user_id === uid)).toHaveLength(0)
    expect([...server.objects.keys()].filter((k) => k.includes(uid))).toHaveLength(0)
    expect(A.k.sync.status()).toMatchObject({ active: false, pending: 0, signedIn: false })
    save(A.k, 'after')
    expect(A.k.sync.pendingCount()).toBe(0)
    expect(words(A.k)).toHaveLength(2)
  })
})

describe('cloud backups', () => {
  it('creates, lists (newest first), keeps the last 20 and deletes', async () => {
    const server = new FakeCloud()
    let t = Date.parse('2026-11-05T08:00:00.000Z')
    const A = await device(server, { now: () => new Date(t) })
    save(A.k, 'resilient')
    const uid = server.userId(EMAIL)
    const first = await A.call<{ name: string; sizeBytes: number }>('cloud:createBackup')
    expect(first.name).toBe('lingua-quest-2026-11-05-08-00-00.sqlite')
    expect(server.objects.has(`backups/${uid}/${first.name}`)).toBe(true)
    for (let i = 0; i < 21; i++) {
      t += 60_000
      await A.call('cloud:createBackup')
    }
    const list = await A.call<{ name: string; sizeBytes: number }[]>('cloud:backups')
    expect(list).toHaveLength(20)
    expect(list[0]?.name).toBe('lingua-quest-2026-11-05-08-21-00.sqlite')
    expect(list.some((b) => b.name === first.name)).toBe(false)
    expect(list[0]?.sizeBytes).toBeGreaterThan(1000)
    const after = await A.call<{ name: string }[]>('cloud:deleteBackup', { name: list[0]!.name })
    expect(after).toHaveLength(19)
    await expect(A.call('cloud:deleteBackup', { name: '../other/x.sqlite' })).rejects.toMatchObject({
      ipc: { code: 'invalid_input' },
    })
    expect(A.k.sync.status().lastCloudBackupAt).toBe(new Date(t).toISOString())
  })

  it('daily automatic cloud backup runs once a day when enabled', async () => {
    const server = new FakeCloud()
    let t = Date.parse('2026-11-05T08:00:00.000Z')
    const A = await device(server, { now: () => new Date(t) })
    save(A.k, 'resilient')
    expect(await A.k.cloudBackups.maybeDailyBackup()).toBeNull()
    await A.call('sync:settings', { dailyCloudBackup: true })
    expect(await A.k.cloudBackups.maybeDailyBackup()).not.toBeNull()
    t += 3600_000
    expect(await A.k.cloudBackups.maybeDailyBackup()).toBeNull()
    t += 24 * 3600_000
    expect(await A.k.cloudBackups.maybeDailyBackup()).not.toBeNull()
    expect(await A.call<unknown[]>('cloud:backups')).toHaveLength(2)
  })

  it('restores a validated cloud backup with a safety copy and relaunch; the restored copy re-syncs cleanly', async () => {
    const server = new FakeCloud()
    const dir = tempDir()
    const A = await device(server, { persistent: true, dir })
    save(A.k, 'before')
    A.k.progress.record({ type: 'reading_done', module: 'reading', skill: 'reading', minutes: 5 })
    await A.sync()
    const backup = await A.call<{ name: string }>('cloud:createBackup')
    save(A.k, 'after-backup')
    A.k.progress.record({ type: 'listening_done', module: 'listening', skill: 'listening', minutes: 4 })
    await A.sync()
    const oldDevice = A.k.cloud.status().deviceId
    const serverActivity = server
      .userRows(server.userId(EMAIL))
      .filter((r) => r.tbl === 'activity_log' && !r.deleted).length

    await A.call('cloud:restoreBackup', { name: backup.name })
    await tick(400)
    expect(A.relaunched).toHaveLength(1)
    expect(A.k.data.listBackups().some((b) => b.name.includes('-pre-restore-'))).toBe(true)
    expect(fs.existsSync(path.join(dir, 'sync-rekey.flag'))).toBe(true)
    expect(fs.readdirSync(path.join(dir, 'cache', 'cloud-restore'))).toHaveLength(0)

    // "Khởi động lại": database khôi phục có định danh đồng bộ mới và bắt kịp từ đám mây
    const A2 = await device(server, { persistent: true, dir })
    expect(fs.existsSync(path.join(dir, 'sync-rekey.flag'))).toBe(false)
    expect(words(A2.k).map((w) => w.word_key)).toEqual(['before'])
    expect(A2.k.cloud.status().deviceId).not.toBe(oldDevice)
    await A2.sync()
    expect(words(A2.k).map((w) => w.word_key)).toEqual(['after-backup', 'before'])
    expect(activities(A2.k)).toHaveLength(serverActivity)
    expect(new Set(activities(A2.k)).size).toBe(serverActivity)
    expect(server.userRows(server.userId(EMAIL)).filter((r) => r.tbl === 'activity_log' && !r.deleted)).toHaveLength(
      serverActivity,
    )
  })

  it('rejects a corrupt cloud backup without touching the database', async () => {
    const server = new FakeCloud()
    const dir = tempDir()
    const A = await device(server, { persistent: true, dir })
    save(A.k, 'keep')
    const uid = server.userId(EMAIL)
    server.objects.set(`backups/${uid}/lingua-quest-broken.sqlite`, {
      bytes: new TextEncoder().encode('definitely not sqlite'),
      created_at: new Date().toISOString(),
    })
    await expect(A.call('cloud:restoreBackup', { name: 'lingua-quest-broken.sqlite' })).rejects.toMatchObject({
      ipc: { code: 'invalid_backup' },
    })
    await tick(400)
    expect(A.relaunched).toHaveLength(0)
    expect(words(A.k).map((w) => w.word_key)).toEqual(['keep'])
    expect(fs.existsSync(path.join(dir, 'sync-rekey.flag'))).toBe(false)
  })
})

// Tiến độ ISTQB của một máy, không kèm id cục bộ, để so giữa các máy
const istqb = (k: Kernel) => ({
  attempts: k.db.all('SELECT id, status, score, submitted_at, data FROM istqb_attempts ORDER BY id'),
  questions: k.db.all('SELECT id, version, data FROM istqb_questions ORDER BY id, version'),
  events: k.db.all(
    'SELECT qid, qversion, status, note, created_at FROM istqb_question_events ORDER BY created_at, note',
  ),
  reports: k.db.all('SELECT kind, subject, version, data FROM istqb_reports ORDER BY kind, subject, version'),
  checks: k.db.all(
    `SELECT r.kind, r.subject, r.version, c.attempt_id, c.item_index, c.chosen FROM istqb_check_answers c
     JOIN istqb_reports r ON r.id = c.report_id ORDER BY c.created_at, c.chosen`,
  ),
  terms: k.db.all(
    'SELECT slug, direction, chosen, correct, created_at FROM istqb_term_answers ORDER BY created_at, slug',
  ),
  tutor: k.db.all('SELECT thread, role, text, created_at FROM istqb_tutor_messages ORDER BY created_at, thread, role'),
})

// Học ISTQB như người học: bài thi đã nộp, báo cáo, luyện thuật ngữ, hỏi gia sư, câu tự thêm
async function studyIstqb(k: Kernel, label: string) {
  const svc = new IstqbService(k)
  const exam = svc.start({ mode: 'standard', nonNative: false })
  exam.questions.slice(0, 5).forEach((q, i) =>
    svc.answer({
      attemptId: exam.attemptId,
      index: i,
      given: q.options.slice(0, q.select).map((o) => o.key),
      marked: false,
      timeSec: 30,
      elapsedSec: 30 * (i + 1),
    }),
  )
  svc.submit({ attemptId: exam.attemptId, elapsedSec: 300 })
  const report = await svc.report({ kind: 'attempt', attemptIds: [exam.attemptId] })
  const gloss = new GlossaryService(k)
  const q = gloss.quiz({ count: 1 })[0]!
  gloss.answer({ qid: q.qid, optionId: q.options[0]!.id })
  const now = k.now().toISOString()
  k.db.run(
    "INSERT INTO istqb_questions (id, version, source, official, lo, data, created_at) VALUES (?, 1, 'manual', 0, 'FL-1.1.1', '{}', ?)",
    [`${label}-q-${Math.random().toString(16).slice(2, 10)}`, now],
  )
  k.db.run(
    "INSERT INTO istqb_question_events (qid, qversion, status, actor, note, created_at) VALUES ('B-001', 1, 'approved', 'user', ?, ?)",
    [label, now],
  )
  k.db.run(
    "INSERT INTO istqb_tutor_messages (thread, role, text, source, created_at) VALUES (?, 'user', ?, 'test', ?)",
    [`${label}-thread`, `câu hỏi của ${label}`, now],
  )
  k.db.run(
    "INSERT INTO istqb_check_answers (report_id, attempt_id, item_index, lo, chosen, correct, created_at) VALUES (?, ?, 0, 'FL-1.1.1', ?, 1, ?)",
    [report.id, exam.attemptId, label, now],
  )
  return exam.attemptId
}

// Học ISTQB trên bản cũ: bảng ISTQB chưa đồng bộ nên không có gì vào outbox
async function studyIstqbOnOldVersion(k: Kernel, label: string) {
  k.sync.setState('suppress', '1')
  try {
    await studyIstqb(k, label)
  } finally {
    k.db.run("DELETE FROM sync_state WHERE key IN ('suppress', 'sync_tables')")
  }
}

describe('sync – ISTQB progress', () => {
  it('exams, reports, term drills, tutor chats and added questions follow the account to another PC', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    await studyIstqb(A.k, 'office')
    await A.sync()
    const B = await device(server)
    await B.sync()
    const mine = istqb(A.k)
    expect(mine.attempts).toHaveLength(1)
    expect(mine.checks).toHaveLength(1)
    expect(istqb(B.k)).toEqual(mine)

    // Học tiếp ở máy thứ hai rồi quay lại máy đầu
    await tick()
    await studyIstqb(B.k, 'home')
    await B.sync()
    await A.sync()
    expect(istqb(A.k).attempts).toHaveLength(2)
    expect(istqb(A.k)).toEqual(istqb(B.k))
    expect(A.k.sync.status().pending).toBe(0)
    expect(B.k.sync.status().pending).toBe(0)
  })

  it('an exam in progress follows the account, and a submitted exam can never be changed by the server', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const svc = new IstqbService(A.k)
    const exam = svc.start({ mode: 'standard', nonNative: false })
    await A.sync()
    const B = await device(server)
    await B.sync()
    expect(B.k.db.value('SELECT status FROM istqb_attempts WHERE id = ?', [exam.attemptId])).toBe('in_progress')

    svc.submit({ attemptId: exam.attemptId, elapsedSec: 60 })
    await A.sync()
    await B.sync()
    const submitted = istqb(A.k).attempts
    expect(istqb(B.k).attempts).toEqual(submitted)
    expect((submitted[0] as { status: string }).status).toBe('submitted')

    // Bản "mới hơn" trên server muốn mở lại rồi xoá bài đã nộp: máy giữ nguyên, đồng bộ không lỗi
    const uid = server.userId(EMAIL)
    const row = server.userRows(uid).find((r) => r.tbl === 'istqb_attempts')!
    server.serverWrite(uid, {
      tbl: 'istqb_attempts',
      row_key: row.row_key,
      data: { ...(row.data as Record<string, unknown>), status: 'in_progress', score: 0 },
      client_updated_at: new Date(Date.now() + 60_000).toISOString(),
    })
    await B.sync()
    expect(istqb(B.k).attempts).toEqual(submitted)
    server.serverWrite(uid, {
      tbl: 'istqb_attempts',
      row_key: row.row_key,
      data: {},
      deleted: true,
      client_updated_at: new Date(Date.now() + 120_000).toISOString(),
    })
    await B.sync()
    await A.sync()
    expect(istqb(B.k).attempts).toEqual(submitted)
    expect(istqb(A.k).attempts).toEqual(submitted)
    expect(() => B.k.db.run('UPDATE istqb_attempts SET score = 0 WHERE id = ?', [exam.attemptId])).toThrow(/immutable/)
  })

  it("signing in on a PC with its own ISTQB history switches to the account's, keeps a backup and the guards", async () => {
    const server = new FakeCloud()
    const A = await device(server)
    await studyIstqb(A.k, 'office')
    await A.sync()
    // Máy nhà học ISTQB khi chưa có tài khoản rồi mới đăng nhập
    // Nhãn không trùng chữ nào trong ngân hàng câu (có câu nhắc "guests"), để bài thi của máy A không làm test báo nhầm
    const guest = 'guestpc-x7q'
    let guestAttempt = ''
    const B = await device(server, {
      beforeSignIn: async (k) => {
        guestAttempt = await studyIstqb(k, guest)
      },
    })
    expect(istqb(B.k).tutor).toHaveLength(1)
    const events = joinEvents(B.k)
    await B.sync()

    expect(events.find((e) => e.what === 'join')).toMatchObject({ mode: 'replaced' })
    expect(istqb(B.k)).toEqual(istqb(A.k))
    const onServer = server.userRows(server.userId(EMAIL)).map((r) => JSON.stringify(r))
    expect(onServer.some((r) => r.includes(guest) || r.includes(guestAttempt))).toBe(false)
    // Trigger chỉ-thêm và khoá bài đã nộp vẫn còn sau khi thay dữ liệu
    expect(() => B.k.db.run('DELETE FROM istqb_reports')).toThrow(/append-only/)
    expect(() => B.k.db.run('DELETE FROM istqb_term_answers')).toThrow(/append-only/)
    expect(() => B.k.db.run("UPDATE istqb_attempts SET score = 0 WHERE status = 'submitted'")).toThrow(/immutable/)
  })

  it('a PC that synced before ISTQB was synced uploads its history once and pulls what the other PC already has', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const B = await device(server)
    await A.sync()
    await B.sync()
    // Máy B còn bản cũ: học ISTQB mà không đẩy, và kéo qua các dòng ISTQB của máy A mà bỏ qua chúng
    await studyIstqbOnOldVersion(B.k, 'old-home')
    await tick()
    await studyIstqb(A.k, 'office')
    await A.sync()
    B.k.sync.setState('cursor', server.seq)

    // Lên bản mới: B đưa lịch sử ISTQB lên và nhận phần của A
    await B.sync()
    expect(istqb(B.k).attempts).toHaveLength(2)
    expect(
      istqb(B.k)
        .tutor.map((t) => (t as { thread: string }).thread)
        .sort(),
    ).toEqual(['office-thread', 'old-home-thread'])
    await A.sync()
    expect(istqb(A.k)).toEqual(istqb(B.k))
    // Chỉ bù một lần
    const pushes = server.pushes.length
    await B.sync()
    expect(server.pushes.length).toBe(pushes)
    expect(JSON.parse(B.k.sync.getState('sync_tables') ?? '[]')).toEqual(
      expect.arrayContaining(['istqb_attempts', 'istqb_tutor_messages']),
    )
  })

  it('large rows are pushed in batches that stay under the size limit', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    await A.sync()
    const big = 'x'.repeat(Math.floor(PUSH_MAX_CHARS / 3))
    for (let i = 0; i < 7; i++)
      A.k.db.run(
        "INSERT INTO istqb_tutor_messages (thread, role, text, source, created_at) VALUES ('t', 'user', ?, 'test', ?)",
        [`${i}${big}`, new Date().toISOString()],
      )
    const before = server.pushes.length
    await A.sync()
    const batches = server.pushes.slice(before)
    expect(batches.length).toBeGreaterThanOrEqual(3)
    for (const b of batches) expect(JSON.stringify(b.rows).length).toBeLessThan(PUSH_MAX_CHARS + 1000)
    expect(batches.flatMap((b) => b.rows).filter((r) => r.tbl === 'istqb_tutor_messages')).toHaveLength(7)
    const B = await device(server)
    await B.sync()
    expect(B.k.db.value('SELECT COUNT(*) FROM istqb_tutor_messages')).toBe(7)
  })
  it('imported and official sample questions sync to the learner own account and reach their other devices', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    const now = new Date().toISOString()
    // Câu nhập từ ảnh của người học (riêng) và một câu tự soạn thường
    A.k.db.run(
      "INSERT INTO istqb_questions (id, version, source, official, lo, data, created_at) VALUES ('img-1234abcd', 1, 'image-import', 0, 'FL-1.1.1', '{\"private\":true}', ?)",
      [now],
    )
    A.k.db.run(
      "INSERT INTO istqb_question_events (qid, qversion, status, actor, note, created_at) VALUES ('img-1234abcd', 1, 'approved', 'user', 'mine', ?)",
      [now],
    )
    // Hội thoại hỏi thêm về câu nhập riêng, và một hội thoại thường
    A.k.db.run(
      "INSERT INTO istqb_tutor_messages (thread, role, text, source, context, created_at) VALUES ('t-private', 'user', 'Secret question chat', 'rules', '{\"questionId\":\"img-1234abcd\",\"version\":1}', ?)",
      [now],
    )
    A.k.db.run(
      "INSERT INTO istqb_tutor_messages (thread, role, text, source, created_at) VALUES ('t-private', 'tutor', 'Secret answer', 'ai', ?)",
      [now],
    )
    A.k.db.run(
      "INSERT INTO istqb_tutor_messages (thread, role, text, source, created_at) VALUES ('t-public', 'user', 'Public chat', 'rules', ?)",
      [now],
    )
    const svc = new IstqbService(A.k)
    const exam = svc.start({ mode: 'standard', nonNative: false })
    // Câu đầu của bài là câu nhập riêng
    A.k.db.run(
      "UPDATE istqb_attempts SET data = json_set(data, '$.items[0].source', 'image-import', '$.items[0].stem', 'Secret stem') WHERE id = ?",
      [exam.attemptId],
    )
    svc.submit({ attemptId: exam.attemptId, elapsedSec: 60 })
    const full = A.k.db.value<string>('SELECT data FROM istqb_attempts WHERE id = ?', [exam.attemptId])!
    await A.sync()

    const rows = server.userRows(server.userId(EMAIL))
    expect(rows.some((r) => r.tbl === 'istqb_questions')).toBe(true)
    expect(rows.some((r) => r.tbl === 'istqb_question_events')).toBe(true)
    expect(rows.filter((r) => r.tbl === 'istqb_tutor_messages')).toHaveLength(3)

    // Máy khác của cùng tài khoản nhận đủ câu nhập riêng, hội thoại và bài thi nguyên văn
    const B = await device(server)
    await B.sync()
    expect(B.k.db.value("SELECT COUNT(*) FROM istqb_questions WHERE id = 'img-1234abcd'")).toBe(1)
    expect(B.k.db.value("SELECT COUNT(*) FROM istqb_tutor_messages WHERE thread = 't-private'")).toBe(2)
    expect(B.k.db.value<string>('SELECT data FROM istqb_attempts WHERE id = ?', [exam.attemptId])).toBe(full)

    // Máy đã nhập vẫn giữ đầy đủ khi đồng bộ lại hay đăng nhập lại
    await A.sync()
    expect(A.k.db.value('SELECT data FROM istqb_attempts WHERE id = ?', [exam.attemptId])).toBe(full)
    A.k.db.run('DELETE FROM sync_state WHERE key = ?', ['active'])
    await A.sync()
    expect(A.k.db.value('SELECT data FROM istqb_attempts WHERE id = ?', [exam.attemptId])).toBe(full)
    expect(A.k.db.value("SELECT COUNT(*) FROM istqb_questions WHERE id = 'img-1234abcd'")).toBe(1)
    expect(A.k.db.value("SELECT COUNT(*) FROM istqb_question_events WHERE qid = 'img-1234abcd'")).toBe(1)
    expect(A.k.db.value("SELECT COUNT(*) FROM istqb_tutor_messages WHERE thread = 't-private'")).toBe(2)
  })
})

describe('reset learning progress per mode and delete account', () => {
  // Một lần làm ISTQB như module ghi: dòng activity_log có module 'istqb'
  const istqbActivity = (k: Kernel, title: string) =>
    k.db.run(
      `INSERT INTO activity_log(module, action, title, ref, skill, minutes, xp, date, created_at, score)
       VALUES ('istqb', 'istqb_exam', ?, ?, NULL, 30, 0, '2026-12-01', '2026-12-01T08:00:00.000Z', 0.7)`,
      [title, title],
    )
  const istqbRows = (k: Kernel) => Number(k.db.value("SELECT COUNT(*) FROM activity_log WHERE module = 'istqb'"))

  it('clears only the chosen mode, on this PC, on the server and on the other PCs', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    save(A.k, 'keepme')
    istqbActivity(A.k, 'mock 1')
    await A.sync()
    const B = await device(server)
    await B.sync()
    expect(istqbRows(B.k)).toBe(1)

    const res = await B.call<{ cloud: boolean; localRows: number }>('data:resetMode', { mode: 'istqb' })
    expect(res.cloud).toBe(true)
    expect(istqbRows(B.k)).toBe(0)
    expect(words(B.k).map((w) => w.word_key)).toEqual(['keepme'])
    const uid = server.userId(EMAIL)
    const live = server.userRows(uid).filter((r) => !r.deleted)
    expect(live.some((r) => r.tbl === 'activity_log' && r.data.module === 'istqb')).toBe(false)
    expect(live.some((r) => r.tbl === 'vocabulary')).toBe(true)

    // Máy kia kéo về dấu xoá và tự xoá theo; tiếng Anh còn nguyên
    await A.sync()
    expect(istqbRows(A.k)).toBe(0)
    expect(words(A.k).map((w) => w.word_key)).toEqual(['keepme'])

    // Xoá tiếng Anh: từ vựng mất ở cả hai máy, không đẩy ngược lên
    await A.call('data:resetMode', { mode: 'english' })
    expect(words(A.k)).toEqual([])
    await B.sync()
    expect(words(B.k)).toEqual([])
    await A.sync()
    expect(server.userRows(uid).filter((r) => !r.deleted && r.tbl === 'vocabulary')).toHaveLength(0)
  })

  it('does not touch this PC when the server cannot be reached', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    istqbActivity(A.k, 'mock 1')
    await A.sync()
    server.down = true
    await expect(A.call('data:resetMode', { mode: 'istqb' })).rejects.toBeTruthy()
    expect(istqbRows(A.k)).toBe(1)
  })

  it('works offline-only when not signed in', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    istqbActivity(A.k, 'mock 1')
    await A.call('cloud:signOut')
    const res = await A.call<{ cloud: boolean }>('data:resetMode', { mode: 'istqb' })
    expect(res.cloud).toBe(false)
    expect(istqbRows(A.k)).toBe(0)
  })

  it('"delete account" calls the server, wipes this PC, signs out and relaunches', async () => {
    const server = new FakeCloud()
    const A = await device(server)
    save(A.k, 'gone')
    istqbActivity(A.k, 'mock 1')
    await A.sync()
    await A.call('cloud:deleteAccount')
    expect(server.requests.some((r) => r.path === '/functions/v1/account')).toBe(true)
    expect(words(A.k)).toEqual([])
    expect(istqbRows(A.k)).toBe(0)
    expect(A.k.cloud.isSignedIn()).toBe(false)
    // Cấu hình máy chủ vẫn giữ để đăng nhập lại được
    expect(A.k.cloud.config()).not.toBeNull()
    await new Promise((r) => setTimeout(r, 400))
    expect(A.relaunched.length).toBe(1)
  })
})
