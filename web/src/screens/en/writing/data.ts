// Đề viết đóng gói sẵn (chỉ màn Viết – nạp lười – mới import) và các việc AI của Xưởng viết
import promptsJson from '@content/writing-prompts.json'
import type { WritingPrompt } from '@shared/content'
import { askAi } from '../../../lib/ai'
import { recurringMistakes, skillLevel } from '../../../lib/en-produce/learner'
import {
  feedbackInput,
  FeedbackOutputSchema,
  feedbackRows,
  newSubmissionRow,
  parseSubmission,
  RecheckSchema,
  scoreOf,
  selfCorrectRows,
  submitProgressRows,
  WRITING_TABLE,
  type NewSubmission,
  type RecheckOutput,
  type Submission,
} from '../../../lib/en-produce/writing'
import { client, useApp } from '../../../store'

export const PROMPTS: WritingPrompt[] = (promptsJson as unknown as WritingPrompt[]).map((p) => ({
  ...p,
  hints: p.hints ?? [],
}))
export const promptById = (id: string | null | undefined) => (id ? (PROMPTS.find((p) => p.id === id) ?? null) : null)

// Bài nộp mới nhất trong cache
export function currentSubmission(key: string): Submission | null {
  const r = useApp.getState().cache?.rows[WRITING_TABLE]?.[key]
  return r && !r.deleted ? parseSubmission(key, r.data) : null
}

// Xin phản hồi AI cho bài đã lưu và ghi lại; ném lỗi AI cho màn gọi hiển thị
export async function analyzeSubmission(key: string): Promise<Submission> {
  const s = currentSubmission(key)
  if (!s) throw new Error('not_found')
  const { cache } = useApp.getState()
  const prompt = promptById(s.promptId)
  const out = await askAi(
    client,
    'writing.feedback',
    feedbackInput(s, prompt, skillLevel(cache, 'writing').cefr, recurringMistakes(cache)),
    FeedbackOutputSchema,
  )
  const fresh = currentSubmission(key) ?? s
  useApp.getState().commit(feedbackRows(useApp.getState().cache, fresh, out, new Date()))
  return currentSubmission(key) ?? fresh
}

export interface SubmitOutcome {
  key: string
  xp: number
  aiError: unknown
}

// Lưu bài trước (không mất bài khi AI lỗi), rồi xin AI nếu analyze, cuối cùng ghi XP và tiến độ
export async function submitWriting(input: NewSubmission & { analyze: boolean; minutes: number }) {
  const now = new Date()
  const { key, row } = newSubmissionRow(input, now)
  useApp.getState().commit([row])
  let aiError: unknown = null
  let score: number | null = null
  if (input.analyze) {
    try {
      const s = await analyzeSubmission(key)
      score = scoreOf(s)
    } catch (e) {
      aiError = e
    }
  }
  const st = useApp.getState()
  const saved = currentSubmission(key)
  const { rows, xp } = submitProgressRows(
    st.cache,
    {
      key,
      prompt: input.prompt,
      words: saved?.metrics.words ?? 0,
      score,
      minutes: input.minutes,
      level: skillLevel(st.cache, 'writing').cefr,
    },
    new Date(),
  )
  st.commit(rows)
  return { key, xp, aiError } satisfies SubmitOutcome
}

// Lưu bản tự sửa, kiểm tra offline và (nếu có phản hồi đầu) nhờ AI kiểm tra vòng hai
export async function selfCorrect(
  key: string,
  text: string,
  useAi: boolean,
): Promise<{ fixed: number[]; remaining: number[]; ai: RecheckOutput | null; aiError: unknown }> {
  const s = currentSubmission(key)
  if (!s) throw new Error('not_found')
  const st = useApp.getState()
  const res = selfCorrectRows(st.cache, s, text, new Date())
  st.commit(res.rows)
  let ai: RecheckOutput | null = null
  let aiError: unknown = null
  if (useAi && s.feedback) {
    try {
      ai = await askAi(
        client,
        'writing.recheck',
        {
          original: s.originalText,
          revised: res.revised,
          errors: s.feedback.errors.map((e) => ({
            original: e.original,
            correction: e.correction,
            category: e.category,
          })),
          level: skillLevel(st.cache, 'writing').cefr,
        },
        RecheckSchema,
      )
    } catch (e) {
      aiError = e
    }
  }
  return { fixed: res.fixed, remaining: res.remaining, ai, aiError }
}
