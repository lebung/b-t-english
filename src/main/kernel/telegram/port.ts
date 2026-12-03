// Hợp đồng giữa bot Telegram và phần còn lại của app

// Module không gọi API Telegram trực tiếp, chỉ gửi qua port này
export interface TelegramButton {
  text: string
  /** Callback data, tối đa 64 byte, vd "review:42:3" */
  data: string
}

export interface TelegramReply {
  /** Văn bản thuần (tự escape) */
  text?: string
  /** HTML con của Telegram; người gọi phải tự escape chữ người dùng */
  html?: string
  /** Bàn phím inline: các hàng nút */
  buttons?: TelegramButton[][]
  photo?: { data: Uint8Array; filename: string; caption?: string }
  /** Câu trả lời bằng giọng nói (vd TTS câu tiếng Anh) */
  audio?: { data: Uint8Array; filename: string; mimeType: string; caption?: string }
  /** Chỉ cho callback: sửa tin chứa nút vừa bấm thay vì gửi tin mới */
  edit?: boolean
  /** Chỉ cho callback: thông báo nhỏ hiện qua answerCallbackQuery */
  toast?: string
}

export interface TelegramContext {
  chatId: string
  /** Phần chữ sau tên lệnh, đã trim */
  args: string
  firstName?: string
}

export interface TelegramCommand {
  /** Tên lệnh không có dấu gạch chéo, chữ thường a-z0-9_ */
  name: string
  description: { en: string; vi: string }
  run(ctx: TelegramContext): Promise<TelegramReply | TelegramReply[] | void>
}

export interface TelegramPort {
  /** Đã có token bot và chat được liên kết */
  isConnected(): boolean
  /** Gửi tới chat đã liên kết; trả false (không ném lỗi) nếu chưa nối hoặc gửi hỏng */
  send(reply: TelegramReply | TelegramReply[]): Promise<boolean>
  registerCommand(cmd: TelegramCommand): void
  /** Xử lý callback nút có data bắt đầu bằng "prefix:" */
  registerCallback(prefix: string, handler: (data: string, ctx: TelegramContext) => Promise<TelegramReply | void>): void
}

// Bản giả dùng khi dịch vụ thật chưa nối (test hoặc chưa cấu hình Telegram)
export class NullTelegram implements TelegramPort {
  readonly commands: TelegramCommand[] = []
  readonly callbacks = new Map<string, (data: string, ctx: TelegramContext) => Promise<TelegramReply | void>>()
  readonly sent: (TelegramReply | TelegramReply[])[] = []
  isConnected() {
    return false
  }
  async send(reply: TelegramReply | TelegramReply[]) {
    this.sent.push(reply)
    return false
  }
  registerCommand(cmd: TelegramCommand) {
    this.commands.push(cmd)
  }
  registerCallback(prefix: string, handler: (data: string, ctx: TelegramContext) => Promise<TelegramReply | void>) {
    this.callbacks.set(prefix, handler)
  }
}
