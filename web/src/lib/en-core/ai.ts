// Gọi các việc AI của nhóm en-core (server dựng prompt từ dữ liệu có cấu trúc, xem tasks/en-core.ts)
import { z } from 'zod'
import { CEFR_LEVELS, type Cefr, type GrammarTopic, type ReadingPassage } from '@shared/content'
import { askAi, type Invoker } from '../ai'

const cefr = z.enum(CEFR_LEVELS as unknown as [Cefr, ...Cefr[]])

const WordInfo = z.object({
  word: z.string(),
  ipa: z.string(),
  pos: z.string(),
  meaningVi: z.string(),
  meaningEn: z.string(),
  examples: z.array(z.string()),
  collocations: z.array(z.string()),
  cefr: cefr.nullable(),
  note: z.string().optional(),
})
export type WordInfo = z.infer<typeof WordInfo>

// Tra từ không có trong từ điển offline
export const lookupWord = (client: Invoker, word: string, level: Cefr, context = '') =>
  askAi(client, 'vocab.lookup', { word: word.slice(0, 80), context: context.slice(0, 400), level }, WordInfo)

const Exercise = z.object({
  type: z.enum(['mcq', 'gap']),
  prompt: z.string(),
  options: z.array(z.string()),
  answer: z.string(),
  explanation: z.string(),
})
export type AiExercise = z.infer<typeof Exercise>

// Bài tập ngữ pháp mới theo chủ điểm và lỗi hay gặp
export const grammarExercisesAi = (client: Invoker, topic: GrammarTopic, level: Cefr, mistakes: string[]) =>
  askAi(
    client,
    'grammar.exercises',
    {
      topic: {
        id: topic.id,
        title: topic.title,
        cefr: topic.cefr,
        summaryEn: topic.summaryEn.slice(0, 600),
        patterns: topic.patterns.slice(0, 8).map((p) => p.slice(0, 200)),
      },
      level,
      mistakes: mistakes.slice(0, 3),
    },
    z.object({ exercises: z.array(Exercise) }),
  )

const Explanation = z.object({
  explanationVi: z.string(),
  explanationEn: z.string(),
  rule: z.string(),
  correctedSentence: z.string(),
  tip: z.string(),
})
export type MistakeExplanation = z.infer<typeof Explanation>

// Giải thích vì sao câu trả lời sai
export const grammarExplainAi = (
  client: Invoker,
  topic: { title: string; cefr: Cefr },
  exercise: AiExercise,
  given: string,
  level: Cefr,
) =>
  askAi(
    client,
    'grammar.explain',
    {
      topic,
      exercise: {
        type: exercise.type,
        prompt: exercise.prompt,
        options: exercise.options,
        answer: exercise.answer,
        explanation: exercise.explanation,
      },
      given: given.slice(0, 200),
      level,
    },
    Explanation,
  )

const Sentence = z.object({
  sentence: z.string(),
  translationVi: z.string(),
  simplified: z.string(),
  grammarPoints: z.array(z.object({ point: z.string(), explanationVi: z.string() })),
  keyPhrases: z.array(z.object({ phrase: z.string(), meaningVi: z.string() })),
})
export type SentenceExplanation = z.infer<typeof Sentence>

// Giải thích một câu khó trong bài đọc
export const explainSentenceAi = (client: Invoker, sentence: string, context: string, level: Cefr) =>
  askAi(
    client,
    'reading.explain',
    { sentence: sentence.slice(0, 1200), context: context.slice(0, 3000), level },
    Sentence,
  )

const Retell = z.object({
  score: z.number(),
  coverage: z.number(),
  mainPoints: z.array(z.object({ point: z.string(), covered: z.boolean() })),
  strengths: z.array(z.string()),
  inaccuracies: z.array(z.string()),
  languageCorrections: z.array(z.object({ original: z.string(), better: z.string(), explanationVi: z.string() })),
  improvedVersion: z.string(),
  encouragementVi: z.string(),
})
export type RetellFeedback = z.infer<typeof Retell>

// Chấm bài kể lại
export const retellAi = (client: Invoker, p: { title: string; body: string; cefr: Cefr }, retelling: string) =>
  askAi(
    client,
    'reading.retell',
    { title: p.title.slice(0, 200), body: p.body.slice(0, 20000), cefr: p.cefr, retelling: retelling.slice(0, 4000) },
    Retell,
  )

const Question = z.object({
  id: z.string(),
  type: z.enum(['mcq', 'true-false-ng']),
  prompt: z.string(),
  options: z.array(z.string()),
  answerIndex: z.number().int(),
  explanation: z.string(),
})
const Glossary = z.object({
  word: z.string(),
  ipa: z.string(),
  pos: z.string(),
  meaningVi: z.string(),
  meaningEn: z.string(),
  example: z.string(),
  cefr: cefr.optional(),
})
const Generated = z.object({
  title: z.string(),
  category: z.string(),
  cefr,
  topicTags: z.array(z.string()),
  summaryVi: z.string(),
  body: z.string(),
  questions: z.array(Question),
  glossary: z.array(Glossary),
})

// Bài đọc mới theo trình độ, thể loại, chủ đề
export async function generatePassageAi(
  client: Invoker,
  input: { cefr: Cefr; category: ReadingPassage['category']; topic: string; avoidTitles: string[] },
): Promise<Omit<ReadingPassage, 'id'>> {
  const out = await askAi(
    client,
    'reading.generate',
    { ...input, topic: input.topic.slice(0, 120), avoidTitles: input.avoidTitles.slice(0, 30) },
    Generated,
  )
  return { ...out, category: input.category } as Omit<ReadingPassage, 'id'>
}

const ChapterQuiz = z.object({
  questions: z.array(
    z.object({
      prompt: z.string(),
      options: z.array(z.string()),
      answerIndex: z.number().int(),
      explanationVi: z.string(),
    }),
  ),
})

// Câu hỏi đọc hiểu cho một chương sách
export const chapterQuizAi = (
  client: Invoker,
  input: { bookTitle: string; chapterTitle: string; body: string; cefr: Cefr },
) =>
  askAi(
    client,
    'reading.chapterQuiz',
    {
      ...input,
      bookTitle: input.bookTitle.slice(0, 200),
      chapterTitle: input.chapterTitle.slice(0, 200),
      body: input.body.slice(0, 20000),
    },
    ChapterQuiz,
  )
