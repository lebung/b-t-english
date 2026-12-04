// Client Supabase REST tối giản cho PWA (không dùng SDK), tương ứng kernel/cloud/client.ts
// Phiên nằm trong localStorage (không có kho khoá OS): app không nạp script bên thứ ba, đăng xuất thu hồi token
// Đăng xuất dùng scope=local để không đăng xuất cả desktop; storage/fetch/đồng hồ đều tiêm được để test

export interface KV {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

export interface CloudConfig {
  url: string
  anonKey: string
}

export interface Session {
  accessToken: string
  refreshToken: string
  /** Mốc hết hạn access token (epoch ms). */
  expiresAt: number
  user: { id: string; email: string }
}

export type CloudErrorCode =
  | 'not_configured'
  | 'not_signed_in'
  | 'invalid_code'
  | 'invalid_email'
  | 'invalid_config'
  | 'rate_limited'
  | 'network'
  | 'server'
  | 'forbidden'
  | 'not_found'
  | 'bad_request'

// Lỗi cloud kèm mã để giao diện dịch
export class CloudError extends Error {
  constructor(
    readonly code: CloudErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'CloudError'
  }
}

export const STORAGE_KEYS = { config: 'lq.cloud.config', session: 'lq.cloud.session' } as const

// KV trong bộ nhớ (test, chế độ riêng tư)
export function memoryKV(seed: Record<string, string> = {}): KV {
  const m = new Map(Object.entries(seed))
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => void m.set(k, v),
    remove: (k) => void m.delete(k),
  }
}

// Kiểm tra và chuẩn hoá URL server + anon key; sai thì ném CloudError invalid_config
export function normalizeConfig(url: string, anonKey: string): CloudConfig {
  let u: URL
  try {
    u = new URL(url.trim())
  } catch {
    throw new CloudError('invalid_config', 'URL không hợp lệ.')
  }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:'))
    throw new CloudError('invalid_config', 'URL máy chủ phải dùng https://')
  const key = anonKey.trim()
  if (!/^[A-Za-z0-9._-]{20,}$/.test(key)) throw new CloudError('invalid_config', 'Anon key không đúng định dạng.')
  return { url: u.origin, anonKey: key }
}

// Kiểm tra định dạng email
export function isValidEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
}

// Đổi phản hồi token của GoTrue thành Session
export function parseSession(j: unknown, nowMs: number): Session {
  const d = j as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    expires_at?: number
    user?: { id?: string; email?: string }
  } | null
  if (!d?.access_token || !d.refresh_token || !d.user?.id)
    throw new CloudError('server', 'Phản hồi đăng nhập không hợp lệ.')
  const expiresAt = d.expires_at ? d.expires_at * 1000 : nowMs + (d.expires_in ?? 3600) * 1000
  return {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt,
    user: { id: d.user.id, email: d.user.email ?? '' },
  }
}

// Đổi mã HTTP thành mã lỗi cloud
function codeForStatus(status: number): CloudErrorCode {
  if (status === 429) return 'rate_limited'
  if (status === 401) return 'not_signed_in'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status >= 500) return 'server'
  return 'bad_request'
}

// Dựng CloudError từ phản hồi lỗi
async function failure(res: Response): Promise<CloudError> {
  const body = await res.text().catch(() => '')
  let message = ''
  try {
    const j = JSON.parse(body) as { msg?: string; message?: string; error_description?: string; error?: string }
    message = j.msg ?? j.message ?? j.error_description ?? j.error ?? ''
  } catch {
    message = body.slice(0, 200)
  }
  return new CloudError(codeForStatus(res.status), message || `HTTP ${res.status}`, res.status)
}

export interface ClientDeps {
  storage: KV
  fetchImpl?: typeof fetch
  now?: () => number
  /** Mặc định lúc build (VITE_CLOUD_URL / VITE_CLOUD_ANON_KEY). */
  defaults?: { url?: string; anonKey?: string }
}

// Client Supabase: cấu hình, phiên, request, đăng nhập bằng mã email
export class SupabaseClient {
  private refreshing: Promise<Session> | null = null
  private listeners = new Set<() => void>()
  private readonly doFetch: typeof fetch
  private readonly now: () => number

  constructor(private readonly deps: ClientDeps) {
    // Phải bind, nếu không trình duyệt báo "Illegal invocation"
    this.doFetch = deps.fetchImpl ?? globalThis.fetch.bind(globalThis)
    this.now = deps.now ?? (() => Date.now())
  }

  // Cấu hình từ màn thiết lập (localStorage), không có thì lấy từ biến build
  config(): CloudConfig | null {
    const raw = this.deps.storage.get(STORAGE_KEYS.config)
    if (raw) {
      try {
        const c = JSON.parse(raw) as Partial<CloudConfig>
        if (c.url && c.anonKey) return { url: c.url.replace(/\/+$/, ''), anonKey: c.anonKey }
      } catch {
        // bỏ qua: dùng mặc định
      }
    }
    const url = this.deps.defaults?.url ?? ''
    const anonKey = this.deps.defaults?.anonKey ?? ''
    return url && anonKey ? { url: url.replace(/\/+$/, ''), anonKey } : null
  }

  // Server lấy từ biến build thì không cần màn thiết lập
  hasBuiltInConfig(): boolean {
    return !!(this.deps.defaults?.url && this.deps.defaults.anonKey)
  }

  // Lưu cấu hình server; đổi server thì xoá phiên
  configure(url: string, anonKey: string): CloudConfig {
    const cfg = normalizeConfig(url, anonKey)
    if (this.config()?.url !== cfg.url) this.deps.storage.remove(STORAGE_KEYS.session)
    this.deps.storage.set(STORAGE_KEYS.config, JSON.stringify(cfg))
    this.emit()
    return cfg
  }

  // Xoá cấu hình và phiên
  clearConfig(): void {
    this.deps.storage.remove(STORAGE_KEYS.config)
    this.deps.storage.remove(STORAGE_KEYS.session)
    this.emit()
  }

  // Lấy cấu hình hoặc ném not_configured
  private requireConfig(): CloudConfig {
    const cfg = this.config()
    if (!cfg) throw new CloudError('not_configured', 'Chưa cấu hình máy chủ.')
    return cfg
  }

  // Phiên đã lưu, null nếu thiếu hoặc hỏng
  session(): Session | null {
    const raw = this.deps.storage.get(STORAGE_KEYS.session)
    if (!raw) return null
    try {
      const s = JSON.parse(raw) as Session
      return s?.accessToken && s.refreshToken && s.user?.id ? s : null
    } catch {
      return null
    }
  }

  // Lưu phiên và báo listener
  private saveSession(s: Session) {
    this.deps.storage.set(STORAGE_KEYS.session, JSON.stringify(s))
    this.emit()
  }

  // Xoá phiên và báo listener
  private clearSession() {
    this.deps.storage.remove(STORAGE_KEYS.session)
    this.emit()
  }

  // Đăng ký nghe thay đổi cấu hình/phiên; trả hàm huỷ
  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  // Gọi mọi listener
  private emit() {
    for (const l of this.listeners) {
      try {
        l()
      } catch {
        // bỏ qua: listener lỗi không làm hỏng client
      }
    }
  }

  // Gửi request thô kèm apikey và Bearer (user hoặc anon)
  private async raw(path: string, init: RequestInit & { auth?: 'user' | 'anon' } = {}): Promise<Response> {
    const cfg = this.requireConfig()
    const { auth, ...rest } = init
    const headers = new Headers(rest.headers)
    headers.set('apikey', cfg.anonKey)
    headers.set('authorization', `Bearer ${auth === 'anon' ? cfg.anonKey : await this.accessToken()}`)
    if (rest.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
    try {
      return await this.doFetch(`${cfg.url}${path}`, { ...rest, headers })
    } catch {
      throw new CloudError('network', 'Không kết nối được máy chủ.')
    }
  }

  // Request có xác thực; gặp 401 thì làm mới token một lần, lỗi HTTP ném CloudError
  async request(path: string, init: RequestInit = {}): Promise<Response> {
    let res = await this.raw(path, init)
    if (res.status === 401 && this.session()) {
      await this.refresh(true)
      res = await this.raw(path, init)
    }
    if (!res.ok) throw await failure(res)
    return res
  }

  // Request rồi parse JSON, thân rỗng trả null
  async json<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.request(path, init)
    const text = await res.text()
    return (text ? JSON.parse(text) : null) as T
  }

  // Gọi hàm RPC PostgREST
  rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    return this.json<T>(`/rest/v1/rpc/${encodeURIComponent(fn)}`, { method: 'POST', body: JSON.stringify(args) })
  }

  // Gọi Edge Function
  invoke<T>(name: string, body: unknown): Promise<T> {
    return this.json<T>(`/functions/v1/${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify(body) })
  }

  // Gửi mã một lần qua email (6–10 số, tùy cài đặt OTP của dự án Supabase)
  async sendCode(email: string): Promise<void> {
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) throw new CloudError('invalid_email', 'Email không hợp lệ.')
    const res = await this.raw('/auth/v1/otp', {
      method: 'POST',
      auth: 'anon',
      body: JSON.stringify({ email: clean, create_user: true }),
    })
    if (!res.ok) throw await failure(res)
  }

  // Đổi mã email lấy phiên đăng nhập
  async verifyCode(email: string, code: string): Promise<Session> {
    const token = code.replace(/\s+/g, '')
    if (!/^\d{6,10}$/.test(token)) throw new CloudError('invalid_code', 'Mã gồm 6–10 chữ số.')
    const res = await this.raw('/auth/v1/verify', {
      method: 'POST',
      auth: 'anon',
      body: JSON.stringify({ type: 'email', email: email.trim().toLowerCase(), token }),
    })
    if (res.status === 400 || res.status === 401 || res.status === 403)
      throw new CloudError('invalid_code', 'Mã không đúng hoặc đã hết hạn.', res.status)
    if (!res.ok) throw await failure(res)
    const s = parseSession(await res.json(), this.now())
    this.saveSession(s)
    return s
  }

  // Access token còn hạn, làm mới nếu sắp hết trong 60 giây
  async accessToken(): Promise<string> {
    const s = this.session()
    if (!s) throw new CloudError('not_signed_in', 'Bạn chưa đăng nhập.')
    if (s.expiresAt - this.now() > 60_000) return s.accessToken
    return (await this.refresh()).accessToken
  }

  // Làm mới phiên (gộp lời gọi trùng); refresh token bị từ chối thì đăng xuất cục bộ
  async refresh(force = false): Promise<Session> {
    if (this.refreshing) return this.refreshing
    const s = this.session()
    if (!s) throw new CloudError('not_signed_in', 'Bạn chưa đăng nhập.')
    if (!force && s.expiresAt - this.now() > 60_000) return s
    this.refreshing = (async () => {
      const res = await this.raw('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        auth: 'anon',
        body: JSON.stringify({ refresh_token: s.refreshToken }),
      })
      if (res.status === 400 || res.status === 401) {
        this.clearSession()
        throw new CloudError('not_signed_in', 'Phiên đăng nhập đã hết hạn.', res.status)
      }
      if (!res.ok) throw await failure(res)
      const next = parseSession(await res.json(), this.now())
      this.saveSession(next)
      return next
    })()
    try {
      return await this.refreshing
    } finally {
      this.refreshing = null
    }
  }

  // Thu hồi refresh token của máy này rồi quên phiên
  async signOut(): Promise<void> {
    if (this.session() && this.config()) {
      try {
        await this.raw('/auth/v1/logout?scope=local', { method: 'POST' })
      } catch {
        // bỏ qua: offline vẫn xoá phiên cục bộ
      }
    }
    this.clearSession()
  }
}
