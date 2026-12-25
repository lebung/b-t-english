// Khóa Java trên điện thoại: tiến độ đọc từ lesson_attempts giống desktop (src/modules/code/main/service.ts)
// Hoàn thành bài (chạy JUnit) chỉ có trên máy tính; điện thoại đọc chung các dòng đó và ghi kết quả xếp lớp
import { levelFromXp } from '@core/game'
import {
  depths,
  exerciseStatus,
  type ExerciseCard,
  type PlacementProbe,
  type PlacementView,
  type PracticeCard,
  type PracticeExercise,
  type TrackDocs,
  type TrackFile,
  type TrackProgress,
  type TrackTask,
} from '@modules/code/shared/track'
import { attemptRow, jsonCol } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import { PRACTICE, PRACTICE_VI, probeFor, TRACK, TRACK_VI } from './content'

export const MODULE = 'code'
export const PLACEMENT_MODULE = 'code-placement'
export const CERT_MODULE = 'code-cert'
// XP desktop trao khi hoàn thành bài (để báo trước trên điện thoại)
export const XP_PER_TASK = 15
export const XP_BONUS = 25
export const practiceXp = (difficulty: number) => 10 + 5 * difficulty
export const PRACTICE_TASK_TITLE = 'Vượt qua tất cả các test'

const PRACTICE_BY_SLUG = new Map(PRACTICE.map((p) => [p.slug, p]))
const TRACK_BY_SLUG = new Map(TRACK.exercises.map((e) => [e.slug, e]))

interface Attempt {
  module: string
  content_ref: string
  details: Record<string, unknown>
  created_at: string
  key: string
}

// Các dòng lesson_attempts của mode Code (bài, xếp lớp, chứng chỉ) theo thời gian
function attempts(cache: SyncCache | null): Attempt[] {
  const out: Attempt[] = []
  for (const [key, r] of Object.entries(cache?.rows.lesson_attempts ?? {})) {
    const m = r.data.module
    if (r.deleted || (m !== MODULE && m !== PLACEMENT_MODULE && m !== CERT_MODULE)) continue
    const d = jsonCol<unknown>(r.data.details, {})
    out.push({
      module: String(m),
      content_ref: String(r.data.content_ref ?? ''),
      details: d && typeof d === 'object' ? (d as Record<string, unknown>) : {},
      created_at: String(r.data.created_at ?? ''),
      key,
    })
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.key.localeCompare(b.key))
}

export interface CourseState {
  done: Set<string>
  best: Map<string, Set<number>>
  xp: number
  mastered: Set<string>
  placementDone: boolean
}

// Bài đã xong, task tốt nhất, XP lập trình (gồm chứng chỉ), khái niệm đã nắm – như CodeService.state()
export function courseState(cache: SyncCache | null): CourseState {
  const done = new Set<string>()
  const best = new Map<string, Set<number>>()
  let xp = 0
  let placement: string[] | null = null
  for (const a of attempts(cache)) {
    const d = a.details as { passed?: unknown; xp?: unknown; complete?: unknown; known?: unknown }
    if (a.module === PLACEMENT_MODULE) {
      // Lần xếp lớp mới nhất quyết định
      placement = Array.isArray(d.known) ? d.known.filter((x): x is string => typeof x === 'string') : []
      continue
    }
    xp += Number(d.xp ?? 0) || 0
    if (a.module !== MODULE) continue
    const set = best.get(a.content_ref) ?? new Set<number>()
    for (const t of Array.isArray(d.passed) ? d.passed : []) if (typeof t === 'number') set.add(t)
    best.set(a.content_ref, set)
    if (d.complete) done.add(a.content_ref)
  }
  const mastered = new Set<string>(placement ?? [])
  for (const e of TRACK.exercises) if (done.has(e.slug)) for (const c of e.concepts) mastered.add(c)
  return { done, best, xp, mastered, placementDone: placement !== null }
}

// Tên hiển thị
export const conceptName = (slug: string): string =>
  TRACK_VI.concepts[slug]?.name ?? TRACK.concepts.find((c) => c.slug === slug)?.name ?? slug
export const nameOf = (e: { slug: string; name: string }): string =>
  TRACK_VI.exercises[e.slug]?.name ?? PRACTICE_VI.exercises[e.slug]?.name ?? e.name

// Bài luyện tùy chọn: mở khi đủ khái niệm tiên quyết, không bao giờ "đã biết"
function practiceStatus(p: PracticeExercise, mastered: Set<string>, done: Set<string>): PracticeCard['status'] {
  if (done.has(p.slug)) return 'done'
  return p.prerequisites.every((c) => mastered.has(c)) ? 'open' : 'locked'
}

// Tiến độ toàn track
export function courseProgress(s: CourseState): TrackProgress {
  const lvl = levelFromXp(s.xp)
  return {
    xp: s.xp,
    level: lvl.level,
    xpIntoLevel: lvl.xpIntoLevel,
    xpForNextLevel: lvl.xpForNextLevel,
    done: TRACK.exercises.filter((e) => s.done.has(e.slug)).length,
    known: TRACK.exercises.filter((e) => exerciseStatus(e, s.mastered, s.done) === 'known').length,
    total: TRACK.exercises.length,
    concepts: TRACK.concepts.length,
    mastered: s.mastered.size,
    practiceDone: PRACTICE.filter((p) => s.done.has(p.slug)).length,
    practiceTotal: PRACTICE.length,
  }
}

type Next = { slug: string; name: string } | null

// Bài mở đầu tiên theo thứ tự track (sau `after`, vòng lại đầu)
export function nextOpen(s: Pick<CourseState, 'mastered' | 'done'>, after?: string): Next {
  const list = TRACK.exercises
  const start = after ? list.findIndex((e) => e.slug === after) + 1 : 0
  const order = [...list.slice(start), ...list.slice(0, start)]
  const n = order.find((e) => e.slug !== after && exerciseStatus(e, s.mastered, s.done) === 'open')
  return n ? { slug: n.slug, name: nameOf(n) } : null
}

// Bài luyện mở kế tiếp sau `after` theo độ khó
export function nextPractice(s: Pick<CourseState, 'mastered' | 'done'>, after: string): Next {
  const start = PRACTICE.findIndex((p) => p.slug === after) + 1
  const order = [...PRACTICE.slice(start), ...PRACTICE.slice(0, start)]
  const n = order.find((p) => p.slug !== after && practiceStatus(p, s.mastered, s.done) === 'open')
  return n ? { slug: n.slug, name: nameOf(n) } : null
}

export interface CourseOverview {
  exercises: ExerciseCard[]
  practice: PracticeCard[]
  next: Next
  progress: TrackProgress
  placementDone: boolean
  source: typeof TRACK.source
}

// Bản đồ track như CodeService.overview()
export function courseOverview(s: CourseState): CourseOverview {
  const depth = depths(TRACK)
  return {
    exercises: TRACK.exercises.map((e) => ({
      slug: e.slug,
      name: nameOf(e),
      nameEn: e.name,
      blurb: TRACK_VI.exercises[e.slug]?.blurb ?? e.blurb,
      depth: depth.get(e.slug) ?? 0,
      concepts: e.concepts.map((c) => ({ slug: c, name: conceptName(c) })),
      status: exerciseStatus(e, s.mastered, s.done),
      tasks: e.tasks.length,
      bestTasks: s.best.get(e.slug)?.size ?? 0,
    })),
    practice: PRACTICE.map((p) => ({
      slug: p.slug,
      name: nameOf(p),
      nameEn: p.name,
      blurb: PRACTICE_VI.exercises[p.slug]?.blurb ?? p.blurb,
      difficulty: p.difficulty,
      concepts: p.practices.map((c) => ({ slug: c, name: conceptName(c) })),
      status: practiceStatus(p, s.mastered, s.done),
    })),
    next: nextOpen(s),
    progress: courseProgress(s),
    placementDone: s.placementDone,
    source: TRACK.source,
  }
}

// Các tầng của bản đồ (độ sâu tăng dần)
export function floorsOf(cards: ExerciseCard[]): [number, ExerciseCard[]][] {
  const floors = new Map<number, ExerciseCard[]>()
  for (const e of cards) floors.set(e.depth, [...(floors.get(e.depth) ?? []), e])
  return [...floors.entries()].sort((a, b) => a[0] - b[0])
}

export interface PhoneExercise {
  kind: 'concept' | 'practice'
  slug: string
  name: string
  nameEn: string
  blurb: string
  difficulty: number | null
  concepts: { slug: string; name: string }[]
  /** Khái niệm tiên quyết chưa nắm (bài đang khóa). */
  missing: { slug: string; name: string }[]
  status: 'done' | 'known' | 'open' | 'locked'
  docs: TrackDocs
  docsEn: TrackDocs
  translated: boolean
  tasks: TrackTask[]
  tasksEn: TrackTask[]
  starter: TrackFile[]
  readonly: TrackFile[]
  exemplar: TrackFile[]
  passedTasks: number[]
  /** XP desktop trao khi hoàn thành lần đầu. */
  rewardXp: number
  next: Next
}

// Chi tiết một bài như CodeService.exercise(), thêm lời giải mẫu; null nếu không có
export function exerciseView(slug: string, s: CourseState): PhoneExercise | null {
  const practice = PRACTICE_BY_SLUG.get(slug)
  const e = TRACK_BY_SLUG.get(slug)
  const done = new Set([...s.done, slug])
  const passedTasks = [...(s.best.get(slug) ?? [])].sort((a, b) => a - b)
  const missingOf = (pre: string[]) =>
    pre.filter((c) => !s.mastered.has(c)).map((c) => ({ slug: c, name: conceptName(c) }))
  if (practice) {
    const pvi = PRACTICE_VI.exercises[slug]
    const docsEn: TrackDocs = {
      introduction: '',
      instructions: practice.instructions,
      hints: { general: '', tasks: {} },
    }
    return {
      kind: 'practice',
      slug,
      name: nameOf(practice),
      nameEn: practice.name,
      blurb: pvi?.blurb ?? practice.blurb,
      difficulty: practice.difficulty,
      concepts: practice.practices.map((c) => ({ slug: c, name: conceptName(c) })),
      missing: missingOf(practice.prerequisites),
      status: practiceStatus(practice, s.mastered, s.done),
      docs: pvi ? { ...docsEn, instructions: pvi.instructions } : docsEn,
      docsEn,
      translated: !!pvi,
      tasks: [{ id: 1, title: PRACTICE_TASK_TITLE }],
      tasksEn: [{ id: 1, title: 'Make all tests pass' }],
      starter: practice.files.solution,
      readonly: practice.files.editor,
      exemplar: practice.files.exemplar,
      passedTasks,
      rewardXp: practiceXp(practice.difficulty),
      next: nextPractice({ mastered: s.mastered, done }, slug),
    }
  }
  if (!e) return null
  const vi = TRACK_VI.exercises[slug]
  return {
    kind: 'concept',
    slug,
    name: nameOf(e),
    nameEn: e.name,
    blurb: vi?.blurb ?? e.blurb,
    difficulty: null,
    concepts: e.concepts.map((c) => ({ slug: c, name: conceptName(c) })),
    missing: missingOf(e.prerequisites),
    status: exerciseStatus(e, s.mastered, s.done),
    docs: vi ? { introduction: vi.introduction, instructions: vi.instructions, hints: vi.hints } : e.docs,
    docsEn: e.docs,
    translated: !!vi,
    tasks: vi?.tasks?.length === e.tasks.length ? vi.tasks : e.tasks,
    tasksEn: e.tasks,
    starter: e.files.solution,
    readonly: e.files.editor,
    exemplar: e.files.exemplar,
    passedTasks,
    rewardXp: XP_PER_TASK * e.tasks.length + XP_BONUS,
    next: nextOpen({ mastered: s.mastered, done }, slug),
  }
}

// Câu hỏi xếp lớp: mỗi khái niệm một câu Parsons từ lời giải mẫu (như CodeService.placement())
export function placementView(): PlacementView {
  const probes: PlacementProbe[] = TRACK.concepts.flatMap((c) => {
    const p = probeFor(c.slug)
    return p ? [{ concept: c.slug, conceptName: conceptName(c.slug), ...p }] : []
  })
  return {
    probes,
    probeable: probes.map((p) => p.concept),
    graph: TRACK.exercises.map((e) => ({ slug: e.slug, concepts: e.concepts, prerequisites: e.prerequisites })),
  }
}

// Dòng kết quả xếp lớp đúng định dạng desktop (finishPlacement) và số bài được đánh dấu "đã biết"
export function placementRows(
  known: string[],
  s: CourseState,
  now: Date,
  uuid?: () => string,
  answers?: Record<string, boolean>,
): { rows: PushRow[]; known: string[]; skippedExercises: number } {
  const valid = [...new Set(known)].filter((c) => TRACK.concepts.some((x) => x.slug === c))
  const row = attemptRow(
    {
      module: PLACEMENT_MODULE,
      contentRef: 'placement',
      title: 'Java placement',
      score: TRACK.concepts.length ? valid.length / TRACK.concepts.length : 0,
      durationSec: 0,
      details: { known: valid, answers },
    },
    now,
    uuid,
  )
  const mastered = new Set(valid)
  for (const e of TRACK.exercises) if (s.done.has(e.slug)) for (const c of e.concepts) mastered.add(c)
  const skippedExercises = TRACK.exercises.filter((e) => exerciseStatus(e, mastered, s.done) === 'known').length
  return { rows: [row], known: valid, skippedExercises }
}

// Tách hướng dẫn thành phần mở đầu và từng task "## n. tiêu đề" (như renderer/components/Markdown.splitTasks)
export function splitTasks(md: string): { intro: string; tasks: Map<number, string> } {
  const tasks = new Map<number, string>()
  const parts = md.split(/^(?=## \d+\.)/m)
  const intro = /^## \d+\./.test(parts[0] ?? '') ? '' : (parts.shift() ?? '')
  for (const p of parts) {
    const m = /^## (\d+)\.[^\n]*\n?([\s\S]*)$/.exec(p)
    if (m) tasks.set(Number(m[1]), (m[2] ?? '').trim())
  }
  return { intro: intro.replace(/^# [^\n]*\n/, '').trim(), tasks }
}

// Tên file ngắn (bỏ thư mục)
export const baseName = (p: string) => p.split('/').pop() ?? p
