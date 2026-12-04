// Việc AI cho điện thoại – nhóm code (lập trình Java). Prompt chép từ desktop src/modules/code/main/prompts.ts,
// giữ nguyên dạng JSON trả về {explanationVi, hint}
import { generateJson, isObj, str, InvalidOutput } from '../gemini.ts'
import { BadInput, inObj, inStr, inStrList, task, type AiTask } from './types.ts'

const JSON_ONLY =
  'Respond with a single valid JSON object only – no markdown fences, no commentary. Use exactly the fields described.'
const LEARNER = 'The learner is Vietnamese.'

export interface CodeExplanation {
  explanationVi: string
  hint: string
}

// Kiểm tra lời giải thích (thay zod CodeExplanationSchema)
export function validateExplanation(raw: unknown): CodeExplanation {
  if (!isObj(raw)) throw new InvalidOutput('The answer must be a JSON object.')
  return {
    explanationVi: str(raw.explanationVi, 1200, { required: 'explanationVi' }),
    hint: str(raw.hint, 400, { required: 'hint' }),
  }
}

// Đánh số dòng chương trình như desktop
const numbered = (code: string) =>
  code
    .split('\n')
    .map((l, i) => `${String(i + 1).padStart(3)} | ${l}`)
    .join('\n')

// ===== code.explain: giải thích lỗi/thắc mắc về bài Java, chỉ gợi ý không đưa đáp án =====
export interface CodeExplainInput {
  lessonTitle: string
  task: string
  code: string
  problem: string
}

export function parseCodeExplain(raw: unknown): CodeExplainInput {
  const o = inObj(raw)
  return {
    lessonTitle: inStr(o.lessonTitle, 'tên bài', 200),
    task: inStr(o.task, 'đề bài', 3000, true),
    code: inStr(o.code, 'code', 8000, true),
    problem: inStr(o.problem, 'câu hỏi', 2000),
  }
}

export function codeExplainRequest(input: CodeExplainInput) {
  return {
    temperature: 0.3,
    maxOutputTokens: 2048,
    system: [
      'You are a patient Java teacher for a Vietnamese complete beginner (Oracle Java Foundations level).',
      LEARNER,
      'Answer in Vietnamese; keep Java keywords, code and error messages in English.',
      "Explain in simple words what the error or wrong output means and where in the learner's program it comes from",
      '(quote the line). Do NOT write the corrected program and do not give the full solution: the learner must fix it.',
      'Fields: explanationVi (2–5 short sentences), hint (one concrete next step, e.g. "Xem lại dòng 4: …").',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user' as const,
        content: [
          `Lesson: ${input.lessonTitle}`,
          input.task ? `Task: ${input.task}` : '',
          'Program:',
          input.code ? numbered(input.code) : '(empty – the learner has not written any code yet)',
          'What went wrong:',
          input.problem,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
  }
}

// ===== code.certExplain: giải thích câu chứng chỉ 1Z0-830 đã làm sai =====
export interface CertExplainInput {
  objective: string
  question: string
  code: string | null
  // Các lựa chọn dạng "A. nội dung", đáp án đúng đánh dấu "(đúng)"
  options: string[]
  given: string
  explanation: string
}

export function parseCertExplain(raw: unknown): CertExplainInput {
  const o = inObj(raw)
  const options = inStrList(o.options, 8, 400)
  if (options.length < 2) throw new BadInput('Thiếu các lựa chọn của câu hỏi.')
  const code = inStr(o.code, 'code', 4000, true)
  return {
    objective: inStr(o.objective, 'mục tiêu đề thi', 200),
    question: inStr(o.question, 'câu hỏi', 2000),
    code: code || null,
    options,
    given: inStr(o.given, 'đáp án đã chọn', 40),
    explanation: inStr(o.explanation, 'giải thích', 3000, true),
  }
}

export function certExplainRequest(input: CertExplainInput) {
  return {
    temperature: 0.3,
    maxOutputTokens: 2048,
    system: [
      'You are a Java teacher preparing a Vietnamese learner for the Oracle Java SE 21 Developer Professional exam (1Z0-830).',
      LEARNER,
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
        role: 'user' as const,
        content: [
          `Exam objective: ${input.objective}`,
          `Question: ${input.question}`,
          input.code ? ['Program:', numbered(input.code)].join('\n') : '',
          'Options:',
          ...input.options,
          `The learner picked: ${input.given}`,
          `Short explanation already shown: ${input.explanation}`,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
  }
}

export const TASKS: Record<string, AiTask> = {
  'code.explain': task<CodeExplainInput, CodeExplanation>({
    parse: parseCodeExplain,
    run: ({ ai }, input) => generateJson(ai, codeExplainRequest(input), validateExplanation),
  }),
  'code.certExplain': task<CertExplainInput, CodeExplanation>({
    parse: parseCertExplain,
    run: ({ ai }, input) => generateJson(ai, certExplainRequest(input), validateExplanation),
  }),
}
