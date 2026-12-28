import { mergePendingMistakes } from '@shared/mistakeSync'
// Đồng bộ nhiều máy: SQLite cục bộ là nguồn chính, Supabase giữ bản sao
// Push: trigger ghi outbox; join lần đầu thì pull trước và dữ liệu tài khoản thắng
// Định dạng dòng là hợp đồng với bot server và PWA – xem syncTables.ts
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { AppDatabase, Param } from '../../db/database'
import type { LearnerService } from '../learner/learner'
import type { ProgressService } from '../progress/progress'
import { CLOUD_FLAGS, CloudError, cloudMessage, type CloudClient } from './client'
import type { SettingsService } from '../settings/settings'
import { SYNC_TABLE_MAP, SYNC_TABLES, keySql, syncTriggerSql, type SyncTableSpec } from './syncTables'

export const PUSH_BATCH = 500
export const PULL_PAGE = 1000
/** Số dòng kéo về chưa áp dụng được giữ lại để thử tiếp. */
const FAILED_KEEP = 500
export const SYNC_INTERVAL_MS = 5 * 60_000
const EPOCH = '1970-01-01T00:00:00.000Z'
// Cờ file đánh dấu: lần khởi động sau cấp danh tính thiết bị mới (sau khi khôi phục)
const REKEY_MARKER = 'sync-rekey.flag'
// Các bảng nuôi daily_stats, sau khi pull phải tính lại cho từng ngày bị đụng
const DATED_TABLES = new Set(['activity_log', 'xp_events'])
// Giới hạn kích thước JSON mỗi lô đẩy (bài thi ISTQB mang cả đề nên có thể lớn)
export const PUSH_MAX_CHARS = 1_000_000
/**
 * Bảng chỉ đẩy lên, máy tính không lưu bảng cục bộ: dòng nằm sẵn trong outbox (local_id = row_key, nat_key = JSON
 * của data), dựng lại nguyên văn lúc đẩy, không kéo về. Không đổi schema. Join và thay dữ liệu tài khoản giữ lại
 * các dòng này vì chúng không có bản cục bộ để xếp hàng lại.
 */
export const PUSH_ONLY_TABLES = new Set(['istqb_translation_reports'])
const PUSH_ONLY_SQL = [...PUSH_ONLY_TABLES].map((t) => `'${t}'`).join(', ')

export interface SyncRowOut {
  tbl: string
  row_key: string
  data: Record<string, unknown>
  deleted: boolean
  /** Thời điểm sửa phía máy khách, dùng cho last-writer-wins. */
  client_updated_at: string
}

export interface SyncRowIn extends SyncRowOut {
  seq: number
  device_id: string | null
  user_id?: string
  server_updated_at?: string
}

export interface SyncSettings {
  autoSync: boolean
  dailyCloudBackup: boolean
}

export interface SyncStatus extends SyncSettings {
  signedIn: boolean
  /** Đã bật ghi nhận thay đổi (CSDL này từng đồng bộ với một tài khoản). */
  active: boolean
  running: boolean
  lastSyncAt: string | null
  lastError: string | null
  /** Số dòng cục bộ riêng biệt đang chờ đẩy lên. */
  pending: number
  lastPushed: number
  lastPulled: number
  lastCloudBackupAt: string | null
  deviceId: string | null
  deviceName: string
}

export interface SyncResult {
  pushed: number
  pulled: number
  applied: number
}

export interface SyncEngineDeps {
  db: AppDatabase
  cloud: CloudClient
  settings: SettingsService
  learner: LearnerService
  progress: ProgressService
  userData: string
  now: () => Date
  log: { info(m: string): void; warn(m: string): void }
  /** Gọi sau khi pull đổi dữ liệu; 'join' = lần đồng bộ đầu xong, tải lại màn hình. */
  onPulled?: (what?: 'pull' | 'join', join?: JoinOutcome) => void
  /** Sao lưu CSDL máy này trước khi thay bằng dữ liệu tài khoản; trả tên file. */
  backupLocal?: () => string | null
  /** Chạy cuối mỗi lượt đồng bộ (cấu hình theo tài khoản); lỗi chỉ ghi log. */
  afterSync?: () => Promise<unknown>
}

/** Kết quả lần đầu gắn máy với tài khoản. */
export interface JoinOutcome {
  /** replaced = tài khoản có tiến độ, máy lấy toàn bộ của tài khoản; uploaded = tài khoản trống, đưa tiến độ máy lên. */
  mode: 'replaced' | 'uploaded'
  /** Tên file sao lưu dữ liệu máy trước khi thay (nếu có). */
  backup: string | null
}

type Row = Record<string, unknown>

// Chuyển giá trị JSON sang tham số SQLite (boolean -> 0/1, object -> chuỗi JSON)
const toParam = (v: unknown): Param => {
  if (v === undefined || v === null) return null
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'number' || typeof v === 'string') return v
  return JSON.stringify(v)
}

// Parse ISO sang mili giây; không hợp lệ coi là 0 (rất cũ)
const time = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : NaN
  return Number.isFinite(t) ? t : 0
}

// Dữ liệu của dòng chỉ-đẩy lưu dạng JSON trong outbox; hỏng thì bỏ dòng
function parseData(json: string | null): Record<string, unknown> | null {
  if (!json) return null
  try {
    const v: unknown = JSON.parse(json)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

// Bộ máy đồng bộ: đẩy thay đổi từ outbox, kéo dòng mới từ server và áp dụng
export class SyncEngine {
  /** Phiên bản báo lên bảng devices (IPC đặt từ host). */
  appVersion = ''
  private running: Promise<SyncResult> | null = null
  private registeredThisRun = false
  private readonly columns = new Map<string, Set<string>>()

  constructor(private readonly deps: SyncEngineDeps) {
    this.ensureTriggers()
    this.applyRestoreMarker()
  }

  private get db() {
    return this.deps.db
  }
  private get cloud() {
    return this.deps.cloud
  }

  // Đọc/ghi trạng thái đồng bộ trong bảng sync_state
  getState(key: string): string | null {
    return this.db.value<string>('SELECT value FROM sync_state WHERE key = ?', [key]) ?? null
  }
  setState(key: string, value: string | number): void {
    this.db.run(
      'INSERT INTO sync_state(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, String(value)],
    )
  }
  private delState(...keys: string[]) {
    for (const k of keys) this.db.run('DELETE FROM sync_state WHERE key = ?', [k])
  }

  // Tuỳ chọn đồng bộ: tự đồng bộ mặc định bật, sao lưu hằng ngày mặc định tắt
  settings(): SyncSettings {
    return { autoSync: this.getState('auto_sync') !== '0', dailyCloudBackup: this.getState('daily_backup') === '1' }
  }

  updateSettings(patch: Partial<SyncSettings>): SyncSettings {
    if (patch.autoSync !== undefined) this.setState('auto_sync', patch.autoSync ? '1' : '0')
    if (patch.dailyCloudBackup !== undefined) this.setState('daily_backup', patch.dailyCloudBackup ? '1' : '0')
    return this.settings()
  }

  deviceName(): string {
    try {
      return os.hostname().slice(0, 80) || 'Windows PC'
    } catch {
      return 'Windows PC'
    }
  }

  /** Xếp một dòng chỉ-đẩy (PUSH_ONLY_TABLES) vào outbox; lượt đồng bộ sau đẩy lên như mọi dòng khác. */
  enqueuePushOnly(row: SyncRowOut): void {
    if (!PUSH_ONLY_TABLES.has(row.tbl)) throw new Error(`not a push-only table: ${row.tbl}`)
    this.db.run('INSERT INTO sync_outbox(tbl, local_id, nat_key, changed_at) VALUES (?, ?, ?, ?)', [
      row.tbl,
      row.row_key,
      JSON.stringify(row.data),
      row.client_updated_at,
    ])
  }

  // Đếm dòng riêng biệt trong outbox (gộp theo bảng + khoá)
  pendingCount(): number {
    return Number(
      this.db.value(
        `SELECT COUNT(*) FROM (SELECT 1 FROM sync_outbox
         GROUP BY tbl, CASE WHEN nat_key IS NULL THEN '#' || local_id ELSE nat_key END)`,
      ) ?? 0,
    )
  }

  /**
   * Số việc chờ gửi để hiện cho người học (PLAN UX 3.4, cùng cách đếm với app điện thoại): một lượt ôn, một bài
   * thi, một câu luyện ISTQB, một lượt làm bài, không phải số dòng. Không có việc nào như vậy thì đếm các dòng
   * khác trừ số liệu thói quen (coach_*) ghi ngầm. Chỉ đọc outbox; không đổi cách đồng bộ.
   */
  pendingActions(): number {
    const actions = Number(
      this.db.value(
        `SELECT COUNT(*) FROM (SELECT 1 FROM sync_outbox o
         WHERE o.tbl IN ('review_logs', 'istqb_attempts', 'istqb_term_answers')
            OR (o.tbl = 'lesson_attempts' AND COALESCE((SELECT a.module FROM lesson_attempts a
                  WHERE a.id = CAST(o.local_id AS INTEGER)), '') <> 'istqb')
         GROUP BY o.tbl, CASE WHEN o.nat_key IS NULL THEN '#' || o.local_id ELSE o.nat_key END)`,
      ) ?? 0,
    )
    if (actions) return actions
    return Number(
      this.db.value(
        `SELECT COUNT(*) FROM (SELECT 1 FROM sync_outbox WHERE substr(tbl, 1, 6) <> 'coach_'
         GROUP BY tbl, CASE WHEN nat_key IS NULL THEN '#' || local_id ELSE nat_key END)`,
      ) ?? 0,
    )
  }

  // Trạng thái tổng hợp để hiển thị trong Cài đặt và thanh trên
  status(): SyncStatus {
    return {
      ...this.settings(),
      signedIn: this.cloud.isSignedIn(),
      active: this.getState('active') === '1',
      running: this.running !== null,
      lastSyncAt: this.getState('last_sync_at'),
      lastError: this.getState('last_error'),
      pending: this.pendingActions(),
      lastPushed: Number(this.getState('last_pushed') ?? 0),
      lastPulled: Number(this.getState('last_pulled') ?? 0),
      lastCloudBackupAt: this.getState('last_cloud_backup_at'),
      deviceId: this.deps.settings.getFlag(CLOUD_FLAGS.deviceId),
      deviceName: this.deviceName(),
    }
  }

  private tableExists(tbl: string): boolean {
    return !!this.db.value("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [tbl])
  }

  // Danh sách cột của bảng (có cache) để bỏ qua cột server gửi mà máy chưa có
  private cols(tbl: string): Set<string> {
    let c = this.columns.get(tbl)
    if (!c) {
      c = new Set(this.db.all<{ name: string }>(`PRAGMA table_info(${tbl})`).map((r) => r.name))
      this.columns.set(tbl, c)
    }
    return c
  }

  private specs(): SyncTableSpec[] {
    return SYNC_TABLES.filter((s) => this.tableExists(s.tbl))
  }

  // Cài trigger outbox cho các bảng đồng bộ (cả bảng module tạo ngoài migration)
  private ensureTriggers() {
    for (const s of this.specs()) this.db.exec(syncTriggerSql(s.tbl, s.pk, s.key ?? null))
    // Giữ mốc theo khóa tự nhiên cả khi đã đẩy dấu xóa và id cục bộ đổi.
    this.db.exec(`CREATE TRIGGER IF NOT EXISTS sync_lesson_clock AFTER INSERT ON sync_outbox
      WHEN NEW.tbl='lessons' AND NEW.nat_key IS NOT NULL
      BEGIN
        INSERT INTO sync_state(key,value) VALUES ('lesson:'||NEW.nat_key,NEW.changed_at)
        ON CONFLICT(key) DO UPDATE SET value=MAX(excluded.value,strftime('%Y-%m-%dT%H:%M:%fZ',value,'+0.001 seconds'));
        UPDATE sync_outbox SET changed_at=(SELECT value FROM sync_state WHERE key='lesson:'||NEW.nat_key)
          WHERE id=NEW.id;
      END;`)
  }

  // Biểu thức SQL lấy mốc thời gian của dòng khi xếp hàng toàn bộ dữ liệu cũ
  private snapshotTs(spec: SyncTableSpec): string {
    if (spec.ts) return spec.ts.replace(/\$\./g, 'r.')
    const cols = this.cols(spec.tbl)
    const c = [
      'updated_at',
      'last_active_at',
      'last_seen_at',
      'last_review_at',
      'reviewed_at',
      'ended_at',
      'completed_at',
      'created_at',
      'started_at',
    ].filter((x) => cols.has(x))
    return c.length ? `COALESCE(${c.map((x) => `r.${x}`).join(', ')}, '${EPOCH}')` : `'${EPOCH}'`
  }

  private deviceId(): string {
    return this.cloud.deviceId()
  }

  // Ghi cờ để lần khởi động sau CSDL vừa khôi phục có danh tính thiết bị mới
  static markRestored(userData: string): void {
    try {
      fs.mkdirSync(userData, { recursive: true })
      fs.writeFileSync(path.join(userData, REKEY_MARKER), new Date().toISOString(), 'utf8')
    } catch {
      // Bỏ qua lỗi
    }
  }

  // Nếu có cờ khôi phục thì đổi danh tính rồi xoá cờ
  private applyRestoreMarker() {
    const marker = path.join(this.deps.userData, REKEY_MARKER)
    if (!fs.existsSync(marker)) return
    try {
      this.rekey()
      this.deps.log.info('sync: restored database got a new device identity')
    } finally {
      fs.rmSync(marker, { force: true })
    }
  }

  // CSDL khôi phục có thể trùng id đã đẩy: cấp device id mới, giữ khoá cũ qua sync_map
  rekey(): void {
    const oldDev = this.deps.settings.getFlag(CLOUD_FLAGS.deviceId)
    if (!oldDev) return
    this.db.transaction(() => {
      for (const s of this.specs().filter((x) => x.kind === 'device')) {
        this.db.run(
          `INSERT OR IGNORE INTO sync_map(tbl, row_key, local_id)
           SELECT ?, ? || ':' || r.${s.pk}, CAST(r.${s.pk} AS TEXT) FROM ${s.tbl} r
           WHERE NOT EXISTS (SELECT 1 FROM sync_map m WHERE m.tbl = ? AND m.local_id = CAST(r.${s.pk} AS TEXT))`,
          [s.tbl, oldDev, s.tbl],
        )
      }
      this.deps.settings.setFlag(CLOUD_FLAGS.deviceId, crypto.randomUUID())
      this.setState('cursor', 0)
      this.delState('device_registered')
    })
  }

  // Mỗi tài khoản dùng một mã thiết bị riêng trên máy này (server không cho hai tài khoản chung mã)
  private useDeviceFor(uid: string) {
    // device_user: tài khoản đang giữ mã thiết bị hiện tại (máy cũ chưa có thì là user_id)
    const prev = this.getState('device_user') ?? this.getState('user_id')
    if (prev === uid) return
    if (!prev) {
      this.setState('device_user', uid)
      return
    }
    let ids: Record<string, string> = {}
    try {
      ids = JSON.parse(this.getState('device_ids') ?? '{}') as Record<string, string>
    } catch {
      // Bỏ qua lỗi
    }
    ids[prev] = this.deviceId()
    const next = ids[uid] ?? crypto.randomUUID()
    ids[uid] = next
    this.setState('device_ids', JSON.stringify(ids))
    this.setState('device_user', uid)
    if (next !== this.deviceId()) {
      this.deps.settings.setFlag(CLOUD_FLAGS.deviceId, next)
      this.delState('device_registered')
      this.registeredThisRun = false
    }
  }

  // Lần đầu với tài khoản (hoặc tài khoản khác): xếp hàng mọi dòng cục bộ để đẩy lên
  private prepareForUser(uid: string) {
    this.useDeviceFor(uid)
    if (this.getState('user_id') === uid && this.getState('active') === '1') return
    this.db.transaction(() => {
      // Giữ cờ đến khi pull đầu xong để join bị ngắt vẫn ưu tiên dữ liệu tài khoản
      this.setState('joining', '1')
      this.delState('failed')
      this.db.run("DELETE FROM sync_state WHERE key LIKE 'lesson:%'")
      this.db.run(`DELETE FROM sync_outbox WHERE tbl NOT IN (${PUSH_ONLY_SQL})`)
      for (const s of this.specs()) {
        this.db.run(
          `INSERT INTO sync_outbox(tbl, local_id, nat_key, changed_at)
           SELECT ?, r.${s.pk}, ${keySql(s, 'r') ?? 'NULL'}, ${this.snapshotTs(s)} FROM ${s.tbl} r`,
          [s.tbl],
        )
      }
      this.setState('user_id', uid)
      this.setState('cursor', 0)
      this.setState('active', '1')
      this.setState('sync_tables', JSON.stringify(this.specs().map((s) => s.tbl)))
      this.delState('device_registered')
    })
  }

  // Sau khi xoá dữ liệu đám mây: ngừng ghi nhận thay đổi đến lần đăng nhập sau
  resetAfterCloudDelete(): void {
    this.db.transaction(() => {
      this.db.run('DELETE FROM sync_outbox')
      this.delState(
        'active',
        'user_id',
        'cursor',
        'device_registered',
        'last_sync_at',
        'last_error',
        'joining',
        'failed',
      )
    })
    this.registeredThisRun = false
  }

  // Đăng ký máy này (tên, nền tảng, phiên bản) vào bảng devices
  async registerDevice(): Promise<void> {
    const uid = this.cloud.userId()
    if (!uid) throw new CloudError('not_signed_in', cloudMessage('not_signed_in'))
    const dev = this.deviceId()
    await this.cloud.json('/rest/v1/devices?on_conflict=id', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: dev,
        user_id: uid,
        name: this.deviceName(),
        platform: 'windows',
        app_version: this.appVersion,
        last_seen_at: this.deps.now().toISOString(),
      }),
    })
    this.setState('device_registered', dev)
    this.registeredThisRun = true
  }

  // Cập nhật tên hiển thị để bot server chào đúng tên tài khoản
  async upsertProfile(): Promise<void> {
    const uid = this.cloud.userId()
    if (!uid) throw new CloudError('not_signed_in', cloudMessage('not_signed_in'))
    await this.cloud.json('/rest/v1/profiles?on_conflict=user_id', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: uid,
        display_name: this.deps.learner.profile().displayName.slice(0, 60),
        updated_at: this.deps.now().toISOString(),
      }),
    })
  }

  // Ngay sau verifyCode: đăng ký thiết bị và tên hiển thị
  async onSignedIn(): Promise<void> {
    // Mốc đăng nhập: phần học sau mốc này luôn được giữ khi máy lấy dữ liệu tài khoản
    this.setState('signed_in_at', this.deps.now().toISOString())
    const uid = this.cloud.userId()
    if (uid) this.useDeviceFor(uid)
    await this.registerDevice()
    await this.upsertProfile()
  }

  // sync_map: khoá đồng bộ <-> id cục bộ cho các dòng khoá theo thiết bị
  private mapGet(tbl: string, rowKey: string): string | null {
    return this.db.value<string>('SELECT local_id FROM sync_map WHERE tbl = ? AND row_key = ?', [tbl, rowKey]) ?? null
  }
  private mapKeyOf(tbl: string, localId: string): string | null {
    return (
      this.db.value<string>('SELECT row_key FROM sync_map WHERE tbl = ? AND local_id = ? LIMIT 1', [tbl, localId]) ??
      null
    )
  }

  // Tìm khoá chính cục bộ theo khoá đồng bộ (mới nhất trước)
  private findPks(spec: SyncTableSpec, key: string): unknown[] {
    const sql =
      spec.findSql ??
      `SELECT r.${spec.pk} AS pk FROM ${spec.tbl} r WHERE ${keySql(spec, 'r')} = ? ORDER BY r.${spec.pk} DESC`
    return this.db.all<{ pk: unknown }>(sql, [key]).map((r) => r.pk)
  }

  private rowExists(spec: SyncTableSpec, pk: unknown): boolean {
    return !!this.db.value(`SELECT 1 FROM ${spec.tbl} WHERE ${spec.pk} = ?`, [toParam(pk)])
  }

  // Khoá đồng bộ của một dòng cục bộ (dùng cho tham chiếu và dòng khoá theo thiết bị)
  private keyOfLocal(spec: SyncTableSpec, localId: unknown): string | null {
    if (localId === null || localId === undefined) return null
    if (spec.kind === 'device') return this.mapKeyOf(spec.tbl, String(localId)) ?? `${this.deviceId()}:${localId}`
    return (
      this.db.value<string>(`SELECT ${keySql(spec, 'r')} AS k FROM ${spec.tbl} r WHERE r.${spec.pk} = ?`, [
        toParam(localId),
      ]) ?? null
    )
  }

  // Khoá chính cục bộ ứng với khoá đồng bộ, null nếu dòng chưa có ở máy này
  private localIdOf(spec: SyncTableSpec, key: unknown): unknown {
    if (typeof key !== 'string' || !key) return null
    if (spec.kind !== 'device') return this.findPks(spec, key)[0] ?? null
    const own = `${this.deviceId()}:`
    const local = key.startsWith(own) ? key.slice(own.length) : this.mapGet(spec.tbl, key)
    if (local === null) return null
    const pk = spec.autoId ? Number(local) : local
    return this.rowExists(spec, pk) ? pk : null
  }

  // Thêm các khoá tham chiếu (word_key, conversation_key...) thay cho id cục bộ
  private enrich(spec: SyncTableSpec, row: Row): Record<string, unknown> {
    const data: Record<string, unknown> = { ...row }
    for (const ref of spec.refs ?? []) {
      const parent = SYNC_TABLE_MAP.get(ref.table)
      data[ref.field] = parent ? this.keyOfLocal(parent, row[ref.col]) : null
    }
    return data
  }

  // Dữ liệu đẩy lên của một dòng; null nếu dòng chỉ lưu trên máy
  private outData(spec: SyncTableSpec, pk: unknown, row: Row): Record<string, unknown> | null {
    const data = this.enrich(spec, row)
    if (!spec.local) return data
    const local = this.db.value(`SELECT 1 FROM ${spec.tbl} r WHERE r.${spec.pk} = ? AND (${spec.local})`, [toParam(pk)])
    if (!local) return data
    return spec.redact ? spec.redact(data) : null
  }

  // Dựng các dòng cần đẩy từ outbox (trạng thái hiện tại của dòng, hoặc đánh dấu xoá)
  buildPushRows(since = 0): { rows: SyncRowOut[]; maxId: number } {
    const maxId = Number(this.db.value('SELECT COALESCE(MAX(id), 0) FROM sync_outbox') ?? 0)
    if (!maxId) return { rows: [], maxId }
    const groups = this.db.all<{ tbl: string; local_id: string; nat_key: string | null; ts: string }>(
      `SELECT tbl, MAX(local_id) AS local_id, nat_key, MAX(changed_at) AS ts FROM sync_outbox WHERE id <= ?
       GROUP BY tbl, CASE WHEN nat_key IS NULL THEN '#' || local_id ELSE nat_key END ORDER BY MIN(id)`,
      [maxId],
    )
    const out = new Map<string, SyncRowOut>()
    const add = (r: SyncRowOut) => {
      out.delete(`${r.tbl}\u0000${r.row_key}`)
      out.set(`${r.tbl}\u0000${r.row_key}`, r)
    }
    for (const g of groups) {
      if (since && time(g.ts) < since) continue
      if (PUSH_ONLY_TABLES.has(g.tbl)) {
        const data = parseData(g.nat_key)
        if (data)
          add({
            tbl: g.tbl,
            row_key: g.local_id,
            data,
            deleted: false,
            client_updated_at: time(g.ts) ? new Date(time(g.ts)).toISOString() : EPOCH,
          })
        continue
      }
      const spec = SYNC_TABLE_MAP.get(g.tbl)
      if (!spec || !this.tableExists(spec.tbl)) continue
      // Postgres từ chối cả lô nếu một mốc sai, nên không parse được thì coi là rất cũ
      const ts = time(g.ts) ? new Date(time(g.ts)).toISOString() : EPOCH
      if (spec.kind === 'device') {
        const pk = spec.autoId ? Number(g.local_id) : g.local_id
        const row = this.db.get<Row>(`SELECT * FROM ${spec.tbl} WHERE ${spec.pk} = ?`, [pk])
        const rowKey = this.mapKeyOf(spec.tbl, g.local_id) ?? `${this.deviceId()}:${g.local_id}`
        const data = row ? this.outData(spec, pk, row) : {}
        if (data === null) continue
        add({
          tbl: spec.tbl,
          row_key: rowKey,
          data,
          deleted: !row,
          client_updated_at: ts,
        })
        continue
      }
      if (!g.nat_key) continue
      const pk = this.findPks(spec, g.nat_key)[0]
      const row =
        pk === undefined ? undefined : this.db.get<Row>(`SELECT * FROM ${spec.tbl} WHERE ${spec.pk} = ?`, [toParam(pk)])
      const wordKeyed = spec.tbl === 'vocabulary' || spec.tbl === 'review_schedules'
      const data = row ? this.outData(spec, pk, row) : wordKeyed ? { word_key: g.nat_key } : {}
      if (data === null) continue
      add({
        tbl: spec.tbl,
        row_key: g.nat_key,
        data,
        deleted: !row,
        client_updated_at: ts,
      })
      if (!row && spec.tbl === 'vocabulary')
        add({
          tbl: 'review_schedules',
          row_key: g.nat_key,
          data: { word_key: g.nat_key },
          deleted: true,
          client_updated_at: ts,
        })
    }
    return { rows: [...out.values()], maxId }
  }

  // Đẩy theo lô PUSH_BATCH qua rpc sync_push rồi xoá outbox đã gửi
  async push(): Promise<number> {
    const { rows, maxId } = this.buildPushRows()
    if (!rows.length) {
      if (maxId) this.db.run('DELETE FROM sync_outbox WHERE id <= ?', [maxId])
      return 0
    }
    if (rows.some((r) => r.tbl === 'evidence_events' && r.data.mistake)) {
      await mergePendingMistakes(this.cloud, Number(this.getState('cursor') ?? 0), rows)
      // Giữ cả phần tăng từ máy cũ nếu đứt mạng giữa lô sự kiện và lô tổng.
      this.db.transaction(() => {
        this.setState('suppress', '1')
        for (const r of rows) {
          if (r.tbl !== 'learner_mistakes' || r.deleted) continue
          const count = Number(r.data.count)
          const evidence = Number(r.data.evidence_count) || 0
          this.db.run(
            `UPDATE learner_mistakes SET count=MAX(count,?),evidence_count=MAX(COALESCE(evidence_count,0),?)
             WHERE pattern_key=? AND (count<? OR COALESCE(evidence_count,0)<?)`,
            [count, evidence, r.row_key, count, evidence],
          )
          this.db.run(
            "UPDATE sync_outbox SET changed_at=? WHERE tbl='learner_mistakes' AND nat_key=? AND id<=? AND changed_at<?",
            [r.client_updated_at, r.row_key, maxId, r.client_updated_at],
          )
        }
        this.delState('suppress')
      })
    }
    const device = this.deviceId()
    let batch: SyncRowOut[] = []
    let size = 0
    for (const r of rows) {
      const n = JSON.stringify(r).length
      if (batch.length && (batch.length >= PUSH_BATCH || size + n > PUSH_MAX_CHARS)) {
        await this.cloud.rpc<number>('sync_push', { rows: batch, device })
        batch = []
        size = 0
      }
      batch.push(r)
      size += n
    }
    if (batch.length) await this.cloud.rpc<number>('sync_push', { rows: batch, device })
    this.db.run('DELETE FROM sync_outbox WHERE id <= ?', [maxId])
    return rows.length
  }

  // Tải mọi dòng có seq > cursor; chỉ dừng ở trang rỗng vì server có thể trả ít hơn limit
  private async download(
    from = Number(this.getState('cursor') ?? 0),
    tables?: string[],
  ): Promise<{ rows: SyncRowIn[]; cursor: number }> {
    let cursor = from
    const rows: SyncRowIn[] = []
    const only = tables ? `&tbl=in.(${tables.join(',')})` : ''
    for (;;) {
      const page = await this.cloud.json<SyncRowIn[]>(
        `/rest/v1/sync_rows?select=*&seq=gt.${cursor}${only}&order=seq&limit=${PULL_PAGE}`,
      )
      if (!Array.isArray(page) || !page.length) break
      const next = Math.max(cursor, ...page.map((r) => Number(r.seq) || 0))
      rows.push(...page)
      if (next <= cursor) break
      cursor = next
    }
    return { rows, cursor }
  }

  // Bảng mới đồng bộ từ bản này: xếp hàng dữ liệu máy và kéo bù từ đầu (cursor cũ đã vượt qua chúng)
  private async catchUpNewTables(): Promise<number> {
    let known: string[]
    try {
      known = JSON.parse(this.getState('sync_tables') ?? 'null') as string[]
    } catch {
      known = []
    }
    // Máy đồng bộ bằng bản cũ: coi như đã biết mọi bảng không có `since`
    if (!Array.isArray(known))
      known = this.specs()
        .filter((s) => !s.since)
        .map((s) => s.tbl)
    const fresh = this.specs().filter((s) => !known.includes(s.tbl))
    if (!fresh.length) return 0
    this.db.transaction(() => {
      for (const s of fresh)
        this.db.run(
          `INSERT INTO sync_outbox(tbl, local_id, nat_key, changed_at)
           SELECT ?, r.${s.pk}, ${keySql(s, 'r') ?? 'NULL'}, ${this.snapshotTs(s)} FROM ${s.tbl} r`,
          [s.tbl],
        )
    })
    const { rows } = await this.download(
      0,
      fresh.map((s) => s.tbl),
    )
    const applied = rows.length ? this.apply(rows, Number(this.getState('cursor') ?? 0)) : 0
    this.setState('sync_tables', JSON.stringify([...known, ...fresh.map((s) => s.tbl)]))
    this.deps.log.info(`sync: caught up ${fresh.map((s) => s.tbl).join(', ')} (pulled ${rows.length})`)
    return applied
  }

  // Kéo các dòng mới rồi áp dụng
  async pull(opts: { accountWins?: boolean } = {}): Promise<{ pulled: number; applied: number }> {
    const { rows, cursor } = await this.download()
    if (!rows.length) return { pulled: 0, applied: 0 }
    const applied = this.apply(rows, cursor, opts)
    return { pulled: rows.length, applied }
  }

  // Bản mới nhất của mỗi dòng; bỏ dòng do chính máy này đẩy (trừ khi thay toàn bộ)
  private latestByTable(rows: SyncRowIn[], keepOwn = false): Map<string, SyncRowIn[]> {
    const dev = this.deviceId()
    const latest = new Map<string, SyncRowIn>()
    for (const r of rows) {
      if (!r || typeof r.tbl !== 'string' || typeof r.row_key !== 'string') continue
      if (!keepOwn && r.device_id && r.device_id === dev) continue
      const k = `${r.tbl}\u0000${r.row_key}`
      const prev = latest.get(k)
      if (!prev || Number(prev.seq) < Number(r.seq)) latest.set(k, r)
    }
    const byTable = new Map<string, SyncRowIn[]>()
    for (const r of latest.values()) {
      const list = byTable.get(r.tbl) ?? []
      list.push(r)
      byTable.set(r.tbl, list)
    }
    return byTable
  }

  // Áp dụng từng bảng theo thứ tự cha trước con; dòng lỗi được bỏ qua và ghi log
  private applyTables(
    byTable: Map<string, SyncRowIn[]>,
    dates: Set<string>,
    mode: { accountWins: boolean; replace: boolean },
  ): { applied: number; skipped: number; failed: SyncRowIn[] } {
    let applied = 0
    let skipped = 0
    const failed: SyncRowIn[] = []
    for (const spec of this.specs()) {
      const own = `${this.deviceId()}:`
      // Khi thay toàn bộ, dòng của chính máy này vào trước để giữ id cũ không bị dòng khác chiếm
      const rank = (r: SyncRowIn) => (mode.replace && r.row_key.startsWith(own) ? 0 : 1)
      const list = (byTable.get(spec.tbl) ?? []).sort((a, b) => rank(a) - rank(b) || Number(a.seq) - Number(b.seq))
      for (const r of list) {
        try {
          if (this.db.transaction(() => this.applyOne(spec, r, dates, mode.accountWins, mode.replace))) applied++
        } catch (err) {
          skipped++
          // Trùng khóa nghĩa là máy đã có dữ liệu đó; lỗi khác thì giữ lại để thử ở lần kéo sau
          if (!/UNIQUE constraint/i.test(String(err))) failed.push(r)
          this.deps.log.warn(`sync: skipped ${spec.tbl}/${r.row_key}: ${err instanceof Error ? err.message : err}`)
        }
      }
    }
    return { applied, skipped, failed }
  }

  // Tài khoản có tiến độ thật: có dòng học chưa xoá mang mốc thời gian thật (không phải placeholder)
  private hasAccountProgress(rows: SyncRowIn[]): boolean {
    return rows.some((r) => {
      const spec = r && SYNC_TABLE_MAP.get(r.tbl)
      return !!spec && spec.kind !== 'singleton' && !r.deleted && time(r.client_updated_at) > 0
    })
  }

  // Máy có dữ liệu học không (để biết có cần sao lưu trước khi thay)
  private hasLocalProgress(): boolean {
    return this.specs().some((s) => s.kind !== 'singleton' && !!this.db.value(`SELECT 1 FROM ${s.tbl} LIMIT 1`))
  }

  // Ngày có thống kê ở máy, để xoá thống kê cũ sau khi thay dữ liệu
  private localDates(): string[] {
    const out: string[] = []
    for (const tbl of ['activity_log', 'xp_events', 'daily_stats'])
      if (this.tableExists(tbl))
        out.push(...this.db.all<{ d: string }>(`SELECT DISTINCT date AS d FROM ${tbl}`).map((r) => r.d))
    return out
  }

  // Dòng máy đổi sau khi đăng nhập và mới hơn bản của tài khoản: giữ lại khi thay dữ liệu
  private keptAfterSignIn(accountRows: SyncRowIn[]): Map<string, SyncRowIn[]> {
    const since = time(this.getState('signed_in_at'))
    if (!since) return new Map()
    const accountTs = new Map<string, number>()
    for (const r of accountRows) {
      if (!r || typeof r.tbl !== 'string' || typeof r.row_key !== 'string') continue
      const k = `${r.tbl}\u0000${r.row_key}`
      accountTs.set(k, Math.max(accountTs.get(k) ?? 0, time(r.client_updated_at)))
    }
    const fresh = this.buildPushRows(since)
      .rows.filter((r) => time(r.client_updated_at) >= (accountTs.get(`${r.tbl}\u0000${r.row_key}`) ?? 0))
      .map((r, i): SyncRowIn => ({ ...r, seq: i + 1, device_id: null }))
    return this.latestByTable(fresh, true)
  }

  // Trigger chặn sửa/xoá (RAISE) trên các bảng đồng bộ; trigger khác như FTS vẫn chạy bình thường
  private guardTriggers(): { name: string; sql: string }[] {
    const tables = new Set(this.specs().map((s) => s.tbl))
    return this.db
      .all<{ name: string; sql: string; tbl_name: string }>(
        "SELECT name, sql, tbl_name FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL",
      )
      .filter((t) => tables.has(t.tbl_name) && !t.name.startsWith('sync_') && /RAISE\s*\(/i.test(t.sql))
  }

  // Dòng đã khoá (chỉ thêm, hoặc bài thi đã nộp) thì không sửa hay xoá theo server
  private isFrozen(spec: SyncTableSpec, pk: unknown): boolean {
    if (!spec.frozen || pk === null || pk === undefined) return false
    const cond = spec.frozen.replace(/\$\./g, 'r.')
    return !!this.db.value(`SELECT 1 FROM ${spec.tbl} r WHERE r.${spec.pk} = ? AND (${cond})`, [toParam(pk)])
  }

  // Thay toàn bộ dữ liệu học đồng bộ của máy bằng dữ liệu tài khoản, trong một transaction
  private replaceWithAccount(rows: SyncRowIn[], cursor: number): number {
    const byTable = this.latestByTable(rows, true)
    const dates = new Set<string>(this.localDates())
    let result = { applied: 0, skipped: 0, failed: [] as SyncRowIn[] }
    const kept = this.keptAfterSignIn(rows)
    this.db.transaction(() => {
      // Thay dữ liệu như khôi phục bản sao lưu: gỡ tạm trigger chỉ-thêm để xoá được, xong cài lại nguyên văn
      const guards = this.guardTriggers()
      for (const g of guards) this.db.exec(`DROP TRIGGER IF EXISTS ${g.name}`)
      this.setState('suppress', '1')
      try {
        this.db.run(`DELETE FROM sync_outbox WHERE tbl NOT IN (${PUSH_ONLY_SQL})`)
        this.db.run('DELETE FROM sync_map')
        this.db.run("DELETE FROM sync_state WHERE key LIKE 'lesson:%'")
        // Hồ sơ giữ lại để placeholder của tài khoản không xoá tên và mục tiêu đang có
        // Dòng chỉ lưu trên máy (câu nhập riêng...) không có trên tài khoản nên được giữ lại
        for (const s of [...this.specs()].reverse())
          if (s.kind !== 'singleton')
            this.db.run(
              s.local
                ? `DELETE FROM ${s.tbl} WHERE rowid NOT IN (SELECT r.rowid FROM ${s.tbl} r WHERE ${s.local})`
                : `DELETE FROM ${s.tbl}`,
            )
        for (const tbl of ['daily_stats', 'achievements', 'quests'])
          if (this.tableExists(tbl)) this.db.run(`DELETE FROM ${tbl}`)
        result = this.applyTables(byTable, dates, { accountWins: true, replace: true })
      } finally {
        this.delState('suppress')
        for (const g of guards) this.db.exec(g.sql)
      }
      // Ghi lại phần học sau khi đăng nhập với trigger bật để lần đẩy kế tiếp đưa lên tài khoản
      const again = this.applyTables(kept, dates, { accountWins: false, replace: true })
      result.skipped += again.skipped
      this.setFailed(result.failed)
      this.setState('cursor', cursor)
      this.delState('joining')
    })
    this.deps.progress.recomputeDerived(dates)
    if (result.skipped) this.deps.log.warn(`sync: join skipped ${result.skipped} account rows`)
    return result.applied
  }

  // Dòng kéo về chưa áp dụng được: cursor đã vượt qua chúng nên phải giữ riêng, nếu không sẽ mất trên máy này
  private failedRows(): SyncRowIn[] {
    try {
      const rows = JSON.parse(this.getState('failed') ?? '[]') as SyncRowIn[]
      return Array.isArray(rows) ? rows : []
    } catch {
      return []
    }
  }

  private setFailed(rows: SyncRowIn[]) {
    if (rows.length) this.setState('failed', JSON.stringify(rows.slice(-FAILED_KEEP)))
    else this.delState('failed')
  }

  // Áp dụng dòng đã kéo trong một transaction, tắt trigger để không đẩy ngược
  apply(rows: SyncRowIn[], cursor: number, opts: { accountWins?: boolean } = {}): number {
    const byTable = this.latestByTable([...this.failedRows(), ...rows])
    const dates = new Set<string>()
    let applied = 0
    this.db.transaction(() => {
      // Tắt trigger outbox trong lúc áp dụng
      this.setState('suppress', '1')
      try {
        const result = this.applyTables(byTable, dates, { accountWins: !!opts.accountWins, replace: false })
        applied = result.applied
        this.setFailed(result.failed)
        // Tổng suy ra từ sự kiện vừa kéo: chỉ ghi trên máy này, đẩy ngược sẽ đè lượt máy cũ ghi sớm hơn
        if (byTable.get('evidence_events')?.some((r) => r.data?.mistake) && this.tableExists('evidence_events')) {
          for (const m of this.deps.learner.mistakes(Number.MAX_SAFE_INTEGER)) {
            this.db.run('UPDATE learner_mistakes SET count=? WHERE id=? AND count<?', [m.count, m.id, m.count])
          }
        }
      } finally {
        this.delState('suppress')
      }
      this.setState('cursor', cursor)
    })
    if (applied) {
      this.deps.progress.recomputeDerived(dates)
      this.deps.onPulled?.()
    }
    return applied
  }

  // Bản cục bộ mới hơn thì thắng; khi join tài khoản thắng, trừ dòng placeholder
  private localWins(
    spec: SyncTableSpec,
    natKey: string | null,
    localId: unknown,
    remoteTs: string,
    accountWins = false,
  ): boolean {
    const where =
      natKey !== null ? 'tbl = ? AND nat_key = ?' : 'tbl = ? AND nat_key IS NULL AND local_id = CAST(? AS TEXT)'
    const params = [spec.tbl, natKey ?? toParam(localId)]
    const pending = this.db.value<string>(`SELECT MAX(changed_at) FROM sync_outbox WHERE ${where}`, params)
    if (!pending) return false
    const remoteIsReal = time(remoteTs) > 0
    if (accountWins ? !remoteIsReal && time(pending) > 0 : time(pending) > time(remoteTs)) return true
    this.db.run(`DELETE FROM sync_outbox WHERE ${where}`, params)
    return false
  }

  // Chuyển dữ liệu server thành giá trị cột, phân giải khoá tham chiếu về id cục bộ
  private values(spec: SyncTableSpec, data: Record<string, unknown>): Record<string, Param> | null {
    const cols = this.cols(spec.tbl)
    const v: Record<string, Param> = {}
    for (const [k, val] of Object.entries(data)) {
      if (!cols.has(k) || (k === spec.pk && spec.autoId)) continue
      v[k] = toParam(val)
    }
    for (const ref of spec.refs ?? []) {
      const parent = SYNC_TABLE_MAP.get(ref.table)
      const id = parent ? this.localIdOf(parent, data[ref.field]) : null
      if (id === null && ref.required) return null
      v[ref.col] = toParam(id)
    }
    if (spec.kind === 'singleton') v[spec.pk] = 1
    return v
  }

  // INSERT hoặc UPDATE một dòng, trả về khoá chính
  private write(spec: SyncTableSpec, v: Record<string, Param>, existing: unknown): unknown {
    const keys = Object.keys(v)
    if (existing !== null && existing !== undefined) {
      const set = keys.filter((k) => k !== spec.pk || !spec.autoId)
      if (set.length)
        this.db.run(`UPDATE ${spec.tbl} SET ${set.map((k) => `${k} = ?`).join(', ')} WHERE ${spec.pk} = ?`, [
          ...set.map((k) => v[k]),
          toParam(existing),
        ])
      return existing
    }
    const res = this.db.run(
      `INSERT INTO ${spec.tbl} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
      keys.map((k) => v[k]),
    )
    return spec.autoId ? res.lastInsertRowid : v[spec.pk]
  }

  // Ghi nhớ ngày của dòng để tính lại daily_stats
  private dateOf(spec: SyncTableSpec, pk: unknown, dates: Set<string>) {
    if (!DATED_TABLES.has(spec.tbl)) return
    const d = this.db.value<string>(`SELECT date FROM ${spec.tbl} WHERE ${spec.pk} = ?`, [toParam(pk)])
    if (d) dates.add(d)
  }

  // Áp dụng một dòng từ server; trả true nếu dữ liệu cục bộ đã đổi
  private applyOne(
    spec: SyncTableSpec,
    r: SyncRowIn,
    dates: Set<string>,
    accountWins: boolean,
    replace = false,
  ): boolean {
    const data = r.data && typeof r.data === 'object' ? r.data : {}
    // Hồ sơ placeholder của tài khoản (máy mới cài) không đè hồ sơ đang có
    if (spec.tbl === 'evidence_events' && !r.deleted && data.id !== r.row_key) return false
    if (replace && spec.kind === 'singleton' && time(r.client_updated_at) <= 0) return false
    if (spec.kind !== 'device') {
      const key = spec.kind === 'singleton' ? 'singleton' : r.row_key
      const pks = this.findPks(spec, key)
      // Dòng đã khoá không bị sửa, kể cả bản chờ đẩy của nó; xoá (ví dụ xoá quá trình học) vẫn áp dụng
      if (!r.deleted && pks.some((pk) => this.isFrozen(spec, pk))) return false
      if (
        spec.tbl === 'lessons' &&
        !accountWins &&
        time(this.getState('lesson:' + key) ?? '') > time(r.client_updated_at)
      )
        return false
      if (this.localWins(spec, key, null, r.client_updated_at, accountWins)) return false
      if (spec.tbl === 'lessons' && time(r.client_updated_at) > 0)
        this.setState('lesson:' + key, new Date(r.client_updated_at).toISOString())
      if (r.deleted) {
        for (const pk of pks) this.db.run(`DELETE FROM ${spec.tbl} WHERE ${spec.pk} = ?`, [toParam(pk)])
        return pks.length > 0
      }
      const v = this.values(spec, data)
      if (!v) return false
      this.write(spec, v, pks[0] ?? null)
      return true
    }

    // Dòng khoá theo thiết bị: khoá là <deviceId>:<id cục bộ> hoặc tra qua sync_map
    const own = `${this.deviceId()}:`
    let local: unknown = r.row_key.startsWith(own) ? r.row_key.slice(own.length) : this.mapGet(spec.tbl, r.row_key)
    if (local !== null && spec.autoId) local = Number(local)
    if (local === null && !spec.autoId && typeof data[spec.pk] === 'string') local = data[spec.pk]
    const exists = local !== null && this.rowExists(spec, local)
    if (exists && !r.deleted && this.isFrozen(spec, local)) return false
    if (exists && this.localWins(spec, null, local, r.client_updated_at, accountWins)) return false
    if (r.deleted) {
      if (!exists) return false
      this.dateOf(spec, local, dates)
      this.db.run(`DELETE FROM ${spec.tbl} WHERE ${spec.pk} = ?`, [toParam(local)])
      return true
    }
    const v = this.values(spec, data)
    if (!v) return false
    if (exists) this.dateOf(spec, local, dates)
    // Khi thay toàn bộ, dòng mang khoá của chính máy này giữ đúng id cũ để tham chiếu khớp
    if (replace && !exists && spec.autoId && r.row_key.startsWith(own)) v[spec.pk] = toParam(local)
    const id = this.write(spec, v, exists ? local : null)
    this.db.run('INSERT OR REPLACE INTO sync_map(tbl, row_key, local_id) VALUES (?, ?, ?)', [
      spec.tbl,
      r.row_key,
      String(id),
    ])
    if (DATED_TABLES.has(spec.tbl) && typeof v.date === 'string') dates.add(v.date)
    return true
  }

  // Đẩy rồi kéo; các lệnh gọi đồng thời dùng chung một lượt chạy
  syncNow(): Promise<SyncResult> {
    if (this.running) return this.running
    this.running = this.run().finally(() => {
      this.running = null
    })
    return this.running
  }

  // Một lượt đồng bộ đầy đủ, ghi last_error nếu thất bại
  private async run(): Promise<SyncResult> {
    try {
      const uid = this.cloud.isSignedIn() ? this.cloud.userId() : null
      if (!uid) throw new CloudError('not_signed_in', cloudMessage('not_signed_in'))
      this.prepareForUser(uid)
      if (!this.registeredThisRun || this.getState('device_registered') !== this.deviceId()) await this.registerDevice()
      let pushed: number
      let pulled: number
      let applied: number
      // Join: tải hết dữ liệu tài khoản trước khi ghi gì; tài khoản có tiến độ thì thay toàn bộ dữ liệu máy
      if (this.getState('joining') === '1') {
        const { rows, cursor } = await this.download()
        pulled = rows.length
        let outcome: JoinOutcome
        if (this.hasAccountProgress(rows)) {
          const backup = this.hasLocalProgress() ? (this.deps.backupLocal?.() ?? null) : null
          applied = this.replaceWithAccount(rows, cursor)
          pushed = await this.push()
          outcome = { mode: 'replaced', backup }
        } else {
          applied = rows.length ? this.apply(rows, cursor, { accountWins: true }) : 0
          this.delState('joining')
          pushed = await this.push()
          outcome = { mode: 'uploaded', backup: null }
        }
        // Bot server chào theo tên tài khoản, không phải tên cũ của máy này
        await this.upsertProfile().catch((err: unknown) => this.deps.log.warn(`profile upsert failed: ${String(err)}`))
        this.deps.log.info(
          `sync: joined the account (${outcome.mode}; pulled ${pulled}, applied ${applied}, uploaded ${pushed})`,
        )
        this.deps.onPulled?.('join', outcome)
      } else {
        const caught = await this.catchUpNewTables()
        pushed = await this.push()
        ;({ pulled, applied } = await this.pull())
        applied += caught
      }
      await this.deps.afterSync?.().catch((err: unknown) => this.deps.log.warn(`config sync failed: ${String(err)}`))
      this.setState('last_sync_at', this.deps.now().toISOString())
      this.setState('last_pushed', pushed)
      this.setState('last_pulled', pulled)
      this.delState('last_error')
      if (pushed || applied) this.deps.log.info(`sync: pushed ${pushed}, pulled ${pulled}, applied ${applied}`)
      return { pushed, pulled, applied }
    } catch (err) {
      try {
        this.setState('last_error', err instanceof Error ? err.message : String(err))
      } catch {
        // Bỏ qua lỗi
      }
      throw err
    }
  }

  // Cố gắng đẩy nốt thay đổi trước khi thoát (giới hạn timeoutMs)
  async flushBeforeQuit(timeoutMs = 4000): Promise<void> {
    try {
      if (!this.cloud.isSignedIn() || !this.settings().autoSync || !this.pendingCount()) return
      // Chưa join xong thì không đẩy gì, kẻo dữ liệu máy lẫn vào tài khoản
      if (this.getState('joining') === '1') return
    } catch {
      return
    }
    await Promise.race([
      (this.running ?? this.push()).then(
        () => undefined,
        () => undefined,
      ),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ])
  }
}
