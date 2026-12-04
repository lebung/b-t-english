// Hợp đồng chung của các việc AI cho điện thoại: server tự dựng prompt từ dữ liệu có cấu trúc,
// không nhận prompt thô từ client (để function không thành proxy AI mở)
import type { AiModel } from '../gemini.ts'

/** Dữ liệu vào sai: trả 400 kèm thông điệp tiếng Việt. */
export class BadInput extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BadInput'
  }
}

/** Ngữ cảnh mỗi lần chạy. */
export interface TaskContext {
  ai: AiModel
  now: Date
}

/** Một loại việc AI; `parse` kiểm tra đầu vào (ném BadInput), `run` gọi model và trả JSON đã kiểm tra. */
export interface AiTask<I = unknown, O = unknown> {
  parse(input: unknown): I
  run(ctx: TaskContext, input: I): Promise<O>
}

// Dựng task có kiểu đầy đủ mà vẫn gom được vào một Record<string, AiTask>
export function task<I, O>(t: AiTask<I, O>): AiTask {
  return t as unknown as AiTask
}

// Các helper kiểm tra đầu vào (bundle Edge không có zod)
export const inObj = (v: unknown): Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new BadInput('Dữ liệu gửi lên không hợp lệ.')
  return v as Record<string, unknown>
}

// Chuỗi bắt buộc (hoặc tuỳ chọn khi optional), cắt tối đa max ký tự
export function inStr(v: unknown, name: string, max: number, optional = false): string {
  const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
  if (!s && !optional) throw new BadInput(`Thiếu ${name}.`)
  if (s.length > max) throw new BadInput(`${name} quá dài (tối đa ${max} ký tự).`)
  return s
}

// Số trong khoảng, thiếu thì lấy mặc định
export function inNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

// Danh sách chuỗi, mỗi phần tử ≤ maxLen, tối đa maxItems
export function inStrList(v: unknown, maxItems: number, maxLen: number): string[] {
  return (Array.isArray(v) ? v : [])
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems)
}

// Một giá trị trong tập cho phép
export function inEnum<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback
}
