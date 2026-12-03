// Cài đặt dạng key/value có mặc định, yêu thích và đánh dấu
import type { AppSettings, Bookmark, Favorite } from '@shared/types'
import { SettingsPatchSchema } from '@shared/kernelContract'
import type { AppDatabase } from '../../db/database'

// Giá trị mặc định của mọi cài đặt
export const DEFAULT_SETTINGS: AppSettings = {
  uiLanguage: 'vi',
  theme: 'dark',
  accent: 'aurora',
  notificationsEnabled: true,
  reminderTime: '20:00',
  ttsEngine: 'system',
  systemVoiceUri: '',
  speechRate: 1,
  showVietnameseHints: true,
  reduceMotion: false,
  dailyGoalXp: 50,
  runInBackground: true,
  launchAtLogin: false,
  autoUpdate: true,
  appMode: 'english',
}

// Dịch vụ cài đặt (key/value), yêu thích và đánh dấu
export class SettingsService {
  constructor(
    private readonly db: AppDatabase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // Đọc cài đặt: mặc định ghi đè bởi giá trị đã lưu hợp lệ
  get(): AppSettings {
    const rows = this.db.all<{ key: string; value: string }>('SELECT key, value FROM app_settings')
    const out: AppSettings = { ...DEFAULT_SETTINGS }
    const shape = SettingsPatchSchema.shape as Record<string, { safeParse(v: unknown): { success: boolean } }>
    for (const r of rows) {
      if (!(r.key in DEFAULT_SETTINGS)) continue
      try {
        const v: unknown = JSON.parse(r.value)
        // Dòng hỏng hoặc sửa tay (sai kiểu, ngoài khoảng) giữ mặc định, không đến UI
        if (v !== undefined && v !== null && (shape[r.key]?.safeParse(v).success ?? true))
          (out as unknown as Record<string, unknown>)[r.key] = v
      } catch {
        // Bỏ qua lỗi
      }
    }
    return out
  }

  // Lưu các cài đặt trong patch trong một transaction; khoá lạ hoặc undefined bị bỏ
  update(patch: Partial<AppSettings>): AppSettings {
    this.db.transaction(() => {
      for (const [k, v] of Object.entries(patch)) {
        if (!(k in DEFAULT_SETTINGS) || v === undefined) continue
        this.db.run(
          'INSERT INTO app_settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          [k, JSON.stringify(v)],
        )
      }
    })
    return this.get()
  }

  /** Cờ nội bộ không hiển thị như cài đặt người dùng (vd ngày nhắc gần nhất). */
  getFlag(key: string): string | null {
    const v = this.db.value<string>('SELECT value FROM app_settings WHERE key = ?', [`flag:${key}`])
    return v ?? null
  }

  setFlag(key: string, value: string): void {
    this.db.run(
      'INSERT INTO app_settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [`flag:${key}`, value],
    )
  }

  // Yêu thích, mới nhất trước; lọc theo loại nếu có
  favorites(kind?: string): Favorite[] {
    return this.db
      .all<{ id: number; kind: string; ref: string; title: string; created_at: string }>(
        `SELECT * FROM favorites ${kind ? 'WHERE kind = ?' : ''} ORDER BY created_at DESC`,
        kind ? [kind] : [],
      )
      .map((r) => ({ id: r.id, kind: r.kind, ref: r.ref, title: r.title, createdAt: r.created_at }))
  }

  isFavorite(kind: string, ref: string): boolean {
    return Number(this.db.value('SELECT COUNT(*) FROM favorites WHERE kind = ? AND ref = ?', [kind, ref]) ?? 0) > 0
  }

  // Bật/tắt yêu thích; trả true khi vừa thêm
  toggleFavorite(kind: string, ref: string, title: string): boolean {
    if (this.isFavorite(kind, ref)) {
      this.db.run('DELETE FROM favorites WHERE kind = ? AND ref = ?', [kind, ref])
      return false
    }
    this.db.run('INSERT INTO favorites(kind, ref, title, created_at) VALUES (?, ?, ?, ?)', [
      kind,
      ref,
      title.slice(0, 200),
      this.now().toISOString(),
    ])
    return true
  }

  // Đánh dấu, mới nhất trước; lọc theo loại và tham chiếu nếu có
  bookmarks(kind?: string, ref?: string): Bookmark[] {
    const where: string[] = []
    const params: string[] = []
    if (kind) {
      where.push('kind = ?')
      params.push(kind)
    }
    if (ref) {
      where.push('ref = ?')
      params.push(ref)
    }
    return this.db
      .all<{
        id: number
        kind: string
        ref: string
        title: string
        note: string
        position: string
        created_at: string
      }>(
        `SELECT * FROM bookmarks ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC`,
        params,
      )
      .map((r) => ({ ...r, createdAt: r.created_at }))
  }

  // Thêm đánh dấu (cắt độ dài các trường) rồi trả danh sách của mục đó
  addBookmark(b: Omit<Bookmark, 'id' | 'createdAt'>): Bookmark[] {
    this.db.run('INSERT INTO bookmarks(kind, ref, title, note, position, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      b.kind,
      b.ref,
      b.title.slice(0, 200),
      b.note.slice(0, 1000),
      b.position.slice(0, 200),
      this.now().toISOString(),
    ])
    return this.bookmarks(b.kind, b.ref)
  }

  removeBookmark(id: number): void {
    this.db.run('DELETE FROM bookmarks WHERE id = ?', [id])
  }
}
