// Logger file xoay vòng; mọi dòng đều qua redactSecrets
import fs from 'node:fs'
import path from 'node:path'
import { redactSecrets } from './ai/http'

export type LogLevel = 'info' | 'warn' | 'error'

// Logger file xoay vòng, tối đa `keep` file cũ
export class Logger {
  private readonly file: string

  constructor(
    dir: string,
    private readonly maxBytes = 1_000_000,
    private readonly keep = 3,
  ) {
    fs.mkdirSync(dir, { recursive: true })
    this.file = path.join(dir, 'lingua-quest.log')
  }

  get path(): string {
    return this.file
  }

  // Ghi một dòng đã che bí mật, gộp khoảng trắng và cắt 2000 ký tự
  log(level: LogLevel, message: string): void {
    const line = `${new Date().toISOString()} [${level}] ${redactSecrets(message).replace(/\s+/g, ' ').slice(0, 2000)}\n`
    try {
      this.rotate()
      fs.appendFileSync(this.file, line)
    } catch {
      // Bỏ qua lỗi
    }
    // eslint-disable-next-line no-console
    if (process.env.NODE_ENV === 'development') console.log(line.trim())
  }

  info = (m: string) => this.log('info', m)
  warn = (m: string) => this.log('warn', m)
  error = (m: string) => this.log('error', m)

  // Xoay vòng khi file vượt maxBytes: .1 -> .2 ..., xoá file quá `keep`
  private rotate() {
    if (!fs.existsSync(this.file) || fs.statSync(this.file).size < this.maxBytes) return
    for (let i = this.keep - 1; i >= 1; i--) {
      const src = `${this.file}.${i}`
      if (fs.existsSync(src)) fs.renameSync(src, `${this.file}.${i + 1}`)
    }
    fs.renameSync(this.file, `${this.file}.1`)
    const oldest = `${this.file}.${this.keep + 1}`
    if (fs.existsSync(oldest)) fs.unlinkSync(oldest)
  }

  // Lấy N dòng cuối để hiển thị/gửi báo lỗi
  tail(lines = 200): string {
    try {
      return fs.readFileSync(this.file, 'utf8').split('\n').slice(-lines).join('\n')
    } catch {
      return ''
    }
  }
}
