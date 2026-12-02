// AI prompts of the Code module: explain why a beginner's Java program fails and give a hint (never the answer), and
// explain a missed certification question once its key is shown.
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

export interface CertExplainInput {
  objective: string
  question: string
  code: string | null
  /** Options as "A. text", the right ones marked "(đúng)". */
  options: string[]
  given: string
  explanation: string
}

/** OCP practice: the learner already sees the key; explain why their pick is wrong and how to spot the trap. */
export const certExplainPrompt = jsonPrompt<CertExplainInput, CodeExplanationOutput>({
  id: 'code.certExplain',
  version: 1,
  temperature: 0.3,
  schema: CodeExplanationSchema,
  build: (input, ctx) => ({
    system: [
      'You are a Java teacher preparing a Vietnamese learner for the Oracle Java SE 21 Developer Professional exam (1Z0-830).',
      ctx.learnerLine,
      'Answer in Vietnamese; keep Java keywords, code, class names and exception names in English.',
      'The learner answered a multiple-choice question wrongly and already sees the right answer and a short explanation.',
      'Explain step by step why the option they picked is wrong and why the right one is right, tracing the program line',
      'by line when there is one (quote the lines). Name the exam trap involved. Do not contradict the given answer key:',
      'it was verified by compiling and running the program on JDK 21.',
      'Fields: explanationVi (3–6 short sentences, Markdown allowed), hint (one rule to remember for the exam).',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          `Exam objective: ${input.objective}`,
          `Question: ${input.question}`,
          input.code
            ? [
                'Program:',
                input.code
                  .split('\n')
                  .map((l, i) => `${String(i + 1).padStart(3)} | ${l}`)
                  .join('\n'),
              ].join('\n')
            : '',
          'Options:',
          ...input.options,
          `The learner picked: ${input.given}`,
          `Short explanation already shown: ${input.explanation}`,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
  }),
  mock: (input) => ({
    explanationVi: `Bạn chọn ${input.given}. Hãy đối chiếu từng lựa chọn với phần giải thích: ${input.explanation.slice(0, 300)}`,
    hint: 'Đọc kỹ từng dòng code và tự hỏi: dòng này có biên dịch được không, rồi mới tính kết quả.',
  }),
})
