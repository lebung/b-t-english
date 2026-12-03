// Bảng của mode Code (tiền tố code_); chỉ thêm, không sửa migration đã phát hành
import type { Migration } from '../../../main/db/migrations'

const V1 = `
CREATE TABLE IF NOT EXISTS code_drafts (
  slug TEXT PRIMARY KEY,
  files TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`

export const CODE_MIGRATIONS: Migration[] = [{ version: 1, name: 'code exercise drafts', sql: V1 }]
