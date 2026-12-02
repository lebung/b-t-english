// Tables owned by the Code module (prefixed code_). Append-only: never edit a released migration.
import type { Migration } from '../../../main/db/migrations'

// Unfinished work per exercise, so the learner finds their code again. Local to this PC (not synced): progress
// itself lives in lesson_attempts, which syncs.
const V1 = `
CREATE TABLE IF NOT EXISTS code_drafts (
  slug TEXT PRIMARY KEY,
  files TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`

export const CODE_MIGRATIONS: Migration[] = [{ version: 1, name: 'code exercise drafts', sql: V1 }]
