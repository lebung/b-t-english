// Hợp đồng IPC của module listening ('listening:*')
import { z } from 'zod'
import { AccentSchema, CefrSchema, type Cefr, type ListeningTrack } from '@shared/content'
import { channel, clampedNumber, type ChannelDef } from '@shared/ipc'
import type { Reward, SkillLevel } from '@shared/types'

export const LISTENING_MODES = ['gist', 'dictation', 'gap', 'shadow'] as const
export type ListeningMode = (typeof LISTENING_MODES)[number]

export type TrackSource = 'builtin' | 'ai'

// Tóm tắt một track trong thư viện
export interface TrackSummary {
  id: string
  title: string
  cefr: Cefr
  topic: string
  accent: ListeningTrack['accent']
  kind: ListeningTrack['kind']
  lineCount: number
  wordCount: number
  // Độ dài audio ước lượng ở tốc độ thường (TTS ≈ 150 từ/phút cộng khoảng nghỉ)
  estSeconds: number
  source: TrackSource
  provider: string | null
  favorite: boolean
  attempts: number
  bestAccuracy: number | null
  modesDone: ListeningMode[]
  lastAt: string | null
  createdAt: string | null
}

// Một lần làm bài
export interface ListeningAttempt {
  id: number
  trackId: string
  mode: ListeningMode
  correct: number
  total: number
  accuracy: number | null
  speed: number
  createdAt: string
}

// Chi tiết một track
export interface TrackDetail {
  track: ListeningTrack
  summary: TrackSummary
  history: ListeningAttempt[]
  // Bản điền chỗ trống cố định của mỗi dòng (cùng thứ tự track.lines)
  gaps: GapLine[]
}

// Kết quả nộp một stage
export interface ListeningSubmitResult {
  attempt: ListeningAttempt
  reward: Reward
  skill: SkillLevel
  // Số phút ghi vào nhật ký hoạt động
  minutes: number
}

export type DiffStatus = 'ok' | 'typo' | 'missing' | 'wrong' | 'extra'

// Một token của diff dictation
export interface DiffToken {
  status: DiffStatus
  // Từ mong đợi (đã chuẩn hoá); null nếu là từ gõ thừa
  expected: string | null
  // Thứ người học gõ ở vị trí này; null nếu thiếu từ
  typed: string | null
}

// Kết quả chấm một dòng dictation
export interface DictationCheck {
  // Đúng khi có đủ từ mong đợi (cho phép lỗi chính tả) và không gõ thừa
  accepted: boolean
  // Đúng khi khớp hoàn toàn sau chuẩn hoá
  perfect: boolean
  // Tỷ lệ từ gõ đúng (lỗi chính tả vẫn tính đúng), 0..1
  accuracy: number
  // Độ chính xác nghiêm ngặt từ compareWords, 0..1
  strictAccuracy: number
  tokens: DiffToken[]
}

// Một ô trống của dòng điền chỗ trống
export interface GapBlank {
  index: number
  // Từ cần gõ (chỉ chữ cái và dấu nháy)
  answer: string
  // Dấu câu vẫn hiện quanh ô trống
  before: string
  after: string
}

// Một dòng điền chỗ trống
export interface GapLine {
  tokens: string[]
  blanks: GapBlank[]
}

export type GapResult = 'ok' | 'typo' | 'wrong'

const TrackId = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(120)

const LineResultSchema = z.object({
  line: z.number().int().min(0).max(500),
  accuracy: z.number().min(0).max(1),
  attempts: z.number().int().min(0).max(100),
  revealed: z.boolean().optional(),
  measured: z.boolean().optional(),
})

export const ListeningSubmitSchema = z
  .object({
    runId: z.uuid().optional(),
    trackId: TrackId,
    mode: z.enum(LISTENING_MODES),
    correct: z.number().int().min(0).max(1000),
    total: z.number().int().min(1).max(1000),
    speed: z.number().min(0.5).max(1.5).default(1),
    // Thời gian thực tế làm stage (đồng hồ renderer)
    durationSec: clampedNumber(0, 7200).optional(),
    lines: z.array(LineResultSchema).max(200).optional(),
  })
  .refine((v) => v.correct <= v.total, { message: 'correct must not exceed total' })

export const listeningContract = {
  'listening:list': channel<TrackSummary[]>()(
    z
      .object({
        cefr: CefrSchema.optional(),
        topic: z.string().max(60).optional(),
        accent: AccentSchema.optional(),
        source: z.enum(['builtin', 'ai']).optional(),
        status: z.enum(['new', 'done', 'favorite']).optional(),
      })
      .optional(),
  ),
  'listening:get': channel<TrackDetail>()(z.object({ id: TrackId })),
  'listening:submit': channel<ListeningSubmitResult>()(ListeningSubmitSchema),
  'listening:history': channel<ListeningAttempt[]>()(
    z.object({ trackId: TrackId.optional(), limit: z.number().int().min(1).max(200).optional() }).optional(),
  ),
  'listening:generate': channel<TrackSummary>()(
    z.object({
      cefr: CefrSchema,
      topic: z.string().trim().min(2).max(60),
      accent: AccentSchema,
      kind: z.enum(['dialogue', 'monologue', 'announcement']).default('dialogue'),
    }),
  ),
  'listening:deleteGenerated': channel<null>()(z.object({ id: TrackId })),
  // Chấm dễ tính một dòng dictation (diff theo từ)
  'listening:checkLine': channel<DictationCheck>()(
    z.object({ trackId: TrackId, line: z.number().int().min(0).max(500), typed: z.string().max(1000) }),
  ),
  // Chấm các ô trống của một dòng điền chỗ trống
  'listening:checkGaps': channel<GapResult[]>()(
    z.object({
      trackId: TrackId,
      line: z.number().int().min(0).max(500),
      answers: z.array(z.string().max(80)).max(20),
    }),
  ),
} satisfies Record<`listening:${string}`, ChannelDef>
