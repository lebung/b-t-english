import type { AppDatabase } from '../../db/database'
import { type Draft, type Evidence, type MistakeStats, MISTAKE_RESET, stamp } from '@shared/evidence'
import { fromRow, logEvidence, logTables, markNovel, type LogTable } from '@shared/evidenceLogs'

export function recordEvidence(
  db: AppDatabase,
  at: string,
  draft: Draft,
  id: string = crypto.randomUUID(),
  unseen = true,
) {
  // Lịch sử đọc cũ chấm toàn bộ câu của bài dù chưa có sự kiện riêng.
  const readBefore =
    draft.source === 'reading' &&
    db.value('SELECT 1 FROM reading_history WHERE passage_id=? AND quiz_total>? LIMIT 1', [
      draft.ref.slice(0, draft.ref.lastIndexOf(':')),
      Number(draft.ref.split(':').at(-1)),
    ])
  const novel =
    unseen &&
    !readBefore &&
    !db.value('SELECT 1 FROM evidence_events WHERE source=? AND ref=? LIMIT 1', [draft.source, draft.ref])
  const e = stamp(draft, id, at, novel)
  return (
    db.run(
      `INSERT INTO evidence_events(id,at,mode,skill,method,source,ref,target,outcome,score,basis,novel,mistake,baseline)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
      [
        e.id,
        e.at,
        e.mode,
        e.skill,
        e.method,
        e.source,
        e.ref,
        e.target,
        e.outcome,
        e.score ?? null,
        e.basis,
        e.novel,
        e.mistake ?? null,
        e.baseline ?? null,
      ],
    ).changes > 0
  )
}

export function mistakeStats(db: AppDatabase, pattern: string) {
  return db.get<MistakeStats>(
    `SELECT COUNT(*) AS total, COALESCE(MAX(baseline),0) AS baseline FROM evidence_events
     WHERE mistake=? AND source<>? AND at>COALESCE((SELECT MAX(at) FROM evidence_events WHERE mistake=? AND source=?),'')`,
    [pattern, MISTAKE_RESET, pattern, MISTAKE_RESET],
  )!
}

type Data = Record<string, unknown>
// Chuyển cả lô qua biên WASM, tránh đọc từng ô của hàng chục nghìn lượt.
function batch(db: AppDatabase, columns: string, from: string, params: string[] = []): Data[] {
  const fields = columns
    .split(' ')
    .map((c) => "'" + c.split('.').at(-1) + "'," + c)
    .join(',')
  return JSON.parse(
    db.value<string>(`SELECT json_group_array(json_object(${fields})) FROM ${from}`, params) ?? '[]',
  ) as Data[]
}

// Khóa cục bộ phải theo sync_map cả sau khi khôi phục.
function logRows(db: AppDatabase, tbl: LogTable, englishOnly: boolean): Evidence[] {
  if (!db.value("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", [tbl])) return []
  const pk = tbl === 'istqb_term_answers' || tbl === 'istqb_check_answers' ? 'seq' : 'id'
  const join =
    tbl === 'review_logs'
      ? ' JOIN vocabulary v ON v.id=r.vocab_id'
      : tbl === 'istqb_check_answers'
        ? ' JOIN istqb_reports v ON v.id=r.report_id'
        : ''
  const extra = tbl === 'istqb_check_answers' ? ",v.kind||':'||v.subject||':'||v.version AS report_key" : ''
  const device = db.value<string>("SELECT value FROM app_settings WHERE key='flag:cloud.deviceId'") ?? 'local'
  const from = `${tbl} r ${join}
 LEFT JOIN sync_map m ON m.tbl=? AND m.local_id=CAST(r.${pk} AS TEXT)`
  const filter = englishOnly && tbl === 'lesson_attempts' ? " WHERE r.module IN ('ielts','speaking','voa')" : ''
  const rows =
    tbl === 'review_logs'
      ? batch(db, 'r.id v.word_key r.rating r.state_before r.reviewed_at m.row_key', from, [tbl])
      : db.all<Data>(`SELECT r.*${extra},m.row_key FROM ${from}${filter}`, [tbl])
  return rows.flatMap((d) =>
    logEvidence(tbl, tbl === 'istqb_attempts' ? String(d.id) : String(d.row_key ?? device + ':' + d[pk]), d),
  )
}

export function readEvidence(db: AppDatabase, englishOnly = false): Evidence[] {
  return [
    ...batch(
      db,
      'id at mode skill method source ref target outcome score basis novel mistake baseline',
      englishOnly ? "evidence_events WHERE mode='english'" : 'evidence_events',
    ).map(fromRow),
    ...logTables.flatMap((tbl) => (englishOnly && tbl.startsWith('istqb') ? [] : logRows(db, tbl, englishOnly))),
  ]
}

export function attemptDetails(
  db: AppDatabase,
  module: string,
  ref: string,
  details: Data,
  tbl: 'lesson_attempts' | 'listening_history' = 'lesson_attempts',
) {
  const query =
    tbl === 'lesson_attempts'
      ? 'SELECT module,content_ref,details,created_at FROM lesson_attempts WHERE module=?'
      : 'SELECT mode,track_id,details,created_at FROM listening_history WHERE mode=? AND track_id=?'
  const seen = new Set(
    db
      .all<Data>(query, tbl === 'lesson_attempts' ? [module] : [module, ref])
      .flatMap((d) => logEvidence(tbl, '', d).map((e) => e.source + ':' + e.ref)),
  )
  return JSON.stringify(markNovel(tbl, module, ref, details, seen))
}
