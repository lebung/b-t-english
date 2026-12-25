export const V6_EVIDENCE = `
CREATE TABLE evidence_events (
 id TEXT PRIMARY KEY NOT NULL,
 at TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('english','istqb','code')),
 skill TEXT NOT NULL,
 method TEXT NOT NULL,
 source TEXT NOT NULL,
 ref TEXT NOT NULL,
 target TEXT NOT NULL,
 outcome TEXT NOT NULL,
 score REAL,
 basis TEXT NOT NULL,
 novel INTEGER NOT NULL CHECK(novel IN (0,1)),
 mistake TEXT,
 baseline INTEGER
);
CREATE INDEX evidence_question ON evidence_events(source,ref);
CREATE INDEX evidence_mistake ON evidence_events(mistake) WHERE mistake IS NOT NULL;
CREATE TRIGGER evidence_no_update BEFORE UPDATE ON evidence_events
BEGIN SELECT RAISE(ABORT, 'evidence is append-only'); END;
ALTER TABLE assessment_answers ADD COLUMN novel INTEGER;
ALTER TABLE learner_mistakes ADD COLUMN evidence_count INTEGER;
`
