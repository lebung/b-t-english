// Phiên học của một bài giáo trình (PLAN UX 4.1): dựng các bước làm được ngay trong bài từ dữ liệu sẵn có
// (danh sách từ kèm nghĩa, câu mẫu ngữ pháp, câu tình huống).
// Thứ tự bước: học từ → nghe và chọn → nói theo mẫu → câu hỏi nhanh. Bài thiếu dữ liệu cho bước nào thì bỏ bước đó.
// Tiến độ từng bước lưu trên máy (localStorage, kho key-value của giao diện), không đổi schema hay đồng bộ:
// khóa `lq.course.steps.<id bài>`, giá trị JSON `{ v: 1, done: ['words', …], quiz?, listen?, at }`.
import { firstUnfinishedStep, type LessonScore } from '@shared/lessonResult'
import { rngFor, shuffled } from '@core/shuffle'
import type { LessonCheck } from '@shared/courseLesson'

export type LessonStepKind = 'words' | 'listen' | 'speak' | 'quiz'

export const LESSON_STEP_ORDER: readonly LessonStepKind[] = ['words', 'listen', 'speak', 'quiz']

/** Dữ liệu bài cần để dựng bước (một phần của CourseLessonDetail). */
export interface LessonStepSource {
  id: string
  checks?: readonly LessonCheck[]
  grammar: readonly string[]
  vocabulary: readonly { word: string; ipa: string | null; meaningVi: string | null }[]
}

/** Một thẻ của bước học: từ (kèm phiên âm, nghĩa) hoặc câu mẫu khi bài không có danh sách từ. */
export interface LearnCard {
  text: string
  ipa: string | null
  meaning: string | null
}

/** Câu chọn một: `answer` là chỉ số trong `options`. */
export interface ChoiceItem {
  check?: LessonCheck
  /** Nghe: chữ được đọc; câu hỏi nhanh: từ cần hỏi nghĩa */
  prompt: string
  options: string[]
  answer: number
}

/** Câu ghép lại cho đúng thứ tự (bài chỉ có câu mẫu, không có danh sách từ). */
export interface OrderItem {
  sentence: string
  /** Các mảnh đã xáo; ghép theo thứ tự gốc ra đúng `sentence` */
  tokens: string[]
}

export type LessonStep =
  | { kind: 'words'; cards: LearnCard[]; patterns: boolean }
  | { kind: 'listen'; items: ChoiceItem[] }
  | { kind: 'speak'; lines: string[] }
  | { kind: 'quiz'; mode: 'meaning'; items: ChoiceItem[] }
  | { kind: 'quiz'; mode: 'order'; items: OrderItem[]; checks?: ChoiceItem[] }

/** Tên bước và lời nút (cùng lời trên hai nền tảng). */
export const LESSON_STEP_TEXT = {
  name: {
    words: { en: 'Learn the words', vi: 'Học từ' },
    patterns: { en: 'Learn the patterns', vi: 'Học mẫu câu' },
    listen: { en: 'Listen and choose', vi: 'Nghe và chọn' },
    speak: { en: 'Say it aloud', vi: 'Nói theo mẫu' },
    quiz: { en: 'Quick check', vi: 'Câu hỏi nhanh' },
  },
  stepOf: { en: (i: number, n: number) => `Step ${i}/${n}`, vi: (i: number, n: number) => `Bước ${i}/${n}` },
  next: { en: 'Next', vi: 'Tiếp' },
  finishStep: { en: 'Finish this step', vi: 'Xong bước này' },
  check: { en: 'Check', vi: 'Kiểm tra' },
} as const

/** Số câu tối đa mỗi bước: đủ cho phiên 5–10 phút. */
export const STEP_LIMITS = { listen: 4, speak: 3, quiz: 5, order: 3, options: 4 } as const

/** Nghĩa ngắn để làm phương án: phần trước dấu ";" đầu tiên. */
export const shortMeaning = (m: string) => (m.split(';')[0] ?? m).trim()

/** Câu mẫu đọc được thành tiếng: bỏ mẫu có chỗ trống `{…}`. */
const plainSentences = (grammar: readonly string[]) => grammar.map((g) => g.trim()).filter((g) => g && !g.includes('{'))

/** Chọn phương án: đáp án đúng cùng tối đa `n - 1` phương án khác, xáo theo hạt giống. */
function choiceItem(prompt: string, correct: string, pool: readonly string[], rng: () => number): ChoiceItem {
  const others = shuffled(
    [...new Set(pool)].filter((p) => p !== correct),
    rng,
  ).slice(0, STEP_LIMITS.options - 1)
  const options = shuffled([correct, ...others], rng)
  return { prompt, options, answer: options.indexOf(correct) }
}

/** Mảnh của câu để ghép: tách theo khoảng trắng. */
export const sentenceTokens = (s: string) => s.split(/\s+/).filter(Boolean)

/** Dựng các bước của bài. Cùng bài luôn ra cùng câu và cùng thứ tự phương án (xáo theo id bài). */
export function buildLessonSteps(src: LessonStepSource): LessonStep[] {
  const rng = rngFor(`course-steps:${src.id}`)
  const words = src.vocabulary.filter((w) => w.word.trim())
  const sentences = plainSentences(src.grammar)
  const steps: LessonStep[] = []

  // 1. Học từ; bài không có danh sách từ thì học câu mẫu
  if (words.length)
    steps.push({
      kind: 'words',
      patterns: false,
      cards: words.map((w) => ({ text: w.word, ipa: w.ipa, meaning: w.meaningVi })),
    })
  else if (src.grammar.length)
    steps.push({
      kind: 'words',
      patterns: true,
      cards: src.grammar.map((g) => ({ text: g, ipa: null, meaning: null })),
    })

  // 2. Nghe và chọn: nghe một từ (hay một câu mẫu) rồi chọn đúng chữ vừa nghe
  const listenPool = words.length >= 2 ? words.map((w) => w.word) : sentences.length >= 2 ? sentences : []
  if (listenPool.length >= 2) {
    const targets = shuffled(listenPool, rng).slice(0, STEP_LIMITS.listen)
    steps.push({ kind: 'listen', items: targets.map((t) => choiceItem(t, t, listenPool, rng)) })
  }

  // 3. Nói theo mẫu: câu mẫu đọc được; không có thì vài từ của bài
  const lines = (sentences.length ? sentences : words.map((w) => w.word)).slice(0, STEP_LIMITS.speak)
  if (lines.length) steps.push({ kind: 'speak', lines })

  // 4. Câu hỏi nhanh: chọn nghĩa của từ; bài không đủ nghĩa thì ghép lại câu mẫu cho đúng thứ tự
  const meaningOf = new Map<string, string>()
  for (const w of words) if (w.meaningVi?.trim()) meaningOf.set(w.word, shortMeaning(w.meaningVi))
  const meanings = [...new Set(meaningOf.values())]
  const checks = (src.checks ?? [])
    .filter((q) => q.lessonId === src.id)
    .map((check): ChoiceItem => ({
      check,
      prompt: check.prompt,
      options: [...check.options],
      answer: check.answerIndex,
    }))
  if (meanings.length >= 2) {
    const asked = shuffled([...meaningOf.keys()], rng).slice(0, STEP_LIMITS.quiz)
    steps.push({
      kind: 'quiz',
      mode: 'meaning',
      items: [...asked.map((w) => choiceItem(w, meaningOf.get(w) as string, meanings, rng)), ...checks],
    })
  } else {
    const orderable = sentences.filter((s) => sentenceTokens(s).length >= 3).slice(0, STEP_LIMITS.order)
    if (orderable.length)
      steps.push({
        kind: 'quiz',
        mode: 'order',
        checks,
        items: orderable.map((sentence) => {
          const tokens = sentenceTokens(sentence)
          let mixed = shuffled(tokens, rng)
          // Không để mảnh đã xáo trùng sẵn thứ tự đúng
          for (let i = 0; i < 4 && mixed.join(' ') === tokens.join(' '); i++) mixed = shuffled(tokens, rng)
          if (mixed.join(' ') === tokens.join(' ')) mixed = [...tokens].reverse()
          return { sentence, tokens: mixed }
        }),
      })
    else if (checks.length) steps.push({ kind: 'quiz', mode: 'meaning', items: checks })
  }
  return steps
}

/** Tên hiển thị của một bước. */
export const stepName = (s: LessonStep) =>
  s.kind === 'words' && s.patterns ? LESSON_STEP_TEXT.name.patterns : LESSON_STEP_TEXT.name[s.kind]

// ---- Tiến độ bước lưu trên máy ----

export const LESSON_STEPS_KEY_PREFIX = 'lq.course.steps.'

export interface LessonStepsState {
  v: 1
  done: LessonStepKind[]
  /** Kết quả câu hỏi nhanh lần gần nhất */
  quiz?: LessonScore
  listen?: LessonScore
  /** Thời điểm lưu (ISO) */
  at: string
}

type StepStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const defaultStore = (): Storage | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

const isKind = (k: unknown): k is LessonStepKind => LESSON_STEP_ORDER.includes(k as LessonStepKind)

// Bản cũ chỉ lưu điểm quiz. Không tự gán điểm cho phần nghe đã làm.
export function lessonScore(state: Pick<LessonStepsState, 'listen' | 'quiz'> | null): LessonScore {
  return {
    correct: (state?.quiz?.correct ?? 0) + (state?.listen?.correct ?? 0),
    total: (state?.quiz?.total ?? 0) + (state?.listen?.total ?? 0),
  }
}

function readScore(score?: LessonScore): LessonScore | undefined {
  if (!score || !Number.isFinite(score.correct) || !Number.isFinite(score.total) || score.total <= 0) return
  return { correct: Math.max(0, Math.min(score.correct, score.total)), total: score.total }
}

/** Xóa tiến độ bước của mọi bài (khi máy chuyển sang dữ liệu của tài khoản khác). */
export function clearAllLessonSteps(store: Storage | undefined = defaultStore()) {
  try {
    for (const k of Object.keys(store ?? {})) if (k.startsWith(LESSON_STEPS_KEY_PREFIX)) store?.removeItem(k)
  } catch {
    // Bộ nhớ giao diện không dùng được thì không có gì để xóa
  }
}

/** Đọc tiến độ bước; khóa thiếu hay hỏng thì như chưa làm bước nào. */
export function loadLessonSteps(id: string, store: StepStore | undefined = defaultStore()): LessonStepsState | null {
  try {
    const raw = store?.getItem(LESSON_STEPS_KEY_PREFIX + id)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<LessonStepsState>
    if (!v || typeof v !== 'object' || !Array.isArray(v.done)) return null
    return {
      v: 1,
      done: [...new Set(v.done.filter(isKind))],
      quiz: readScore(v.quiz),
      listen: readScore(v.listen),
      at: String(v.at ?? ''),
    }
  } catch {
    return null
  }
}

/** Ghi tiến độ bước (lỗi bộ nhớ thì bỏ qua: phiên vẫn chạy, chỉ không nhớ được). */
export function saveLessonSteps(
  id: string,
  state: Omit<LessonStepsState, 'v' | 'at'>,
  store: StepStore | undefined = defaultStore(),
  now: Date = new Date(),
): LessonStepsState {
  const value: LessonStepsState = { v: 1, done: [...new Set(state.done.filter(isKind))], at: now.toISOString() }
  if (state.quiz) value.quiz = state.quiz
  if (state.listen) value.listen = state.listen
  try {
    store?.setItem(LESSON_STEPS_KEY_PREFIX + id, JSON.stringify(value))
  } catch {
    /* bộ nhớ đầy hay bị chặn */
  }
  return value
}

/** Xóa tiến độ bước để học lại bài. */
export function clearLessonSteps(id: string, store: StepStore | undefined = defaultStore()) {
  try {
    store?.removeItem(LESSON_STEPS_KEY_PREFIX + id)
  } catch {
    /* bỏ qua */
  }
}

/** Bước đang làm: bước đầu tiên chưa xong; xong hết thì -1. */
export function currentStepIndex(steps: readonly LessonStep[], done: readonly LessonStepKind[]): number {
  return firstUnfinishedStep(steps, done)
}

/** Mọi bài có tiến độ bước trên máy (để trang Hôm nay mời "Làm tiếp"); khóa hỏng thì bỏ qua. */
export function listLessonSteps(
  store: (StepStore & Pick<Storage, 'key' | 'length'>) | undefined = defaultStore(),
): { id: string; state: LessonStepsState }[] {
  const out: { id: string; state: LessonStepsState }[] = []
  try {
    if (!store) return out
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (!key?.startsWith(LESSON_STEPS_KEY_PREFIX)) continue
      const id = key.slice(LESSON_STEPS_KEY_PREFIX.length)
      const state = id ? loadLessonSteps(id, store) : null
      if (state) out.push({ id, state })
    }
  } catch {
    /* bộ nhớ bị chặn */
  }
  return out
}
