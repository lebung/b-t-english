// The programming track (Exercism Java, MIT): types shared by main and renderer, and the pure logic around the
// concept graph – depth levels for the map, which exercises are open, and the adaptive placement that lets a
// learner skip what they already know.
import type { Reward } from '@shared/types'
import type { CompileError, JavaRuntimeStatus, OrderStep } from './types'

export interface TrackFile {
  /** Path inside the exercise, e.g. src/main/java/Lasagna.java */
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
  /** Concepts this exercise teaches. */
  concepts: string[]
  /** Concepts the learner must know first. */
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

/** Vietnamese translation of one exercise (same structure as the English docs). */
export interface ExerciseVi {
  name: string
  blurb: string
  introduction: string
  instructions: string
  hints: TrackHints
  tasks: TrackTask[]
}

/** A practice exercise: one goal (pass every test), difficulty 1–10, linked to the concepts it exercises. */
export interface PracticeExercise {
  slug: string
  name: string
  uuid: string
  difficulty: number
  /** Concepts this exercise practises (may be empty). */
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

// ---------- graph ----------
/** The part of the track the graph logic needs (the renderer gets only this for the placement). */
export interface Graph {
  exercises: Pick<TrackExercise, 'slug' | 'concepts' | 'prerequisites'>[]
}

/** Exercise that teaches each concept (the first one, in track order). */
export function teacherOf(track: Graph): Map<string, string> {
  const out = new Map<string, string>()
  for (const e of track.exercises) for (const c of e.concepts) if (!out.has(c)) out.set(c, e.slug)
  return out
}

/** Depth of every exercise: 0 without prerequisites, else 1 + the deepest exercise teaching a prerequisite. */
export function depths(track: Graph): Map<string, number> {
  const teacher = teacherOf(track)
  const bySlug = new Map(track.exercises.map((e) => [e.slug, e]))
  const memo = new Map<string, number>()
  const visit = (slug: string, seen: Set<string>): number => {
    const hit = memo.get(slug)
    if (hit !== undefined) return hit
    if (seen.has(slug)) return 0 // a cycle would be a content bug; never loop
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

/** Every concept needed before `concept` (transitively), not including itself. */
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

/** Every concept that (transitively) needs `concept`. */
export function descendantsOf(track: Graph, concept: string): Set<string> {
  const out = new Set<string>()
  for (const e of track.exercises) for (const c of e.concepts) if (ancestorsOf(track, c).has(concept)) out.add(c)
  return out
}

export type ExerciseStatus = 'done' | 'known' | 'open' | 'locked'

/** An exercise opens when every prerequisite concept is mastered (taught here or shown in placement). */
export function exerciseStatus(
  e: Pick<TrackExercise, 'slug' | 'concepts' | 'prerequisites'>,
  mastered: Set<string>,
  done: Set<string>,
): ExerciseStatus {
  if (done.has(e.slug)) return 'done'
  if (e.concepts.length && e.concepts.every((c) => mastered.has(c))) return 'known'
  return e.prerequisites.every((p) => mastered.has(p)) ? 'open' : 'locked'
}

// ---------- placement ----------
/**
 * Adaptive placement over the concept graph (knowledge-space style). Each answer settles more than one concept:
 * knowing a concept implies knowing everything it needs; failing it implies not knowing what builds on it.
 * The next probe is the open concept whose answer settles the most others, so ~6–10 questions place a learner
 * anywhere on a 28-concept track.
 */
export interface PlacementState {
  known: string[]
  unknown: string[]
}

export function settle(track: Graph, state: PlacementState, concept: string, ok: boolean) {
  const known = new Set(state.known)
  const unknown = new Set(state.unknown)
  // Concepts taught together by one exercise share its question, so they are settled together.
  const teacher = teacherOf(track).get(concept)
  const siblings = track.exercises.find((e) => e.slug === teacher)?.concepts ?? [concept]
  for (const s of new Set([concept, ...siblings])) {
    if (ok) for (const c of [s, ...ancestorsOf(track, s)]) known.add(c)
    else for (const c of [s, ...descendantsOf(track, s)]) if (!known.has(c)) unknown.add(c)
  }
  return { known: [...known], unknown: [...unknown].filter((c) => !known.has(c)) }
}

/** Next concept to ask about among `probeable`, or null when the placement is settled. */
export function nextProbe(track: Graph, state: PlacementState, probeable: string[]): string | null {
  const decided = new Set([...state.known, ...state.unknown])
  const open = probeable.filter((c) => !decided.has(c))
  if (!open.length) return null
  let best: { c: string; score: number } | null = null
  for (const c of open) {
    const up = [...ancestorsOf(track, c)].filter((x) => !decided.has(x)).length
    const down = [...descendantsOf(track, c)].filter((x) => !decided.has(x)).length
    // Balanced splits settle the most whichever way the answer goes.
    const score = Math.min(up, down) * 2 + up + down
    if (!best || score > best.score) best = { c, score }
  }
  return best?.c ?? null
}

// ---------- views ----------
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
  /** Practice exercises (Exercism practice track), easiest first. */
  practice: PracticeCard[]
  next: { slug: string; name: string } | null
  progress: TrackProgress
  placementDone: boolean
  runtime: JavaRuntimeStatus
  aiAvailable: boolean
  source: Track['source']
}

export interface ExerciseView {
  /** 'concept': a lesson with tasks; 'practice': one goal, pass every test. */
  kind: 'concept' | 'practice'
  difficulty: number | null
  slug: string
  name: string
  nameEn: string
  blurb: string
  concepts: { slug: string; name: string }[]
  status: ExerciseStatus
  /** Vietnamese docs when translated (else English), plus the English original. */
  docs: TrackDocs
  docsEn: TrackDocs
  translated: boolean
  tasks: TrackTask[]
  /** The learner's saved files, or the starter files. */
  files: TrackFile[]
  starter: TrackFile[]
  /** Read-only files that come with the exercise. */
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
  /** Tests not tagged with a task. */
  other: { name: string; passed: boolean; message: string | null }[]
  allPassed: boolean
  timedOut: boolean
  output: string
  ms: number
  /** Set the first time every task passes. */
  completed: { reward: Reward; xp: number; next: { slug: string; name: string } | null } | null
}

export interface PlacementProbe {
  concept: string
  conceptName: string
  /** A Parsons problem built from the track's reference solution for this concept. */
  step: OrderStep
  /** Method signature shown above the lines. */
  signature: string
}

export interface PlacementView {
  probes: PlacementProbe[]
  /** Concepts that can be asked about, in track order. */
  probeable: string[]
  /** The concept graph, so the renderer can run the adaptive selection. */
  graph: Pick<TrackExercise, 'slug' | 'concepts' | 'prerequisites'>[]
}

export interface PlacementResult {
  known: string[]
  skippedExercises: number
}
