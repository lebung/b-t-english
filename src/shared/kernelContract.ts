// Hợp đồng IPC cho các dịch vụ kernel
import { z } from 'zod'
import { CefrSchema, type DictionaryEntry } from './content'
import { channel, clampedNumber, NoInput, truncatedText } from './ipc'
import {
  IMAGE_PROVIDERS,
  TELEGRAM_MODES,
  type TelegramLinkCode,
  type TelegramServerStatus,
  type TelegramStatus,
} from './telegram'
import type {
  LevelWordsPage,
  Achievement,
  ActivityEntry,
  AiConfigView,
  AppSettings,
  BackupInfo,
  Bookmark,
  ConnectionTestResult,
  DiagnosticsInfo,
  DictionaryResult,
  DueCard,
  Favorite,
  GameState,
  LearnerMistake,
  LearningGoal,
  ModelInfo,
  Profile,
  ProviderId,
  Quest,
  SearchResult,
  SkillLevel,
  StatsOverview,
  UpdateStatus,
  VocabItem,
  VocabStats,
} from './types'
import { APP_MODES, MODULES, SKILLS, TUTOR_STYLES, USER_PROVIDERS, type AppMode } from './types'

// Schema dùng lại: nhà cung cấp, id dương và chuỗi giới hạn độ dài
const Provider = z.enum(USER_PROVIDERS)
const Id = z.object({ id: z.number().int().positive() })
const shortText = (max: number) => z.string().max(max)

// Schema cập nhật hồ sơ (mọi trường đều tuỳ chọn)
export const ProfilePatchSchema = z.object({
  displayName: shortText(60).optional(),
  selfReportedLevel: z.enum(['beginner', 'elementary', 'intermediate', 'upper', 'advanced']).optional(),
  overallCefr: CefrSchema.nullable().optional(),
  targetCefr: CefrSchema.optional(),
  targetIelts: z.number().min(0).max(9).nullable().optional(),
  dailyMinutes: z.number().int().min(5).max(240).optional(),
  purposes: z.array(shortText(60)).max(12).optional(),
  interests: z.array(shortText(60)).max(20).optional(),
  learningStyle: z.enum(['visual', 'auditory', 'reading', 'kinesthetic', 'mixed']).optional(),
  onboardingCompleted: z.boolean().optional(),
})

// Schema cập nhật cài đặt; giờ nhắc theo định dạng HH:MM
export const SettingsPatchSchema = z.object({
  uiLanguage: z.enum(['en', 'vi']).optional(),
  theme: z.enum(['dark', 'light', 'system']).optional(),
  accent: shortText(20).optional(),
  notificationsEnabled: z.boolean().optional(),
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  ttsEngine: z.enum(['system', 'openai', 'gemini']).optional(),
  systemVoiceUri: shortText(300).optional(),
  speechRate: z.number().min(0.5).max(1.5).optional(),
  showVietnameseHints: z.boolean().optional(),
  reduceMotion: z.boolean().optional(),
  dailyGoalXp: z.number().int().min(10).max(1000).optional(),
  runInBackground: z.boolean().optional(),
  launchAtLogin: z.boolean().optional(),
  autoUpdate: z.boolean().optional(),
  appMode: z.enum(APP_MODES).optional(),
})

// Schema lưu từ vào kho; giới hạn độ dài để chặn dữ liệu quá lớn
export const SaveWordSchema = z.object({
  word: z.string().trim().min(1).max(80),
  ipa: shortText(80).optional(),
  pos: shortText(40).optional(),
  meaningVi: shortText(300).optional(),
  meaningEn: shortText(300).optional(),
  examples: z.array(shortText(400)).max(8).optional(),
  context: shortText(500).optional(),
  sourceModule: z.enum([...MODULES, 'manual', 'dictionary']),
  sourceRef: shortText(120).optional(),
  collocations: z.array(shortText(80)).max(10).optional(),
  idioms: z.array(shortText(120)).max(10).optional(),
  phrasalVerbs: z.array(shortText(80)).max(10).optional(),
  cefr: CefrSchema.nullable().optional(),
  topic: shortText(60).optional(),
  notes: shortText(1000).optional(),
})

// Schema lọc danh sách từ
export const VocabFilterSchema = z.object({
  query: shortText(80).optional(),
  topic: shortText(60).optional(),
  sourceModule: shortText(30).optional(),
  state: z.enum(['new', 'learning', 'review', 'relearning', 'difficult', 'due', 'favorite']).optional(),
  sort: z.enum(['recent', 'alpha', 'due', 'difficulty']).optional(),
  limit: z.number().int().min(1).max(500).optional(),
  offset: z.number().int().min(0).optional(),
})

// Schema mục tiêu; targetDate là giá trị input date, chuỗi rỗng = không có ngày
const GoalSchema = z.object({
  id: z.number().int().positive().optional(),
  kind: z.enum(['short', 'long', 'custom']),
  title: z.string().trim().min(1).max(200),
  metric: z.enum(['minutes', 'words', 'lessons', 'xp', 'none']),
  targetValue: z.number().min(0).max(1_000_000),
  targetDate: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/)
    .nullable(),
  status: z.enum(['active', 'done', 'archived']),
})

// Âm thanh tối đa 25 MB
const Bytes = z.instanceof(Uint8Array).refine((b) => b.byteLength <= 25 * 1024 * 1024, 'Audio is larger than 25 MB')

// Trạng thái tài khoản online
export interface CloudStatusView {
  configured: boolean
  /** Máy chủ gắn sẵn trong bản cài: không cần nhập URL/khoá. */
  builtIn?: boolean
  url: string | null
  signedIn: boolean
  email: string | null
  userId: string | null
  deviceId: string | null
}

// Cài đặt đồng bộ
export interface SyncSettingsView {
  autoSync: boolean
  dailyCloudBackup: boolean
}

// Trạng thái đồng bộ nhiều thiết bị
export interface SyncStatusView extends SyncSettingsView {
  signedIn: boolean
  active: boolean
  running: boolean
  lastSyncAt: string | null
  lastError: string | null
  pending: number
  lastPushed: number
  lastPulled: number
  lastCloudBackupAt: string | null
  deviceId: string | null
  deviceName: string
}

// Một bản sao lưu trên đám mây
export interface CloudBackupView {
  name: string
  sizeBytes: number
  createdAt: string
}

// Một thiết bị đã đăng nhập tài khoản
export interface CloudDeviceView {
  id: string
  name: string
  platform: string
  appVersion: string
  lastSeenAt: string
  current: boolean
}

// Tên bản sao lưu đám mây phải đúng mẫu để không bị chèn đường dẫn
const CloudBackupName = z.object({ name: z.string().regex(/^lingua-quest-[0-9A-Za-z_-]{1,80}\.sqlite$/) })

// Dữ liệu khởi động gửi cho renderer
export interface BootstrapData {
  version: string
  profile: Profile
  settings: AppSettings
  ai: AiConfigView
  game: GameState
  dueCards: number
  contentIssues: number
  isFirstRun: boolean
  /** Khi CSDL hỏng lúc mở: backup = nạp bản tốt gần nhất, fresh = bắt đầu trống */
  dataRecovery: { kind: 'backup' | 'fresh'; corruptFile: string } | null
}

// Danh sách kênh IPC: tên kênh → kiểu kết quả và schema đầu vào
export const kernelContract = {
  // App
  'app:bootstrap': channel<BootstrapData>()(NoInput),
  'app:diagnostics': channel<DiagnosticsInfo>()(NoInput),
  'app:logs': channel<string>()(NoInput),
  'app:openExternal': channel<null>()(z.object({ url: z.url().max(500) })),
  'app:openFolder': channel<null>()(z.object({ which: z.enum(['data', 'backups', 'logs']) })),
  'app:testNotification': channel<null>()(NoInput),

  // Cập nhật
  'update:status': channel<UpdateStatus>()(NoInput),
  'update:check': channel<UpdateStatus>()(NoInput),
  // Tải bản mới và khởi động lại ngay khi sẵn sàng
  'update:install': channel<UpdateStatus>()(NoInput),

  // Người học
  'learner:profile': channel<Profile>()(NoInput),
  'learner:updateProfile': channel<Profile>()(ProfilePatchSchema),
  'learner:skills': channel<SkillLevel[]>()(NoInput),
  'learner:setSkill': channel<SkillLevel[]>()(
    z.object({ skill: z.enum(SKILLS), cefr: CefrSchema, score: z.number().min(0).max(100) }),
  ),
  'learner:goals': channel<LearningGoal[]>()(NoInput),
  'learner:saveGoal': channel<LearningGoal[]>()(GoalSchema),
  'learner:deleteGoal': channel<LearningGoal[]>()(Id),
  'learner:mistakes': channel<LearnerMistake[]>()(
    z.object({ limit: z.number().int().min(1).max(100).optional() }).optional(),
  ),
  'learner:deleteMistake': channel<null>()(Id),

  // Cài đặt
  'settings:get': channel<AppSettings>()(NoInput),
  'settings:update': channel<AppSettings>()(SettingsPatchSchema),

  // AI
  'ai:config': channel<AiConfigView>()(NoInput),
  'ai:updateConfig': channel<AiConfigView>()(
    z.object({
      defaultProvider: Provider.nullable().optional(),
      geminiModel: shortText(100).optional(),
      openaiModel: shortText(100).optional(),
      responseLanguage: z.enum(['en', 'vi', 'mixed']).optional(),
      tutorStyle: z.enum(TUTOR_STYLES).optional(),
      sttProvider: z.enum([...USER_PROVIDERS, 'auto']).optional(),
    }),
  ),
  'ai:setKey': channel<{ persisted: boolean; config: AiConfigView }>()(
    z.object({ provider: Provider, key: z.string().min(1).max(400) }),
  ),
  'ai:removeKey': channel<AiConfigView>()(z.object({ provider: Provider })),
  'ai:test': channel<ConnectionTestResult>()(z.object({ provider: Provider })),
  'ai:models': channel<ModelInfo[]>()(z.object({ provider: Provider })),

  // Âm thanh
  'audio:tts': channel<{ data: Uint8Array; mimeType: string }>()(
    z.object({
      text: z.string().min(1).max(4000),
      engine: Provider,
      voice: shortText(40).optional(),
      speed: z.number().min(0.5).max(1.5).optional(),
    }),
  ),
  'audio:stt': channel<{ text: string; provider: ProviderId }>()(
    z.object({ audio: Bytes, mimeType: shortText(60), hint: shortText(1000).optional() }),
  ),

  // Kho từ vựng
  'vocab:save': channel<{ item: VocabItem; created: boolean }>()(SaveWordSchema),
  'vocab:list': channel<{ items: VocabItem[]; total: number }>()(VocabFilterSchema.optional()),
  'vocab:get': channel<VocabItem | null>()(Id),
  'vocab:update': channel<VocabItem>()(
    z.object({
      id: z.number().int().positive(),
      patch: SaveWordSchema.omit({ word: true, sourceModule: true })
        .partial()
        .extend({ isFavorite: z.boolean().optional() }),
    }),
  ),
  'vocab:delete': channel<null>()(Id),
  // source chỉ lấy từ lưu từ một nguồn (tiền tố source_ref, vd book:<id>: cho một cuốn sách)
  'vocab:due': channel<DueCard[]>()(
    z
      .object({
        limit: z.number().int().min(1).max(200).optional(),
        source: z.string().trim().min(1).max(120).optional(),
      })
      .optional(),
  ),
  'vocab:review': channel<VocabItem>()(
    z.object({
      id: z.number().int().positive(),
      rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
      durationMs: clampedNumber(0, 3_600_000).optional(),
    }),
  ),
  'vocab:stats': channel<VocabStats>()(NoInput),
  'vocab:topics': channel<string[]>()(NoInput),
  'vocab:dictionary': channel<{ items: DictionaryEntry[]; total: number }>()(
    z
      .object({
        query: truncatedText(80).optional(),
        cefr: CefrSchema.optional(),
        offset: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .optional(),
  ),
  // Danh sách từ CEFR: một cấp, phổ biến nhất trước, kèm trạng thái đã lưu
  'vocab:levelWords': channel<LevelWordsPage>()(
    z.object({
      cefr: CefrSchema,
      query: shortText(80).optional(),
      unsavedOnly: z.boolean().optional(),
      offset: z.number().int().min(0).max(20_000).default(0),
      limit: z.number().int().min(1).max(100).default(30),
    }),
  ),
  // Thêm `count` từ của cấp chưa có trong kho (không cộng XP: nhập danh sách không phải học)
  'vocab:addLevelWords': channel<{ added: number; words: string[] }>()(
    z.object({ cefr: CefrSchema, count: z.number().int().min(1).max(50) }),
  ),
  'vocab:lookup': channel<DictionaryResult | null>()(
    z.object({
      word: z.string().trim().min(1).max(80),
      context: shortText(500).optional(),
      useAi: z.boolean().optional(),
    }),
  ),

  // Tiến độ / trò chơi
  'progress:game': channel<GameState>()(NoInput),
  'progress:quests': channel<{ daily: Quest[]; weekly: Quest[] }>()(NoInput),
  'progress:achievements': channel<Achievement[]>()(NoInput),
  'progress:stats': channel<StatsOverview>()(NoInput),
  'progress:activity': channel<ActivityEntry[]>()(
    z.object({ limit: z.number().int().min(1).max(200).optional(), beforeId: z.number().int().optional() }).optional(),
  ),
  'progress:calendar': channel<{ date: string; minutes: number; xp: number }[]>()(
    z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  ),

  // Thư viện
  'library:favorites': channel<Favorite[]>()(z.object({ kind: shortText(30).optional() }).optional()),
  'library:toggleFavorite': channel<boolean>()(
    z.object({ kind: shortText(30), ref: shortText(120), title: shortText(200) }),
  ),
  'library:isFavorite': channel<boolean>()(z.object({ kind: shortText(30), ref: shortText(120) })),
  'library:bookmarks': channel<Bookmark[]>()(
    z.object({ kind: shortText(30).optional(), ref: shortText(120).optional() }).optional(),
  ),
  'library:addBookmark': channel<Bookmark[]>()(
    z.object({
      kind: shortText(30),
      ref: shortText(120),
      title: shortText(200),
      note: shortText(1000).default(''),
      position: shortText(200).default(''),
    }),
  ),
  'library:removeBookmark': channel<null>()(Id),

  // Tìm kiếm
  'search:query': channel<SearchResult[]>()(z.object({ q: truncatedText(100) })),

  // Bot Telegram
  'telegram:status': channel<TelegramStatus>()(NoInput),
  // Kiểm tra token với Telegram (getMe) rồi mới lưu dạng mã hoá
  'telegram:setToken': channel<TelegramStatus>()(z.object({ token: z.string().trim().min(10).max(200) })),
  'telegram:removeToken': channel<TelegramStatus>()(NoInput),
  'telegram:unlink': channel<TelegramStatus>()(NoInput),
  'telegram:test': channel<{ ok: boolean; error?: string }>()(NoInput),
  'telegram:updateSettings': channel<TelegramStatus>()(
    z.object({
      imageProvider: z.enum(IMAGE_PROVIDERS).optional(),
      imageModel: z
        .string()
        .trim()
        .max(100)
        .regex(/^[A-Za-z0-9._-]*$/)
        .optional(),
    }),
  ),
  // Chế độ server: bot trung tâm trên Supabase (cần tài khoản online)
  'telegram:serverStatus': channel<TelegramServerStatus>()(NoInput),
  // 'local' = app tự polling bot của người học; 'server' = bot trung tâm (dừng polling local)
  'telegram:setMode': channel<TelegramServerStatus>()(
    z.object({
      mode: z.enum(TELEGRAM_MODES),
      serverBot: z
        .string()
        .trim()
        .max(65)
        .regex(/^@?[A-Za-z0-9_]*$/)
        .optional(),
    }),
  ),
  // Mã 6 số mới (RPC create_link_code, hiệu lực 15 phút) để gửi /start <mã> cho bot server
  'telegram:createLinkCode': channel<TelegramLinkCode>()(NoInput),
  'telegram:unlinkServer': channel<TelegramServerStatus>()(NoInput),
  // Đẩy lịch nhắc của coach lên notification_schedules ngay
  'telegram:pushSchedules': channel<{ pushed: boolean; at: string | null }>()(NoInput),

  // Tài khoản online (Supabase)
  'cloud:status': channel<CloudStatusView>()(NoInput),
  'cloud:configure': channel<CloudStatusView>()(
    z.object({ url: z.url().max(300), anonKey: z.string().min(20).max(2000) }),
  ),
  'cloud:sendCode': channel<null>()(z.object({ email: z.email().max(200) })),
  'cloud:verifyCode': channel<CloudStatusView>()(
    z.object({ email: z.email().max(200), code: z.string().regex(/^[0-9]{6,10}$/) }),
  ),
  'cloud:signOut': channel<CloudStatusView>()(NoInput),
  // Xoá mọi dòng, thiết bị và bản sao lưu của tài khoản trên server rồi đăng xuất
  'cloud:deleteMyData': channel<CloudStatusView>()(NoInput),
  // Xoá tài khoản: server xoá dữ liệu và tài khoản đăng nhập, máy này xoá sạch rồi khởi động lại
  'cloud:deleteAccount': channel<null>()(NoInput),
  'cloud:devices': channel<CloudDeviceView[]>()(NoInput),
  'cloud:backups': channel<CloudBackupView[]>()(NoInput),
  'cloud:createBackup': channel<CloudBackupView>()(NoInput),
  // Tải và kiểm tra, ghi bản sao an toàn cục bộ, thay CSDL rồi khởi động lại app
  'cloud:restoreBackup': channel<null>()(CloudBackupName),
  'cloud:deleteBackup': channel<CloudBackupView[]>()(CloudBackupName),

  // Đồng bộ nhiều thiết bị
  'sync:status': channel<SyncStatusView>()(NoInput),
  'sync:now': channel<SyncStatusView>()(NoInput),
  // Đọc cài đặt đồng bộ; truyền trường để đổi
  'sync:settings': channel<SyncSettingsView>()(
    z.object({ autoSync: z.boolean().optional(), dailyCloudBackup: z.boolean().optional() }).optional(),
  ),

  // Dữ liệu
  'data:backups': channel<BackupInfo[]>()(NoInput),
  'data:createBackup': channel<BackupInfo>()(NoInput),
  'data:deleteBackup': channel<BackupInfo[]>()(z.object({ file: shortText(1000) })),
  // Kiểm tra bản sao lưu, ghi bản an toàn, thay CSDL rồi khởi động lại app
  'data:restoreBackup': channel<null>()(z.object({ file: shortText(1000).optional() })),
  'data:exportJson': channel<{ file: string } | null>()(NoInput),
  'data:exportVocabCsv': channel<{ file: string } | null>()(NoInput),
  'data:importVocab': channel<{ added: number; merged: number; skipped: number } | null>()(NoInput),
  // Xoá quá trình học của một chế độ, trên máy và trên tài khoản online (không sao lưu)
  'data:resetMode': channel<{ mode: AppMode; cloud: boolean; localRows: number }>()(
    z.object({ mode: z.enum(APP_MODES) }),
  ),
}
