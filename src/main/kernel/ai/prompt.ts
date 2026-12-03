// Nền tảng thư viện prompt: có phiên bản, schema zod, kiểm tra và mock
import type { z } from 'zod'
import type { Cefr } from '@shared/content'
import type { ResponseLanguage, Skill, SkillLevel, TutorStyle } from '@shared/types'
import type { ChatMessage } from './types'

// Tóm tắt người học đưa vào prompt (không có dữ liệu cá nhân ngoài tên, sở thích)
export interface LearnerSummary {
  displayName: string
  overallCefr: Cefr
  targetCefr: Cefr
  skills: Pick<SkillLevel, 'skill' | 'cefr'>[]
  interests: string[]
  purposes: string[]
  /** Lỗi lặp lại nhiều nhất, mới nhất trước. */
  mistakes: { category: string; pattern: string; correction: string; count: number }[]
}

// Ngữ cảnh dựng sẵn cho mọi prompt
export interface PromptContext {
  learner: LearnerSummary
  level: Cefr
  responseLanguage: ResponseLanguage
  tutorStyle: TutorStyle
  /** Khối ràng buộc CEFR đã dựng sẵn cho `level`. */
  constraints: string
  /** Chỉ dẫn đã dựng sẵn về ngôn ngữ dùng để giải thích. */
  languageInstruction: string
  /** Dòng hồ sơ người học gọn để cá nhân hoá. */
  learnerLine: string
}

// Prompt đã dựng: system, hội thoại và đính kèm đa phương thức
export interface BuiltPrompt {
  system: string
  messages: ChatMessage[]
  /** Âm thanh đính kèm cho model nhận audio. */
  audio?: { data: Uint8Array; mimeType: string }
  /** Ảnh đính kèm cho model có thị giác (gắn vào tin nhắn cuối). */
  image?: { data: Uint8Array; mimeType: string }
}

// Phần chung của mọi prompt: id, phiên bản và hàm dựng
interface PromptSpecBase<I> {
  id: string
  version: number
  /** Kỹ năng quyết định trình độ CEFR; mặc định là trình độ tổng. */
  skill?: Skill
  temperature?: number
  maxOutputTokens?: number
  build(input: I, ctx: PromptContext): BuiltPrompt
}

// Prompt trả JSON: có schema zod, kiểm tra thêm và mock cho E2E
export interface JsonPromptSpec<I, O> extends PromptSpecBase<I> {
  kind: 'json'
  schema: z.ZodType<O>
  /** Trả mô tả vấn đề (vd lộ đáp án) hoặc null khi đầu ra chấp nhận được. */
  check?(input: I, output: O): string | null
  mock(input: I, ctx: PromptContext): O
}

// Prompt trả văn bản thuần
export interface TextPromptSpec<I> extends PromptSpecBase<I> {
  kind: 'text'
  mock(input: I, ctx: PromptContext): string
}

export type PromptSpec<I, O> = JsonPromptSpec<I, O> | TextPromptSpec<I>

export const jsonPrompt = <I, O>(spec: Omit<JsonPromptSpec<I, O>, 'kind'>): JsonPromptSpec<I, O> => ({
  kind: 'json',
  ...spec,
})
export const textPrompt = <I>(spec: Omit<TextPromptSpec<I>, 'kind'>): TextPromptSpec<I> => ({ kind: 'text', ...spec })

// Chỉ dẫn chuẩn kèm theo mọi prompt JSON
export const JSON_ONLY =
  'Respond with a single valid JSON object only – no markdown fences, no commentary. Use exactly the fields described.'

// True khi đáp án xuất hiện nguyên từ (không phân biệt hoa thường) trong văn bản
export function leaksAnswer(text: string, answer: string): boolean {
  const a = answer.trim().toLowerCase()
  if (a.length < 2) return false
  const escaped = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, 'i').test(text)
}
