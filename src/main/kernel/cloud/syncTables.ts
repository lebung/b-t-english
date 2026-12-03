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
  /** Điều kiện (SQL trên `$`) khiến dòng đã có không được sửa hay xoá nữa, ví dụ bài thi đã nộp. */
  frozen?: string
  /** Phiên bản app bắt đầu đồng bộ bảng: máy đã đồng bộ từ trước sẽ đẩy và kéo bù bảng này một lần. */
  since?: string
  /** Điều kiện (SQL trên bí danh `r`) của dòng mang nội dung chỉ lưu trên máy: không đẩy nguyên văn, giữ lại khi thay bằng dữ liệu tài khoản. */
  local?: string
  /** Bản rút gọn của dòng `local` được đẩy lên; không có thì dòng không lên tài khoản. */
  redact?: (data: Record<string, unknown>) => Record<string, unknown>
}

// Câu ISTQB nhập từ đề mẫu chính thức hoặc tài liệu của người học: chỉ lưu trên máy đã nhập
const ISTQB_PRIVATE_SOURCES = "('sample-import', 'image-import')"
const privateId = (col: string) => `(${col} LIKE 'sample-%' OR ${col} LIKE 'img-%')`
export const ISTQB_HIDDEN_TEXT = 'Nội dung câu này chỉ lưu trên máy đã nhập nó.'

// Bài thi có câu nhập riêng vẫn đồng bộ điểm và LO, nhưng bỏ đề và phương án của các câu đó
function redactAttempt(data: Record<string, unknown>): Record<string, unknown> {
  let a: { items?: Record<string, unknown>[] }
  try {
    a = JSON.parse(String(data.data)) as typeof a
  } catch {
    return data
  }
  const items = (a.items ?? []).map((it) =>
    it.official || it.source === 'sample-import' || it.source === 'image-import'
      ? {
          ...it,
          stem: ISTQB_HIDDEN_TEXT,
          options: ((it.options as { key: string }[]) ?? []).map((o) => ({ key: o.key, text: '…' })),
          misconceptions: {},
          hidden: true,
        }
      : it,
  )
  return { ...data, data: JSON.stringify({ ...a, items }) }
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
  // Bảng ISTQB: phiên bản câu, nhật ký, báo cáo, câu trả lời chỉ thêm; bài thi khoá khi đã nộp
  {
    tbl: 'istqb_questions',
    kind: 'natural',
    pk: 'rowid',
    autoId: true,
    key: "$.id || '#' || $.version",
    frozen: '1',
    since: '1.34.0',
    local: `r.source IN ${ISTQB_PRIVATE_SOURCES} OR json_extract(r.data, '$.private') = 1`,
  },
  {
    tbl: 'istqb_question_events',
    kind: 'device',
    pk: 'seq',
    autoId: true,
    frozen: '1',
    since: '1.34.0',
    local: privateId('r.qid'),
  },
  {
    tbl: 'istqb_attempts',
    kind: 'natural',
    pk: 'id',
    autoId: false,
    key: '$.id',
    ts: 'COALESCE($.submitted_at, $.started_at)',
    frozen: "$.status = 'submitted'",
    since: '1.34.0',
    local: `EXISTS (SELECT 1 FROM json_each(r.data, '$.items') i WHERE json_extract(i.value, '$.official') = 1
      OR json_extract(i.value, '$.source') IN ${ISTQB_PRIVATE_SOURCES})`,
    redact: redactAttempt,
  },
  {
    tbl: 'istqb_reports',
    kind: 'natural',
    pk: 'id',
    autoId: true,
    key: "$.kind || ':' || $.subject || ':' || $.version",
    frozen: '1',
    since: '1.34.0',
    // Giải thích AI của một câu nhập riêng có thể trích đề
    local: `r.kind = 'explanation' AND EXISTS (SELECT 1 FROM json_each(r.question_ids) q WHERE ${privateId('q.value')})`,
  },
  {
    tbl: 'istqb_check_answers',
    kind: 'device',
    pk: 'seq',
    autoId: true,
    refs: [{ col: 'report_id', table: 'istqb_reports', field: 'report_key', required: true }],
    frozen: '1',
    since: '1.34.0',
  },
  { tbl: 'istqb_term_answers', kind: 'device', pk: 'seq', autoId: true, frozen: '1', since: '1.34.0' },
  {
    tbl: 'istqb_tutor_messages',
    kind: 'device',
    pk: 'id',
    autoId: true,
    since: '1.34.0',
    // Hội thoại hỏi thêm hoặc phản biện về một câu nhập riêng có thể trích đề
    local: `EXISTS (SELECT 1 FROM istqb_tutor_messages m WHERE m.thread = r.thread
      AND ${privateId("json_extract(m.context, '$.questionId')")})`,
  },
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
