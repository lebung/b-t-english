// Cấu hình theo tài khoản: khoá AI, model, giao diện, Telegram. Đăng nhập máy khác là có lại, không phải cài lại.
// Lưu thành một dòng sync_rows (tbl = account_config) chỉ chủ tài khoản đọc được (RLS theo user_id).
import crypto from 'node:crypto'
import type { AppDatabase } from '../../db/database'
import type { KeyStore, SecretId } from '../secure/keyStore'
import type { SettingsService } from '../settings/settings'
import type { CloudClient } from './client'

export const CONFIG_TABLE = 'account_config'
export const CONFIG_KEY = 'singleton'

// Khoá bí mật đi theo tài khoản (phiên đăng nhập 'cloud' thì không)
export const CONFIG_SECRETS: SecretId[] = ['gemini', 'openai', 'telegram']
// Cài đặt người dùng đi theo tài khoản; bật khi khởi động, tự chạy nền là của riêng máy
const SETTING_KEYS = [
  'uiLanguage',
  'theme',
  'accent',
  'notificationsEnabled',
  'reminderTime',
  'ttsEngine',
  'speechRate',
  'showVietnameseHints',
  'reduceMotion',
  'dailyGoalXp',
  'appMode',
] as const
// Cờ Telegram cần để bot nối lại như cũ
const FLAG_KEYS = [
  'telegram.mode',
  'telegram.botUsername',
  'telegram.chatId',
  'telegram.imageProvider',
  'telegram.imageModel',
]
const AI_COLS = ['default_provider', 'gemini_model', 'openai_model', 'response_language', 'tutor_style', 'stt_provider']

export interface AccountConfig {
  secrets: Partial<Record<SecretId, string>>
  settings: Record<string, unknown>
  flags: Record<string, string>
  ai: Record<string, unknown> | null
}

export interface ConfigSyncDeps {
  db: AppDatabase
  keys: KeyStore
  settings: SettingsService
  cloud: Pick<CloudClient, 'json' | 'rpc' | 'userId'>
  getState(key: string): string | null
  setState(key: string, value: string): void
  deviceId(): string
  now: () => Date
  /** Tạo hàng ai_settings mặc định nếu máy chưa có. */
  ensureAi?: () => unknown
  /** Gọi sau khi áp cấu hình tài khoản để màn hình đọc lại. */
  onApplied?: () => void
}

const hashOf = (c: AccountConfig) => crypto.createHash('sha256').update(JSON.stringify(c)).digest('hex')

export class ConfigSync {
  constructor(private readonly deps: ConfigSyncDeps) {}

  // Cấu hình hiện tại của máy này
  collect(): AccountConfig {
    const secrets: AccountConfig['secrets'] = {}
    for (const id of CONFIG_SECRETS) {
      const v = this.deps.keys.get(id)
      if (v) secrets[id] = v
    }
    const all = this.deps.settings.get() as unknown as Record<string, unknown>
    const settings = Object.fromEntries(SETTING_KEYS.map((k) => [k, all[k]]))
    const flags: Record<string, string> = {}
    for (const k of FLAG_KEYS) {
      const v = this.deps.settings.getFlag(k)
      if (v) flags[k] = v
    }
    const row = this.deps.db.get<Record<string, unknown>>('SELECT * FROM ai_settings WHERE id = 1')
    const ai = row ? Object.fromEntries(AI_COLS.map((c) => [c, row[c]])) : null
    return { secrets, settings, flags, ai }
  }

  // Ghi cấu hình tài khoản vào máy; khoá trống thì giữ khoá đang có
  apply(c: AccountConfig): void {
    for (const id of CONFIG_SECRETS) {
      const v = c.secrets?.[id]
      if (typeof v === 'string' && v) {
        try {
          this.deps.keys.set(id, v)
        } catch {
          // Khoá hỏng thì bỏ qua
        }
      }
    }
    if (c.settings && typeof c.settings === 'object') {
      const patch = Object.fromEntries(
        Object.entries(c.settings).filter(([k, v]) => (SETTING_KEYS as readonly string[]).includes(k) && v != null),
      )
      this.deps.settings.update(patch)
    }
    for (const [k, v] of Object.entries(c.flags ?? {}))
      if (FLAG_KEYS.includes(k) && typeof v === 'string') this.deps.settings.setFlag(k, v)
    if (c.ai && typeof c.ai === 'object') this.deps.ensureAi?.()
    if (c.ai && typeof c.ai === 'object' && this.deps.db.get('SELECT 1 AS x FROM ai_settings WHERE id = 1')) {
      const cols = AI_COLS.filter((k) => k in c.ai! && (c.ai![k] === null || typeof c.ai![k] === 'string'))
      if (cols.length) {
        try {
          this.deps.db.run(
            `UPDATE ai_settings SET ${cols.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = 1`,
            [...cols.map((k) => c.ai![k] as string | null), this.deps.now().toISOString()],
          )
        } catch {
          // Giá trị ngoài CHECK (bản cũ/mới lệch) thì giữ cấu hình AI của máy
        }
      }
    }
  }

  private async fetchRemote(): Promise<{ config: AccountConfig; at: string } | null> {
    const rows = await this.deps.cloud.json<
      { tbl: string; row_key: string; data: unknown; client_updated_at: string; deleted: boolean }[]
    >(
      `/rest/v1/sync_rows?select=tbl,row_key,data,client_updated_at,deleted&tbl=eq.${CONFIG_TABLE}&row_key=eq.${CONFIG_KEY}&limit=1`,
    )
    const r = rows?.find((x) => x.tbl === CONFIG_TABLE && x.row_key === CONFIG_KEY)
    if (!r || r.deleted || !r.data || typeof r.data !== 'object') return null
    return { config: r.data as AccountConfig, at: r.client_updated_at }
  }

  private async pushLocal(c: AccountConfig): Promise<void> {
    const at = this.deps.now().toISOString()
    await this.deps.cloud.rpc('sync_push', {
      rows: [{ tbl: CONFIG_TABLE, row_key: CONFIG_KEY, data: c, deleted: false, client_updated_at: at }],
      device: this.deps.deviceId(),
    })
    this.deps.setState(this.k('at'), at)
  }

  private k(name: string) {
    return `config_${name}:${this.deps.cloud.userId() ?? ''}`
  }

  // Một lượt: lần đầu trên máy thì tài khoản thắng; sau đó bên nào đổi thì bên đó thắng
  async sync(): Promise<'applied' | 'pushed' | 'same'> {
    const remote = await this.fetchRemote()
    const local = this.collect()
    const localHash = hashOf(local)
    const lastHash = this.deps.getState(this.k('hash'))
    const lastAt = this.deps.getState(this.k('at')) ?? ''
    const changedHere = lastHash !== null && lastHash !== localHash
    if (
      remote &&
      hashOf(remote.config) !== localHash &&
      (lastHash === null || (!changedHere && Date.parse(remote.at) > (Date.parse(lastAt) || 0)))
    ) {
      // Tài khoản có cấu hình mới hơn (hoặc máy mới đăng nhập): áp vào máy
      this.apply(remote.config)
      this.deps.setState(this.k('hash'), hashOf(this.collect()))
      this.deps.setState(this.k('at'), remote.at)
      // Máy có khoá mà tài khoản chưa có thì bổ sung lên
      const merged = this.collect()
      if (hashOf(merged) !== hashOf(remote.config) && lastHash === null) await this.pushLocal(merged)
      this.deps.onApplied?.()
      return 'applied'
    }
    if (!remote || (changedHere && hashOf(remote.config) !== localHash) || lastHash === null) {
      if (!remote || hashOf(remote.config) !== localHash) await this.pushLocal(local)
      this.deps.setState(this.k('hash'), localHash)
      return 'pushed'
    }
    this.deps.setState(this.k('hash'), localHash)
    return 'same'
  }
}
