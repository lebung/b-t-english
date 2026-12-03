// Tự cập nhật qua GitHub Releases; updater được tiêm vào để dễ test
import type { UpdateStatus } from '@shared/types'

// Phần của autoUpdater (electron-updater) mà service này dùng
export interface UpdaterLike {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  on(event: string, listener: (...args: never[]) => void): unknown
  checkForUpdates(): Promise<unknown>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void
}

interface UpdateInfoLike {
  version?: string
  releaseNotes?: string | { version?: string; note?: string | null }[] | null
  releaseDate?: string
}

export interface UpdateServiceOptions {
  currentVersion: string
  /** null khi bản này không tự cập nhật được. */
  updater: UpdaterLike | null
  unsupportedReason?: 'dev' | 'portable' | null
  /** Tuỳ chọn "tự cập nhật" của người học, đọc lại ở mỗi lần kiểm tra. */
  autoUpdate: () => boolean
  /** Gửi mọi thay đổi trạng thái tới cửa sổ. */
  publish: (status: UpdateStatus) => void
  /** Lưu dữ liệu trước khi trình cài đặt thay app (flush sync, flush CSDL). */
  beforeInstall: () => Promise<void>
  /** Thông báo desktop khi tải xong (cửa sổ có thể đang ẩn ở khay hệ thống). */
  notifyReady?: (version: string) => void
  log?: { info(msg: string): void; warn(msg: string): void }
  now?: () => Date
  intervalMs?: number
  firstCheckDelayMs?: number
}

const SIX_HOURS = 6 * 60 * 60 * 1000
const NOTES_MAX = 4000

// Đổi ghi chú phát hành (HTML hoặc danh sách theo phiên bản) thành văn bản thuần ngắn
export function plainNotes(raw: UpdateInfoLike['releaseNotes']): string | null {
  if (!raw) return null
  const html = Array.isArray(raw) ? raw.map((n) => [n.version, n.note].filter(Boolean).join('\n')).join('\n\n') : raw
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/(p|li|h[1-6]|ul|ol|div)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!text) return null
  return text.length > NOTES_MAX ? `${text.slice(0, NOTES_MAX - 1)}…` : text
}

// Lý do ngắn bằng tiếng Việt cho lỗi kiểm tra/tải bản cập nhật
export function describeUpdateError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (
    /ERR_INTERNET_DISCONNECTED|ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED|ECONNREFUSED|ETIMEDOUT|ERR_NETWORK/i.test(msg)
  )
    return 'Không kết nối được máy chủ cập nhật. Kiểm tra Internet rồi thử lại.'
  if (/\b404\b|No published versions|Unable to find latest version|latest\.yml/i.test(msg))
    return 'Chưa tìm thấy bản phát hành nào trên máy chủ cập nhật.'
  if (/sha512|checksum|signature/i.test(msg)) return 'Bản tải về không khớp mã kiểm tra nên đã bị bỏ qua. Thử lại sau.'
  if (/ENOSPC/i.test(msg)) return 'Ổ đĩa đã đầy, không tải được bản cập nhật.'
  return `Cập nhật lỗi: ${msg.split('\n')[0]?.slice(0, 200) ?? 'không rõ nguyên nhân'}`
}

// Máy trạng thái cập nhật: kiểm tra, tải nền, cài khi khởi động lại
export class UpdateService {
  private s: UpdateStatus
  private readonly now: () => Date
  private installing = false

  constructor(private readonly o: UpdateServiceOptions) {
    this.now = o.now ?? (() => new Date())
    this.s = {
      state: o.updater ? 'idle' : 'unsupported',
      currentVersion: o.currentVersion,
      version: null,
      notes: null,
      releaseDate: null,
      percent: null,
      reason: o.updater ? null : (o.unsupportedReason ?? 'dev'),
      error: null,
      lastCheckedAt: null,
      installWhenReady: false,
    }
    const u = o.updater
    if (!u) return
    u.autoDownload = false
    // Bản đã tải sẽ được cài khi thoát app, kể cả khi chưa bấm "Cập nhật"
    u.autoInstallOnAppQuit = true
    u.on('checking-for-update', () => this.set({ state: 'checking', error: null }))
    u.on('update-available', (info: UpdateInfoLike) => {
      this.set({
        state: 'available',
        version: info.version ?? null,
        notes: plainNotes(info.releaseNotes),
        releaseDate: info.releaseDate ?? null,
        lastCheckedAt: this.now().toISOString(),
      })
      if (this.s.installWhenReady || this.o.autoUpdate()) this.download()
    })
    u.on('update-not-available', () =>
      this.set({ state: 'none', percent: null, lastCheckedAt: this.now().toISOString(), installWhenReady: false }),
    )
    u.on('download-progress', (p: { percent?: number }) =>
      this.set({ state: 'downloading', percent: Math.max(0, Math.min(100, Math.round(p.percent ?? 0))) }),
    )
    u.on('update-downloaded', (info: UpdateInfoLike) => {
      this.set({ state: 'ready', percent: 100, version: info.version ?? this.s.version })
      if (this.s.installWhenReady) void this.installNow()
      else if (this.s.version) this.o.notifyReady?.(this.s.version)
    })
    u.on('error', (err: unknown) => this.fail(err))
  }

  status(): UpdateStatus {
    return { ...this.s }
  }

  // Tìm bản mới; không làm gì khi đang kiểm tra, đang tải hoặc đã sẵn sàng
  async check(): Promise<UpdateStatus> {
    const u = this.o.updater
    if (!u || this.installing) return this.status()
    if (this.s.state === 'checking' || this.s.state === 'downloading' || this.s.state === 'ready') return this.status()
    this.set({ state: 'checking', error: null })
    try {
      await u.checkForUpdates()
    } catch (err) {
      this.fail(err)
    }
    return this.status()
  }

  // Nút "Cập nhật": cài ngay nếu đã tải, nếu chưa thì tải (kiểm tra trước nếu cần) rồi cài
  async install(): Promise<UpdateStatus> {
    if (!this.o.updater || this.installing) return this.status()
    if (this.s.state === 'ready') {
      await this.installNow()
      return this.status()
    }
    this.set({ installWhenReady: true })
    if (this.s.state === 'available') this.download()
    else if (this.s.state !== 'downloading' && this.s.state !== 'checking') await this.check()
    return this.status()
  }

  // Kiểm tra sau khi mở app và mỗi 6 giờ khi bật tự cập nhật; trả về hàm dừng
  start(): () => void {
    if (!this.o.updater) return () => undefined
    const tick = () => {
      if (this.o.autoUpdate()) void this.check()
    }
    const first = setTimeout(tick, this.o.firstCheckDelayMs ?? 15_000)
    const every = setInterval(tick, this.o.intervalMs ?? SIX_HOURS)
    return () => {
      clearTimeout(first)
      clearInterval(every)
    }
  }

  // Bắt đầu tải bản cập nhật, lỗi chuyển sang trạng thái error
  private download() {
    const u = this.o.updater
    if (!u) return
    this.set({ state: 'downloading', percent: this.s.percent ?? 0, error: null })
    u.downloadUpdate().catch((err: unknown) => this.fail(err))
  }

  // Lưu dữ liệu rồi cài im lặng vào cùng thư mục và chạy lại bản mới
  private async installNow() {
    const u = this.o.updater
    if (!u || this.installing) return
    this.installing = true
    this.o.log?.info(`installing update ${this.s.version ?? '?'}`)
    try {
      await this.o.beforeInstall()
    } catch (err) {
      this.o.log?.warn(`saving before update failed: ${String(err)}`)
    }
    u.quitAndInstall(true, true)
  }

  // Ghi log và chuyển sang trạng thái lỗi bằng thông báo tiếng Việt
  private fail(err: unknown) {
    this.o.log?.warn(`update failed: ${err instanceof Error ? err.message : String(err)}`)
    this.installing = false
    this.set({
      state: 'error',
      error: describeUpdateError(err),
      percent: null,
      installWhenReady: false,
      lastCheckedAt: this.now().toISOString(),
    })
  }

  // Cập nhật trạng thái và phát cho cửa sổ
  private set(patch: Partial<UpdateStatus>) {
    this.s = { ...this.s, ...patch }
    this.o.publish(this.status())
  }
}
