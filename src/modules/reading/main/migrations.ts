// Tables owned by the Reading module (prefixed reading_book). Append-only: never edit a released migration.
// The learner's own books (imported EPUB / .txt) as plain text chapters with per-chapter progress. Local to this PC
// (not synced: a book can be several MB); finishing a chapter is recorded through the progress kernel as usual.
import type { Migration } from '../../../main/db/migrations'

const V1 = `
CREATE TABLE IF NOT EXISTS reading_books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL,
  cefr TEXT NOT NULL,
  words INTEGER NOT NULL,
  chapters INTEGER NOT NULL,
  truncated INTEGER NOT NULL DEFAULT 0,
  last_chapter INTEGER NOT NULL DEFAULT 0,
  last_opened_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reading_book_chapters (
  book_id TEXT NOT NULL REFERENCES reading_books(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  words INTEGER NOT NULL,
  completed_at TEXT,
  seconds INTEGER,
  wpm INTEGER,
  PRIMARY KEY (book_id, idx)
);
`

// The chapter's AI comprehension quiz (JSON, made once) and the latest result of checking it.
const V2 = `
ALTER TABLE reading_book_chapters ADD COLUMN quiz TEXT;
ALTER TABLE reading_book_chapters ADD COLUMN quiz_correct INTEGER;
ALTER TABLE reading_book_chapters ADD COLUMN quiz_total INTEGER;
`

// Where the learner stopped inside a chapter: index of the paragraph (as the reader splits the text), null = start.
// Shared by the app and the phone (/sach), so either one continues where the other stopped.
const V3 = `
ALTER TABLE reading_book_chapters ADD COLUMN position INTEGER;
`

export const READING_MIGRATIONS: Migration[] = [
  { version: 1, name: 'imported books', sql: V1 },
  { version: 2, name: 'book chapter quizzes', sql: V2 },
  { version: 3, name: 'reading position in chapters', sql: V3 },
]
