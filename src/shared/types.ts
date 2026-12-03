// Kiểu miền dùng chung cho main, preload, renderer
import type { Cefr, GlossaryEntry } from './content'

// Sáu kỹ năng học
export const SKILLS = ['vocabulary', 'grammar', 'reading', 'listening', 'writing', 'speaking'] as const
export type Skill = (typeof SKILLS)[number]

// Các module học (mỗi module là một hoạt động độc lập)
export const MODULES = [
  'listening',
  'speaking',
  'reading',
  'writing',
  'cinema',
  'vocabulary',
  'grammar',
  'tutor',
  'assessment',
] as const
export type ModuleId = (typeof MODULES)[number]

// Chế độ ứng dụng: học tiếng Anh, lập trình hoặc luyện ISTQB
export const APP_MODES = ['english', 'code', 'istqb'] as const
export type AppMode = (typeof APP_MODES)[number]

// Nhà cung cấp AI (mock chỉ dùng cho test)
export const PROVIDERS = ['gemini', 'openai', 'mock'] as const
export type ProviderId = (typeof PROVIDERS)[number]
export const USER_PROVIDERS = ['gemini', 'openai'] as const
export type UserProviderId = (typeof USER_PROVIDERS)[number]

// Phong cách gia sư AI
export const TUTOR_STYLES = [
  'friendly',
  'strict',
  'grammar',
  'pronunciation',
  'professional',
  'ielts',
  'casual',
] as const
export type TutorStyle = (typeof TUTOR_STYLES)[number]

export type ResponseLanguage = 'en' | 'vi' | 'mixed'
export type UiLanguage = 'en' | 'vi'
export type ThemeMode = 'dark' | 'light' | 'system'
export type LearningStyle = 'visual' | 'auditory' | 'reading' | 'kinesthetic' | 'mixed'
export type SelfLevel = 'beginner' | 'elementary' | 'intermediate' | 'upper' | 'advanced'

// Hồ sơ người học
export interface Profile {
  displayName: string
  selfReportedLevel: SelfLevel
  overallCefr: Cefr | null
  targetCefr: Cefr
  targetIelts: number | null
  dailyMinutes: number
  purposes: string[]
  interests: string[]
  learningStyle: LearningStyle
  onboardingCompletedAt: string | null
  createdAt: string
}

export interface SkillLevel {
  skill: Skill
  cefr: Cefr
  /** Tiến độ 0..100 bên trong cấp */
  score: number
  source: 'assessment' | 'progress' | 'self'
  /** true khi do AI hoặc heuristic ước lượng, không phải bài kiểm tra khách quan */
  estimated: boolean
  updatedAt: string
}

// Mục tiêu học tập
export interface LearningGoal {
  id: number
  kind: 'short' | 'long' | 'custom'
  title: string
  metric: 'minutes' | 'words' | 'lessons' | 'xp' | 'none'
  targetValue: number
  currentValue: number
  targetDate: string | null
  status: 'active' | 'done' | 'archived'
  createdAt: string
}

// Câu hỏi đánh giá trình độ gửi cho renderer
export interface AssessmentItemView {
  id: string
  skill: 'vocabulary' | 'grammar' | 'reading' | 'listening'
  cefr: Cefr
  prompt: string
  passage?: string
  options: string[]
  /** Vị trí trong kỹ năng */
  index: number
  /** Số câu tối đa của kỹ năng này */
  total: number
}

// Một từ trong danh sách từ CEFR (Từ vựng → Theo cấp)
export interface LevelWord {
  word: string
  cefr: Cefr
  pos: string[]
  ipa: string | null
  meaningsVi: string[]
  examples: { en: string; vi: string; source: string }[]
  /** Hạng tần suất trong New General Service List (1 = phổ biến nhất), nếu có */
  rank: number | null
  saved: boolean
}

export interface LevelWordsPage {
  items: LevelWord[]
  total: number
  /** Số từ mỗi cấp và số đã có trong kho từ */
  levels: { cefr: Cefr; total: number; saved: number }[]
}

// Kết quả đánh giá một kỹ năng
export interface SkillResult {
  skill: Skill
  cefr: Cefr
  score: number
  correct?: number
  answered?: number
  estimated: boolean
  method: 'adaptive-test' | 'ai' | 'heuristic' | 'skipped'
  note?: string
}

// Kết quả cả bài đánh giá
export interface AssessmentResult {
  id: number
  completedAt: string
  overall: Cefr
  skills: SkillResult[]
}

// Cột mốc trong lộ trình
export interface RoadmapMilestone {
  title: string
  week: number
  cefr?: Cefr
}

// Tóm tắt lộ trình học
export interface RoadmapSummary {
  headline: string
  shortTermGoals: string[]
  longTermGoals: string[]
  prioritySkills: Skill[]
  milestones: RoadmapMilestone[]
  projection: {
    currentCefr: Cefr
    targetCefr: Cefr
    hoursNeeded: number
    estimatedWeeks: number
    note: string
  }
  dailyRoutine: { skill: Skill | 'cinema' | 'review'; minutes: number; activity: string }[]
  interestThemes: string[]
}

// Một tuần của lộ trình
export interface RoadmapWeek {
  id: number
  weekIndex: number
  theme: string
  focusSkills: Skill[]
  objectives: string[]
  status: 'upcoming' | 'current' | 'done'
}

// Lộ trình học đầy đủ
export interface Roadmap {
  id: number
  createdAt: string
  source: 'ai' | 'offline'
  provider: ProviderId | null
  summary: RoadmapSummary
  userNotes: string
  weeks: RoadmapWeek[]
  startDate: string
}

// Bài học trong kế hoạch theo ngày
export interface PlanLesson {
  id: number
  date: string
  /** Module luyện tập, hoặc khoá học (journey) và khoá video VOA (voa) */
  module: ModuleId | 'journey' | 'voa'
  title: string
  description: string
  contentRef: string | null
  estimatedMinutes: number
  status: 'todo' | 'done' | 'skipped'
  completedAt: string | null
}

// Trạng thái lịch ôn FSRS của một từ
export interface ReviewInfo {
  state: 'new' | 'learning' | 'review' | 'relearning'
  dueAt: string
  stability: number
  difficulty: number
  reps: number
  lapses: number
  lastReviewAt: string | null
  retrievability: number
  scheduledDays: number
}

// Một từ trong kho từ
export interface VocabItem {
  id: number
  word: string
  ipa: string
  pos: string
  meaningVi: string
  meaningEn: string
  examples: string[]
  context: string
  sourceModule: ModuleId | 'manual' | 'dictionary'
  sourceRef: string
  collocations: string[]
  idioms: string[]
  phrasalVerbs: string[]
  cefr: Cefr | null
  topic: string
  notes: string
  isFavorite: boolean
  createdAt: string
  review: ReviewInfo
}

export interface ReviewPreview {
  1: string
  2: string
  3: string
  4: string
}

// Thẻ đến hạn kèm nhãn khoảng cách cho 4 nút đánh giá
export interface DueCard extends VocabItem {
  preview: ReviewPreview
}

// Thống kê kho từ
export interface VocabStats {
  total: number
  dueNow: number
  dueToday: number
  learning: number
  /** Độ ổn định >= 21 ngày */
  mature: number
  /** Lapses >= 2 hoặc độ khó >= 7 */
  difficult: number
  averageRetention: number
  reviewsToday: number
  forecast: { date: string; count: number }[]
}

// Kết quả tra từ (offline, nội dung hoặc AI)
export interface DictionaryResult {
  entry: GlossaryEntry & { collocations?: string[]; topic?: string }
  source: 'offline' | 'content' | 'ai'
  saved: boolean
}

// Thông tin chuỗi ngày học
export interface StreakInfo {
  current: number
  longest: number
  activeToday: boolean
  restDayAvailable: boolean
  restDaysUsedRecently: string[]
}

// Tiến độ một vùng trên bản đồ trò chơi
export interface RegionProgress {
  key: RegionKey
  skill: Skill | 'all'
  xp: number
  /** 0..5 */
  stage: number
  stageXp: number
  nextStageXp: number | null
  unlocked: boolean
}

// Khoá các vùng trên bản đồ trò chơi
export const REGION_KEYS = [
  'vocabulary-forest',
  'grammar-kingdom',
  'listening-ocean',
  'speaking-arena',
  'reading-library',
  'writing-academy',
  'mastery-challenge',
] as const
export type RegionKey = (typeof REGION_KEYS)[number]

// Trạng thái trò chơi hoá
export interface GameState {
  totalXp: number
  level: number
  levelTitle: string
  xpIntoLevel: number
  xpForNextLevel: number
  streak: StreakInfo
  totalActiveDays: number
  todayXp: number
  regions: RegionProgress[]
  unlockedAccents: string[]
}

// Nhiệm vụ ngày hoặc tuần
export interface Quest {
  id: number
  period: 'daily' | 'weekly'
  periodKey: string
  key: string
  metric: QuestMetric
  title: string
  titleVi: string
  target: number
  progress: number
  xpReward: number
  completedAt: string | null
  route: string
}

// Chỉ số mà nhiệm vụ đo
export type QuestMetric =
  | 'words_saved'
  | 'reviews_done'
  | 'listening_done'
  | 'speaking_seconds'
  | 'reading_done'
  | 'writing_done'
  | 'grammar_done'
  | 'cinema_scenes'
  | 'tutor_messages'
  | 'minutes'
  | 'lessons_done'
  | 'active_days'
  | 'xp'

// Thành tích
export interface Achievement {
  key: string
  title: string
  titleVi: string
  description: string
  descriptionVi: string
  icon: string
  tier: 'bronze' | 'silver' | 'gold' | 'legend'
  /** 0..1 */
  progress: number
  current: number
  target: number
  unlockedAt: string | null
}

// Phần thưởng sau một sự kiện học
export interface Reward {
  xpGained: number
  levelUp: number | null
  questsCompleted: Quest[]
  achievementsUnlocked: Achievement[]
}

// Loại hoạt động ghi vào nhật ký
export type ActivityType =
  | 'word_saved'
  | 'review_done'
  | 'lesson_completed'
  | 'listening_done'
  | 'speaking_done'
  | 'reading_done'
  | 'writing_submitted'
  | 'grammar_done'
  | 'cinema_scene'
  | 'story_completed'
  | 'tutor_message'
  | 'assessment_done'

// Phản hồi bài viết từ AI
export interface WritingFeedback {
  correctedText: string
  overallComment: string
  cefrEstimate: Cefr
  ieltsBandEstimate: number | null
  /** Điểm từng tiêu chí, thang 0..10 */
  scores: {
    grammar: number
    spelling: number
    vocabulary: number
    sentenceStructure: number
    clarity: number
    coherence: number
    naturalness: number
    toneRegister: number
  }
  errors: {
    original: string
    correction: string
    category: 'grammar' | 'spelling' | 'vocabulary' | 'punctuation' | 'structure' | 'register' | 'coherence'
    explanationVi: string
  }[]
  naturalAlternatives: { original: string; better: string; why: string }[]
  studyTopics: string[]
  newVocabulary: { word: string; meaningVi: string; example: string }[]
}

// Bài viết đã nộp
export interface WritingSubmission {
  id: number
  promptId: string | null
  taskType: string
  promptText: string
  originalText: string
  selfCorrectedText: string | null
  feedback: WritingFeedback | null
  metrics: TextMetrics
  provider: ProviderId | null
  createdAt: string
}

// Số đo văn bản tính cục bộ
export interface TextMetrics {
  words: number
  sentences: number
  avgSentenceLength: number
  /** Tỉ lệ type-token 0..1 */
  lexicalDiversity: number
  longWordRatio: number
  linkingWords: number
  heuristicCefr: Cefr
}

// Số đo bài nói tính cục bộ
export interface SpeakingMeasured {
  durationSec: number
  speakingSec: number
  wordsPerMinute: number | null
  pauseCount: number
  longestPauseSec: number
  /** So với văn bản mẫu, 0..1 */
  wordAccuracy: number | null
  matchedWords: number | null
  missingWords: string[]
  extraWords: string[]
}

// Phản hồi bài nói từ AI
export interface SpeakingFeedback {
  /** AI ước lượng từ bản chép lời hoặc âm thanh */
  pronunciation: { score: number; notes: string[] }
  fluency: { score: number; notes: string[] }
  grammar: { score: number; corrections: { original: string; better: string; explanationVi: string }[] }
  vocabulary: { score: number; suggestions: string[] }
  naturalVersion: string
  encouragement: string
  cefrEstimate: Cefr
}

// Một phiên luyện nói
export interface SpeakingSession {
  id: number
  mode: string
  promptId: string | null
  prompt: string
  transcript: string
  measured: SpeakingMeasured
  feedback: SpeakingFeedback | null
  provider: ProviderId | null
  createdAt: string
}

// Tiến độ một truyện tương tác
export interface StoryProgress {
  storyId: string
  currentSceneId: string
  path: string[]
  choices: { sceneId: string; optionIndex: number; quality: 'great' | 'ok' | 'awkward' }[]
  quizCorrect: number
  quizTotal: number
  completedAt: string | null
  endingType: 'good' | 'neutral' | 'bad' | null
}

// Tóm tắt truyện cho danh sách
export interface StorySummaryView {
  id: string
  title: string
  genre: string
  cefr: Cefr
  synopsisEn: string
  synopsisVi: string
  source: 'builtin' | 'ai'
  sceneCount: number
  progress: StoryProgress | null
}

// Cuộc trò chuyện với gia sư
export interface TutorConversation {
  id: number
  mode: TutorStyle
  title: string
  createdAt: string
  updatedAt: string
  messageCount: number
}

// Tin nhắn trong cuộc trò chuyện gia sư
export interface TutorMessage {
  id: number
  conversationId: number
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}

// Lỗi hay gặp của người học
export interface LearnerMistake {
  id: number
  category: string
  pattern: string
  example: string
  correction: string
  count: number
  lastSeenAt: string
}

// Cài đặt ứng dụng
export interface AppSettings {
  uiLanguage: UiLanguage
  theme: ThemeMode
  accent: string
  notificationsEnabled: boolean
  /** Giờ nhắc, định dạng HH:MM */
  reminderTime: string
  ttsEngine: 'system' | 'openai' | 'gemini'
  systemVoiceUri: string
  speechRate: number
  showVietnameseHints: boolean
  reduceMotion: boolean
  dailyGoalXp: number
  /** Đóng cửa sổ vẫn chạy ở khay hệ thống (bot Telegram, nhắc nhở, báo cáo) */
  runInBackground: boolean
  /** Khởi động ẩn ở khay khi đăng nhập Windows */
  launchAtLogin: boolean
  /** Kiểm tra và tải bản mới nền, cài bằng một cú bấm */
  autoUpdate: boolean
  /** Nửa nào của app đang hiển thị: học tiếng Anh hay lập trình */
  appMode: AppMode
}

// Trạng thái cập nhật: unsupported = bản này không tự cập nhật (dev, portable, test); ready = đã tải, cài khi khởi động lại
export type UpdateState = 'unsupported' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'

// Trạng thái cập nhật gửi cho renderer
export interface UpdateStatus {
  state: UpdateState
  currentVersion: string
  /** Phiên bản mới, khi đã tìm thấy */
  version: string | null
  /** Ghi chú phát hành dạng văn bản thuần */
  notes: string | null
  releaseDate: string | null
  /** Tiến độ tải 0-100 khi đang tải */
  percent: number | null
  /** Lý do bản này không tự cập nhật được (state = unsupported) */
  reason: 'dev' | 'portable' | null
  error: string | null
  lastCheckedAt: string | null
  /** Khởi động lại và cài ngay khi tải xong (người dùng đã bấm Cập nhật) */
  installWhenReady: boolean
}

// Trạng thái khoá của một nhà cung cấp AI
export interface ProviderStatus {
  hasKey: boolean
  /** Vd "••••3xQz" */
  keyHint: string | null
  model: string
}

// Cấu hình AI gửi cho renderer (không chứa khoá thật)
export interface AiConfigView {
  defaultProvider: UserProviderId | null
  activeProvider: ProviderId | null
  providers: Record<UserProviderId, ProviderStatus>
  responseLanguage: ResponseLanguage
  tutorStyle: TutorStyle
  sttProvider: UserProviderId | 'auto'
  encryptionAvailable: boolean
  mockMode: boolean
}

// Thông tin một model AI
export interface ModelInfo {
  id: string
  label: string
  supportsAudio?: boolean
}

// Kết quả thử kết nối AI
export interface ConnectionTestResult {
  ok: boolean
  latencyMs: number
  model: string
  message: string
  errorCode?: string
}

// Số liệu của một ngày
export interface DailyStat {
  date: string
  minutes: number
  xp: number
  wordsSaved: number
  reviews: number
  lessons: number
}

// Dữ liệu tổng quan cho trang Thống kê
export interface StatsOverview {
  today: DailyStat
  last7: DailyStat[]
  last30: DailyStat[]
  totals: {
    xp: number
    minutes: number
    words: number
    reviews: number
    listening: number
    reading: number
    writing: number
    speakingMinutes: number
    cinemaScenes: number
    storiesCompleted: number
    activeDays: number
  }
  skillMinutes: Record<Skill, number>
  skillLevels: SkillLevel[]
  readingWpm: { date: string; wpm: number }[]
  listeningAccuracy: { date: string; accuracy: number }[]
  writingScores: { date: string; score: number }[]
}

// Một dòng trong nhật ký hoạt động
export interface ActivityEntry {
  id: number
  module: string
  action: string
  title: string
  ref: string
  minutes: number
  xp: number
  createdAt: string
}

// Kết quả tìm kiếm toàn cục
export interface SearchResult {
  kind:
    | 'reading'
    | 'listening'
    | 'story'
    | 'grammar'
    | 'vocab'
    | 'writing-prompt'
    | 'speaking-prompt'
    | 'page'
    | 'dictionary'
  id: string
  title: string
  subtitle: string
  route: string
}

// Mục yêu thích
export interface Favorite {
  id: number
  kind: string
  ref: string
  title: string
  createdAt: string
}

// Dấu trang
export interface Bookmark {
  id: number
  kind: string
  ref: string
  title: string
  note: string
  position: string
  createdAt: string
}

// Thông tin một bản sao lưu
export interface BackupInfo {
  file: string
  name: string
  sizeBytes: number
  createdAt: string
}

// Thông tin chẩn đoán cho trang Cài đặt
export interface DiagnosticsInfo {
  appVersion: string
  electron: string
  chrome: string
  node: string
  platform: string
  userDataPath: string
  dbPath: string
  dbSizeBytes: number
  schemaVersion: number
  tableCounts: Record<string, number>
  encryptionAvailable: boolean
  aiProviders: Record<UserProviderId, { hasKey: boolean; model: string }>
  logPath: string
  online: boolean | null
}
