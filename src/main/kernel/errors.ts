// Lỗi có mã ổn định và thông điệp tiếng Việt cho người học

// Lỗi do đầu vào hoặc trạng thái; router IPC chuyển nguyên cho renderer, không log 'internal'
export class UserError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly hint?: string,
  ) {
    super(message)
    this.name = 'UserError'
  }
}

// Bỏ khoá có giá trị undefined (renderer gửi { field: undefined } nghĩa là không đổi)
export function definedOnly<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>
}
