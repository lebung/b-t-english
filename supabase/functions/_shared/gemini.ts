// Client Gemini generateContent cho server: chế độ JSON có kiểm tra và một vòng sửa, ảnh và âm thanh inline
import { toBase64 } from './format.ts'
import type { FetchLike } from './rest.ts'

const BASE = 'https://generativelanguage.googleapis.com/v1beta'
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'

export type AiErrorCode =
  'no_key' | 'invalid_key' | 'quota' | 'rate_limited' | 'safety_blocked' | 'bad_response' | 'network' | 'server'

const MESSAGES_VI: Record<AiErrorCode, string> = {
  no_key: 'Máy chủ chưa được cấu hình AI (thiếu GEMINI_API_KEY).',
  invalid_key: 'Key Gemini của máy chủ không hợp lệ.',
  quota: 'AI của máy chủ đã hết hạn mức, bạn thử lại sau nhé.',
  rate_limited: 'AI đang quá tải, bạn thử lại sau ít phút nhé.',
  safety_blocked: 'AI từ chối trả lời nội dung này.',
  bad_response: 'AI trả lời không hợp lệ, bạn thử lại nhé.',
  network: 'Không kết nối được tới AI, bạn thử lại sau nhé.',
  server: 'Dịch vụ AI đang lỗi, bạn thử lại sau nhé.',
}

// Lỗi AI kèm mã và thông điệp tiếng Việt cho người dùng
export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    detail = '',
  ) {
    super(`${code}${detail ? `: ${detail.slice(0, 200)}` : ''}`)
    this.name = 'AiError'
  }
  get userMessage(): string {
    return MESSAGES_VI[this.code]
  }
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface Media {
  data: Uint8Array
  mimeType: string
}

export interface GenerateInput {
  system: string
  messages: ChatMessage[]
  /** Gắn vào tin nhắn người dùng cuối cùng. */
  image?: Media
  audio?: Media
  json?: boolean
  temperature?: number
  maxOutputTokens?: number
}

/** Thứ sinh được chữ: Gemini thật hoặc bản giả khi test. */
export interface AiModel {
  generate(input: GenerateInput): Promise<string>
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
  error?: { message?: string; status?: string }
}

// Token "suy nghĩ" của Gemini 2.5 tính vào maxOutputTokens: Flash tắt suy nghĩ, Pro cộng thêm ngân sách riêng
export function outputConfigFor(model: string, maxOutputTokens: number) {
  if (/gemini-2\.5-flash/.test(model)) return { maxOutputTokens, thinkingConfig: { thinkingBudget: 0 } }
  if (/gemini-2\.5-pro/.test(model))
    return { maxOutputTokens: maxOutputTokens + 1024, thinkingConfig: { thinkingBudget: 1024 } }
  return { maxOutputTokens }
}

// Client Gemini thật; fetch tiêm được để test
export class Gemini implements AiModel {
  constructor(
    private readonly apiKey: string,
    readonly model: string = DEFAULT_GEMINI_MODEL,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
  ) {}

  // Gọi generateContent và đổi lỗi HTTP/an toàn thành AiError
  async generate(input: GenerateInput): Promise<string> {
    if (!this.apiKey) throw new AiError('no_key')
    const contents = input.messages.map((m, i) => {
      const parts: Record<string, unknown>[] = [{ text: m.content }]
      const last = i === input.messages.length - 1
      if (last && input.image)
        parts.push({ inlineData: { mimeType: input.image.mimeType, data: toBase64(input.image.data) } })
      if (last && input.audio)
        parts.push({ inlineData: { mimeType: input.audio.mimeType, data: toBase64(input.audio.data) } })
      return { role: m.role === 'assistant' ? 'model' : 'user', parts }
    })
    let res: Response
    try {
      res = await this.fetchImpl(`${BASE}/models/${encodeURIComponent(this.model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: input.system }] },
          contents,
          generationConfig: {
            temperature: input.temperature ?? 0.7,
            ...outputConfigFor(this.model, input.maxOutputTokens ?? 4096),
            ...(input.json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      })
    } catch (err) {
      throw new AiError('network', err instanceof Error ? err.message : String(err))
    }
    const data = (await res.json().catch(() => ({}))) as GeminiResponse
    if (!res.ok) {
      const detail = data.error?.message ?? ''
      if (res.status === 400 && /api key/i.test(detail)) throw new AiError('invalid_key', detail)
      if (res.status === 401 || res.status === 403) throw new AiError('invalid_key', detail)
      if (res.status === 429) throw new AiError(/quota/i.test(detail) ? 'quota' : 'rate_limited', detail)
      if (res.status >= 500) throw new AiError('server', detail)
      throw new AiError('bad_response', detail)
    }
    if (data.promptFeedback?.blockReason) throw new AiError('safety_blocked')
    const cand = data.candidates?.[0]
    if (!cand) throw new AiError('bad_response', 'no candidates')
    if (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT')
      throw new AiError('safety_blocked')
    const text = (cand.content?.parts ?? []).map((p) => p.text ?? '').join('')
    if (!text.trim()) throw new AiError('bad_response', 'empty answer')
    if (input.json && cand.finishReason === 'MAX_TOKENS')
      throw new AiError('bad_response', 'answer cut off (MAX_TOKENS)')
    return text
  }
}

/** Do validator ném; thông điệp được đưa lại cho model ở vòng sửa. */
export class InvalidOutput extends Error {}

// Parse JSON từ câu trả lời, bỏ rào ``` hoặc lấy khối {…}
export function parseJsonText(text: string): unknown {
  const clean = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  try {
    const v = JSON.parse(clean)
    // Gemini đôi khi bọc đối tượng trong mảng một phần tử
    return Array.isArray(v) && v.length === 1 && isObj(v[0]) ? v[0] : v
  } catch {
    const start = clean.indexOf('{')
    const end = clean.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(clean.slice(start, end + 1))
      } catch {
        // bỏ qua: báo lỗi bên dưới
      }
    }
    throw new InvalidOutput('The answer was not valid JSON.')
  }
}

// Sinh JSON có kiểm tra, sai thì cho model sửa một lần
export async function generateJson<T>(
  ai: AiModel,
  input: Omit<GenerateInput, 'json'>,
  validate: (raw: unknown) => T,
): Promise<T> {
  let first: string
  try {
    first = await ai.generate({ ...input, json: true })
  } catch (err) {
    // JSON bị cắt ở giới hạn token: hỏi lại một lần, dặn trả lời ngắn hơn
    if (!(err instanceof AiError) || err.code !== 'bad_response' || !/MAX_TOKENS/.test(err.message)) throw err
    const short = await ai.generate({
      ...input,
      json: true,
      system: `${input.system}
Keep the whole answer short (under 250 words) so the JSON is complete.`,
    })
    try {
      return validate(parseJsonText(short))
    } catch (err2) {
      if (err2 instanceof InvalidOutput) throw new AiError('bad_response', err2.message)
      throw err2
    }
  }
  try {
    return validate(parseJsonText(first))
  } catch (err) {
    if (!(err instanceof InvalidOutput)) throw err
    const repair = await ai.generate({
      ...input,
      json: true,
      image: undefined,
      audio: undefined,
      messages: [
        ...input.messages,
        { role: 'assistant', content: first.slice(0, 4000) },
        {
          role: 'user',
          content: `Your answer was invalid: ${err.message} Reply again with one valid JSON object only.`,
        },
      ],
    })
    try {
      return validate(parseJsonText(repair))
    } catch (err2) {
      if (err2 instanceof InvalidOutput) throw new AiError('bad_response', err2.message)
      throw err2
    }
  }
}

// Kiểm tra nhỏ gọn thay zod (bundle Edge không có zod): có phải object thường
export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

// Chuỗi đã cắt gọn, thiếu mà required thì ném InvalidOutput
export function str(v: unknown, max: number, opts: { required?: string; fallback?: string } = {}): string {
  const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
  if (!s && opts.required) throw new InvalidOutput(`Field "${opts.required}" must be a non-empty string.`)
  return (s || opts.fallback || '').slice(0, max)
}

// Danh sách chuỗi tối đa maxItems phần tử, mỗi phần tử ≤ maxLen
export function strList(v: unknown, maxItems: number, maxLen: number): string[] {
  return (
    (Array.isArray(v) ? v : [])
      // Model đôi khi trả object thay vì chuỗi: làm phẳng thay vì bỏ
      .map((x) =>
        isObj(x)
          ? Object.values(x)
              .filter((y) => typeof y === 'string' || typeof y === 'number')
              .join(' – ')
          : x,
      )
      .map((x) => (typeof x === 'string' ? x.trim().slice(0, maxLen) : ''))
      .filter(Boolean)
      .slice(0, maxItems)
  )
}

// Danh sách object tối đa maxItems phần tử
export function objList(v: unknown, maxItems: number): Record<string, unknown>[] {
  return (Array.isArray(v) ? v : []).filter(isObj).slice(0, maxItems)
}
