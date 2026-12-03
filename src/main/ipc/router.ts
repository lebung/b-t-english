// Router IPC có kiểu: kiểm tra payload theo schema và chuẩn hoá lỗi trả về
import { ZodError, type z } from 'zod'
import type { IpcError, IpcResult } from '@shared/ipc'
import { CONTRACT, type Channel, type Contract } from '@modules/contract'
import type { ChannelOutput } from '@shared/ipc'
import { AiError } from '../kernel/ai/types'
import { CloudError } from '../kernel/cloud/client'
import { redactSecrets } from '../kernel/ai/http'
import { InvalidKeyFormatError } from '../kernel/secure/keyStore'
import type { KernelLog } from '../kernel'
import { UserError } from '../kernel/errors'
import { DatabaseClosedError } from '../db/database'

export { UserError }

export type HandlerInput<K extends Channel> = z.output<Contract[K]['input']>
export type Handler<K extends Channel> = (
  input: HandlerInput<K>,
) => ChannelOutput<Contract, K> | Promise<ChannelOutput<Contract, K>>

// Gợi ý đưa người dùng tới trang cài đặt AI khi lỗi do khoá hoặc hạn mức
const AI_HINTS: Partial<Record<string, string>> = {
  no_key: 'ai-settings',
  invalid_key: 'ai-settings',
  quota: 'ai-settings',
  model_not_found: 'ai-settings',
}

// Cắt chuỗi quá dài để thông báo lỗi gọn
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s)

// Bỏ giá trị undefined khỏi object thuần (structured clone vẫn giữ khoá đó)
function stripUndefined(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripUndefined)
  if (!v || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v
  const out: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = stripUndefined(x)
  return out
}

// Khoá ổn định của payload để chặn bấm đúp (dữ liệu nhị phân chỉ tóm tắt)
function payloadKey(channel: string, input: unknown): string {
  return `${channel}\u0000${JSON.stringify(input ?? null, (_k, v: unknown) =>
    v instanceof Uint8Array ? `bin:${v.byteLength}:${v.subarray(0, 64).join('.')}` : v,
  )}`
}

// Thao tác ghi không được chạy hai lần khi bấm đúp: gọi lặp cùng payload trong cửa sổ lặp trả kết quả lần đầu, tránh cộng XP hay tạo dòng trùng
export const REPEAT_GUARDED_CHANNELS = new Set<string>([
  'vocab:review',
  'grammar:submit',
  'grammar:generate',
  'reading:complete',
  'reading:addHighlight',
  'reading:generate',
  'reading:retell',
  'listening:submit',
  'listening:generate',
  'speaking:submit',
  'speaking:pronComplete',
  'speaking:roleplayTurn',
  'writing:submit',
  'writing:selfCorrect',
  'cinema:advance',
  'cinema:generate',
  'tutor:create',
  'tutor:send',
  'coach:generateReport',
  'coach:applyPlan',
  'coach:askHabits',
  'journey:assessmentAnswer',
  'journey:assessmentFinish',
  'journey:assessmentWriting',
  'journey:assessmentSpeaking',
  'journey:courseComplete',
  'journey:roadmapGenerate',
  'library:addBookmark',
  'data:createBackup',
  'cloud:createBackup',
])

// Tuỳ chọn của router
export interface RouterOptions {
  /** Thời gian (ms) trả lại kết quả cũ cho lời gọi lặp (0 = chỉ khi đang chạy) */
  repeatWindowMs?: number
}

// Chuẩn hoá lỗi thành IpcError để renderer không thấy stack hay bí mật
export function toIpcError(err: unknown, log?: KernelLog, channel?: string): IpcError {
  if (err instanceof AiError) {
    const hint = AI_HINTS[err.code]
    return { code: `ai_${err.code}`, message: err.userMessage, ...(hint ? { hint } : {}) }
  }
  if (err instanceof CloudError) {
    const hint = err.code === 'not_configured' || err.code === 'not_signed_in' ? { hint: 'account-settings' } : {}
    return { code: `cloud_${err.code}`, message: err.message, ...hint }
  }
  if (err instanceof UserError) return { code: err.code, message: err.message, ...(err.hint ? { hint: err.hint } : {}) }
  if (err instanceof InvalidKeyFormatError)
    return { code: 'invalid_key_format', message: 'API key không đúng định dạng.' }
  if (err instanceof DatabaseClosedError)
    return {
      code: 'db_closed',
      message: 'Ứng dụng đang khởi động lại để mở dữ liệu vừa khôi phục. Vui lòng đợi trong giây lát.',
    }
  // Đường dẫn có thể chứa khoá do người học nhập nên giữ thông báo ngắn
  if (err instanceof ZodError) {
    const first = err.issues[0]
    const where = first ? clip(first.path.map(String).join('.') || 'input', 80) : ''
    return {
      code: 'invalid_input',
      message: `Dữ liệu không hợp lệ${first ? ` (${where}: ${clip(first.message, 160)})` : ''}.`,
    }
  }
  // Lỗi lạ: ghi log đã che bí mật, chỉ trả thông báo chung cho renderer
  const msg = err instanceof Error ? err.message : String(err)
  log?.error(
    `ipc ${channel ?? '?'} failed: ${redactSecrets(msg)}${err instanceof Error && err.stack ? ` ${redactSecrets(err.stack.split('\n').slice(0, 4).join(' | '))}` : ''}`,
  )
  return {
    code: 'internal',
    message: 'Đã xảy ra lỗi không mong muốn. Chi tiết đã được ghi vào nhật ký (Cài đặt → Chẩn đoán).',
  }
}

// Router: đăng ký handler, kiểm tra payload theo schema và điều phối
export class IpcRouter {
  private readonly handlers = new Map<string, (input: unknown) => unknown>()

  // Các lời gọi giống hệt đang chạy: lời gọi thứ hai dùng chung promise của lần đầu
  private readonly inflight = new Map<string, Promise<IpcResult<unknown>>>()
  // Thao tác ghi vừa xong (khoá payload → thời điểm và kết quả)
  private readonly recent = new Map<string, { at: number; result: IpcResult<unknown> }>()
  private readonly repeatWindowMs: number

  constructor(
    private readonly log?: KernelLog,
    opts: RouterOptions = {},
  ) {
    this.repeatWindowMs = opts.repeatWindowMs ?? 0
  }

  // Đăng ký handler cho một kênh; kênh phải có trong contract và chỉ đăng ký một lần
  handle<K extends Channel>(channel: K, handler: Handler<K>): void {
    if (!(channel in CONTRACT)) throw new Error(`Channel ${channel} is not in the IPC contract`)
    if (this.handlers.has(channel)) throw new Error(`Channel ${channel} registered twice`)
    this.handlers.set(channel, handler as (input: unknown) => unknown)
  }

  has(channel: string): boolean {
    return this.handlers.has(channel)
  }

  // Kênh khai báo trong contract nhưng chưa có handler (có test kiểm tra)
  missing(): string[] {
    return Object.keys(CONTRACT).filter((c) => !this.handlers.has(c))
  }

  // Kiểm tra payload, chống chạy lặp rồi chạy handler và trả IpcResult
  async dispatch(channel: string, payload: unknown): Promise<IpcResult<unknown>> {
    const handler = this.handlers.get(channel)
    const def = (CONTRACT as Record<string, { input: z.ZodType } | undefined>)[channel]
    if (!handler || !def)
      return {
        ok: false,
        error: { code: 'unknown_channel', message: `Unknown channel ${clip(String(channel), 60)}` },
      }
    let input: unknown
    let key: string
    try {
      input = stripUndefined(def.input.parse(payload))
      key = payloadKey(channel, input)
    } catch (err) {
      return { ok: false, error: toIpcError(err, this.log, channel) }
    }
    const running = this.inflight.get(key)
    if (running) return running
    const guarded = REPEAT_GUARDED_CHANNELS.has(channel) && this.repeatWindowMs > 0
    if (guarded) {
      const prev = this.recent.get(key)
      if (prev && Date.now() - prev.at < this.repeatWindowMs) return prev.result
    }
    // Chạy handler, mọi lỗi đều chuyển thành IpcError
    const run = (async (): Promise<IpcResult<unknown>> => {
      try {
        const data = await handler(input)
        return { ok: true, data: data === undefined ? null : data }
      } catch (err) {
        return { ok: false, error: toIpcError(err, this.log, channel) }
      }
    })()
    this.inflight.set(key, run)
    const result = await run.finally(() => this.inflight.delete(key))
    // Lưu kết quả thành công và dọn các mục đã quá hạn
    if (guarded && result.ok) {
      const now = Date.now()
      for (const [k, v] of this.recent) if (now - v.at >= this.repeatWindowMs) this.recent.delete(k)
      this.recent.set(key, { at: now, result })
    }
    return result
  }
}
