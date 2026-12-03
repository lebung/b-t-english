// Track lập trình (Exercism Java, MIT): kiểu dữ liệu và logic thuần quanh đồ thị khái niệm
import type { Reward } from '@shared/types'
import type { CompileError, JavaRuntimeStatus, OrderStep } from './types'

export interface TrackFile {
  path: string
  content: string
}

export interface TrackTask {
  id: number
  title: string
}

export interface TrackHints {
  general: string
  tasks: Record<string, string>
}

export interface TrackDocs {
  introduction: string
  instructions: string
  hints: TrackHints
}

export interface TrackExercise {
  slug: string
  name: string
  uuid: string
  blurb: string
  concepts: string[]
  prerequisites: string[]
  tasks: TrackTask[]
  docs: TrackDocs
  files: {
    solution: TrackFile[]
    editor: TrackFile[]
    tests: TrackFile[]
    helpers: TrackFile[]
    exemplar: TrackFile[]
  }
  authors: string[]
  forkedFrom: string[]
}

export interface TrackConcept {
  slug: string
  name: string
  blurb: string
}

export interface Track {
  source: { name: string; repo: string; commit: string; license: string; copyright: string }
  concepts: TrackConcept[]
  exercises: TrackExercise[]
}

export interface ExerciseVi {
  name: string
  blurb: string
  introduction: string
  instructions: string
  hints: TrackHints
  tasks: TrackTask[]
}

export interface PracticeExercise {
  slug: string
  name: string
  uuid: string
  difficulty: number
  practices: string[]
  prerequisites: string[]
  blurb: string
  instructions: string
  files: TrackExercise['files']
}

export interface PracticeVi {
  exercises: Record<string, { name: string; blurb: string; instructions: string }>
}

export interface PracticeCard {
  slug: string
  name: string
  nameEn: string
  blurb: string
  difficulty: number
  concepts: { slug: string; name: string }[]
  status: 'done' | 'open' | 'locked'
}

export interface TrackVi {
  exercises: Record<string, ExerciseVi>
  concepts: Record<string, { name: string; blurb: string }>
}

// Đồ thị
export interface Graph {
  exercises: Pick<TrackExercise, 'slug' | 'concepts' | 'prerequisites'>[]
}

// Bài dạy mỗi khái niệm (bài đầu tiên theo thứ tự track)
export function teacherOf(track: Graph): Map<string, string> {
  const out = new Map<string, string>()
  for (const e of track.exercises) for (const c of e.concepts) if (!out.has(c)) out.set(c, e.slug)
  return out
}

// Độ sâu mỗi bài: 0 nếu không có tiên quyết, ngược lại 1 + bài sâu nhất dạy tiên quyết
export function depths(track: Graph): Map<string, number> {
  const teacher = teacherOf(track)
  const bySlug = new Map(track.exercises.map((e) => [e.slug, e]))
  const memo = new Map<string, number>()
  const visit = (slug: string, seen: Set<string>): number => {
    const hit = memo.get(slug)
    if (hit !== undefined) return hit
    if (seen.has(slug)) return 0
    seen.add(slug)
    const e = bySlug.get(slug)
    let d = 0
    for (const p of e?.prerequisites ?? []) {
      const t = teacher.get(p)
      if (t && t !== slug) d = Math.max(d, visit(t, seen) + 1)
    }
    memo.set(slug, d)
    return d
  }
  for (const e of track.exercises) visit(e.slug, new Set())
  return memo
}

// Mọi khái niệm cần trước `concept` (bắc cầu), không gồm chính nó
export function ancestorsOf(track: Graph, concept: string): Set<string> {
  const teacher = teacherOf(track)
  const bySlug = new Map(track.exercises.map((e) => [e.slug, e]))
  const out = new Set<string>()
  const stack = [...(bySlug.get(teacher.get(concept) ?? '')?.prerequisites ?? [])]
  while (stack.length) {
    const c = stack.pop() as string
    if (out.has(c)) continue
    out.add(c)
    stack.push(...(bySlug.get(teacher.get(c) ?? '')?.prerequisites ?? []))
  }
  return out
}

// Mọi khái niệm cần `concept` (bắc cầu)
export function descendantsOf(track: Graph, concept: string): Set<string> {
  const out = new Set<string>()
  for (const e of track.exercises) for (const c of e.concepts) if (ancestorsOf(track, c).has(concept)) out.add(c)
  return out
}

export type ExerciseStatus = 'done' | 'known' | 'open' | 'locked'

// Bài mở khi mọi khái niệm tiên quyết đã nắm
export function exerciseStatus(
  e: Pick<TrackExercise, 'slug' | 'concepts' | 'prerequisites'>,
  mastered: Set<string>,
  done: Set<string>,
): ExerciseStatus {
  if (done.has(e.slug)) return 'done'
  if (e.concepts.length && e.concepts.every((c) => mastered.has(c))) return 'known'
  return e.prerequisites.every((p) => mastered.has(p)) ? 'open' : 'locked'
}

// Xếp lớp thích ứng trên đồ thị: biết một khái niệm kéo theo biết các tiên quyết của nó
export interface PlacementState {
  known: string[]
  unknown: string[]
}

// Ghi nhận một câu trả lời: đúng thì chốt khái niệm và tiên quyết, sai thì chốt khái niệm phụ thuộc
export function settle(track: Graph, state: PlacementState, concept: string, ok: boolean) {
  const known = new Set(state.known)
  const unknown = new Set(state.unknown)
  // Khái niệm cùng một bài dạy dùng chung câu hỏi nên được chốt cùng lúc
  const teacher = teacherOf(track).get(concept)
  const siblings = track.exercises.find((e) => e.slug === teacher)?.concepts ?? [concept]
  for (const s of new Set([concept, ...siblings])) {
    if (ok) for (const c of [s, ...ancestorsOf(track, s)]) known.add(c)
    else for (const c of [s, ...descendantsOf(track, s)]) if (!known.has(c)) unknown.add(c)
  }
  return { known: [...known], unknown: [...unknown].filter((c) => !known.has(c)) }
}

// Khái niệm kế tiếp để hỏi trong `probeable`, null khi xếp lớp đã chốt xong
export function nextProbe(track: Graph, state: PlacementState, probeable: string[]): string | null {
  const decided = new Set([...state.known, ...state.unknown])
  const open = probeable.filter((c) => !decided.has(c))
  if (!open.length) return null
  let best: { c: string; score: number } | null = null
  for (const c of open) {
    const up = [...ancestorsOf(track, c)].filter((x) => !decided.has(x)).length
    const down = [...descendantsOf(track, c)].filter((x) => !decided.has(x)).length
    // Cách chia cân bằng chốt được nhiều nhất dù đáp án thế nào
    const score = Math.min(up, down) * 2 + up + down
    if (!best || score > best.score) best = { c, score }
  }
  return best?.c ?? null
}

// Các view
export interface ExerciseCard {
  slug: string
  name: string
  nameEn: string
  blurb: string
  depth: number
  concepts: { slug: string; name: string }[]
  status: ExerciseStatus
  tasks: number
  bestTasks: number
}

export interface TrackProgress {
  xp: number
  level: number
  xpIntoLevel: number
  xpForNextLevel: number
  done: number
  known: number
  total: number
  concepts: number
  mastered: number
  practiceDone: number
  practiceTotal: number
}

export interface TrackOverview {
  exercises: ExerciseCard[]
  practice: PracticeCard[]
  next: { slug: string; name: string } | null
  progress: TrackProgress
  placementDone: boolean
  runtime: JavaRuntimeStatus
  aiAvailable: boolean
  source: Track['source']
}

export interface ExerciseView {
  kind: 'concept' | 'practice'
  difficulty: number | null
  slug: string
  name: string
  nameEn: string
  blurb: string
  concepts: { slug: string; name: string }[]
  status: ExerciseStatus
  docs: TrackDocs
  docsEn: TrackDocs
  translated: boolean
  tasks: TrackTask[]
  files: TrackFile[]
  starter: TrackFile[]
  readonly: TrackFile[]
  passedTasks: number[]
  next: { slug: string; name: string } | null
  runtime: JavaRuntimeStatus
  aiAvailable: boolean
}

export interface TaskResult {
  id: number
  title: string
  passed: boolean
  tests: { name: string; passed: boolean; message: string | null }[]
}

export interface GradeView {
  compiled: boolean
  compileErrors: (CompileError & { file: string })[]
  tasks: TaskResult[]
  other: { name: string; passed: boolean; message: string | null }[]
  allPassed: boolean
  timedOut: boolean
  output: string
  ms: number
  completed: { reward: Reward; xp: number; next: { slug: string; name: string } | null } | null
}

export interface PlacementProbe {
  concept: string
  conceptName: string
  step: OrderStep
  signature: string
}

export interface PlacementView {
  probes: PlacementProbe[]
  probeable: string[]
  graph: Pick<TrackExercise, 'slug' | 'concepts' | 'prerequisites'>[]
}

export interface PlacementResult {
  known: string[]
  skippedExercises: number
}
