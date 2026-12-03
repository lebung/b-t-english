// Kiểu dùng chung giữa dịch vụ bot (main) và trang cài đặt (renderer)

// Nhà cung cấp ảnh cho bot
export const IMAGE_PROVIDERS = ['pollinations', 'gemini', 'off'] as const
export type ImageProvider = (typeof IMAGE_PROVIDERS)[number]
export const DEFAULT_IMAGE_MODEL = 'gemini-2.5-flash-image'

// Trạng thái polling của bot cục bộ
export type TelegramPollingState = 'stopped' | 'idle' | 'running' | 'error' | 'conflict'

// Trạng thái bot Telegram cho trang cài đặt
export interface TelegramStatus {
  /** 'server': bot cục bộ không polling mà dùng bot trung tâm trên máy chủ. */
  mode: 'local' | 'server'
  /** Đã lưu token và liên kết chat: bot có thể nhắn cho người học. */
  connected: boolean
  hasToken: boolean
  /** Token che dạng "••••a1B2"; token thật không bao giờ rời tiến trình main. */
  tokenHint: string | null
  botUsername: string | null
  chatLinked: boolean
  /** Mã 6 số gửi cho bot khi đã có token nhưng chưa liên kết chat. */
  pairingCode: string | null
  polling: TelegramPollingState
  lastError: string | null
  lastErrorCode: string | null
  imageProvider: ImageProvider
  imageModel: string
  encryptionAvailable: boolean
  /** Mọi lệnh bot đã đăng ký (có sẵn và của module). */
  commands: { name: string; description: { en: string; vi: string } }[]
}

// Nơi bot chạy: bot riêng của người học do app polling, hoặc bot trung tâm trên Supabase
export const TELEGRAM_MODES = ['local', 'server'] as const
export type TelegramMode = (typeof TELEGRAM_MODES)[number]

// Cài đặt Telegram ở chế độ "server" (cần tài khoản online)
export interface TelegramServerStatus {
  mode: TelegramMode
  cloud: { configured: boolean; signedIn: boolean; email: string | null }
  /** Đã liên kết một chat Telegram với tài khoản online (telegram_links). */
  linked: boolean
  link: { username: string | null; linkedAt: string } | null
  /** @username của bot máy chủ (cấu hình được, cờ telegram.serverBot). */
  serverBot: string | null
  /** Lần cuối đẩy lịch coach lên notification_schedules. */
  schedulesPushedAt: string | null
  /** Lý do không đọc được trạng thái liên kết (offline, lỗi máy chủ...), tiếng Việt. */
  error: string | null
}
// Mã liên kết để gửi cho bot máy chủ

export interface TelegramLinkCode {
  code: string
  /** Lệnh gửi cho bot máy chủ. */
  expiresAt: string
  /** Deep link t.me tự gửi /start <code> (null cho tới khi có username bot). */
  startCommand: string
  deepLink: string | null
  serverBot: string | null
}
