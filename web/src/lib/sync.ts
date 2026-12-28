// Lớp dữ liệu trên bảng sync_rows: kéo theo con trỏ seq vào cache, đẩy qua RPC sync_push (LWW)
// Định dạng dòng là hợp đồng với desktop: data là dòng SQLite, cột JSON có thể là chuỗi hoặc đã parse
import { z } from 'zod'
import { CloudError, type KV } from './supabase'

/** Các bảng desktop mà PWA đọc; daily_stats, achievements, quests tự tính, không sync. */
export const PULL_TABLES = [
  'vocabulary',
  'review_schedules',
  'review_logs',
  'activity_log',
  'xp_events',
  'lessons',
  'coach_reports',
  'user_profile',
  // Mode ISTQB và Code (luyện thi Java) trên điện thoại
  'lesson_attempts',
  'istqb_attempts',
  'istqb_questions',
  'istqb_question_events',
  'istqb_term_answers',
  // Hồ sơ học riêng của tài khoản (chỉ bản web/điện thoại dùng)
  'account_prefs',
  // Đủ các mảng học như máy tính: lộ trình, kỹ năng, bài viết/nói/nghe/đọc, truyện, gia sư, coach
  'skill_levels',
  'learning_goals',
  'assessments',
  'assessment_answers',
  'roadmaps',
  'roadmap_weeks',
  'writing_submissions',
  'speaking_sessions',
  'listening_history',
  'reading_history',
  'reading_highlights',
  'stories',
  'story_progress',
  'favorites',
  'bookmarks',
  'learner_mistakes',
  'tutor_conversations',
  'tutor_messages',
  'coach_sessions',
  'coach_views',
  'coach_qa',
  // ISTQB: báo cáo, câu kiểm tra lại, gia sư
  'istqb_reports',
  'istqb_check_answers',
  'istqb_tutor_messages',
  'evidence_events',
] as const
export type PullTable = (typeof PULL_TABLES)[number]

/** Các bảng bản đầu tiên kéo về: cache cũ không ghi danh sách bảng thì coi như đã có các bảng này. */
export const LEGACY_PULL_TABLES = PULL_TABLES.slice(0, 8)

export interface SyncRow {
  tbl: string
  row_key: string
  data: Record<string, unknown>
  deleted: boolean
  client_updated_at: string
  seq: number
}

/** Một phần tử của tham số rows trong sync_push. */
export interface PushRow {
  tbl: string
  row_key: string
  data: Record<string, unknown>
  deleted: boolean
  client_updated_at: string
}

// Các helper zod: chuẩn hóa giá trị lỏng thành kiểu chặt
// Parse chuỗi JSON, lỗi trả undefined
const parseJson = (v: unknown): unknown => {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return undefined
  }
}
const str = (fallback = '') => z.preprocess((v) => (v == null ? fallback : String(v)), z.string())
const nstr = z.preprocess((v) => (v == null || v === '' ? null : String(v)), z.string().nullable())
const num = (fallback = 0) =>
  z.preprocess((v) => {
    if (v == null || v === '') return fallback
    const n = Number(v)
    return Number.isFinite(n) ? n : fallback
  }, z.number())
// Schema parse JSON với giá trị dự phòng khi hỏng
function json<T>(schema: z.ZodType<T>, fallback: T): z.ZodType<T> {
  return z.preprocess(parseJson, schema).catch(fallback) as unknown as z.ZodType<T>
}
const strList = json(z.array(z.string()), [])

export const SyncRowSchema = z.object({
  tbl: z.string().min(1),
  row_key: z.string().min(1),
  data: z.preprocess(parseJson, z.record(z.string(), z.unknown())),
  deleted: z.preprocess((v) => v === true || v === 'true' || v === 1, z.boolean()),
  client_updated_at: z.string().min(1),
  seq: num(0),
})

const CARD_STATES = ['new', 'learning', 'review', 'relearning'] as const

export const VocabSchema = z.object({
  id: num(0),
  word_key: z.string().min(1),
  word: z.string().min(1),
  ipa: str(),
  pos: str(),
  meaning_vi: str(),
  meaning_en: str(),
  examples: strList,
  context: str(),
  cefr: nstr,
  topic: str(),
  is_favorite: num(0),
  created_at: str(),
})
export type Vocab = z.output<typeof VocabSchema>

export const ReviewScheduleSchema = z.object({
  word_key: z.string().min(1),
  vocab_id: num(0),
  state: z.enum(CARD_STATES).catch('new'),
  due_at: z.string().min(1),
  stability: num(0),
  difficulty: num(0),
  reps: num(0),
  lapses: num(0),
  scheduled_days: num(0),
  last_review_at: nstr,
  learning_steps: num(0),
})
export type ReviewSchedule = z.output<typeof ReviewScheduleSchema>

export const ReviewLogSchema = z.object({
  word_key: str(),
  vocab_id: num(0),
  rating: num(3),
  state_before: str('new'),
  elapsed_days: num(0),
  scheduled_days: num(0),
  duration_ms: num(0),
  reviewed_at: z.string().min(1),
})
export type ReviewLog = z.output<typeof ReviewLogSchema>

export const ActivitySchema = z.object({
  module: str(),
  action: str(),
  title: str(),
  ref: str(),
  skill: nstr,
  minutes: num(0),
  xp: num(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  created_at: str(),
})
export type Activity = z.output<typeof ActivitySchema>

export const XpEventSchema = z.object({
  amount: num(0),
  source: str(),
  skill: nstr,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  created_at: str(),
})
export type XpEvent = z.output<typeof XpEventSchema>

export const LessonSchema = z.object({
  id: num(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  module: str(),
  title: z.string().min(1),
  description: str(),
  estimated_minutes: num(10),
  status: z.enum(['todo', 'done', 'skipped']).catch('todo'),
  completed_at: nstr,
  position: num(0),
})
export type Lesson = z.output<typeof LessonSchema>

const Bilingual = z.object({ en: str(), vi: str() })
const AdviceSchema = z.object({
  headline: str(),
  summary: str(),
  strengths: z.array(z.string()).catch([]).default([]),
  concerns: z.array(z.string()).catch([]).default([]),
  recommendations: z
    .array(
      z.object({
        title: str(),
        why: str(),
        action: str(),
        route: str(),
        minutes: num(0),
      }),
    )
    .catch([])
    .default([]),
  bestStudyTimes: z.array(z.string()).catch([]).default([]),
  nextPeriodPlan: z
    .array(
      z.object({
        day: str(),
        focus: str(),
        modules: z.array(z.string()).catch([]).default([]),
        activities: z.array(z.string()).catch([]).default([]),
        minutes: num(0),
      }),
    )
    .catch([])
    .default([]),
  motivation: str(),
  ieltsOutlook: str(),
})
export type CoachAdvice = z.output<typeof AdviceSchema>

export const CoachReportSchema = z.object({
  id: num(0),
  period: z.enum(['day', 'week', 'month']).catch('day'),
  period_key: str(),
  label: json(Bilingual, { en: '', vi: '' }),
  advice: z.preprocess(parseJson, AdviceSchema),
  source: str('offline'),
  provider: nstr,
  created_at: str(),
})
export type CoachReport = z.output<typeof CoachReportSchema>

export const UserProfileSchema = z.object({
  display_name: str(),
  daily_minutes: num(20),
  target_ielts: z.preprocess((v) => (v == null || v === '' ? null : Number(v)), z.number().nullable()).catch(null),
  target_cefr: str('B2'),
})
export type UserProfile = z.output<typeof UserProfileSchema>

// Kiểm tra dòng PostgREST thô; dòng hỏng bị bỏ để không làm sập app
export function parseSyncRows(raw: unknown): SyncRow[] {
  if (!Array.isArray(raw)) return []
  const out: SyncRow[] = []
  for (const r of raw) {
    const p = SyncRowSchema.safeParse(r)
    if (p.success) out.push(p.data)
  }
  return out
}

// Lệnh cập nhật cache trên máy, không đưa vào hàng đợi đồng bộ.
export const LOCAL_MINUTES = 'local:sessionMinutes'
export interface SyncCache {
  sessionMinutes?: { date: string; minutes: number }
  userId: string
  /** Seq server cao nhất đã thấy; lần kéo sau lấy các dòng sau nó. */
  cursor: number
  lastPullAt: string | null
  rows: Record<string, Record<string, SyncRow>>
  /** Các bảng đã kéo đủ từ đầu; bảng mới thêm vào PULL_TABLES được kéo bù một lần. */
  tables?: string[]
}

// Cache rỗng của một người dùng
export function emptyCache(userId: string): SyncCache {
  return { userId, cursor: 0, lastPullAt: null, rows: {}, tables: [...PULL_TABLES] }
}

// Áp dòng vào cache theo LWW như server; dòng xóa bị gỡ, chỉ dòng kéo về mới đẩy con trỏ
export function applyRows(cache: SyncCache, rows: (SyncRow | PushRow)[], opts: { pulled?: boolean } = {}): SyncCache {
  const next: SyncCache = { ...cache, rows: { ...cache.rows } }
  const copied = new Set<string>()
  for (const r of rows) {
    if (r.tbl === LOCAL_MINUTES) {
      if (!opts.pulled) next.sessionMinutes = { date: r.row_key, minutes: Number(r.data.minutes) }
      continue
    }
    if (!copied.has(r.tbl)) {
      next.rows[r.tbl] = { ...(cache.rows[r.tbl] ?? {}) }
      copied.add(r.tbl)
    }
    const table = next.rows[r.tbl] as Record<string, SyncRow>
    const seq = 'seq' in r ? r.seq : 0
    if (opts.pulled && seq > next.cursor) next.cursor = seq
    const existing = table[r.row_key]
    if (r.tbl === 'evidence_events' && !r.deleted && (existing || r.data.id !== r.row_key)) continue
    if (existing && Date.parse(existing.client_updated_at) > Date.parse(r.client_updated_at)) continue
    // Giữ mốc xóa của lessons để bản cũ không hồi sinh và lần thêm lại thắng dấu xóa.
    if (r.deleted && r.tbl !== 'lessons') delete table[r.row_key]
    else table[r.row_key] = { ...r, seq }
  }
  return next
}

// Các dòng hợp lệ chưa xóa của một bảng, dạng { key, row }
export function tableRows<T>(cache: SyncCache, tbl: string, schema: z.ZodType<T>): { key: string; row: T }[] {
  const out: { key: string; row: T }[] = []
  for (const [key, r] of Object.entries(cache.rows[tbl] ?? {})) {
    if (r.deleted) continue
    const data = tbl === 'review_schedules' && !r.data.word_key ? { ...r.data, word_key: key } : r.data
    const p = schema.safeParse(data)
    if (p.success) out.push({ key, row: p.data })
  }
  return out
}

// Dữ liệu thô của một dòng cache (giữ cột lạ khi PWA sửa dòng)
export function rawRow(cache: SyncCache, tbl: string, key: string): Record<string, unknown> | null {
  const r = cache.rows[tbl]?.[key]
  return r && !r.deleted ? r.data : null
}

/** Phần SupabaseClient mà lớp sync cần (test truyền bản giả). */
export interface RestClient {
  json<T>(path: string, init?: RequestInit): Promise<T>
  rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T>
}

// Đường dẫn REST kéo các dòng sau con trỏ
export function pullPath(cursor: number, tables: readonly string[], limit: number): string {
  return (
    `/rest/v1/sync_rows?select=tbl,row_key,data,deleted,client_updated_at,seq` +
    `&seq=gt.${Math.max(0, Math.floor(cursor))}&tbl=in.(${tables.join(',')})&order=seq.asc&limit=${limit}`
  )
}

// Kéo mọi dòng đổi sau con trỏ cache, theo trang
export async function pullChanges(
  client: RestClient,
  cache: SyncCache,
  opts: { tables?: readonly string[]; pageSize?: number; now?: () => Date; maxPages?: number } = {},
): Promise<{ cache: SyncCache; pulled: number }> {
  const tables = opts.tables ?? PULL_TABLES
  const pageSize = opts.pageSize ?? 1000
  let current = cache
  let pulled = 0
  // Bảng mới (app vừa cập nhật) chưa từng kéo: lấy lại từ đầu riêng các bảng đó, không đụng con trỏ chung
  const known = cache.tables ?? (cache.cursor > 0 ? [...LEGACY_PULL_TABLES] : [...tables])
  const fresh = tables.filter((t) => !known.includes(t))
  if (fresh.length) {
    // Trang nhỏ hơn: dòng bài thi ISTQB mang cả đề nên nặng
    const size = Math.min(pageSize, 200)
    let seq = 0
    let complete = false
    for (let page = 0; page < (opts.maxPages ?? Infinity); page++) {
      const rows = parseSyncRows(await client.json<unknown>(pullPath(seq, fresh, size)))
      const before = seq
      for (const r of rows) seq = Math.max(seq, r.seq)
      current = applyRows(current, rows)
      pulled += rows.length
      // Máy 1.47 có thể đã đi qua các sự kiện còn thiếu. Đọc đến trang rỗng.
      const evidenceOnly = fresh.length === 1 && fresh[0] === 'evidence_events'
      if ((!evidenceOnly && rows.length < size) || seq === before) {
        complete = true
        break
      }
    }
    if (!complete) throw new CloudError('network', 'Chưa tải đủ lịch sử. Vui lòng thử lại.')
  }
  current = { ...current, tables: [...new Set([...known, ...tables])] }
  for (let page = 0; page < (opts.maxPages ?? 200); page++) {
    const rows = parseSyncRows(await client.json<unknown>(pullPath(current.cursor, tables, pageSize)))
    const before = current.cursor
    current = applyRows(current, rows, { pulled: true })
    pulled += rows.length
    if (rows.length < pageSize || current.cursor === before) break
  }
  return { cache: { ...current, lastPullAt: (opts.now?.() ?? new Date()).toISOString() }, pulled }
}

const rowId = (r: PushRow) => `${r.tbl}\u0000${r.row_key}`

// Thêm dòng vào hàng đợi; bản mới của cùng dòng thay bản đang chờ
export function enqueue(queue: PushRow[], rows: PushRow[]): PushRow[] {
  const map = new Map(queue.map((r) => [rowId(r), r]))
  for (const r of rows) {
    if (r.tbl === LOCAL_MINUTES) continue
    const old = map.get(rowId(r))
    if (old && r.tbl === 'evidence_events' && !r.deleted) continue
    if (old && Date.parse(old.client_updated_at) > Date.parse(r.client_updated_at)) continue
    map.delete(rowId(r))
    map.set(rowId(r), r)
  }
  return [...map.values()]
}

export const queueKey = (userId: string) => `lq.queue.${userId}`

// Đọc hàng đợi đã lưu, bỏ phần tử hỏng
export function loadQueue(kv: KV, userId: string): PushRow[] {
  try {
    const v = JSON.parse(kv.get(queueKey(userId)) ?? '[]') as unknown
    return Array.isArray(v)
      ? (v as PushRow[]).filter((r) => r && typeof r.tbl === 'string' && typeof r.row_key === 'string')
      : []
  } catch {
    return []
  }
}

// Lưu hàng đợi; rỗng thì xóa khóa
export function saveQueue(kv: KV, userId: string, queue: PushRow[]): void {
  if (queue.length) kv.set(queueKey(userId), JSON.stringify(queue))
  else kv.remove(queueKey(userId))
}

export interface FlushResult {
  sent: number
  remaining: PushRow[]
  error: CloudError | null
  /** Server từ chối device id (dòng đã xóa): nơi gọi nên quên id này. */
  deviceRejected: boolean
}

/** Giới hạn kích thước JSON mỗi lô đẩy, như desktop (bài thi ISTQB mang cả đề nên có thể lớn). */
export const PUSH_MAX_CHARS = 1_000_000

// Lô kế tiếp: tối đa n dòng và không quá PUSH_MAX_CHARS ký tự (luôn ít nhất một dòng)
export function nextBatch(rows: PushRow[], n: number, maxChars = PUSH_MAX_CHARS): PushRow[] {
  let chars = 0
  let i = 0
  for (; i < Math.min(n, rows.length); i++) {
    chars += JSON.stringify(rows[i]).length
    if (i > 0 && chars > maxChars) break
  }
  return rows.slice(0, Math.max(1, i))
}

// Gửi hàng đợi theo lô qua sync_push; lỗi đầu tiên thì dừng và giữ phần chưa gửi
export async function flushQueue(
  client: RestClient,
  queue: PushRow[],
  device: string | null,
  batchSize = 500,
): Promise<FlushResult> {
  let remaining = [...queue]
  let sent = 0
  let dev = device
  let deviceRejected = false
  while (remaining.length) {
    const batch = nextBatch(remaining, Math.min(1000, batchSize))
    try {
      await client.rpc<number>('sync_push', { rows: batch, device: dev })
    } catch (e) {
      const err = e instanceof CloudError ? e : new CloudError('network', String(e))
      // devices.id là khóa ngoại: dòng thiết bị đã xóa không được chặn hàng đợi mãi
      if (dev && err.code === 'bad_request' && /foreign key|devices/i.test(err.message)) {
        dev = null
        deviceRejected = true
        continue
      }
      return { sent, remaining, error: err, deviceRejected }
    }
    sent += batch.length
    remaining = remaining.slice(batch.length)
  }
  return { sent, remaining, error: null, deviceRejected }
}

export const deviceKey = (userId: string) => `lq.device.${userId}`

// Đăng ký trình duyệt vào devices một lần (sync_push cần id); không được thì null
export async function ensureDevice(
  client: RestClient,
  kv: KV,
  userId: string,
  info: { name: string; appVersion: string },
): Promise<string | null> {
  const known = kv.get(deviceKey(userId))
  if (known) return known
  try {
    const rows = await client.json<{ id?: string }[]>('/rest/v1/devices?select=id', {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: userId,
        name: info.name.slice(0, 80),
        platform: 'web',
        app_version: info.appVersion,
      }),
    })
    const id = rows?.[0]?.id
    if (id) {
      kv.set(deviceKey(userId), id)
      return id
    }
  } catch {
    // bỏ qua: offline hoặc bị từ chối, đẩy với device = null
  }
  return null
}
