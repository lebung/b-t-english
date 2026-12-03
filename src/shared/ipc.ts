// Nền tảng hợp đồng IPC: mỗi kênh có schema đầu vào và kiểu đầu ra
import { z } from 'zod'

// Định nghĩa một kênh IPC: schema đầu vào (main kiểm tra, preload chỉ chuyển tiếp kênh có trong hợp đồng)
export interface ChannelDef<I extends z.ZodType = z.ZodType, O = unknown> {
  input: I
  /** Trường ảo mang kiểu đầu ra, không bao giờ gán lúc chạy. */
  readonly _out?: { t: O }
}

// Khai báo kênh: channel<Output>()(inputSchema); curry để chỉ rõ kiểu đầu ra
export const channel =
  <O>() =>
  <I extends z.ZodType>(input: I): ChannelDef<I, O> => ({ input })

// Số đo bị kẹp vào [min, max] thay vì từ chối, để trang mở lâu/đồng hồ nhảy không mất kết quả; NaN/Infinity vẫn bị chặn
export const clampedNumber = (min: number, max: number) => z.number().transform((v) => Math.min(max, Math.max(min, v)))

// Chuỗi tự do bị cắt còn max ký tự thay vì từ chối (ô tìm kiếm, lệnh bot)
export const truncatedText = (max: number) =>
  z
    .string()
    .max(10_000)
    .transform((s) => Array.from(s).slice(0, max).join(''))

// Schema cho kênh không nhận tham số
export const NoInput = z.undefined().optional()

// Hình dạng của một hợp đồng IPC
export type ContractShape = Record<string, ChannelDef>

export type ChannelInput<C extends ContractShape, K extends keyof C> = z.input<C[K]['input']>
export type ChannelOutput<C extends ContractShape, K extends keyof C> = NonNullable<C[K]['_out']>['t']

// Lỗi chuẩn trả về từ IPC
export interface IpcError {
  code: string
  message: string
  /** Gợi ý thêm cho UI (vd trang cài đặt nào sửa được lỗi). */
  hint?: string
}

// Kết quả IPC: thành công mang dữ liệu, thất bại mang lỗi
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError }

// Sự kiện main đẩy xuống renderer
export const PUSH_EVENTS = ['reward', 'navigate', 'toast', 'data-changed', 'update-status'] as const
export type PushEvent = (typeof PUSH_EVENTS)[number]

// Cầu nối preload mở ra tại window.lq
export interface LqBridge {
  invoke(channel: string, payload?: unknown): Promise<IpcResult<unknown>>
  on(event: PushEvent, listener: (payload: unknown) => void): () => void
  platform: string
}
