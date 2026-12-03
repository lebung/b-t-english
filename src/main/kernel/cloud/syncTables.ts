// Bảng nào được đồng bộ và khoá hàng; hợp đồng chung với bot server và PWA
// Đổi định dạng chỉ cùng lúc với bot server (supabase/functions) và PWA (web/), xem docs/ONLINE_PLAN.md

// Loại khoá: device = <deviceId>:<id cục bộ>; natural = khoá tự nhiên; singleton = 'singleton'
export type SyncKind = 'device' | 'natural' | 'singleton'

export interface SyncRef {
  /** Cột khoá ngoại cục bộ, ví dụ review_logs.vocab_id. */
  col: string
  /** Bảng được tham chiếu (phải được đồng bộ và đứng trước trong SYNC_TABLES). */
  table: string
  /** Trường thêm vào `data` mang khoá đồng bộ của dòng được tham chiếu, ví dụ word_key. */
  field: string
  /** Cột NOT NULL mà không phân giải được tham chiếu thì bỏ qua dòng. */
  required: boolean
}

export interface SyncTableSpec {
  tbl: string
  kind: SyncKind
  /** Cột khoá chính cục bộ. */
  pk: string
  /** INTEGER PRIMARY KEY AUTOINCREMENT: id cục bộ không bao giờ sao sang máy khác. */
  autoId: boolean
  /** Khoá tự nhiên dạng biểu thức SQL trên alias `$` (bảng natural/singleton). */
  key?: string
  /** Truy vấn tìm nhanh `pk` theo khoá (một tham số `?`). */
  findSql?: string
  refs?: SyncRef[]
  /** Mốc thời gian (SQL trên `$`) làm client_updated_at cho lần tải lên đầy đủ đầu tiên. */
  ts?: string
}

// Mốc rất cũ cho dòng placeholder, để dữ liệu thật từ máy khác luôn thắng
const EPOCH = "'1970-01-01T00:00:00.000Z'"

// Danh sách có thứ tự: bảng được tham chiếu đứng trước bảng trỏ tới nó
export const SYNC_TABLES: SyncTableSpec[] = [
  {
    tbl: 'user_profile',
    kind: 'singleton',
    pk: 'id',
    autoId: false,
    key: "'singleton'",
    // Máy mới cài (chưa onboarding) không được đè hồ sơ thật từ máy khác
    ts: `CASE WHEN $.onboarding_completed_at IS NULL THEN ${EPOCH} ELSE $.updated_at END`,
  },
  { tbl: 'skill_levels', kind: 'natural', pk: 'skill', autoId: false, key: '$.skill' },
  { tbl: 'learning_goals', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'vocabulary', kind: 'natural', pk: 'id', autoId: true, key: '$.word_key' },
  {
    tbl: 'review_schedules',
    kind: 'natural',
    pk: 'vocab_id',
    autoId: false,
    key: '(SELECT word_key FROM vocabulary WHERE id = $.vocab_id)',
    findSql:
      'SELECT r.vocab_id AS pk FROM review_schedules r JOIN vocabulary v ON v.id = r.vocab_id WHERE v.word_key = ?',
    refs: [{ col: 'vocab_id', table: 'vocabulary', field: 'word_key', required: true }],
    ts: `COALESCE($.last_review_at, ${EPOCH})`,
  },
  {
    tbl: 'review_logs',
    kind: 'device',
    pk: 'id',
    autoId: true,
    refs: [{ col: 'vocab_id', table: 'vocabulary', field: 'word_key', required: true }],
  },
  { tbl: 'assessments', kind: 'device', pk: 'id', autoId: true },
  {
    tbl: 'assessment_answers',
    kind: 'device',
    pk: 'id',
    autoId: true,
    refs: [{ col: 'assessment_id', table: 'assessments', field: 'assessment_key', required: true }],
  },
  { tbl: 'roadmaps', kind: 'device', pk: 'id', autoId: true },
  {
    tbl: 'roadmap_weeks',
    kind: 'device',
    pk: 'id',
    autoId: true,
    refs: [{ col: 'roadmap_id', table: 'roadmaps', field: 'roadmap_key', required: true }],
  },
  {
    tbl: 'lessons',
    kind: 'natural',
    pk: 'id',
    autoId: true,
    key: "$.date || ':' || $.module || ':' || COALESCE($.content_ref, $.title)",
    refs: [{ col: 'roadmap_id', table: 'roadmaps', field: 'roadmap_key', required: false }],
  },
  {
    tbl: 'lesson_attempts',
    kind: 'device',
    pk: 'id',
    autoId: true,
    refs: [{ col: 'lesson_id', table: 'lessons', field: 'lesson_key', required: false }],
  },
  { tbl: 'writing_submissions', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'speaking_sessions', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'listening_history', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'reading_history', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'reading_highlights', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'stories', kind: 'natural', pk: 'id', autoId: false, key: '$.id' },
  { tbl: 'story_progress', kind: 'natural', pk: 'story_id', autoId: false, key: '$.story_id' },
  { tbl: 'xp_events', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'activity_log', kind: 'device', pk: 'id', autoId: true },
  { tbl: 'tutor_conversations', kind: 'device', pk: 'id', autoId: true },
  {
    tbl: 'tutor_messages',
    kind: 'device',
    pk: 'id',
    autoId: true,
    refs: [{ col: 'conversation_id', table: 'tutor_conversations', field: 'conversation_key', required: true }],
  },
  { tbl: 'learner_mistakes', kind: 'natural', pk: 'id', autoId: true, key: '$.pattern_key' },
  { tbl: 'favorites', kind: 'natural', pk: 'id', autoId: true, key: "$.kind || ':' || $.ref" },
  { tbl: 'bookmarks', kind: 'device', pk: 'id', autoId: true },
  // Bảng của module Coach (tạo bởi migration module nên trigger cài lúc chạy)
  { tbl: 'coach_sessions', kind: 'device', pk: 'id', autoId: false },
  { tbl: 'coach_views', kind: 'device', pk: 'id', autoId: false },
  {
    tbl: 'coach_reports',
    kind: 'natural',
    pk: 'id',
    autoId: true,
    key: "$.period || ':' || $.period_key",
    ts: '$.created_at',
  },
  { tbl: 'coach_qa', kind: 'device', pk: 'id', autoId: true },
]

// Tra cứu spec theo tên bảng
export const SYNC_TABLE_MAP = new Map(SYNC_TABLES.map((s) => [s.tbl, s]))

// Bảng không bao giờ rời máy (có test kiểm tra); bảng dẫn xuất được tính lại sau pull
export const NEVER_SYNCED = [
  'app_settings',
  'ai_settings',
  'telegram_messages',
  'generated_content',
  'coach_notifications',
  'tutor_message_meta',
  'tutor_conversation_state',
  'daily_stats',
  'achievements',
  'quests',
  'sync_outbox',
  'sync_map',
  'sync_state',
]

// Thay `$.` bằng alias bảng trong biểu thức khoá
export const keySql = (spec: SyncTableSpec, alias: string): string | null =>
  spec.key ? spec.key.replace(/\$\./g, `${alias}.`) : null

// Trigger ghi dòng đổi vào outbox khi sync active và không đang suppress (đã đóng băng, đổi thì thêm migration)
export function syncTriggerSql(tbl: string, pk: string, key: string | null): string {
  const k = (alias: string) => (key ? key.replace(/\$\./g, `${alias}.`) : 'NULL')
  const when =
    "WHEN EXISTS (SELECT 1 FROM sync_state WHERE key = 'active') AND NOT EXISTS (SELECT 1 FROM sync_state WHERE key = 'suppress')"
  const now = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"
  const ins = (alias: string) =>
    `INSERT INTO sync_outbox(tbl, local_id, nat_key, changed_at) VALUES ('${tbl}', ${alias}.${pk}, ${k(alias)}, ${now});`
  return `
CREATE TRIGGER IF NOT EXISTS sync_${tbl}_ai AFTER INSERT ON ${tbl} ${when}
BEGIN ${ins('NEW')} END;
CREATE TRIGGER IF NOT EXISTS sync_${tbl}_au AFTER UPDATE ON ${tbl} ${when}
BEGIN
  INSERT INTO sync_outbox(tbl, local_id, nat_key, changed_at)
    SELECT '${tbl}', OLD.${pk}, ${k('OLD')}, ${now} WHERE ${k('OLD')} IS NOT ${k('NEW')};
  ${ins('NEW')}
END;
CREATE TRIGGER IF NOT EXISTS sync_${tbl}_ad AFTER DELETE ON ${tbl} ${when}
BEGIN ${ins('OLD')} END;
`
}
