// Chế độ bot chạy trên server: liên kết, mã ghép cặp qua tài khoản online
import type { TelegramLinkCode, TelegramMode, TelegramServerStatus } from '@shared/telegram'
import type { Kernel } from '..'
import { CloudError } from '../cloud/client'
import { TELEGRAM_FLAGS } from './legacy'

// Cờ do module coach sở hữu; ở đây chỉ đọc
export const COACH_SCHEDULES_FLAG = 'coach.schedules'
const CODE_TTL_MS = 15 * 60_000
const USERNAME = /^[A-Za-z0-9_]{3,64}$/

interface PushedMarker {
  hash: string
  userId: string
  at: string
}

export interface SchedulesPayload {
  version: 1
  /** JSON coach.schedules đã parse ({} = mặc định coach); server gộp lên cùng mặc định */
  schedules: Record<string, unknown>
  /** Giờ nhắc buổi tối mặc định (Cài đặt → Chung) */
  reminderTime: string
  /** Múi giờ IANA của máy này (dự phòng khi profiles.timezone chưa đặt) */
  timezone: string
  updatedAt: string
}

// Hash FNV-1a rút gọn để phát hiện lịch coach có thay đổi hay không
const hashOf = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

// Chế độ bot server (Edge Function Supabase); khi bật thì service local không polling, không gửi để tránh tin trùng
export class TelegramServerLink {
  private watching = false

  constructor(private readonly k: Kernel) {}

  mode(): TelegramMode {
    return this.k.settings.getFlag(TELEGRAM_FLAGS.mode) === 'server' ? 'server' : 'local'
  }

  serverBot(): string | null {
    const v = (this.k.settings.getFlag(TELEGRAM_FLAGS.serverBot) ?? '').replace(/^@/, '').trim()
    return USERNAME.test(v) ? v : null
  }

  setServerBot(username: string): void {
    this.k.settings.setFlag(TELEGRAM_FLAGS.serverBot, username.replace(/^@/, '').trim())
  }

  // Đổi chế độ: vào server thì đẩy lịch lên, rời server thì xoá lịch khỏi server
  async setMode(mode: TelegramMode): Promise<void> {
    const before = this.mode()
    this.k.settings.setFlag(TELEGRAM_FLAGS.mode, mode)
    if (before === mode) return
    this.k.log.info(`Telegram mode: ${mode}`)
    if (!this.k.cloud.isSignedIn()) return
    try {
      if (mode === 'server') await this.pushSchedules(true)
      else await this.removeSchedules()
    } catch (err) {
      this.k.log.warn(`telegram mode switch: schedule sync failed (${err instanceof CloudError ? err.code : 'error'})`)
    }
  }

  // Đọc dấu lần đẩy lịch gần nhất; JSON hỏng thì coi như chưa đẩy
  private pushedMarker(): PushedMarker | null {
    try {
      const m = JSON.parse(this.k.settings.getFlag(TELEGRAM_FLAGS.schedulesPushed) ?? 'null') as PushedMarker | null
      return m && typeof m.hash === 'string' ? m : null
    } catch {
      return null
    }
  }

  // Trạng thái đăng nhập online và liên kết telegram_links
  async status(): Promise<TelegramServerStatus> {
    const cloud = this.k.cloud.status()
    const marker = this.pushedMarker()
    const base: TelegramServerStatus = {
      mode: this.mode(),
      cloud: { configured: cloud.configured, signedIn: cloud.signedIn && cloud.configured, email: cloud.email },
      linked: false,
      link: null,
      serverBot: this.serverBot(),
      schedulesPushedAt: marker && marker.userId === cloud.userId ? marker.at : null,
      error: null,
    }
    if (!base.cloud.signedIn) return base
    try {
      const rows = await this.k.cloud.json<{ username: string | null; linked_at: string }[]>(
        '/rest/v1/telegram_links?select=*',
      )
      const row = rows?.[0]
      return row ? { ...base, linked: true, link: { username: row.username ?? null, linkedAt: row.linked_at } } : base
    } catch (err) {
      if (err instanceof CloudError && err.code === 'not_signed_in')
        return { ...base, cloud: { ...base.cloud, signedIn: false } }
      return { ...base, error: err instanceof Error ? err.message : 'Không đọc được trạng thái liên kết.' }
    }
  }

  // Xin mã ghép cặp 6 số qua RPC create_link_code, hạn 15 phút
  async createLinkCode(): Promise<TelegramLinkCode> {
    const raw = await this.k.cloud.rpc<string>('create_link_code')
    const code = String(raw ?? '').trim()
    if (!/^\d{6}$/.test(code)) throw new CloudError('server', 'Máy chủ trả về mã liên kết không hợp lệ.')
    const bot = this.serverBot()
    return {
      code,
      expiresAt: new Date(this.k.now().getTime() + CODE_TTL_MS).toISOString(),
      startCommand: `/start ${code}`,
      deepLink: bot ? `https://t.me/${bot}?start=${code}` : null,
      serverBot: bot,
    }
  }

  // Id tài khoản online; ném lỗi nếu chưa đăng nhập
  private userId(): string {
    const id = this.k.cloud.status().userId
    if (!id || !this.k.cloud.isSignedIn()) throw new CloudError('not_signed_in', 'Bạn chưa đăng nhập tài khoản online.')
    return id
  }

  // Xoá liên kết của chính mình trên server
  async unlink(): Promise<void> {
    const uid = this.userId()
    await this.k.cloud.json(`/rest/v1/telegram_links?user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' })
    this.k.log.info('server Telegram link removed')
  }

  // Gói lịch coach gửi lên server kèm giờ nhắc và múi giờ
  payload(): SchedulesPayload {
    let schedules: Record<string, unknown> = {}
    try {
      const parsed = JSON.parse(this.k.settings.getFlag(COACH_SCHEDULES_FLAG) ?? '{}') as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) schedules = parsed as Record<string, unknown>
    } catch {
      schedules = {}
    }
    let timezone = 'Asia/Ho_Chi_Minh'
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone
    } catch {
      // Bỏ qua lỗi
    }
    return {
      version: 1,
      schedules,
      reminderTime: this.k.settings.get().reminderTime,
      timezone,
      updatedAt: this.k.now().toISOString(),
    }
  }

  // Upsert lịch vào notification_schedules; không force thì bỏ qua nếu hash và tài khoản không đổi
  async pushSchedules(force = false): Promise<{ pushed: boolean; at: string | null }> {
    const uid = this.userId()
    const data = this.payload()
    const hash = hashOf(JSON.stringify({ s: data.schedules, r: data.reminderTime, t: data.timezone }))
    const marker = this.pushedMarker()
    if (!force && marker && marker.hash === hash && marker.userId === uid) return { pushed: false, at: marker.at }
    await this.k.cloud.json('/rest/v1/notification_schedules?on_conflict=user_id', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ user_id: uid, data, updated_at: data.updatedAt }]),
    })
    const at = data.updatedAt
    this.k.settings.setFlag(TELEGRAM_FLAGS.schedulesPushed, JSON.stringify({ hash, userId: uid, at }))
    this.k.log.info('coach schedules pushed to the server')
    return { pushed: true, at }
  }

  // Về chế độ local: server phải ngừng gửi tin theo lịch
  async removeSchedules(): Promise<void> {
    const uid = this.userId()
    await this.k.cloud.json(`/rest/v1/notification_schedules?user_id=eq.${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    })
    this.k.settings.setFlag(TELEGRAM_FLAGS.schedulesPushed, '')
  }

  // Đẩy lịch nền an toàn: chỉ ở chế độ server khi đã đăng nhập, không bao giờ ném lỗi
  async autoPush(): Promise<void> {
    if (this.mode() !== 'server' || !this.k.cloud.isSignedIn()) return
    try {
      await this.pushSchedules(false)
    } catch (err) {
      this.k.log.warn(`coach schedule push failed: ${err instanceof CloudError ? err.code : 'error'}`)
    }
  }

  // Giữ lịch trên server luôn mới: khi đăng nhập và mỗi phút (so hash); trả hàm dừng
  watch(intervalMs = 60_000): () => void {
    if (this.watching) return () => undefined
    this.watching = true
    let wasSignedIn = this.k.cloud.isSignedIn()
    const off = this.k.cloud.onChange((s) => {
      if (s.signedIn && !wasSignedIn) void this.autoPush()
      wasSignedIn = s.signedIn
    })
    const first = setTimeout(() => void this.autoPush(), 15_000)
    const timer = setInterval(() => void this.autoPush(), intervalMs)
    return () => {
      this.watching = false
      off()
      clearTimeout(first)
      clearInterval(timer)
    }
  }
}
