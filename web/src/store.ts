import { mergePendingMistakes } from '@shared/mistakeSync'
import { loadSessionEngine, sessionEngine } from './lib/en-path/sessionLoader'
import { prepareEvidence } from './lib/evidence'
// Trạng thái app (zustand): pha đăng nhập, cache dòng đã sync, hàng đợi offline, tùy chọn UI
import { create } from 'zustand'
import type { Rating } from '@core/srs'
import { readingStoreKey } from '@shared/reading'
import type { Lang } from './i18n'
import { accountPrefs, parseUi, prefsRows } from './lib/prefs'
import { resetModeOnServer, runKeys, withoutMode } from './lib/reset'
import { reviewFromCache, type StudyCard } from './lib/review'
import { browserKV, clearAllCaches, loadCache, saveCache } from './lib/storage'
import { CloudError, SupabaseClient } from './lib/supabase'
import {
  applyRows,
  deviceKey,
  emptyCache,
  enqueue,
  ensureDevice,
  flushQueue,
  loadQueue,
  pullChanges,
  saveQueue,
  type PushRow,
  type SyncCache,
} from './lib/sync'

export type Theme = 'dark' | 'light' | 'system'
/** Chế độ học như desktop: tiếng Anh, ISTQB, lập trình (luyện thi Java). */
export type Mode = 'english' | 'istqb' | 'code'
export type Phase = 'boot' | 'setup' | 'signedOut' | 'ready'

export const APP_VERSION = '1.7.0'

export const kv = browserKV()
export const client = new SupabaseClient({
  storage: kv,
  defaults: { url: import.meta.env.VITE_CLOUD_URL, anonKey: import.meta.env.VITE_CLOUD_ANON_KEY },
})

// Bản cài riêng (vd file .ipa cho máy mình) có thể kèm cloud-config.json cạnh index.html
// để bỏ qua màn "Kết nối máy chủ". Bản công khai không có file này.
async function loadBundledConfig(): Promise<void> {
  try {
    const res = await fetch('./cloud-config.json', { cache: 'no-store' })
    if (!res.ok) return
    const c = (await res.json()) as { url?: unknown; anonKey?: unknown }
    if (typeof c.url === 'string' && typeof c.anonKey === 'string') client.configure(c.url, c.anonKey)
  } catch {
    // không có file hoặc sai định dạng: dùng màn thiết lập như cũ
  }
}

const PREFS_KEY = 'lq.prefs'

interface Prefs {
  lang: Lang
  theme: Theme
  mode: Mode
}

// Đọc ngôn ngữ, giao diện và chế độ học đã lưu, mặc định vi + tối + tiếng Anh
function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(kv.get(PREFS_KEY) ?? '{}') as { lang?: string; theme?: string; mode?: string }
    return {
      lang: p.lang === 'en' ? 'en' : 'vi',
      theme: p.theme === 'light' || p.theme === 'system' ? p.theme : 'dark',
      mode: p.mode === 'istqb' || p.mode === 'code' ? p.mode : 'english',
    }
  } catch {
    return { lang: 'vi', theme: 'dark', mode: 'english' }
  }
}

const savePrefs = (p: Prefs) => kv.set(PREFS_KEY, JSON.stringify(p))

interface AppState {
  phase: Phase
  lang: Lang
  theme: Theme
  mode: Mode
  userId: string | null
  email: string | null
  cache: SyncCache | null
  queue: PushRow[]
  online: boolean
  syncing: boolean
  error: string | null
  setLang(lang: Lang): void
  setTheme(theme: Theme): void
  setMode(mode: Mode): void
  boot(): Promise<void>
  /** Xác định lại pha sau khi cấu hình server hoặc đăng nhập. */
  afterAuth(): Promise<void>
  sync(): Promise<void>
  push(): Promise<void>
  review(card: StudyCard, rating: Rating, durationMs: number): void
  /** Ghi các dòng đã dựng sẵn (bài ISTQB, luyện Java): cập nhật cache, xếp hàng đợi, đẩy nếu online. */
  commit(rows: PushRow[]): void
  signOut(): Promise<void>
  /** Xóa quá trình học của một chế độ: máy chủ trước (lỗi thì không xóa gì), rồi điện thoại. */
  resetMode(mode: Mode): Promise<void>
  /** Xóa tài khoản online và mọi dữ liệu trên điện thoại. */
  deleteAccount(): Promise<void>
  setOnline(online: boolean): void
}

let syncRunning: Promise<void> | null = null

type Get = () => AppState
type SetFn = (p: Partial<AppState>) => void

// Lưu ngôn ngữ/giao diện/chế độ vào hồ sơ tài khoản (khi đã đăng nhập)
function saveUiToAccount(get: Get) {
  const { cache, userId, lang, theme, mode } = get()
  if (!cache || !userId) return
  const cur = accountPrefs(cache)
  if (cur.ui && cur.ui.lang === lang && cur.ui.theme === theme && cur.ui.mode === mode) return
  get().commit(prefsRows(cur, { ui: { lang, theme, mode } }, new Date()))
}

// Sau đồng bộ: dùng cài đặt của tài khoản; tài khoản chưa có thì lấy từ cấu hình máy tính, không có nữa thì lưu cài đặt máy này
async function adoptAccountUi(get: Get, set: SetFn) {
  let ui = accountPrefs(get().cache).ui
  if (!ui) {
    try {
      const rows = await client.json<{ settings: unknown }[]>(
        '/rest/v1/sync_rows?select=settings:data->settings&tbl=eq.account_config&row_key=eq.singleton&limit=1',
      )
      ui = parseUi(rows?.[0]?.settings)
    } catch {
      ui = null
    }
    if (!ui) return saveUiToAccount(get)
  }
  const { lang, theme, mode } = get()
  if (ui.lang !== lang || ui.theme !== theme || ui.mode !== mode) {
    set({ lang: ui.lang, theme: ui.theme, mode: ui.mode })
    savePrefs(ui)
  }
  if (!accountPrefs(get().cache).ui) saveUiToAccount(get)
}

const uuid = () => crypto.randomUUID()

let pushTail: Promise<void> = Promise.resolve()

// Một lượt gửi hàng đợi; gọi qua push() để không chạy chồng
async function pushOnce(get: () => AppState, set: (p: Partial<AppState>) => void): Promise<void> {
  const { userId, queue } = get()
  if (!userId || !queue.length || !get().online) return
  const device = await ensureDevice(client, kv, userId, {
    name: `Web – ${navigator.userAgent.includes('Mobile') ? 'điện thoại' : 'trình duyệt'}`,
    appVersion: APP_VERSION,
  })
  const batch = queue.map((r) => ({ ...r }))
  const originals = new Map(batch.map((r, i) => [r, queue[i]!]))
  await mergePendingMistakes(client, get().cache?.cursor ?? 0, batch)
  if (get().userId !== userId) return
  // Giữ tổng đã gộp khi máy chủ mới nhận được một phần hàng đợi.
  const updates = new Map<PushRow, PushRow>()
  for (const r of batch) {
    const original = originals.get(r)!
    if (original.data !== r.data) updates.set(original, r)
  }
  if (updates.size) {
    const { queue: current, cache } = get()
    const pending = current.map((r) => updates.get(r) ?? r)
    const changed = current.flatMap((r) => updates.get(r) ?? [])
    const merged = cache && applyRows(cache, changed)
    set({ queue: pending, cache: merged })
    if (merged) void saveCache(merged)
    saveQueue(kv, userId, pending)
  }
  const res = await flushQueue(client, batch, device)
  if (get().userId !== userId) return
  if (res.deviceRejected) kv.remove(deviceKey(userId))
  // Dòng thêm vào trong lúc đẩy vẫn ở lại hàng đợi
  const sentIds = new Set(batch.slice(0, res.sent).map((r) => `${r.tbl}\u0000${r.row_key}\u0000${r.client_updated_at}`))
  const rest = get().queue.filter((r) => !sentIds.has(`${r.tbl}\u0000${r.row_key}\u0000${r.client_updated_at}`))
  set({ queue: rest })
  saveQueue(kv, userId, rest)
  if (res.error) throw res.error
}

// Store chính của app
export const useApp = create<AppState>((set, get) => ({
  phase: 'boot',
  ...loadPrefs(),
  userId: null,
  email: null,
  cache: null,
  queue: [],
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  syncing: false,
  error: null,

  setLang(lang) {
    set({ lang })
    savePrefs({ lang, theme: get().theme, mode: get().mode })
    saveUiToAccount(get)
  },
  setTheme(theme) {
    set({ theme })
    savePrefs({ lang: get().lang, theme, mode: get().mode })
    saveUiToAccount(get)
  },
  setMode(mode) {
    set({ mode })
    savePrefs({ lang: get().lang, theme: get().theme, mode })
    saveUiToAccount(get)
  },

  // Khởi động: xác định pha ban đầu
  async boot() {
    if (!client.config()) await loadBundledConfig()
    await get().afterAuth()
  },

  async afterAuth() {
    if (!client.config()) return set({ phase: 'setup', userId: null, email: null, cache: null })
    const s = client.session()
    if (!s) return set({ phase: 'signedOut', userId: null, email: null, cache: null })
    const cache = (await loadCache(s.user.id)) ?? emptyCache(s.user.id)
    const queue = loadQueue(kv, s.user.id)
    // Áp lại hàng đợi để thấy ngay các lượt ôn offline
    set({ phase: 'ready', userId: s.user.id, email: s.user.email, cache: applyRows(cache, queue), queue, error: null })
    void get().sync()
  },

  // Đẩy hàng đợi rồi kéo thay đổi mới; chỉ một lượt chạy cùng lúc
  async sync() {
    if (syncRunning) return syncRunning
    syncRunning = (async () => {
      const { userId } = get()
      if (!userId || !get().online) return
      set({ syncing: true, error: null })
      try {
        await get().push()
        const base = get().cache ?? emptyCache(userId)
        const { cache } = await pullChanges(client, base)
        // Dòng còn trong hàng đợi thắng bản server cũ (cùng luật LWW)
        const merged = applyRows({ ...cache, sessionMinutes: get().cache?.sessionMinutes }, get().queue)
        set({ cache: merged })
        await saveCache(merged)
        await adoptAccountUi(get, set)
      } catch (e) {
        handleError(e, set)
      } finally {
        set({ syncing: false })
      }
    })()
    try {
      await syncRunning
    } finally {
      syncRunning = null
    }
  },

  // Gửi hàng đợi lên server qua sync_push
  // Nối tiếp nhau: hai lượt đẩy chồng nhau có thể gộp cùng một bộ đếm lỗi rồi ghi đè bản nhỏ hơn lên máy chủ
  async push() {
    const turn = pushTail.then(() => pushOnce(get, set))
    pushTail = turn.catch(() => undefined)
    return turn
  },

  // Ghi một lượt ôn: cập nhật cache, xếp hàng đợi, đẩy nếu đang online
  review(card, rating, durationMs) {
    const { cache, userId } = get()
    if (!cache || !userId) return
    const { rows } = reviewFromCache(cache, card, rating, new Date(), durationMs, uuid)
    get().commit(rows)
  },

  commit(rows) {
    const { cache, userId } = get()
    if (!cache || !userId || !rows.length) return
    rows = prepareEvidence(cache, rows)
    if (!rows.length) return
    if (get().mode === 'english') {
      const session = sessionEngine()
      if (session) rows = session.withSessionProgress(cache, rows, new Date())
      else void loadSessionEngine().catch(() => undefined)
    }
    const nextCache = applyRows(cache, rows)
    const queue = enqueue(get().queue, rows)
    set({ cache: nextCache, queue })
    saveQueue(kv, userId, queue)
    void saveCache(nextCache)
    if (get().online)
      void get()
        .push()
        .catch((e: unknown) => handleError(e, set))
  },

  // Đăng xuất và xóa cache cục bộ
  async signOut() {
    const { userId } = get()
    await client.signOut()
    await clearAllCaches()
    if (userId) {
      // Giữ lại hàng đợi chưa gửi: đăng nhập lại cùng tài khoản sẽ đẩy tiếp
      kv.remove(deviceKey(userId))
      kv.remove(`lq.tutor.${userId}`)
      kv.remove(`lq.istqb.run.${userId}`)
      kv.remove(`lq.cert.run.${userId}`)
      // Chỗ đọc của bài đọc dài (ReadingLayout, PLAN UX 2.9) chỉ nằm trên máy
      kv.remove(readingStoreKey(userId))
    }
    set({ phase: client.config() ? 'signedOut' : 'setup', userId: null, email: null, cache: null, queue: [] })
  },

  async resetMode(mode) {
    const { userId } = get()
    if (!userId) throw new CloudError('not_signed_in', 'Bạn chưa đăng nhập.')
    if (!get().online) throw new CloudError('network', 'Cần có mạng để xóa cả trên tài khoản.')
    // Chờ lượt đồng bộ đang chạy xong để nó không ghi lại dữ liệu cũ
    if (syncRunning) await syncRunning.catch(() => undefined)
    await resetModeOnServer(client, mode, new Date())
    const cur = get().cache ?? emptyCache(userId)
    const { cache, queue } = withoutMode(cur, get().queue, mode)
    set({ cache, queue })
    saveQueue(kv, userId, queue)
    await saveCache(cache)
    for (const k of runKeys(mode, userId)) kv.remove(k)
  },

  async deleteAccount() {
    const { userId } = get()
    if (!userId) throw new CloudError('not_signed_in', 'Bạn chưa đăng nhập.')
    if (!get().online) throw new CloudError('network', 'Cần có mạng để xóa tài khoản.')
    await client.invoke('account', { action: 'delete' })
    // Tài khoản đã mất: xóa sạch mọi thứ trên máy, kể cả hàng đợi chưa gửi
    saveQueue(kv, userId, [])
    for (const k of [
      deviceKey(userId),
      readingStoreKey(userId),
      ...(['english', 'istqb', 'code'] as const).flatMap((m) => runKeys(m, userId)),
    ])
      kv.remove(k)
    await client.signOut().catch(() => undefined)
    await clearAllCaches()
    set({ phase: client.config() ? 'signedOut' : 'setup', userId: null, email: null, cache: null, queue: [] })
  },

  setOnline(online) {
    set({ online })
    if (online) void get().sync()
  },
}))

// Đưa lỗi cloud vào state; mất phiên thì về màn đăng nhập
function handleError(e: unknown, set: (p: Partial<AppState>) => void) {
  const code = e instanceof CloudError ? e.code : 'network'
  if (code === 'not_signed_in' && !client.session())
    set({ phase: 'signedOut', userId: null, email: null, cache: null, queue: [], error: code })
  else set({ error: code })
}
