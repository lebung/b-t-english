// Bài giáo trình thành phiên học có bước (PLAN UX 4.1, d-en-home-01): luật và lời dùng chung cho hai nền tảng.
// Dùng từ vựng, câu mẫu và câu tình huống của bài. Bước nào thiếu dữ liệu thì bỏ.
// Tiến độ từng bước lưu trong kho key-value của giao diện (chỉ trên máy này), không đổi schema hay đồng bộ;
// xong mọi bước và đủ điểm thì bài được đánh dấu đã học bằng đúng dòng dữ liệu của nút "Đánh dấu đã học xong".
import type { SyllabusPack } from './packs'

export type LessonStepKind = 'learn' | 'listen' | 'build' | 'quiz'

/** Lời của phiên học, giống nhau ở hai nền tảng. */
export const COURSE_LESSON_TEXT = {
  steps: 'Các bước',
  start: 'Bắt đầu học',
  resume: 'Học tiếp',
  again: 'Học lại',
  next: 'Bài tiếp theo',
  nextStep: 'Bước tiếp',
  check: 'Kiểm tra',
  finish: 'Xong bài',
  markDone: 'Đã biết bài này? Đánh dấu đã học',
  markUndone: 'Đánh dấu chưa học',
  done: 'Đã hoàn thành',
  doneTitle: 'Xong bài học!',
  correct: 'Chính xác!',
  noSteps: 'Bài này chưa có đủ dữ liệu để luyện. Xem mẫu câu và từ vựng bên dưới.',
  reference: 'Mẫu câu và từ vựng',
  more: 'Luyện thêm',
} as const

export const LESSON_STEP_TITLE: Record<LessonStepKind, string> = {
  learn: 'Học từ',
  listen: 'Nghe và chọn',
  build: 'Ghép câu',
  quiz: 'Câu hỏi nhanh',
}

/** Tên bước khi nội dung khác mặc định (bài chỉ có câu mẫu; máy không có giọng đọc). */
export const LESSON_STEP_ALT_TITLE = {
  learnSentences: 'Học mẫu câu',
  read: 'Đọc và chọn',
} as const

/** Số mục tối đa mỗi bước: cả bài khoảng 5–10 phút như thời lượng ghi trong kế hoạch ngày. */
export const LESSON_STEP_MAX = { learn: 8, listen: 4, build: 3, quiz: 5 } as const

/** Một từ của bài, đã tra nghĩa (meaningVi, example rỗng nếu không có). */
export interface LessonWord {
  word: string
  ipa?: string | null
  meaningVi?: string | null
  example?: string | null
}

export type LearnItem =
  { kind: 'word'; word: string; ipa: string; meaningVi: string; example: string } | { kind: 'sentence'; text: string }

/** Câu chọn một đáp án. prompt: thứ được đọc to (nghe) hoặc hiện ra (đọc, câu hỏi nhanh). */
export interface ChoiceItem {
  checkId?: string
  prompt: string
  options: string[]
  answerIndex: number
  /** Dòng giải thích hiện sau khi chọn (nghĩa, câu đầy đủ). */
  reveal: string
  /** Câu hỏi chỗ trống: phần trước/sau chỗ trống. */
  gap?: { before: string; after: string }
}

export interface LessonCheck {
  lessonId: string
  id: string
  prompt: string
  options: string[]
  answerIndex: number
  explanationVi: string
  explanationEn: string
}

/** Ghép câu: các mảnh đã xáo; đáp án là thứ tự mảnh của câu gốc. */
export interface BuildItem {
  sentence: string
  tiles: string[]
}

export type LessonStep =
  | { kind: 'learn'; title: string; items: LearnItem[] }
  | { kind: 'listen'; title: string; audio: boolean; items: ChoiceItem[] }
  | { kind: 'build'; title: string; items: BuildItem[] }
  | { kind: 'quiz'; title: string; items: ChoiceItem[] }

export interface LessonStepInput {
  lessonId: string
  checks?: readonly LessonCheck[]
  words: readonly LessonWord[]
  /** Câu mẫu ngữ pháp của bài (có thể chứa chỗ `{name}`). */
  grammar: readonly string[]
  /** Nguồn đáp án nhiễu: từ có nghĩa và câu mẫu của cả cấp độ. */
  pool: { words: readonly WordLike[]; sentences: readonly string[] }
  /** Máy có giọng đọc: bước 2 là Nghe và chọn; không thì Đọc và chọn (nghĩa → từ). */
  audio: boolean
}

type Rng = () => number
interface WordLike {
  word: string
  meaningVi: string
}

/** Rng ổn định theo mã bài (FNV-1a + mulberry32): thoát giữa chừng rồi vào lại vẫn đúng câu, đúng thứ tự. */
export function lessonRng(id: string): Rng {
  let a = 2166136261
  for (const ch of `course-lesson:${id}`) a = Math.imul(a ^ ch.charCodeAt(0), 16777619)
  a >>>= 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Xáo trộn Fisher-Yates ra mảng mới
function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const out = [...xs]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j] as T, out[i] as T]
  }
  return out
}

const normWord = (s: string) => s.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim()
const normMeaning = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[()[\].,;:!?"'“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

interface Mcq {
  options: string[]
  answerIndex: number
}

// Trắc nghiệm nghĩa (cùng luật buildMeaningMcq của phòng Từ vựng): nhiễu là nghĩa khác trong nguồn
function meaningMcq(target: WordLike, pool: readonly WordLike[], rng: Rng): Mcq | null {
  const right = target.meaningVi.trim()
  if (!right) return null
  const seen = new Set([normMeaning(right)])
  const distractors: string[] = []
  for (const w of shuffle(pool, rng)) {
    if (distractors.length >= 3) break
    const m = w.meaningVi.trim()
    if (!m || normWord(w.word) === normWord(target.word) || seen.has(normMeaning(m))) continue
    seen.add(normMeaning(m))
    distractors.push(m)
  }
  if (!distractors.length) return null
  const options = shuffle([right, ...distractors], rng)
  return { options, answerIndex: options.indexOf(right) }
}

// Độ gần để chọn đáp án nhiễu khó cho bài nghe (đầu giống, độ dài gần), như buildListeningMcq
function closeness(a: string, b: string): number {
  let prefix = 0
  while (prefix < a.length && a[prefix] === b[prefix]) prefix++
  return prefix * 2 - Math.abs(a.length - b.length)
}

// Nghe chọn: đáp án nhiễu ưu tiên từ/câu giống hình và âm
function listenMcq(target: string, pool: readonly string[], rng: Rng, size = 4): Mcq | null {
  const t = normWord(target)
  const candidates = [...new Map(pool.map((w) => [normWord(w), w.trim()])).entries()]
    .filter(([k]) => k && k !== t)
    .map(([k, word]) => ({ word, score: closeness(t, k) + rng() * 2 }))
    .sort((a, b) => b.score - a.score)
  const distractors = candidates.slice(0, size - 1).map((c) => c.word)
  if (!distractors.length) return null
  const options = shuffle([target.trim(), ...distractors], rng)
  return { options, answerIndex: options.indexOf(target.trim()) }
}

const clean = (s: string | null | undefined) => (s ?? '').trim()
const words = (s: string) => s.split(/\s+/).filter(Boolean)

/** Câu dùng được để luyện: bỏ câu còn chỗ `{…}`, câu quá ngắn hay quá dài cho ghép mảnh. */
export function usableSentences(list: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const s of list.map(clean)) {
    const n = words(s).length
    if (!s || /[{}]/.test(s) || n < 3 || n > 12 || seen.has(s.toLowerCase())) continue
    seen.add(s.toLowerCase())
    out.push(s)
  }
  return out
}

/** Xáo mảnh của câu cho khác thứ tự gốc (câu toàn mảnh giống nhau thì giữ nguyên). */
export function buildTiles(sentence: string, rng: Rng): string[] {
  const tiles = words(sentence)
  for (let i = 0; i < 6; i++) {
    const s = shuffle(tiles, rng)
    if (s.join(' ') !== tiles.join(' ')) return s
  }
  return [...tiles].reverse()
}

/** Ghép đúng khi chuỗi mảnh đã chọn trùng câu gốc (không phân biệt hoa thường ở mảnh). */
export const buildCorrect = (sentence: string, picked: readonly string[]) =>
  normWord(picked.join(' ')) === normWord(words(sentence).join(' '))

// Câu chỗ trống từ một câu mẫu: che từ dài nhất, đáp án nhiễu là từ của câu/từ khác trong cấp
function gapItem(sentence: string, pool: readonly string[], rng: Rng): ChoiceItem | null {
  const toks = words(sentence)
  const bare = (t: string) => t.replace(/^[^\p{L}']+|[^\p{L}']+$/gu, '')
  let at = -1
  toks.forEach((t, i) => {
    if (bare(t).length >= 3 && (at < 0 || bare(t).length > bare(toks[at] ?? '').length)) at = i
  })
  if (at < 0) return null
  const tok = toks[at] ?? ''
  const answer = bare(tok)
  const lead = tok.slice(0, tok.indexOf(answer))
  const trail = tok.slice(tok.indexOf(answer) + answer.length)
  const seen = new Set([answer.toLowerCase()])
  const distractors: string[] = []
  for (const w of shuffle(pool, rng)) {
    const b = bare(w)
    if (b.length < 2 || seen.has(b.toLowerCase())) continue
    seen.add(b.toLowerCase())
    distractors.push(b)
    if (distractors.length >= 3) break
  }
  if (!distractors.length) return null
  const options = shuffle([answer, ...distractors], rng)
  return {
    prompt: sentence,
    options,
    answerIndex: options.indexOf(answer),
    reveal: sentence,
    // before không kèm dấu cách cuối; after bắt đầu bằng dấu câu dính liền hoặc dấu cách
    gap: {
      before: [...toks.slice(0, at), lead].join(' ').trimEnd(),
      after: trail + (at + 1 < toks.length ? ` ${toks.slice(at + 1).join(' ')}` : ''),
    },
  }
}

/** Dựng các bước của một bài từ dữ liệu sẵn có. Kết quả ổn định theo lessonId. */
export function buildLessonSteps(input: LessonStepInput): LessonStep[] {
  const rng = lessonRng(input.lessonId)
  const ws = input.words
    .map((w) => ({
      word: clean(w.word),
      ipa: clean(w.ipa),
      meaningVi: clean(w.meaningVi),
      example: clean(w.example),
    }))
    .filter((w) => w.word)
  const meaningful = ws.filter((w) => w.meaningVi)
  const grammar = usableSentences(input.grammar)
  const sentences = usableSentences([...grammar, ...ws.map((w) => w.example)])
  const phrases = usableSentences(ws.map((w) => w.word))
  const steps: LessonStep[] = []

  // 1. Học: thẻ từ (có nghĩa trước), rồi câu mẫu; bài không có từ thì học mẫu câu
  const learn: LearnItem[] = [
    ...[...meaningful, ...ws.filter((w) => !w.meaningVi)].map((w): LearnItem => ({
      kind: 'word',
      word: w.word,
      ipa: w.ipa,
      meaningVi: w.meaningVi,
      example: w.example,
    })),
    ...grammar.map((text): LearnItem => ({ kind: 'sentence', text })),
  ].slice(0, LESSON_STEP_MAX.learn)
  if (learn.length)
    steps.push({
      kind: 'learn',
      title: ws.length ? LESSON_STEP_TITLE.learn : LESSON_STEP_ALT_TITLE.learnSentences,
      items: learn,
    })

  // 2. Nghe (hoặc đọc) và chọn: từ của bài, thiếu thì câu mẫu
  const wordPool: WordLike[] = [...ws.map((w) => ({ word: w.word, meaningVi: w.meaningVi })), ...input.pool.words]
  const listen: ChoiceItem[] = []
  if (input.audio) {
    const targets = ws.length >= 2 ? ws : []
    for (const w of shuffle(targets, rng)) {
      if (listen.length >= LESSON_STEP_MAX.listen) break
      const mcq = listenMcq(
        w.word,
        wordPool.map((x) => x.word),
        rng,
      )
      if (mcq)
        listen.push({
          prompt: w.word,
          options: mcq.options,
          answerIndex: mcq.answerIndex,
          reveal: w.meaningVi ? `${w.word} – ${w.meaningVi}` : w.word,
        })
    }
    if (!listen.length) {
      const pool = [...sentences, ...input.pool.sentences]
      for (const s of sentences.slice(0, LESSON_STEP_MAX.listen)) {
        const mcq = listenMcq(s, pool, rng, 3)
        if (mcq) listen.push({ prompt: s, options: mcq.options, answerIndex: mcq.answerIndex, reveal: s })
      }
    }
  } else {
    for (const w of shuffle(meaningful, rng)) {
      if (listen.length >= LESSON_STEP_MAX.listen) break
      const options = shuffle(
        [w.word, ...shuffle(wordPool, rng).map((x) => x.word.trim())]
          .filter((x, i, a) => x && a.findIndex((y) => normWord(y) === normWord(x)) === i)
          .slice(0, 4),
        rng,
      )
      if (options.length >= 2)
        listen.push({
          prompt: w.meaningVi,
          options,
          answerIndex: options.indexOf(w.word),
          reveal: `${w.word} – ${w.meaningVi}`,
        })
    }
  }
  if (listen.length)
    steps.push({
      kind: 'listen',
      title: input.audio ? LESSON_STEP_TITLE.listen : LESSON_STEP_ALT_TITLE.read,
      audio: input.audio,
      items: listen,
    })

  // 3. Ghép câu (viết ngắn): câu mẫu, câu ví dụ của từ, rồi cụm từ dài của bài
  const build = [...sentences, ...phrases]
    .filter((s, i, a) => a.indexOf(s) === i)
    .slice(0, LESSON_STEP_MAX.build)
    .map((sentence): BuildItem => ({ sentence, tiles: buildTiles(sentence, rng) }))
  if (build.length) steps.push({ kind: 'build', title: LESSON_STEP_TITLE.build, items: build })

  // 4. Câu hỏi nhanh: nghĩa của từ; bài ít từ có nghĩa thì chọn từ còn thiếu trong câu mẫu
  const quiz: ChoiceItem[] = []
  if (meaningful.length >= 2) {
    for (const w of shuffle(meaningful, rng)) {
      if (quiz.length >= LESSON_STEP_MAX.quiz) break
      const mcq = meaningMcq(w, wordPool, rng)
      if (mcq)
        quiz.push({
          prompt: w.word,
          options: mcq.options,
          answerIndex: mcq.answerIndex,
          reveal: w.example || `${w.word} – ${w.meaningVi}`,
        })
    }
  }
  if (quiz.length < 2) {
    // Nguồn chỗ trống: câu mẫu, rồi cụm từ hai chữ trở lên của bài (bài thành ngữ không có nghĩa tiếng Việt)
    const gapPool = [...sentences, ...input.pool.sentences, ...input.pool.words.map((w) => w.word)].flatMap(words)
    const multi = ws.map((w) => w.word).filter((w) => words(w).length >= 2)
    for (const s of [...sentences, ...multi.filter((m) => !sentences.includes(m))]) {
      if (quiz.length >= LESSON_STEP_MAX.quiz) break
      const g = gapItem(s, gapPool, rng)
      if (g) quiz.push(g)
    }
  }
  // Câu tình huống đứng sau câu cũ để chỉ số câu đang làm dở vẫn giữ nguyên.
  for (const q of input.checks ?? [])
    if (q.lessonId === input.lessonId)
      quiz.push({
        checkId: q.id,
        prompt: q.prompt,
        options: [...q.options],
        answerIndex: q.answerIndex,
        reveal: q.explanationVi,
      })
  if (quiz.length) steps.push({ kind: 'quiz', title: LESSON_STEP_TITLE.quiz, items: quiz })
  return steps
}

/**
 * Dữ liệu đầu vào cho buildLessonSteps từ giáo trình và hàm tra từ của nền tảng:
 * từ của bài kèm nghĩa/ví dụ, câu mẫu của bài, và nguồn đáp án nhiễu là từ có nghĩa + câu mẫu của cả cấp độ.
 */
export function lessonStepInput(
  syllabus: SyllabusPack,
  lessonId: string,
  lookup: (w: string) => { ipa?: string | null; meaningVi?: string | null; example?: string | null } | null,
  audio: boolean,
  checks: readonly LessonCheck[] = [],
): LessonStepInput | null {
  const level = syllabus.find((l) => l.units.some((u) => u.lessons.some((x) => x.id === lessonId)))
  const lesson = level?.units.flatMap((u) => u.lessons).find((x) => x.id === lessonId)
  if (!level || !lesson) return null
  const entry = (word: string): LessonWord => {
    const hit = lookup(word)
    return { word, ipa: hit?.ipa ?? null, meaningVi: hit?.meaningVi ?? null, example: hit?.example ?? null }
  }
  const others = level.units.flatMap((u) => u.lessons).filter((x) => x.id !== lessonId)
  return {
    lessonId,
    checks,
    words: lesson.vocabulary.map(entry),
    grammar: lesson.grammar,
    pool: {
      words: others
        .flatMap((x) => x.vocabulary)
        .map(entry)
        .filter((w) => !!w.meaningVi)
        .map((w) => ({ word: w.word, meaningVi: w.meaningVi ?? '' })),
      sentences: usableSentences(others.flatMap((x) => x.grammar)),
    },
    audio,
  }
}

/** Số bước có chấm đúng/sai (để kiểm tiêu chí "ít nhất 3 bước tương tác"). */
export const gradedSteps = (steps: readonly LessonStep[]) => steps.filter((s) => s.kind !== 'learn').length

// ---- Tiến độ trong bài (kho key-value của giao diện) ----

/** Tiến độ một bài: bước đang làm, mục trong bước, số câu đúng/đã làm và các bước đã xong. */
export interface LessonProgress {
  step: number
  item: number
  correct: number
  answered: number
  scores?: Partial<Record<LessonStepKind, { correct: number; answered: number }>>
  done: LessonStepKind[]
  at: string
  /** Tên bài và số bước, ghi kèm để trang Hôm nay hiện "Làm tiếp" mà không phải tải giáo trình (tùy chọn). */
  title?: string
  total?: number
}
export type LessonProgressMap = Record<string, LessonProgress>

/** Số bài nhớ tiến độ tối đa; quá thì bỏ bài lâu nhất. */
export const LESSON_PROGRESS_MAX = 40

/** Khóa lưu tiến độ bài giáo trình của một người dùng (chỉ trên máy này). */
export const courseProgressKey = (userId: string | null) => `lq.course.${userId ?? 'anon'}`

const KINDS: readonly LessonStepKind[] = ['learn', 'listen', 'build', 'quiz']
const nat = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)

// Làm lại hoặc đổi bước giữa chừng: bỏ điểm cũ của bước đó để không đếm hai lần; tổng luôn tính lại từ `scores`.
// Tiến độ từ bản cũ chỉ có tổng, không biết điểm thuộc bước nào: khi đó các bước có chấm được làm lại từ đầu.
export function openLessonStep(steps: readonly LessonStep[], base: LessonProgress, index: number): LessonProgress {
  const kind = steps[index]!.kind
  if (base.step === index && !base.done.includes(kind)) return base
  const known = KINDS.reduce((n, k) => n + (base.scores?.[k]?.answered ?? 0), 0)
  const kept = known === base.answered ? base.done : base.done.filter((k) => k === 'learn')
  const done = kept.filter((k) => k !== kind)
  const scores: LessonProgress['scores'] = {}
  let correct = 0
  let answered = 0
  for (const k of done) {
    const score = base.scores?.[k]
    if (!score) continue
    scores[k] = score
    correct += score.correct
    answered += score.answered
  }
  return { ...base, step: index, item: 0, correct, answered, scores, done }
}

/** Đọc kho tiến độ; giá trị hỏng hay sai dạng thì bỏ qua mục đó. */
export function parseLessonProgress(raw: string | null | undefined): LessonProgressMap {
  if (!raw) return {}
  let v: unknown
  try {
    v = JSON.parse(raw)
  } catch {
    return {}
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const out: LessonProgressMap = {}
  for (const [id, p] of Object.entries(v as Record<string, unknown>)) {
    if (!p || typeof p !== 'object') continue
    const r = p as Record<string, unknown>
    const scores: LessonProgress['scores'] = {}
    for (const kind of KINDS) {
      const score = (r.scores as LessonProgress['scores'])?.[kind]
      if (!score || typeof score !== 'object') continue
      const answered = nat(score.answered)
      scores[kind] = { correct: Math.min(nat(score.correct), answered), answered }
    }
    out[id] = {
      ...(Object.keys(scores).length ? { scores } : {}),
      step: nat(r.step),
      item: nat(r.item),
      correct: nat(r.correct),
      answered: nat(r.answered),
      done: Array.isArray(r.done)
        ? (r.done.filter((k) => KINDS.includes(k as LessonStepKind)) as LessonStepKind[])
        : [],
      at: typeof r.at === 'string' ? r.at : '',
      ...(typeof r.title === 'string' && r.title ? { title: r.title.slice(0, 120) } : {}),
      ...(nat(r.total) > 0 ? { total: nat(r.total) } : {}),
    }
  }
  return out
}

/** Số ngày một bài dở còn được mời "Làm tiếp" ở trang Hôm nay. */
export const LESSON_RESUME_DAYS = 14

/**
 * Bài giáo trình đang dở mới nhất để trang Hôm nay mời "Làm tiếp": đã làm ít nhất một câu hay một bước,
 * chưa đánh dấu đã học (ở bất kỳ máy nào), có tên bài, và dừng trong LESSON_RESUME_DAYS ngày qua.
 */
export function resumeLesson(
  map: LessonProgressMap,
  completed: (id: string) => boolean,
  now: Date,
): { id: string; title: string; stepsDone: number; stepsTotal: number | null } | null {
  const since = now.getTime() - LESSON_RESUME_DAYS * 86_400_000
  const best = Object.entries(map)
    .filter(([id, p]) => {
      const t = Date.parse(p.at)
      return (
        !!p.title &&
        (p.answered > 0 || p.done.length > 0 || p.step > 0) &&
        !completed(id) &&
        t >= since &&
        t <= now.getTime() + 60_000
      )
    })
    .sort((a, b) => b[1].at.localeCompare(a[1].at))[0]
  if (!best) return null
  const [id, p] = best
  return { id, title: p.title!, stepsDone: p.done.length, stepsTotal: p.total ?? null }
}

/** Ghi tiến độ một bài (null = xóa), giữ tối đa LESSON_PROGRESS_MAX bài mới nhất. */
export function putLessonProgress(map: LessonProgressMap, id: string, p: LessonProgress | null): LessonProgressMap {
  const next = { ...map }
  delete next[id]
  if (p) next[id] = p
  const ids = Object.keys(next)
  if (ids.length > LESSON_PROGRESS_MAX)
    for (const old of ids
      .sort((a, b) => (next[a]?.at ?? '').localeCompare(next[b]?.at ?? ''))
      .slice(0, ids.length - LESSON_PROGRESS_MAX))
      delete next[old]
  return next
}

/** Dòng phụ của một bước trong danh sách: số mục và trạng thái. */
export function stepSummary(step: LessonStep, state: 'todo' | 'current' | 'done'): string {
  const n = step.items.length
  const unit = step.kind === 'learn' ? (step.items[0]?.kind === 'word' ? 'thẻ' : 'câu mẫu') : 'câu'
  return `${n} ${unit}${state === 'done' ? ' · Đã xong' : state === 'current' ? ' · Đang làm' : ''}`
}
