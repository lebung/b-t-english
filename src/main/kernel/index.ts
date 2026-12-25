// Kernel nền tảng: các dịch vụ chung, không phụ thuộc Electron
import path from 'node:path'
import type { PushEvent } from '@shared/ipc'
import { AppDatabase } from '../db/database'
import { runMigrations, runModuleMigrations, type Migration } from '../db/migrations'
import { AiGateway } from './ai/gateway'
import { CloudBackupService } from './cloud/backup'
import { CloudClient } from './cloud/client'
import { ConfigSync } from './cloud/configSync'
import { SyncEngine, type JoinOutcome } from './cloud/sync'
import { ContentRegistry } from './content/registry'
import { DataService } from './data/dataService'
import { LearnerService } from './learner/learner'
import { ProgressService } from './progress/progress'
import { SearchService } from './search/search'
import { KeyStore, type Cipher } from './secure/keyStore'
import type { TelegramPort } from './telegram/port'
import { TelegramService } from './telegram/service'
import { SettingsService } from './settings/settings'
import { VocabHub } from './vocab/vocabHub'

// Các đường dẫn thư mục và file dữ liệu của app
export interface KernelPaths {
  userData: string
  dbFile: string | null
  backups: string
  keysFile: string
  logs: string
  wasmDir?: string
  /** Thư mục jar JUnit/AssertJ dùng chấm bài lập trình (resources/java-lib). */
  javaLibDir?: string
}

export interface KernelLog {
  info(msg: string): void
  warn(msg: string): void
  error(msg: string): void
}

// Tập dịch vụ kernel mà mọi module tính năng dùng chung
export interface Kernel {
  db: AppDatabase
  content: ContentRegistry
  learner: LearnerService
  progress: ProgressService
  vocab: VocabHub
  ai: AiGateway
  settings: SettingsService
  search: SearchService
  data: DataService
  keys: KeyStore
  log: KernelLog
  paths: KernelPaths
  now: () => Date
  /** rng có seed chỉ khi chạy test chụp ảnh (LQ_E2E_SEED); thiếu thì service dùng Math.random */
  rng?: () => number
  /** HTTP client tải module (test truyền bản giả để không chạm mạng). */
  fetch: typeof fetch
  /** Đẩy sự kiện tới renderer (no-op trong test trừ khi thay). */
  push: (event: PushEvent, payload: unknown) => void
  /** Hiện thông báo Windows; bấm vào thì mở `route` (no-op trong test trừ khi thay). */
  notify: (title: string, body: string, route?: string) => void
  /** Cổng bot Telegram: gửi tin, đăng ký lệnh và callback nút (TelegramService). */
  telegram: TelegramPort
  /** Tài khoản online (Supabase): phiên đăng nhập, REST/RPC/Storage. */
  cloud: CloudClient
  /** Đồng bộ nhiều máy qua sync_rows (đẩy outbox, kéo theo con trỏ seq). */
  sync: SyncEngine
  /** Sao lưu đám mây trong Supabase Storage (backups/<uid>/…). */
  cloudBackups: CloudBackupService
}

// Tuỳ chọn tạo kernel (test truyền bản giả cho fetch, thời gian, nội dung)
export interface CreateKernelOptions {
  paths: KernelPaths
  cipher: Cipher
  /** True khi chạy E2E: AI trả mock xác định, không cần khoá. */
  mockAi?: boolean
  log?: KernelLog
  now?: () => Date
  /** rng có seed cho test chụp ảnh (xem e2eSeam.ts) */
  rng?: () => number
  fetchImpl?: typeof fetch
  content?: ContentRegistry
  /** Máy chủ mặc định của tài khoản online lúc build (LQ_CLOUD_URL / LQ_CLOUD_ANON_KEY). */
  cloudDefaults?: { url?: string; anonKey?: string }
  /** Migration của module tính năng, khoá theo id module. */
  moduleMigrations?: Record<string, Migration[]>
}

// Log rỗng dùng khi không truyền log
const silentLog: KernelLog = { info: () => undefined, warn: () => undefined, error: () => undefined }

// Dựng kernel: mở DB, chạy migration, rồi nối các dịch vụ với nhau
export async function createKernel(opts: CreateKernelOptions): Promise<Kernel> {
  const log = opts.log ?? silentLog
  const now = opts.now ?? (() => new Date())
  const db = await AppDatabase.open({
    filePath: opts.paths.dbFile,
    wasmDir: opts.paths.wasmDir,
    onError: (err) => log.error(`database save failed: ${String(err)}`),
  })
  // DB hỏng thì đã khôi phục từ .bak hoặc tạo DB rỗng; ghi cảnh báo, giữ file hỏng
  if (db.recovery)
    log.warn(
      `database file was damaged (${db.recovery.reason}); ${db.recovery.kind === 'backup' ? 'restored the last good copy (.bak)' : 'started with an empty database'}; damaged file kept at ${db.recovery.corruptFile}`,
    )
  // Migration lõi rồi migration riêng của từng module
  const mig = runMigrations(db)
  if (mig.from !== mig.to) log.info(`database migrated v${mig.from} → v${mig.to}`)
  for (const [moduleId, migrations] of Object.entries(opts.moduleMigrations ?? {})) {
    const n = runModuleMigrations(db, moduleId, migrations)
    if (n) log.info(`module ${moduleId}: applied ${n} migration(s)`)
  }

  // Khởi tạo các dịch vụ lõi theo thứ tự phụ thuộc
  const content = opts.content ?? new ContentRegistry()
  const learner = new LearnerService(db, now)
  const keys = new KeyStore(opts.paths.keysFile, opts.cipher)
  const ai = new AiGateway({
    db,
    keys,
    mock: opts.mockAi ?? false,
    learner: () => learner.summary(),
    log: (level, msg) => log[level](msg),
    fetchImpl: opts.fetchImpl,
  })
  // VocabHub và ProgressService tham chiếu nhau nên nối bằng getter lười
  let progress: ProgressService | null = null
  const vocab = new VocabHub(db, content, () => progress as ProgressService, learner, ai, now)
  progress = new ProgressService(db, learner, () => vocab.dueCount(), now)
  const settings = new SettingsService(db, now)
  const search = new SearchService(db, content)
  const data = new DataService(db, opts.paths.backups, vocab, opts.paths.wasmDir, now)
  if (content.issues.length) log.warn(`content issues: ${JSON.stringify(content.issues.slice(0, 5))}`)

  // Tài khoản online, đồng bộ và sao lưu đám mây
  const cloud = new CloudClient({ keys, settings, fetchImpl: opts.fetchImpl, now, defaults: opts.cloudDefaults })
  // Gắn sau khi kernel tạo xong: kéo dữ liệu sync xong thì báo renderer làm mới
  let onPulled: (what?: 'pull' | 'join', join?: JoinOutcome) => void = () => undefined
  // Khóa nhật ký phải ổn định cả trước lần đăng nhập đầu tiên.
  cloud.deviceId()
  // Tạo sau mọi migration để trigger outbox cũng phủ bảng của module (coach_*)
  const sync = new SyncEngine({
    db,
    cloud,
    settings,
    learner,
    progress,
    userData: opts.paths.userData,
    now,
    log,
    onPulled: (what, join) => onPulled(what, join),
    backupLocal: () => data.createBackup('before-join').name,
    afterSync: () => config.sync(),
  })
  const config: ConfigSync = new ConfigSync({
    db,
    keys,
    settings,
    cloud,
    getState: (k) => sync.getState(k),
    setState: (k, v) => sync.setState(k, v),
    deviceId: () => cloud.deviceId(),
    now,
    ensureAi: () => ai.getConfig(),
    onApplied: () => onPulled('pull'),
  })
  const cloudBackups = new CloudBackupService({
    db,
    cloud,
    data,
    sync,
    tmpDir: path.join(opts.paths.userData, 'cache', 'cloud-restore'),
    now,
  })

  const kernel: Kernel = {
    db,
    content,
    learner,
    progress,
    vocab,
    ai,
    settings,
    search,
    data,
    keys,
    log,
    paths: opts.paths,
    now,
    rng: opts.rng,
    fetch: opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => globalThis.fetch(...args)),
    push: () => undefined,
    notify: () => undefined,
    telegram: null as unknown as TelegramPort,
    cloud,
    sync,
    cloudBackups,
  }
  // Sau khi kéo dữ liệu đồng bộ thì đẩy data-changed cho renderer
  onPulled = (what = 'pull', join) => kernel.push('data-changed', { module: 'sync', what, ...join })
  // Bot cần kernel hoàn chỉnh; chưa gọi mạng tới khi start() hoặc có thao tác cài đặt
  kernel.telegram = new TelegramService(kernel, { fetchImpl: opts.fetchImpl })
  return kernel
}
