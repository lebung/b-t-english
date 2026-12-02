// AI prompts of the IELTS module: Writing (both tasks) and Speaking banded on the four public IELTS criteria.
// The rubric summaries the model gets are our own wording (the official descriptors are not reproduced); every
// prompt has a deterministic mock so tests and offline E2E runs work without a key.
import { z } from 'zod'
import { roundBand } from '@core/ielts'
import { JSON_ONLY, jsonPrompt } from '../../../main/kernel/ai/prompt'

const Band = z
  .number()
  .min(0)
  .max(9)
  .transform((b) => roundBand(b))
const CommentVi = z.string().min(1).max(500)

// ---------- writing ----------

export interface WritingTaskInput {
  task: 'ac1' | 'gt1' | 'task2'
  prompt: string
  /** Chart / process / map data in text (Academic Task 1), or the letter's bullet points. */
  data: string
  text: string
  words: number
}

export interface WritingInput {
  tasks: WritingTaskInput[]
}

const TaskOut = z.object({
  task: z.enum(['ac1', 'gt1', 'task2']),
  achievement: z.object({ band: Band, commentVi: CommentVi }),
  coherence: z.object({ band: Band, commentVi: CommentVi }),
  lexical: z.object({ band: Band, commentVi: CommentVi }),
  grammar: z.object({ band: Band, commentVi: CommentVi }),
  strengthsVi: z.string().min(1).max(600),
  improveVi: z.string().min(1).max(800),
  upgrades: z
    .array(
      z.object({
        original: z.string().min(1).max(400),
        better: z.string().min(1).max(400),
        whyVi: z.string().min(1).max(300),
      }),
    )
    .max(4),
})
export const WritingOutSchema = z.object({ tasks: z.array(TaskOut).min(1).max(2) })
export type WritingOut = z.infer<typeof WritingOutSchema>

/** Our own summary of what separates the bands on each writing criterion (not the official wording). */
export const WRITING_RUBRIC = [
  'Criteria (each 0–9 in half bands):',
  '- achievement: Task 1 = Task Achievement (a clear overview of the main trends/stages, key figures selected and compared accurately, no invented data; a letter covers every bullet with a suitable tone and purpose). Task 2 = Task Response (answers every part of the question, a clear position kept throughout, ideas extended and supported, not off topic).',
  '- coherence: Coherence and Cohesion (logical order, one central idea per paragraph, linking words used accurately and not mechanically, clear referencing).',
  '- lexical: Lexical Resource (range and precision of vocabulary, natural collocations, less common words used correctly, spelling and word formation).',
  '- grammar: Grammatical Range and Accuracy (mix of simple and complex sentences, how many sentences are error-free, punctuation).',
  'Calibration: around 5 = the task is only partly addressed, ideas are limited or repetitive, frequent errors make reading harder; 6 = all parts addressed but some ideas thin, cohesion sometimes faulty, a mix of structures with some errors that rarely block meaning; 7 = clear and well developed, flexible linking, some less common vocabulary, most sentences error-free; 8+ = fully developed with rare slips.',
  'Penalties: under the word minimum (150 for Task 1, 250 for Task 2) lowers achievement; memorised or copied prompt wording does not count; a response of 20 words or fewer is band 1 at most; an off-topic answer cannot get above 4 on achievement.',
].join('\n')

export const ieltsWritingPrompt = jsonPrompt<WritingInput, WritingOut>({
  id: 'ielts.writing',
  version: 1,
  skill: 'writing',
  temperature: 0.2,
  maxOutputTokens: 3500,
  schema: WritingOutSchema,
  build: (input, ctx) => ({
    system: [
      'You are an experienced, strict and fair IELTS Writing examiner. Band each task like a certified examiner would: never inflate, never encourage with a higher band than the writing shows.',
      ctx.languageInstruction,
      WRITING_RUBRIC,
      'For every task return {task, achievement, coherence, lexical, grammar} each {band, commentVi (Vietnamese, specific, quoting the learner’s words as evidence)}, strengthsVi, improveVi (the 2–3 changes that would raise the band most), upgrades[≤3] (real sentences from the text rewritten one band higher, with whyVi).',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: input.tasks
          .map((t) =>
            [
              `### ${t.task === 'task2' ? 'Task 2 (essay, min 250 words)' : t.task === 'ac1' ? 'Academic Task 1 (describe visual information, min 150 words)' : 'General Training Task 1 (letter, min 150 words)'}`,
              `Question: ${t.prompt.slice(0, 2000)}`,
              t.data ? `Information given to the candidate:\n${t.data.slice(0, 3000)}` : '',
              `Candidate’s answer (${t.words} words):\n${t.text.slice(0, 9000)}`,
            ]
              .filter(Boolean)
              .join('\n'),
          )
          .join('\n\n'),
      },
    ],
  }),
  check: (input, out) => {
    const want = input.tasks.map((t) => t.task).sort()
    const got = out.tasks.map((t) => t.task).sort()
    return JSON.stringify(want) === JSON.stringify(got) ? null : `Return exactly these tasks: ${want.join(', ')}.`
  },
  mock: (input) => ({ tasks: input.tasks.map(mockWritingTask) }),
})

/** Deterministic estimate from length and sentence variety – only for tests and offline demo runs. */
export function mockWritingTask(t: WritingTaskInput): WritingOut['tasks'][number] {
  const min = t.task === 'task2' ? 250 : 150
  const sentences = t.text.split(/[.!?]+\s/).filter((s) => s.trim()).length
  const complex = (t.text.match(/\b(which|although|whereas|because|while|if|that)\b/gi) ?? []).length
  const base = t.words <= 20 ? 1 : t.words < min * 0.6 ? 4 : t.words < min ? 5 : 6
  const variety = sentences >= 6 && complex >= 3 ? 0.5 : 0
  const b = Math.min(7, base + variety)
  const c = (band: number, vi: string) => ({ band: roundBand(band), commentVi: vi })
  return {
    task: t.task,
    achievement: c(t.words < min ? b - 0.5 : b, t.words < min ? `Bài chưa đủ ${min} từ (${t.words} từ).` : 'Trả lời đủ các ý của đề.'),
    coherence: c(b, 'Bố cục theo đoạn, có từ nối cơ bản.'),
    lexical: c(b, 'Từ vựng đủ dùng, còn lặp từ.'),
    grammar: c(b - (complex ? 0 : 0.5), complex ? 'Có dùng câu phức.' : 'Chủ yếu là câu đơn.'),
    strengthsVi: 'Bài viết đúng chủ đề.',
    improveVi: 'Thêm ví dụ cụ thể cho mỗi ý và dùng đa dạng cấu trúc câu hơn.',
    upgrades: [],
  }
}

// ---------- speaking ----------

export interface SpeakingAnswerInput {
  part: 1 | 2 | 3
  question: string
  transcript: string
  durationSec: number
  speakingSec: number
  pauseCount: number
  longestPauseSec: number
}

export interface SpeakingInput {
  answers: SpeakingAnswerInput[]
}

export const SpeakingOutSchema = z.object({
  fluency: z.object({ band: Band, commentVi: CommentVi }),
  lexical: z.object({ band: Band, commentVi: CommentVi }),
  grammar: z.object({ band: Band, commentVi: CommentVi }),
  pronunciation: z.object({ band: Band, commentVi: CommentVi }),
  strengthsVi: z.string().min(1).max(600),
  improveVi: z.string().min(1).max(800),
})
export type SpeakingOut = z.infer<typeof SpeakingOutSchema>

export const SPEAKING_RUBRIC = [
  'Criteria (each 0–9 in half bands):',
  '- fluency: Fluency and Coherence (speaks at length without noticeable effort, hesitation is about ideas not words, answers are developed and linked, self-correction is rare).',
  '- lexical: Lexical Resource (enough vocabulary to discuss each topic, paraphrases when a word is missing, idiomatic and less common items used naturally).',
  '- grammar: Grammatical Range and Accuracy (complex structures attempted and controlled, how many utterances are error-free).',
  '- pronunciation: Pronunciation (intelligibility, word and sentence stress, intonation, individual sounds). You cannot hear the audio: estimate only from recogniser evidence (garbled or substituted words, dropped endings) and the measured rhythm, say so in the comment, and keep this band close to the others unless the transcript gives clear evidence.',
  'Calibration: 5 = can keep going but with repetition, slow speech and frequent errors, little beyond simple answers; 6 = willing to speak at length, some hesitation and errors, a mix of simple and complex forms; 7 = speaks at length without obvious effort, flexible vocabulary, frequent error-free sentences.',
  'Very short answers (a few words) cannot score above 4 on fluency. Natural conversational speech is about 120–160 words per minute.',
].join('\n')

export const ieltsSpeakingPrompt = jsonPrompt<SpeakingInput, SpeakingOut>({
  id: 'ielts.speaking',
  version: 1,
  skill: 'speaking',
  temperature: 0.2,
  maxOutputTokens: 2000,
  schema: SpeakingOutSchema,
  build: (input, ctx) => ({
    system: [
      'You are an experienced, strict and fair IELTS Speaking examiner. You receive speech-to-text transcripts of a full test (Parts 1–3) and measured timing. Band like a certified examiner; never inflate.',
      ctx.languageInstruction,
      SPEAKING_RUBRIC,
      'Return fluency, lexical, grammar, pronunciation each {band, commentVi (Vietnamese, quoting the learner’s words as evidence)}, strengthsVi and improveVi (the 2–3 changes that would raise the band most). Ignore punctuation and capitalisation (they come from the recogniser).',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: input.answers
          .map((a) => {
            const wpm = a.speakingSec > 0 ? Math.round((words(a.transcript) / a.speakingSec) * 60) : null
            return [
              `Part ${a.part} – Q: ${a.question.slice(0, 400)}`,
              `Measured: ${a.durationSec}s recorded, ${a.speakingSec}s voiced${wpm !== null ? `, ${wpm} wpm` : ''}, ${a.pauseCount} pauses (longest ${a.longestPauseSec}s).`,
              `A: ${a.transcript.slice(0, 3000) || '(no answer)'}`,
            ].join('\n')
          })
          .join('\n\n'),
      },
    ],
  }),
  mock: (input) => mockSpeaking(input),
})

const words = (s: string) => s.split(/\s+/).filter(Boolean).length

export function mockSpeaking(input: SpeakingInput): SpeakingOut {
  const total = input.answers.reduce((n, a) => n + words(a.transcript), 0)
  const voiced = input.answers.reduce((n, a) => n + a.speakingSec, 0)
  const wpm = voiced > 0 ? (total / voiced) * 60 : 0
  const perAnswer = total / Math.max(1, input.answers.length)
  const flu = perAnswer < 8 ? 4 : wpm >= 110 ? 6 : 5
  const c = (band: number, vi: string) => ({ band: roundBand(band), commentVi: vi })
  return {
    fluency: c(flu, `Trung bình ${Math.round(perAnswer)} từ mỗi câu trả lời.`),
    lexical: c(Math.min(6, flu), 'Từ vựng đủ dùng cho chủ đề quen thuộc.'),
    grammar: c(Math.min(6, flu) - 0.5, 'Chủ yếu là câu đơn, còn lỗi thì.'),
    pronunciation: c(Math.min(6, flu), 'Ước lượng từ bản ghi chữ (không nghe được âm thanh).'),
    strengthsVi: 'Trả lời đúng trọng tâm câu hỏi.',
    improveVi: 'Kéo dài câu trả lời bằng lý do và ví dụ; dùng thêm câu phức.',
  }
}
