// Cache TTS trên đĩa, xoá file ít dùng nhất khi vượt dung lượng
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

// Đuôi file theo mime của âm thanh được cache
const EXT: Record<string, string> = { 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }

// Cache TTS: cùng engine, giọng, tốc độ và câu chỉ tổng hợp một lần
export class TtsCache {
  constructor(
    private readonly dir: string,
    private readonly maxBytes = 150 * 1024 * 1024,
  ) {}

  // Tên file là hash SHA-256 của khoá cache
  private file(key: string, ext: string) {
    return path.join(this.dir, `${crypto.createHash('sha256').update(key).digest('hex').slice(0, 40)}.${ext}`)
  }

  // Đọc cache; đọc xong cập nhật mtime để đánh dấu vừa dùng (LRU)
  get(key: string): { data: Uint8Array; mimeType: string } | null {
    for (const [mimeType, ext] of Object.entries(EXT)) {
      const f = this.file(key, ext)
      if (!fs.existsSync(f)) continue
      try {
        const now = new Date()
        fs.utimesSync(f, now, now)
        return { data: new Uint8Array(fs.readFileSync(f)), mimeType }
      } catch {
        return null
      }
    }
    return null
  }

  // Lưu bản tổng hợp; mime lạ thì bỏ qua, lỗi ghi đĩa không ảnh hưởng người dùng
  set(key: string, data: Uint8Array, mimeType: string): void {
    const ext = EXT[mimeType]
    if (!ext) return
    try {
      fs.mkdirSync(this.dir, { recursive: true })
      fs.writeFileSync(this.file(key, ext), data)
      this.prune()
    } catch {
      // Bỏ qua lỗi
    }
  }

  // Xoá file cũ nhất khi tổng dung lượng vượt giới hạn
  private prune() {
    const files = fs
      .readdirSync(this.dir)
      .map((name) => {
        const f = path.join(this.dir, name)
        const st = fs.statSync(f)
        return { f, size: st.size, at: st.mtimeMs }
      })
      .sort((a, b) => b.at - a.at)
    let total = 0
    for (const x of files) {
      total += x.size
      if (total > this.maxBytes) fs.rmSync(x.f, { force: true })
    }
  }
}
