// Self-update: finds newer versions on GitHub Releases (electron-updater), downloads them in the background and
// installs on restart. Electron-free: the updater is injected, so the state machine is unit-tested with a fake.
import type { UpdateStatus } from '@shared/types'

/** The part of electron-updater's `autoUpdater` this service uses. */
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
  /** null when this copy cannot update itself. */
  updater: UpdaterLike | null
  unsupportedReason?: 'dev' | 'portable' | null
  /** The learner's "update automatically" setting, read at every check. */
  autoUpdate: () => boolean
  /** Sends every status change to the window. */
  publish: (status: UpdateStatus) => void
  /** Saves data before the installer replaces the app (sync flush, database flush). */
  beforeInstall: () => Promise<void>
  /** Desktop notification when a download is ready (the window may be hidden in the tray). */
  notifyReady?: (version: string) => void
  log?: { info(msg: string): void; warn(msg: string): void }
  now?: () => Date
  intervalMs?: number
  firstCheckDelayMs?: number
}

const SIX_HOURS = 6 * 60 * 60 * 1000
const NOTES_MAX = 4000

/** Release notes (HTML from GitHub, or a list per version) as short plain text. */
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

/** Short Vietnamese reason for a failed check or download. */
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
    // A finished download is installed when the learner quits, even without clicking "Update".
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

  /** Looks for a newer version. Does nothing while a download is running or ready. */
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

  /**
   * The "Update" button: restarts into a downloaded version right away, otherwise downloads it (checking first
   * when needed) and restarts as soon as the download is done.
   */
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

  /** Checks shortly after start-up and every 6 hours while "update automatically" is on. */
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

  private download() {
    const u = this.o.updater
    if (!u) return
    this.set({ state: 'downloading', percent: this.s.percent ?? 0, error: null })
    u.downloadUpdate().catch((err: unknown) => this.fail(err))
  }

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
    // Silent install into the same folder, then start the new version.
    u.quitAndInstall(true, true)
  }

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

  private set(patch: Partial<UpdateStatus>) {
    this.s = { ...this.s, ...patch }
    this.o.publish(this.status())
  }
}
