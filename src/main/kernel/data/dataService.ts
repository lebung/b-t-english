// Sao lưu, khôi phục, nhập/xuất dữ liệu học; không bao giờ chứa khoá API
import fs from 'node:fs'
import path from 'node:path'
import initSqlJs from 'sql.js'
import type { BackupInfo } from '@shared/types'
import { writeFileAtomic, type AppDatabase } from '../../db/database'
import { LATEST_SCHEMA_VERSION } from '../../db/migrations'
import { UserError } from '../errors'
import type { VocabHub } from '../vocab/vocabHub'

// Các bảng đưa vào file xuất JSON
const EXPORT_TABLES = [
  'user_profile',
  'learning_goals',
  'skill_levels',
  'assessments',
  'roadmaps',
  'roadmap_weeks',
  'lessons',
  'vocabulary',
  'review_schedules',
  'review_logs',
  'writing_submissions',
  'speaking_sessions',
  'listening_history',
  'reading_history',
  'reading_highlights',
  'story_progress',
  'xp_events',
  'achievements',
  'quests',
  'daily_stats',
  'activity_log',
  'tutor_conversations',
  'tutor_messages',
  'telegram_messages',
  'learner_mistakes',
  'evidence_events',
  'assessment_answers',
  'lesson_attempts',
  'favorites',
  'bookmarks',
]

// Cấu trúc file xuất JSON toàn bộ dữ liệu học
export interface ExportFile {
  format: 'lingua-quest-export'
  version: 1
  schemaVersion: number
  exportedAt: string
  tables: Record<string, Record<string, unknown>[]>
}

// BOM UTF-8 đặt đầu file CSV
const BOM = String.fromCharCode(0xfeff)
// Dấu thời gian dùng trong tên file sao lưu
const stamp = (d: Date) => d.toISOString().replace(/[:T]/g, '-').replace(/\..+$/, '')

/** Số dòng tối đa đọc từ một file nhập; phần dư được tính là bỏ qua. */
export const IMPORT_MAX_ROWS = 20_000

// Ô CSV: thêm nháy khi cần và vô hiệu công thức (OWASP formula injection)
export function csvCell(v: unknown): string {
  // Ô bắt đầu bằng = + - @ TAB hoặc CR được thêm ' để Excel/Sheets coi là chữ
  let s = v === null || v === undefined ? '' : String(v)
  if (/^'*[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Đảo bước chống formula injection của csvCell khi nhập
function uncsvCell(s: string): string {
  return /^'+[=+\-@\t\r]/.test(s) ? s.slice(1) : s
}

// NUL hoặc nhiều ký tự thay thế U+FFFD nghĩa là file không phải văn bản
function looksBinary(text: string): boolean {
  const head = text.slice(0, 8192)
  if (head.includes('\u0000')) return true
  const bad = head.split('\ufffd').length - 1
  return head.length > 0 && bad / head.length > 0.02
}

// Cắt chuỗi về tối đa max ký tự, giống giới hạn schema IPC
const cap = (v: unknown, max: number): string =>
  (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v)).trim().slice(0, max)

const importError = (message: string) => new UserError('invalid_import', message)

// Parser CSV theo RFC 4180 (ô có nháy, nháy kép thoát, CRLF)
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.startsWith(BOM) ? text.slice(1) : text
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((x) => x.trim()))
}

// Dịch vụ sao lưu, khôi phục và nhập/xuất dữ liệu
export class DataService {
  constructor(
    private readonly db: AppDatabase,
    private readonly backupDir: string,
    private readonly vocab: VocabHub,
    private readonly wasmDir?: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // Tạo bản sao lưu SQLite theo nhãn; nhãn 'auto' chỉ giữ 10 bản mới nhất
  createBackup(label: 'manual' | 'auto' | 'pre-restore' | 'before-join' = 'manual'): BackupInfo {
    fs.mkdirSync(this.backupDir, { recursive: true })
    const base = `lingua-quest-${label}-${stamp(this.now())}`
    // Hai bản cùng một giây (bấm đúp, hoặc pre-restore ngay sau bản thủ công) lấy tên khác nhau
    let file = path.join(this.backupDir, `${base}.sqlite`)
    for (let n = 2; fs.existsSync(file); n++) file = path.join(this.backupDir, `${base}-${n}.sqlite`)
    writeFileAtomic(file, this.db.exportBytes())
    // File .bak do ghi nguyên tử để lại không cần giữ; có thể không tồn tại
    try {
      fs.unlinkSync(`${file}.bak`)
    } catch {
      // Bỏ qua lỗi
    }
    if (label === 'auto') this.prune('auto', 10)
    if (label === 'before-join') this.prune('before-join', 5)
    return this.info(file)
  }

  // Giữ `keep` bản mới nhất theo nhãn, xoá các bản cũ hơn
  private prune(label: string, keep: number) {
    const files = this.listBackups().filter((b) => b.name.includes(`-${label}-`))
    for (const b of files.slice(keep)) fs.rmSync(b.file, { force: true })
  }

  private info(file: string): BackupInfo {
    const st = fs.statSync(file)
    return { file, name: path.basename(file), sizeBytes: st.size, createdAt: st.mtime.toISOString() }
  }

  // Danh sách bản sao lưu, mới nhất trước
  listBackups(): BackupInfo[] {
    if (!fs.existsSync(this.backupDir)) return []
    return fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith('.sqlite'))
      .map((f) => this.info(path.join(this.backupDir, f)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  // Chỉ xoá file .sqlite nằm trong thư mục sao lưu, không đụng file ngoài
  deleteBackup(file: string): void {
    const resolved = path.resolve(file)
    if (path.dirname(resolved) !== path.resolve(this.backupDir) || !resolved.endsWith('.sqlite'))
      throw new UserError('invalid_backup', 'Chỉ có thể xoá bản sao lưu nằm trong thư mục sao lưu của B&T English.')
    fs.rmSync(resolved, { force: true })
  }

  // Kiểm tra file là bản sao lưu B&T English mà phiên bản này mở được
  async validateBackup(file: string): Promise<{ schemaVersion: number; words: number }> {
    const SQL = await initSqlJs(
      this.wasmDir ? { locateFile: (f: string) => path.join(this.wasmDir as string, f) } : undefined,
    )
    let bytes: Buffer
    try {
      if (!fs.statSync(file).isFile()) throw new Error('not a file')
      bytes = fs.readFileSync(file)
    } catch {
      throw new UserError('invalid_backup', 'Không tìm thấy hoặc không đọc được file sao lưu.')
    }
    // Kiểm tra chữ ký SQLite trước khi mở bằng sql.js
    if (bytes.subarray(0, 15).toString('latin1') !== 'SQLite format 3')
      throw new UserError('invalid_backup', 'File này không phải bản sao lưu B&T English (không phải SQLite).')
    const db = new SQL.Database(bytes)
    try {
      let ok: unknown = null
      let v = 0
      let words = 0
      try {
        ok = db.exec('PRAGMA integrity_check')[0]?.values[0]?.[0]
        if (ok === 'ok') {
          v = Number(db.exec('SELECT MAX(version) FROM schema_migrations')[0]?.values[0]?.[0] ?? 0)
          words = Number(db.exec('SELECT COUNT(*) FROM vocabulary')[0]?.values[0]?.[0] ?? 0)
        }
      } catch {
        // Trang DB hỏng, hoặc file SQLite không có bảng của B&T English
        if (ok === 'ok') throw new UserError('invalid_backup', 'File này không phải bản sao lưu B&T English.')
      }
      if (ok !== 'ok') throw new UserError('invalid_backup', 'File sao lưu bị hỏng (kiểm tra toàn vẹn thất bại).')
      if (!v) throw new UserError('invalid_backup', 'File này không phải bản sao lưu B&T English.')
      if (v > LATEST_SCHEMA_VERSION)
        throw new UserError(
          'backup_too_new',
          'Bản sao lưu được tạo bởi phiên bản B&T English mới hơn. Hãy cập nhật ứng dụng rồi thử lại.',
        )
      return { schemaVersion: v, words }
    } finally {
      db.close()
    }
  }

  // Thay file DB bằng bản sao lưu; ghi bản pre-restore trước, gọi xong phải đóng DB và mở lại app
  async restoreBackup(file: string, dbPath: string): Promise<BackupInfo> {
    await this.validateBackup(file)
    const safety = this.createBackup('pre-restore')
    writeFileAtomic(dbPath, new Uint8Array(fs.readFileSync(file)))
    return safety
  }

  // Xuất toàn bộ bảng dữ liệu học ra một đối tượng JSON
  exportJson(): ExportFile {
    const tables: ExportFile['tables'] = {}
    for (const t of EXPORT_TABLES) tables[t] = this.db.all(`SELECT * FROM ${t}`)
    return {
      format: 'lingua-quest-export',
      version: 1,
      schemaVersion: LATEST_SCHEMA_VERSION,
      exportedAt: this.now().toISOString(),
      tables,
    }
  }

  // Xuất kho từ ra CSV (BOM, CRLF); mọi ô qua csvCell để chống formula injection
  vocabularyCsv(): string {
    const header = ['word', 'ipa', 'pos', 'meaning_vi', 'meaning_en', 'example', 'topic', 'cefr', 'notes']
    const rows = this.db.all<Record<string, unknown>>(
      'SELECT word, ipa, pos, meaning_vi, meaning_en, examples, topic, cefr, notes FROM vocabulary ORDER BY word_key',
    )
    const lines = rows.map((r) => {
      let example = ''
      try {
        example = (JSON.parse(String(r.examples)) as string[])[0] ?? ''
      } catch {
        // Bỏ qua lỗi
      }
      return [r.word, r.ipa, r.pos, r.meaning_vi, r.meaning_en, example, r.topic, r.cefr, r.notes]
        .map(csvCell)
        .join(',')
    })
    return BOM + [header.join(','), ...lines].join('\r\n')
  }

  // Nhập từ vựng từ JSON xuất của app hoặc CSV; từ đã có thì gộp, không cộng XP
  importVocabulary(text: string, kind: 'json' | 'csv'): { added: number; merged: number; skipped: number } {
    if (looksBinary(text))
      throw importError('File không phải văn bản (có thể là ảnh, file nén hoặc file chương trình).')
    const items: Record<'word' | 'ipa' | 'pos' | 'meaningVi' | 'meaningEn' | 'example' | 'topic' | 'notes', string>[] =
      []
    let skipped = 0
    // JSON: chỉ nhận file xuất của B&T English, sai dạng thì báo lỗi tiếng Việt
    if (kind === 'json') {
      let parsed: unknown
      try {
        parsed = JSON.parse(text.startsWith(BOM) ? text.slice(1) : text)
      } catch {
        throw importError('File JSON bị lỗi cú pháp.')
      }
      const file = parsed as Partial<ExportFile> | null
      const vocab =
        file && typeof file === 'object' ? (file.tables as Record<string, unknown> | undefined)?.vocabulary : null
      if (!file || file.format !== 'lingua-quest-export' || !Array.isArray(vocab))
        throw importError('Đây không phải file xuất dữ liệu của B&T English.')
      for (const raw of vocab as unknown[]) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          skipped++
          continue
        }
        const r = raw as Record<string, unknown>
        let example = ''
        try {
          const ex = JSON.parse(String(r.examples ?? '[]')) as unknown
          example = Array.isArray(ex) && typeof ex[0] === 'string' ? ex[0] : ''
        } catch {
          // Bỏ qua lỗi
        }
        // Bản xuất mới hơn có thể thêm cột lạ: chỉ đọc cột đã biết, bỏ qua phần còn lại
        items.push({
          word: typeof r.word === 'string' ? r.word : '',
          ipa: cap(r.ipa, 80),
          pos: cap(r.pos, 40),
          meaningVi: cap(r.meaning_vi, 300),
          meaningEn: cap(r.meaning_en, 300),
          example: cap(example, 400),
          topic: cap(r.topic, 60),
          notes: cap(r.notes, 1000),
        })
      }
    } else {
      // CSV: có dòng tiêu đề thì theo tên cột, không thì theo thứ tự word, nghĩa Việt, nghĩa Anh, ví dụ
      const rows = parseCsv(text)
      const header = rows[0]?.map((h) => h.trim().toLowerCase()) ?? []
      const hasHeader = header.includes('word')
      const col = (name: string, fallback: number) => (hasHeader ? header.indexOf(name) : fallback)
      for (const r of hasHeader ? rows.slice(1) : rows) {
        const get = (i: number, max: number) => (i >= 0 ? cap(uncsvCell((r[i] ?? '').trim()), max) : '')
        items.push({
          word: i0(r, col('word', 0)),
          ipa: get(col('ipa', -1), 80),
          pos: get(col('pos', -1), 40),
          meaningVi: get(col('meaning_vi', 1), 300),
          meaningEn: get(col('meaning_en', 2), 300),
          example: get(col('example', 3), 400),
          topic: get(col('topic', -1), 60),
          notes: get(col('notes', -1), 1000),
        })
      }
    }
    // Vượt giới hạn số dòng thì phần dư tính vào skipped
    if (items.length > IMPORT_MAX_ROWS) skipped += items.length - IMPORT_MAX_ROWS
    // Từ rỗng hoặc quá 80 ký tự bị bỏ; nhập một transaction (importMany), lỗi thì kho từ không đổi
    const valid: Parameters<VocabHub['importMany']>[0] = []
    for (const it of items.slice(0, IMPORT_MAX_ROWS)) {
      const word = it.word.trim()
      if (!word || word.length > 80) {
        skipped++
        continue
      }
      valid.push({
        word,
        ipa: it.ipa,
        pos: it.pos,
        meaningVi: it.meaningVi,
        meaningEn: it.meaningEn,
        examples: it.example ? [it.example] : [],
        topic: it.topic,
        notes: it.notes,
        sourceModule: 'manual',
        sourceRef: 'import',
      })
    }
    const { added, merged } = this.vocab.importMany(valid)
    return { added, merged, skipped }
  }
}

// Ô từ ở cột i (đã bỏ bảo vệ formula); cột âm trả chuỗi rỗng
function i0(r: string[], i: number): string {
  return i >= 0 ? uncsvCell((r[i] ?? '').trim()) : ''
}
