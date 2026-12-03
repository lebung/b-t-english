// Mã hoá khoá bằng safeStorage; khoá không vào SQLite, log, sao lưu
import fs from 'node:fs'
import path from 'node:path'
import type { UserProviderId } from '@shared/types'
import { writeFileAtomic } from '../../db/database'

// Các bí mật được giữ: khoá AI, token Telegram và phiên đám mây
export type SecretId = UserProviderId | 'telegram' | 'cloud'

export interface Cipher {
  isEncryptionAvailable(): boolean
  encryptString(plain: string): Buffer
  decryptString(encrypted: Buffer): string
}

type Stored = Partial<Record<SecretId, string>>

// Kho khoá mã hoá bằng safeStorage (DPAPI trên Windows)
export class KeyStore {
  // Chỉ dùng khi OS không mã hoá được: khoá sống trong phiên, không ghi ra đĩa
  private readonly memory = new Map<SecretId, string>()

  constructor(
    private readonly file: string,
    private readonly cipher: Cipher,
  ) {}

  get encryptionAvailable(): boolean {
    try {
      return this.cipher.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  // File hỏng (null, mảng, số...) coi như không có khoá, không làm sập các lệnh AI
  private read(): Stored {
    try {
      if (!fs.existsSync(this.file)) return {}
      const parsed: unknown = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
      return Object.fromEntries(
        Object.entries(parsed).filter(([, v]) => typeof v === 'string' && v.length > 0),
      ) as Stored
    } catch {
      return {}
    }
  }

  // Ghi nguyên tử để không hỏng file khoá khi mất điện
  private write(data: Stored) {
    writeFileAtomic(this.file, new TextEncoder().encode(JSON.stringify(data)))
  }

  // Lấy khoá: ưu tiên bộ nhớ, rồi giải mã từ file; lỗi giải mã trả null
  get(provider: SecretId): string | null {
    const mem = this.memory.get(provider)
    if (mem) return mem
    const enc = this.read()[provider]
    if (!enc || !this.encryptionAvailable) return null
    try {
      return this.cipher.decryptString(Buffer.from(enc, 'base64'))
    } catch {
      return null
    }
  }

  has(provider: SecretId): boolean {
    return this.get(provider) !== null
  }

  // Gợi ý che dạng "••••3xQz" – dạng duy nhất khoá được đưa ra ngoài main
  hint(provider: SecretId): string | null {
    const key = this.get(provider)
    return key ? `••••${key.slice(-4)}` : null
  }

  // Lưu khoá: mã hoá ra file, hoặc giữ trong bộ nhớ nếu OS không hỗ trợ
  set(provider: SecretId, key: string): { persisted: boolean } {
    // Phiên đám mây là JSON chứa JWT dài nên giới hạn độ dài lớn hơn
    const clean = normalizeKey(key, provider === 'cloud' ? 16_000 : 300)
    if (!this.encryptionAvailable) {
      this.memory.set(provider, clean)
      return { persisted: false }
    }
    const data = this.read()
    data[provider] = this.cipher.encryptString(clean).toString('base64')
    this.write(data)
    this.memory.delete(provider)
    return { persisted: true }
  }

  // Xoá khoá khỏi bộ nhớ và file
  remove(provider: SecretId): void {
    this.memory.delete(provider)
    const data = this.read()
    delete data[provider]
    if (fs.existsSync(this.file) || Object.keys(data).length) this.write(data)
  }

  static defaultPath(userDataDir: string): string {
    return path.join(userDataDir, 'secure', 'keys.bin')
  }
}

export class InvalidKeyFormatError extends Error {
  constructor() {
    super('API key format looks wrong (no spaces, 20–300 characters).')
  }
}

// Cắt khoảng trắng và kiểm tra độ dài/định dạng khoá
export function normalizeKey(key: string, maxLength = 300): string {
  const clean = key.trim()
  if (clean.length < 20 || clean.length > maxLength || /\s/.test(clean)) throw new InvalidKeyFormatError()
  return clean
}
