// Bảng của module đọc; chỉ thêm, không sửa migration đã phát hành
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

// Quiz AI của chương và kết quả lần kiểm tra gần nhất
const V2 = `
ALTER TABLE reading_book_chapters ADD COLUMN quiz TEXT;
ALTER TABLE reading_book_chapters ADD COLUMN quiz_correct INTEGER;
ALTER TABLE reading_book_chapters ADD COLUMN quiz_total INTEGER;
`

// Đoạn người học dừng lại trong chương (dùng chung app và điện thoại)
const V3 = `
ALTER TABLE reading_book_chapters ADD COLUMN position INTEGER;
`

export const READING_MIGRATIONS: Migration[] = [
  { version: 1, name: 'imported books', sql: V1 },
  { version: 2, name: 'book chapter quizzes', sql: V2 },
  { version: 3, name: 'reading position in chapters', sql: V3 },
]
