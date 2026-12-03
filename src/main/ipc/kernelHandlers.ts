// IPC cho các dịch vụ kernel; hành động riêng của Electron đi qua HostBridge
import fs from 'node:fs'
import path from 'node:path'
import type { AppSettings, DiagnosticsInfo, UpdateStatus } from '@shared/types'
import { USER_PROVIDERS } from '@shared/types'
import { currentSchemaVersion } from '../db/migrations'
import type { Kernel } from '../kernel'
import { TtsCache } from '../kernel/ai/ttsCache'
import { norm } from '../kernel/search/search'
import { registerCloudHandlers, restoreDatabaseFrom } from './cloudHandlers'
import { UserError, type IpcRouter } from './router'
import { registerTelegramHandlers } from './telegramHandlers'

// Thao tác riêng của Electron (hộp thoại, shell, thông báo) qua cầu nối để handler test được không cần Electron
export interface HostBridge {
  version: string
  versions: { electron: string; chrome: string; node: string }
  saveFile(opts: {
    title: string
    defaultName: string
    filters: { name: string; extensions: string[] }[]
  }): Promise<string | null>
  openFile(opts: { title: string; filters: { name: string; extensions: string[] }[] }): Promise<string | null>
  openExternal(url: string): Promise<void>
  openPath(dir: string): Promise<void>
  notify(title: string, body: string): void
  /** Đóng CSDL và khởi động lại app (dùng sau khi khôi phục) */
  relaunch(): void
  /** Áp dụng cài đặt cấp hệ điều hành (khởi động cùng Windows) sau khi người dùng đổi */
  applySystemSettings?(settings: AppSettings): void
  online(): boolean | null
  /** Tự cập nhật (không có trong test và bản dev) */
  updates?: {
    status(): UpdateStatus
    check(): Promise<UpdateStatus>
    install(): Promise<UpdateStatus>
  }
}

// Trạng thái cập nhật khi không hỗ trợ (dev, test)
function noUpdates(version: string): UpdateStatus {
  return {
    state: 'unsupported',
    currentVersion: version,
    version: null,
    notes: null,
    releaseDate: null,
    percent: null,
    reason: 'dev',
    error: null,
    lastCheckedAt: null,
    installWhenReady: false,
  }
}

// Chỉ cho mở các trang https trong danh sách này ra trình duyệt ngoài
const ALLOWED_HOSTS = [
  'aistudio.google.com',
  'ai.google.dev',
  'platform.openai.com',
  'github.com',
  'dictionary.cambridge.org',
  'www.oxfordlearnersdictionaries.com',
  'youglish.com',
  't.me',
  'core.telegram.org',
  'tbok.istqb.org',
  'glossary.istqb.org',
]

// Đăng ký IPC cho các dịch vụ kernel
export function registerKernelHandlers(r: IpcRouter, k: Kernel, host: HostBridge): void {
  // App
  r.handle('app:bootstrap', () => {
    const profile = k.learner.profile()
    return {
      version: host.version,
      profile,
      settings: k.settings.get(),
      ai: k.ai.getConfig(),
      game: k.progress.gameState(),
      dueCards: k.vocab.dueCount(),
      contentIssues: k.content.issues.length,
      isFirstRun: !profile.onboardingCompletedAt,
      dataRecovery: k.db.recovery ? { kind: k.db.recovery.kind, corruptFile: k.db.recovery.corruptFile } : null,
    }
  })

  // Chẩn đoán: phiên bản, kích thước DB, số dòng từng bảng, trạng thái khoá AI
  r.handle('app:diagnostics', () => {
    const tables = [
      'vocabulary',
      'review_logs',
      'activity_log',
      'xp_events',
      'writing_submissions',
      'speaking_sessions',
      'tutor_messages',
      'story_progress',
    ]
    const tableCounts: Record<string, number> = {}
    for (const t of tables) tableCounts[t] = Number(k.db.value(`SELECT COUNT(*) FROM ${t}`) ?? 0)
    const cfg = k.ai.getConfig()
    const info: DiagnosticsInfo = {
      appVersion: host.version,
      electron: host.versions.electron,
      chrome: host.versions.chrome,
      node: host.versions.node,
      platform: `${process.platform} ${process.arch}`,
      userDataPath: k.paths.userData,
      dbPath: k.paths.dbFile ?? '(memory)',
      dbSizeBytes: k.paths.dbFile && fs.existsSync(k.paths.dbFile) ? fs.statSync(k.paths.dbFile).size : 0,
      schemaVersion: currentSchemaVersion(k.db),
      tableCounts,
      encryptionAvailable: cfg.encryptionAvailable,
      aiProviders: Object.fromEntries(
        USER_PROVIDERS.map((p) => [p, { hasKey: cfg.providers[p].hasKey, model: cfg.providers[p].model }]),
      ) as DiagnosticsInfo['aiProviders'],
      logPath: path.join(k.paths.logs, 'lingua-quest.log'),
      online: host.online(),
    }
    return info
  })

  r.handle('app:logs', () => {
    try {
      return fs.readFileSync(path.join(k.paths.logs, 'lingua-quest.log'), 'utf8').split('\n').slice(-300).join('\n')
    } catch {
      return ''
    }
  })

  // Chặn mọi liên kết không phải https hoặc ngoài danh sách cho phép
  r.handle('app:openExternal', async ({ url }) => {
    const u = new URL(url)
    if (u.protocol !== 'https:' || !ALLOWED_HOSTS.includes(u.hostname)) {
      throw new UserError('blocked_url', 'Liên kết này không nằm trong danh sách cho phép.')
    }
    await host.openExternal(u.toString())
    return null
  })

  r.handle('app:openFolder', async ({ which }) => {
    const dir =
      which === 'backups'
        ? k.paths.backups
        : which === 'logs'
          ? k.paths.logs
          : path.dirname(k.paths.dbFile ?? k.paths.userData)
    fs.mkdirSync(dir, { recursive: true })
    await host.openPath(dir)
    return null
  })

  r.handle('app:testNotification', () => {
    host.notify('B&T English', 'Thông báo đang hoạt động. Hẹn gặp bạn ở buổi học tiếp theo!')
    return null
  })

  // Cập nhật
  r.handle('update:status', () => host.updates?.status() ?? noUpdates(host.version))
  r.handle('update:check', async () => (host.updates ? host.updates.check() : noUpdates(host.version)))
  r.handle('update:install', async () => (host.updates ? host.updates.install() : noUpdates(host.version)))

  // Người học
  r.handle('learner:profile', () => k.learner.profile())
  r.handle('learner:updateProfile', (patch) => k.learner.updateProfile(patch))
  r.handle('learner:skills', () => k.learner.skillLevels())
  r.handle('learner:setSkill', (s) => {
    k.learner.setSkillLevel({ ...s, source: 'self', estimated: true })
    return k.learner.skillLevels()
  })
  r.handle('learner:goals', () => k.learner.goals())
  r.handle('learner:saveGoal', (g) => k.learner.saveGoal(g))
  r.handle('learner:deleteGoal', ({ id }) => k.learner.deleteGoal(id))
  r.handle('learner:mistakes', (input) => k.learner.mistakes(input?.limit ?? 30))
  r.handle('learner:deleteMistake', ({ id }) => {
    k.learner.deleteMistake(id)
    return null
  })

  // Cài đặt
  r.handle('settings:get', () => k.settings.get())
  r.handle('settings:update', (patch) => {
    const next = k.settings.update(patch)
    if (patch.launchAtLogin !== undefined || patch.runInBackground !== undefined) host.applySystemSettings?.(next)
    if (patch.autoUpdate) void host.updates?.check()
    return next
  })

  // AI
  r.handle('ai:config', () => k.ai.getConfig())
  r.handle('ai:updateConfig', (patch) => k.ai.updateConfig(patch))
  r.handle('ai:setKey', ({ provider, key }) => {
    const res = k.ai.setKey(provider, key)
    return { persisted: res.persisted, config: k.ai.getConfig() }
  })
  r.handle('ai:removeKey', ({ provider }) => {
    k.ai.removeKey(provider)
    return k.ai.getConfig()
  })
  r.handle('ai:test', ({ provider }) => k.ai.testConnection(provider))
  r.handle('ai:models', ({ provider }) => k.ai.listModels(provider))

  // Âm thanh (TTS có cache trên đĩa)
  const ttsCache = new TtsCache(path.join(k.paths.userData, 'cache', 'tts'))
  r.handle('audio:tts', async ({ text, engine, voice, speed }) => {
    const key = `${engine}|${k.ai.getConfig().providers[engine].model}|${voice ?? ''}|${speed ?? 1}|${text}`
    const hit = ttsCache.get(key)
    if (hit) return hit
    const res = await k.ai.synthesize(engine, text, voice, speed)
    ttsCache.set(key, res.audio, res.mimeType)
    return { data: res.audio, mimeType: res.mimeType }
  })
  r.handle('audio:stt', ({ audio, mimeType, hint }) => k.ai.transcribe(audio, mimeType, hint))

  // Từ vựng
  r.handle('vocab:save', (input) => k.vocab.save(input))
  r.handle('vocab:list', (filter) => k.vocab.list(filter ?? {}))
  r.handle('vocab:get', ({ id }) => k.vocab.get(id))
  r.handle('vocab:update', ({ id, patch }) => k.vocab.update(id, patch))
  r.handle('vocab:delete', ({ id }) => {
    k.vocab.remove(id)
    return null
  })
  r.handle('vocab:due', (input) => k.vocab.due(input?.limit ?? 30, input?.source))
  r.handle('vocab:review', ({ id, rating, durationMs }) => k.vocab.review(id, rating, durationMs))
  r.handle('vocab:stats', () => k.vocab.stats())
  r.handle('vocab:topics', () => k.vocab.topics())
  r.handle('vocab:dictionary', (input) => {
    const q = norm(input?.query?.trim() ?? '')
    // Từ bắt đầu bằng truy vấn xếp trước, sau đó theo bảng chữ cái
    const all = k.content
      .dictionary()
      .filter(
        (e) =>
          (!input?.cefr || e.cefr === input.cefr) && (!q || norm(e.word).includes(q) || norm(e.meaningVi).includes(q)),
      )
      .sort((a, b) => {
        const pa = q && norm(a.word).startsWith(q) ? 0 : 1
        const pb = q && norm(b.word).startsWith(q) ? 0 : 1
        return pa - pb || a.word.localeCompare(b.word)
      })
    const offset = input?.offset ?? 0
    return { items: all.slice(offset, offset + (input?.limit ?? 50)), total: all.length }
  })
  r.handle('vocab:lookup', ({ word, context, useAi }) => k.vocab.lookup(word, { context, useAi }))
  r.handle('vocab:levelWords', (input) => k.vocab.levelWords(input))
  r.handle('vocab:addLevelWords', ({ cefr, count }) => k.vocab.addLevelWords(cefr, count))

  // Tiến độ
  r.handle('progress:game', () => k.progress.gameState())
  r.handle('progress:quests', () => k.progress.quests())
  r.handle('progress:achievements', () => k.progress.achievements())
  r.handle('progress:stats', () => k.progress.stats())
  r.handle('progress:activity', (input) => k.progress.activity(input?.limit ?? 50, input?.beforeId))
  r.handle('progress:calendar', ({ from, to }) => k.progress.calendar(from, to))

  // Thư viện
  r.handle('library:favorites', (input) => k.settings.favorites(input?.kind))
  r.handle('library:toggleFavorite', ({ kind, ref, title }) => k.settings.toggleFavorite(kind, ref, title))
  r.handle('library:isFavorite', ({ kind, ref }) => k.settings.isFavorite(kind, ref))
  r.handle('library:bookmarks', (input) => k.settings.bookmarks(input?.kind, input?.ref))
  r.handle('library:addBookmark', (b) => k.settings.addBookmark(b))
  r.handle('library:removeBookmark', ({ id }) => {
    k.settings.removeBookmark(id)
    return null
  })

  // Tìm kiếm
  r.handle('search:query', ({ q }) => k.search.search(q))

  // Telegram
  registerTelegramHandlers(r, k)

  // Tài khoản online, đồng bộ và sao lưu đám mây
  registerCloudHandlers(r, k, host)

  // Dữ liệu
  r.handle('data:backups', () => k.data.listBackups())
  r.handle('data:createBackup', () => k.data.createBackup('manual'))
  r.handle('data:deleteBackup', ({ file }) => {
    k.data.deleteBackup(file)
    return k.data.listBackups()
  })
  r.handle('data:restoreBackup', async ({ file }) => {
    const chosen =
      file ??
      (await host.openFile({
        title: 'Chọn bản sao lưu B&T English',
        filters: [{ name: 'B&T English backup', extensions: ['sqlite'] }],
      }))
    if (!chosen) return null
    await restoreDatabaseFrom(k, host, chosen)
    return null
  })
  r.handle('data:exportJson', async () => {
    const file = await host.saveFile({
      title: 'Xuất dữ liệu học tập',
      defaultName: `lingua-quest-export-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (!file) return null
    fs.writeFileSync(file, JSON.stringify(k.data.exportJson(), null, 1), 'utf8')
    return { file }
  })
  r.handle('data:exportVocabCsv', async () => {
    const file = await host.saveFile({
      title: 'Xuất từ vựng (CSV)',
      defaultName: `lingua-quest-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    })
    if (!file) return null
    fs.writeFileSync(file, k.data.vocabularyCsv(), 'utf8')
    return { file }
  })
  // Giới hạn file nhập 20 MB; lỗi đọc file đều báo chung cho người dùng
  r.handle('data:importVocab', async () => {
    const file = await host.openFile({
      title: 'Nhập từ vựng',
      filters: [{ name: 'B&T English export / CSV', extensions: ['json', 'csv'] }],
    })
    if (!file) return null
    let text: string
    try {
      if (fs.statSync(file).size > 20 * 1024 * 1024) throw new UserError('file_too_large', 'File lớn hơn 20 MB.')
      text = fs.readFileSync(file, 'utf8')
    } catch (err) {
      if (err instanceof UserError) throw err
      throw new UserError('invalid_import', 'Không mở được file đã chọn.')
    }
    return k.data.importVocabulary(text, file.toLowerCase().endsWith('.json') ? 'json' : 'csv')
  })
}
