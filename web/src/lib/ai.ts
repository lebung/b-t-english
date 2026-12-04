// Gọi các việc AI của máy chủ (Edge Function "ai"): {kind, input} → {result, usage}
// Server tự dựng prompt; client chỉ gửi dữ liệu có cấu trúc và kiểm tra kết quả bằng zod
import { z } from 'zod'
import { CloudError } from './supabase'

export interface Invoker {
  invoke<T>(name: string, body: unknown): Promise<T>
}

export type AiErrorKind = 'offline' | 'signed_out' | 'not_deployed' | 'no_ai' | 'quota' | 'bad_answer' | 'other'

/** Lỗi khi gọi AI, kèm loại để hiện lời nhắn phù hợp. */
export class AiCallError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
  ) {
    super(message)
    this.name = 'AiCallError'
  }
}

const MESSAGES: Record<AiErrorKind, string> = {
  offline: 'Không có mạng. Kết nối mạng rồi thử lại nhé.',
  signed_out: 'Phiên đăng nhập đã hết, bạn đăng nhập lại nhé.',
  not_deployed: 'Máy chủ chưa có tính năng AI này. Hãy cập nhật máy chủ (deploy function "ai").',
  no_ai: 'Máy chủ chưa bật AI.',
  quota: 'Hôm nay bạn đã dùng hết lượt AI. Mai thử lại nhé.',
  bad_answer: 'AI trả lời không hợp lệ, bạn thử lại nhé.',
  other: 'Không gọi được AI, bạn thử lại sau nhé.',
}

// Đổi lỗi bất kỳ thành AiCallError có lời nhắn tiếng Việt
export function toAiError(e: unknown): AiCallError {
  if (e instanceof AiCallError) return e
  if (e instanceof CloudError) {
    const kind: AiErrorKind =
      e.code === 'network'
        ? 'offline'
        : e.code === 'not_signed_in' || e.status === 401
          ? 'signed_out'
          : e.code === 'not_found' || e.status === 404
            ? 'not_deployed'
            : e.status === 503
              ? 'no_ai'
              : e.code === 'rate_limited' || e.status === 429
                ? 'quota'
                : 'other'
    // Thông điệp tiếng Việt của server (nếu có) rõ hơn lời chung
    const msg = kind === 'other' && /[à-ỹ]/i.test(e.message) ? e.message : MESSAGES[kind]
    return new AiCallError(kind, msg)
  }
  return new AiCallError('other', MESSAGES.other)
}

// Lời nhắn hiển thị cho người dùng
export const aiErrorText = (e: unknown): string => toAiError(e).message

const Envelope = z.object({ result: z.unknown(), usage: z.object({ used: z.number(), limit: z.number() }).optional() })

/** Lượt AI đã dùng hôm nay (cập nhật sau mỗi lần gọi thành công). */
export let lastUsage: { used: number; limit: number } | null = null

// Gọi một việc AI và kiểm tra kết quả
export async function askAi<T>(client: Invoker, kind: string, input: unknown, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await client.invoke<unknown>('ai', { kind, input })
  } catch (e) {
    throw toAiError(e)
  }
  const env = Envelope.safeParse(raw)
  if (!env.success) throw new AiCallError('bad_answer', MESSAGES.bad_answer)
  if (env.data.usage) lastUsage = env.data.usage
  const out = schema.safeParse(env.data.result)
  if (!out.success) throw new AiCallError('bad_answer', MESSAGES.bad_answer)
  return out.data
}

// Blob → base64 (không có tiền tố data:)
export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  const step = 0x8000
  for (let i = 0; i < buf.length; i += step) bin += String.fromCharCode(...buf.subarray(i, i + step))
  return btoa(bin)
}

// Chuyển bản ghi giọng nói thành chữ (server dùng Gemini nghe âm thanh)
export async function transcribe(
  client: Invoker,
  audio: Blob,
  opts: { expected?: string; lang?: 'en' | 'vi' } = {},
): Promise<string> {
  const out = await askAi(
    client,
    'stt',
    {
      audio: await blobToBase64(audio),
      mimeType: audio.type || 'audio/mp4',
      expected: opts.expected?.slice(0, 2000) ?? '',
      lang: opts.lang ?? 'en',
    },
    z.object({ text: z.string() }),
  )
  return out.text.trim()
}
