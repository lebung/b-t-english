// Bảng của mode ISTQB (istqb_), đồng bộ lên tài khoản trừ câu nhập riêng; chỉ thêm, không sửa migration đã phát hành
import type { Migration } from '../../../main/db/migrations'

const V1 = `
-- Questions added on this PC (AI-generated, imported from screenshots/text, manual). Bundled questions live in
-- content/bank.json. A version never changes: an edit is a new (id, version) row.
CREATE TABLE IF NOT EXISTS istqb_questions (
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  source TEXT NOT NULL,
  official INTEGER NOT NULL DEFAULT 0,
  lo TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (id, version)
);
CREATE TRIGGER IF NOT EXISTS istqb_questions_immutable BEFORE UPDATE ON istqb_questions
BEGIN SELECT RAISE(ABORT, 'istqb question versions are immutable'); END;

-- Status decisions and quality reviews of any question version (bundled or local). Append-only; the latest wins.
CREATE TABLE IF NOT EXISTS istqb_question_events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  qid TEXT NOT NULL,
  qversion INTEGER NOT NULL,
  status TEXT NOT NULL,
  actor TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  review TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS istqb_question_events_q ON istqb_question_events(qid, qversion, seq);
CREATE TRIGGER IF NOT EXISTS istqb_question_events_no_update BEFORE UPDATE ON istqb_question_events
BEGIN SELECT RAISE(ABORT, 'istqb question events are append-only'); END;
CREATE TRIGGER IF NOT EXISTS istqb_question_events_no_delete BEFORE DELETE ON istqb_question_events
BEGIN SELECT RAISE(ABORT, 'istqb question events are append-only'); END;

-- Exam attempts with a full snapshot of every question as shown. Once submitted, a row can never change.
CREATE TABLE IF NOT EXISTS istqb_attempts (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  submitted_at TEXT,
  syllabus_version TEXT NOT NULL,
  template_version TEXT NOT NULL,
  scoring_version TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS istqb_attempts_submitted ON istqb_attempts(status, submitted_at);
CREATE TRIGGER IF NOT EXISTS istqb_attempts_immutable BEFORE UPDATE ON istqb_attempts
WHEN OLD.status = 'submitted'
BEGIN SELECT RAISE(ABORT, 'submitted istqb attempts are immutable'); END;
CREATE TRIGGER IF NOT EXISTS istqb_attempts_no_delete BEFORE DELETE ON istqb_attempts
WHEN OLD.status = 'submitted'
BEGIN SELECT RAISE(ABORT, 'submitted istqb attempts are immutable'); END;

-- Assessment reports (AI or deterministic). Never overwritten: a regenerated report is a new version.
CREATE TABLE IF NOT EXISTS istqb_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  version INTEGER NOT NULL,
  attempt_ids TEXT NOT NULL,
  question_ids TEXT NOT NULL,
  syllabus_version TEXT NOT NULL,
  scoring_version TEXT NOT NULL,
  criteria_version TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_id TEXT NOT NULL,
  prompt_version INTEGER NOT NULL,
  evidence TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (kind, subject, version)
);
CREATE TRIGGER IF NOT EXISTS istqb_reports_no_update BEFORE UPDATE ON istqb_reports
BEGIN SELECT RAISE(ABORT, 'istqb reports are append-only'); END;
CREATE TRIGGER IF NOT EXISTS istqb_reports_no_delete BEFORE DELETE ON istqb_reports
BEGIN SELECT RAISE(ABORT, 'istqb reports are append-only'); END;
`

const V2 = `
-- Glossary term drills (definition <-> term): append-only evidence for terminology accuracy.
CREATE TABLE IF NOT EXISTS istqb_term_answers (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  direction TEXT NOT NULL,
  chosen TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS istqb_term_answers_slug ON istqb_term_answers (slug);
CREATE TRIGGER IF NOT EXISTS istqb_term_answers_no_update BEFORE UPDATE ON istqb_term_answers
BEGIN SELECT RAISE(ABORT, 'istqb term answers are append-only'); END;
CREATE TRIGGER IF NOT EXISTS istqb_term_answers_no_delete BEFORE DELETE ON istqb_term_answers
BEGIN SELECT RAISE(ABORT, 'istqb term answers are append-only'); END;
`

const V3 = `
-- AI tutor conversations (learner questions and the tutor's grounded answers).
CREATE TABLE IF NOT EXISTS istqb_tutor_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread TEXT NOT NULL,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  lo TEXT,
  refs TEXT NOT NULL DEFAULT '[]',
  terms TEXT NOT NULL DEFAULT '[]',
  follow_up TEXT,
  source TEXT NOT NULL,
  provider TEXT,
  model TEXT,
  context TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS istqb_tutor_messages_thread ON istqb_tutor_messages (thread, id);
-- Answers to the AI verification question of an explanation report: append-only evidence.
CREATE TABLE IF NOT EXISTS istqb_check_answers (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER NOT NULL,
  attempt_id TEXT NOT NULL,
  item_index INTEGER NOT NULL,
  lo TEXT NOT NULL,
  chosen TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS istqb_check_answers_attempt ON istqb_check_answers (attempt_id, item_index);
CREATE TRIGGER IF NOT EXISTS istqb_check_answers_no_update BEFORE UPDATE ON istqb_check_answers
BEGIN SELECT RAISE(ABORT, 'istqb check answers are append-only'); END;
CREATE TRIGGER IF NOT EXISTS istqb_check_answers_no_delete BEFORE DELETE ON istqb_check_answers
BEGIN SELECT RAISE(ABORT, 'istqb check answers are append-only'); END;
`

export const ISTQB_MIGRATIONS: Migration[] = [
  { version: 1, name: 'istqb questions, attempts, reports', sql: V1 },
  { version: 2, name: 'istqb glossary term drills', sql: V2 },
  { version: 3, name: 'istqb tutor and verification answers', sql: V3 },
  {
    version: 4,
    name: 'answer novelty',
    sql: `
    ALTER TABLE istqb_check_answers ADD COLUMN novel INTEGER;
    ALTER TABLE istqb_term_answers ADD COLUMN novel INTEGER;
  `,
  },
]
