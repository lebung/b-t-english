// AI prompt of the Code module: explain why a beginner's Java program fails and give a hint, never the answer.
import { z } from 'zod'
import { JSON_ONLY, jsonPrompt } from '../../../main/kernel/ai/prompt'

export const CodeExplanationSchema = z.object({
  explanationVi: z.string().min(1).max(1200),
  hint: z.string().min(1).max(400),
})
export type CodeExplanationOutput = z.infer<typeof CodeExplanationSchema>

export interface CodeExplainInput {
  lessonTitle: string
  task: string
  code: string
  problem: string
}

export const codeExplainPrompt = jsonPrompt<CodeExplainInput, CodeExplanationOutput>({
  id: 'code.explain',
  version: 1,
  temperature: 0.3,
  schema: CodeExplanationSchema,
  build: (input, ctx) => ({
    system: [
      'You are a patient Java teacher for a Vietnamese complete beginner (Oracle Java Foundations level).',
      ctx.learnerLine,
      'Answer in Vietnamese; keep Java keywords, code and error messages in English.',
      "Explain in simple words what the error or wrong output means and where in the learner's program it comes from",
      '(quote the line). Do NOT write the corrected program and do not give the full solution: the learner must fix it.',
      'Fields: explanationVi (2–5 short sentences), hint (one concrete next step, e.g. "Xem lại dòng 4: …").',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          `Lesson: ${input.lessonTitle}`,
          input.task ? `Task: ${input.task}` : '',
          'Program:',
          input.code
            .split('\n')
            .map((l, i) => `${String(i + 1).padStart(3)} | ${l}`)
            .join('\n'),
          'What went wrong:',
          input.problem,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
  }),
  mock: (input) => ({
    explanationVi: `Chương trình chưa chạy đúng: ${input.problem.split('\n')[0] ?? ''}. Hãy đọc kỹ thông báo lỗi và số dòng được nhắc tới.`,
    hint: 'Xem lại dòng được báo lỗi, so sánh với ví dụ trong bài.',
  }),
})
