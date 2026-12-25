import { V6_EVIDENCE } from './v6_evidence'
// Danh sách migration chỉ thêm, không sửa migration đã phát hành
import fs from 'node:fs'
import type { AppDatabase } from '../database'
import { writeFileAtomic } from '../database'
import { V1_INITIAL } from './v1_initial'
import { V2_GENERATED_CONTENT_INDEX } from './v2_indexes'
import { V3_SRS_LEARNING_STEPS } from './v3_srs_learning_steps'
import { V4_TELEGRAM_MESSAGES } from './v4_telegram_messages'
import { V5_SYNC_OUTBOX } from './v5_sync_outbox'

// Một migration: version tăng dần, sql chạy trong một transaction
export interface Migration {
  version: number
  name: string
  sql: string
}

// Chỉ thêm, không sửa migration đã phát hành – cần đổi thì thêm bản mới
export const MIGRATIONS: Migration[] = [
  { version: 1, name: 'initial schema', sql: V1_INITIAL },
  { version: 2, name: 'search and history indexes', sql: V2_GENERATED_CONTENT_INDEX },
  { version: 3, name: 'srs learning steps and module migrations', sql: V3_SRS_LEARNING_STEPS },
  { version: 4, name: 'telegram bot chat memory', sql: V4_TELEGRAM_MESSAGES },
  { version: 5, name: 'multi-device sync outbox and triggers', sql: V5_SYNC_OUTBOX },
  { version: 6, name: 'evidence events', sql: V6_EVIDENCE },
]

// Phiên bản schema mới nhất mà app này hỗ trợ
export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0

// Phiên bản schema hiện tại của CSDL (tạo bảng sổ migration nếu chưa có)
export function currentSchemaVersion(db: AppDatabase): number {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`)
  return Number(db.value('SELECT COALESCE(MAX(version), 0) FROM schema_migrations') ?? 0)
}

// Chạy các migration còn thiếu, mỗi cái một transaction; có bản sao dự phòng trước khi nâng cấp
export function runMigrations(db: AppDatabase, migrations: Migration[] = MIGRATIONS): { from: number; to: number } {
  const from = currentSchemaVersion(db)
  // CSDL do bản app mới hơn tạo: dừng thay vì làm hỏng dữ liệu
  if (from > (migrations[migrations.length - 1]?.version ?? 0)) {
    throw new Error(
      `Dữ liệu được tạo bởi phiên bản B&T English mới hơn (schema v${from}). Hãy cài bản mới nhất của ứng dụng. ` +
        `(Database schema v${from} is newer than this app supports. Please update B&T English.)`,
    )
  }
  const pending = migrations.filter((m) => m.version > from).sort((a, b) => a.version - b.version)
  // Sao nguyên byte cạnh CSDL trước khi nâng cấp để không bao giờ mất dữ liệu
  if (pending.length && from > 0 && db.filePath && fs.existsSync(db.filePath)) {
    writeFileAtomic(`${db.filePath}.pre-migration-v${from}`, db.exportBytes())
  }
  for (const m of pending) {
    db.transaction(() => {
      db.exec(m.sql)
      db.run('INSERT INTO schema_migrations(version, name, applied_at) VALUES (?, ?, ?)', [
        m.version,
        m.name,
        new Date().toISOString(),
      ])
    })
  }
  db.flush()
  return { from, to: pending.length ? (pending[pending.length - 1] as Migration).version : from }
}

// Chạy migration riêng của module (theo module id); phải chạy sau migration lõi vì bảng sổ do chúng tạo
export function runModuleMigrations(db: AppDatabase, moduleId: string, migrations: Migration[]): number {
  const applied = new Set(
    db
      .all<{ version: number }>('SELECT version FROM module_migrations WHERE module = ?', [moduleId])
      .map((r) => r.version),
  )
  let count = 0
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (applied.has(m.version)) continue
    db.transaction(() => {
      db.exec(m.sql)
      db.run('INSERT INTO module_migrations(module, version, name, applied_at) VALUES (?, ?, ?, ?)', [
        moduleId,
        m.version,
        m.name,
        new Date().toISOString(),
      ])
    })
    count++
  }
  if (count) db.flush()
  return count
}
