// Bản nháp code (lưu trên máy theo người dùng) và gia sư AI cho bài Java ('code.explain' như desktop)
import { z } from 'zod'
import { explainCompileError, explainRuntimeError } from '@modules/code/shared/explain'
import type { TrackFile } from '@modules/code/shared/track'
import { askAi, type Invoker } from '../ai'
import type { KV } from '../supabase'

// Bản nháp: chỉ trên máy này (desktop cũng giữ bản nháp riêng, không đồng bộ)
const draftKey = (userId: string, slug: string) => `lq.code.draft.${userId}.${slug}`

// Bản nháp đã lưu, chỉ dùng khi đúng các file như bản khởi đầu (như CodeService.exercise)
export function loadDraft(kv: KV, userId: string | null, slug: string, starter: TrackFile[]): TrackFile[] | null {
  if (!userId) return null
  try {
    const saved = JSON.parse(kv.get(draftKey(userId, slug)) ?? 'null') as TrackFile[] | null
    if (!Array.isArray(saved) || saved.length !== starter.length) return null
    if (!starter.every((f) => saved.some((d) => d?.path === f.path && typeof d.content === 'string'))) return null
    return starter.map((f) => saved.find((d) => d.path === f.path) as TrackFile)
  } catch {
    return null
  }
}

export function saveDraft(kv: KV, userId: string | null, slug: string, files: TrackFile[]) {
  if (userId) kv.set(draftKey(userId, slug), JSON.stringify(files.map((f) => ({ path: f.path, content: f.content }))))
}

export function clearDraft(kv: KV, userId: string | null, slug: string) {
  if (userId) kv.remove(draftKey(userId, slug))
}

export const CodeExplanationSchema = z.object({
  explanationVi: z.string().min(1),
  hint: z.string().min(1),
})
export type CodeExplanation = z.infer<typeof CodeExplanationSchema>

export interface ExplainInput {
  lessonTitle: string
  task: string
  code: string
  problem: string
}

// Đầu vào gửi máy chủ: giới hạn độ dài như máy chủ kiểm tra
export function explainInput(a: {
  name: string
  instructions: string
  files: TrackFile[]
  question: string
}): ExplainInput {
  const code =
    a.files.length === 1
      ? (a.files[0]?.content ?? '')
      : a.files.map((f) => `// ${f.path.split('/').pop()}\n${f.content}`).join('\n\n')
  return {
    lessonTitle: a.name.slice(0, 200),
    task: a.instructions.slice(0, 3000),
    code: code.slice(0, 8000),
    problem: (
      a.question.trim() ||
      'No error message: the learner is writing this on a phone (Java cannot run there) and asks whether this draft is on the right track for the tasks and what is still missing.'
    ).slice(0, 2000),
  }
}

// Hỏi gia sư AI về bài đang làm
export const askCodeTutor = (client: Invoker, input: ExplainInput) =>
  askAi(client, 'code.explain', input, CodeExplanationSchema)

// Bảng tra lỗi Java hay gặp: thông báo mẫu → giải thích tiếng Việt dùng chung với desktop (shared/explain.ts)
export interface ErrorRef {
  kind: 'compile' | 'runtime'
  message: string
  example: string
  vi: string
}

const COMPILE_SAMPLES: [string, string][] = [
  ["';' expected", 'int total = 40'],
  ["')' expected", 'System.out.println("Hi";'],
  ["'(' expected", 'if x > 0) {'],
  ["'}' expected", 'public int count() {\n    return n;'],
  ['unclosed string literal', 'String s = "Java;'],
  ['unclosed character literal', "char c = 'AB';"],
  ['cannot find symbol', 'string name = "Lan";'],
  ['not a statement', 'x + 1;'],
  ['illegal start of expression', 'int y = (3 + ;'],
  ['class, interface, enum, or record expected', '}\nint x = 1;'],
  ['incompatible types: possible lossy conversion from double to int', 'int half = 7 / 2.0;'],
  ['incompatible types: String cannot be converted to int', 'int n = "5";'],
  ['variable total might not have been initialized', 'int total;\ntotal++;'],
  ['variable count is already defined in method main', 'int count = 1;\nint count = 2;'],
  ['missing return statement', 'int sign(int x) {\n    if (x > 0) return 1;\n}'],
  ["bad operand types for binary operator '<'", 'if ("a" < "b") {}'],
  ['unreachable statement', 'return x;\nx++;'],
  ["'else' without 'if'", 'if (ok);\nelse {}'],
  ['<identifier> expected', 'System.out.println("x");  // ngoài phương thức'],
]

const RUNTIME_SAMPLES: [string, string][] = [
  ['Exception in thread "main" java.lang.ArithmeticException: / by zero', 'int r = 10 / 0;'],
  ['Exception in thread "main" java.lang.NumberFormatException: For input string: "abc"', 'Integer.parseInt("abc");'],
  [
    'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3',
    'int[] a = {1, 2, 3};\na[3] = 4;',
  ],
  ['Exception in thread "main" java.lang.NullPointerException', 'String s = null;\ns.length();'],
  ['Exception in thread "main" java.lang.StackOverflowError', 'int f(int n) { return f(n + 1); }'],
]

export function errorReference(): ErrorRef[] {
  const out: ErrorRef[] = []
  for (const [message, example] of COMPILE_SAMPLES) {
    const vi = explainCompileError({ line: null, message })
    if (vi) out.push({ kind: 'compile', message, example, vi })
  }
  for (const [stderr, example] of RUNTIME_SAMPLES) {
    const r = explainRuntimeError(stderr)
    if (r?.vi) out.push({ kind: 'runtime', message: r.title, example, vi: r.vi })
  }
  return out
}
