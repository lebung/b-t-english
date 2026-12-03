// Hợp đồng IPC của module writing (kênh bắt đầu bằng 'writing:')
import { z } from 'zod'
import { WritingTaskTypeSchema, type Cefr, type WritingPrompt } from '@shared/content'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { Reward, SkillLevel, WritingSubmission } from '@shared/types'

export interface WritingPromptInfo extends WritingPrompt {
  attempts: number
  /** Điểm AI tốt nhất 0..10, hoặc null */
  bestScore: number | null
}

export interface WritingCatalog {
  prompts: WritingPromptInfo[]
  writingLevel: Cefr
  recommended: string[]
  aiAvailable: boolean
}

export interface WritingHistoryItem {
  id: number
  promptId: string | null
  title: string
  taskType: string
  words: number
  /** Điểm AI trung bình 0..10, null khi chưa có phản hồi AI */
  score: number | null
  cefr: Cefr | null
  heuristicCefr: Cefr
  ieltsBand: number | null
  selfCorrected: boolean
  createdAt: string
}

export interface AiFailure {
  code: string
  message: string
  hint?: string
}

export type DiffType = 'equal' | 'insert' | 'delete'

export interface DiffOp {
  type: DiffType
  text: string
}

export interface MarkedSegment {
  text: string
  /** Chỉ số trong feedback.errors, null với chữ chưa đánh dấu */
  errorIndex: number | null
}

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'manual'

export interface CheckItem {
  id: string
  en: string
  vi: string
  status: CheckStatus
}

// Bài nộp kèm mọi thứ trang kết quả cần (tính ở main để test một lần)
export interface WritingSubmissionView {
  submission: WritingSubmission
  prompt: WritingPrompt | null
  score: number | null
  /** Diff từ bản gốc → bản AI sửa */
  diff: DiffOp[] | null
  /** Bản gốc có đánh dấu lỗi AI (bấm được trên UI) */
  marked: MarkedSegment[] | null
  /** Diff từ bản gốc → bản học viên tự sửa */
  revisionDiff: DiffOp[] | null
  /** Kiểm tra offline lỗi AI nào đã được tự sửa */
  fixes: { fixed: number[]; remaining: number[] } | null
  /** Checklist offline (luôn có, ước lượng thô) */
  checklist: CheckItem[]
}

export interface WritingSubmitResult {
  view: WritingSubmissionView
  reward: Reward
  skill: SkillLevel
  /** Có khi đã xin phản hồi AI nhưng không tạo được (bài vẫn được lưu) */
  aiError: AiFailure | null
}

export interface WritingRecheck {
  /** Lỗi của phản hồi đầu nay đã sửa / còn lại (heuristic, offline) */
  fixed: number[]
  remaining: number[]
  /** Kiểm tra vòng hai bằng AI khi có */
  ai: {
    comment: string
    score: number
    remainingIssues: { original: string; correction: string; explanationVi: string }[]
  } | null
  aiError: AiFailure | null
}

export interface WritingSelfCorrectResult {
  view: WritingSubmissionView
  recheck: WritingRecheck
}
export type GrammarState = 'missing' | 'installing' | 'starting' | 'ready' | 'error'

export interface GrammarStatus {
  state: GrammarState
  version: string
  percent: number | null
  downloadBytes: number
  error: string | null
}

export interface GrammarMatch {
  offset: number
  length: number
  message: string
  shortMessage: string
  replacements: string[]
  ruleId: string
  category: string
  categoryVi: string
  issueType: string
}

export interface GrammarCheckResult {
  status: GrammarStatus
  /** Cần Java để chạy LanguageTool (dùng chung với chế độ lập trình) */
  javaReady: boolean
  matches: GrammarMatch[] | null
}

const Id = z.object({ id: z.number().int().positive() })
const Text = z.string().trim().min(1).max(12000)

export const writingContract = {
  'writing:catalog': channel<WritingCatalog>()(NoInput),
  // Lưu bài kèm số đo offline, rồi (nếu analyze và có AI) gắn phản hồi; lỗi AI không làm mất bài
  'writing:submit': channel<WritingSubmitResult>()(
    z.object({
      promptId: z.string().max(120).nullable().default(null),
      taskType: WritingTaskTypeSchema.default('free'),
      promptText: z.string().max(2000).default(''),
      text: Text,
      minutes: clampedNumber(0, 600).optional(),
      analyze: z.boolean().default(true),
    }),
  ),
  // Chạy (lại) phản hồi AI cho bài đã lưu; lỗi ai_* khi không có AI
  'writing:analyze': channel<WritingSubmissionView>()(Id),
  'writing:selfCorrect': channel<WritingSelfCorrectResult>()(
    z.object({ id: z.number().int().positive(), text: Text, useAi: z.boolean().default(true) }),
  ),
  'writing:get': channel<WritingSubmissionView>()(Id),
  'writing:history': channel<WritingHistoryItem[]>()(
    z
      .object({ limit: z.number().int().min(1).max(200).optional(), promptId: z.string().max(120).optional() })
      .optional(),
  ),
  'writing:delete': channel<null>()(Id),
  // Trạng thái LanguageTool (kiểm tra offline) và Java có sẵn không
  'writing:grammarStatus': channel<GrammarCheckResult>()(NoInput),
  // Tải LanguageTool (~250 MB, một lần); hỏi 'writing:grammarStatus' để xem tiến độ
  'writing:grammarInstall': channel<GrammarCheckResult>()(NoInput),
  // Kiểm tra tiếng Anh offline bằng LanguageTool
  'writing:grammarCheck': channel<GrammarCheckResult>()(z.object({ text: Text })),
} satisfies Record<`writing:${string}`, ChannelDef>
