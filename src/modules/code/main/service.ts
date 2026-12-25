import { answer } from '@shared/evidence'
import { attemptDetails, recordEvidence } from '../../../main/kernel/learner/evidence'
// Logic của mode Code: track Exercism, bản nháp, chấm JUnit, hoàn thành, xếp lớp và AI
import path from 'node:path'
import { levelFromXp } from '@core/game'
import { localDateKey } from '@core/dates'
import type { Reward } from '@shared/types'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import {
  depths,
  exerciseStatus,
  type ExerciseCard,
  type ExerciseView,
  type GradeView,
  type PlacementResult,
  type PlacementView,
  type PracticeCard,
  type PracticeExercise,
  type TaskResult,
  type TrackExercise,
  type TrackFile,
  type TrackOverview,
  type TrackProgress,
} from '../shared/track'
import type { CodeExplanation, JavaRuntimeStatus, RunResult } from '../shared/types'
import { CERT_MODULE } from './cert'
import { PRACTICE, PRACTICE_VI, probeFor, TRACK, TRACK_VI } from './content'
import { grade } from './junit'
import { codeExplainPrompt } from './prompts'
import { runJava } from './runner'
import { JavaRuntime, type JavaRuntimeDeps } from './runtime'

export const MODULE = 'code'
export const PLACEMENT_MODULE = 'code-placement'
// XP khi hoàn thành bài: theo từng task, cộng thưởng cả bài
export const XP_PER_TASK = 15
export const XP_BONUS = 25
// XP bài luyện (mọi test đạt): mức cơ bản, bài khó thêm nhiều hơn
export const practiceXp = (difficulty: number) => 10 + 5 * difficulty
export const PRACTICE_TASK_TITLE = 'Vượt qua tất cả các test'

const PRACTICE_BY_SLUG = new Map(PRACTICE.map((p) => [p.slug, p]))

// Bài luyện dưới dạng bài khái niệm (một task: đạt mọi test)
function practiceAsTrack(p: PracticeExercise): TrackExercise {
  return {
    slug: p.slug,
    name: p.name,
    uuid: p.uuid,
    blurb: p.blurb,
    concepts: p.practices,
    prerequisites: p.prerequisites,
    tasks: [{ id: 1, title: 'Make all tests pass' }],
    docs: { introduction: '', instructions: p.instructions, hints: { general: '', tasks: {} } },
    files: p.files,
    authors: [],
    forkedFrom: [],
  }
}

// Bài luyện tùy chọn: mở khi đủ khái niệm tiên quyết, không bao giờ tính là "đã biết"
function practiceStatus(p: PracticeExercise, mastered: Set<string>, done: Set<string>): PracticeCard['status'] {
  if (done.has(p.slug)) return 'done'
  return p.prerequisites.every((c) => mastered.has(c)) ? 'open' : 'locked'
}

const NOT_READY = 'Chưa có Java để chạy chương trình. Vào trang Lập trình và bấm "Cài Java" (chỉ cần làm một lần).'

interface Attempt {
  content_ref: string
  details: string | null
}

const parse = <T>(s: string | null, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback
  } catch {
    return fallback
  }
}

export interface CodeServiceOptions extends Partial<JavaRuntimeDeps> {
  // Thư mục chứa các jar JUnit / AssertJ (resources/java-lib)
  libDir?: string
}

// Dịch vụ của mode Code: track, bản nháp, chấm bài, XP, xếp lớp, AI
export class CodeService {
  readonly runtime: JavaRuntime
  private readonly libDir: string

  constructor(
    private readonly k: Kernel,
    opts: CodeServiceOptions = {},
  ) {
    const { libDir, ...runtimeDeps } = opts
    this.runtime = new JavaRuntime({ dir: path.join(k.paths.userData, 'runtimes'), log: k.log, ...runtimeDeps })
    this.libDir = libDir ?? k.paths.javaLibDir ?? path.resolve(__dirname, '../../../../resources/java-lib')
  }

  private get workRoot() {
    return path.join(this.k.paths.userData, 'runtimes', 'tmp')
  }

  // Nội dung
  private exerciseOrThrow(slug: string): TrackExercise {
    const e = TRACK.exercises.find((x) => x.slug === slug)
    if (e) return e
    const p = PRACTICE_BY_SLUG.get(slug)
    if (p) return practiceAsTrack(p)
    throw new UserError('not_found', 'Không tìm thấy bài này.')
  }

  // Tên hiển thị của một khái niệm
  private conceptName(slug: string): string {
    return TRACK_VI.concepts[slug]?.name ?? TRACK.concepts.find((c) => c.slug === slug)?.name ?? slug
  }

  private nameOf(e: { slug: string; name: string }): string {
    return TRACK_VI.exercises[e.slug]?.name ?? PRACTICE_VI.exercises[e.slug]?.name ?? e.name
  }

  // Tiến độ
  private state() {
    const done = new Set<string>()
    const best = new Map<string, Set<number>>()
    let xp = 0
    const rows = this.k.db.all<Attempt>(
      'SELECT content_ref, details FROM lesson_attempts WHERE module = ? ORDER BY created_at, id',
      [MODULE],
    )
    for (const a of rows) {
      const d = parse<{ passed?: number[]; xp?: number; complete?: boolean }>(a.details, {})
      const set = best.get(a.content_ref) ?? new Set<number>()
      for (const t of d.passed ?? []) set.add(t)
      best.set(a.content_ref, set)
      if (d.complete) done.add(a.content_ref)
      xp += Number(d.xp ?? 0)
    }
    // Luyện thi chứng chỉ cũng tính XP lập trình
    for (const r of this.k.db.all<{ details: string | null }>('SELECT details FROM lesson_attempts WHERE module = ?', [
      CERT_MODULE,
    ]))
      xp += Number(parse<{ xp?: number }>(r.details, {}).xp ?? 0)
    const placement = this.placementKnown()
    const mastered = new Set<string>(placement ?? [])
    for (const e of TRACK.exercises) if (done.has(e.slug)) for (const c of e.concepts) mastered.add(c)
    return { done, best, xp, mastered, placementDone: placement !== null }
  }

  // Khái niệm lần xếp lớp gần nhất cho là đã biết, hoặc null nếu chưa xếp lớp
  private placementKnown(): string[] | null {
    const row = this.k.db.get<{ details: string | null }>(
      'SELECT details FROM lesson_attempts WHERE module = ? ORDER BY created_at DESC, id DESC LIMIT 1',
      [PLACEMENT_MODULE],
    )
    return row ? (parse<{ known?: string[] }>(row.details, {}).known ?? []) : null
  }

  // Tiến độ toàn track
  progress(): TrackProgress {
    const s = this.state()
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

  // Bài luyện mở kế tiếp, chưa xong, sau `after` theo thứ tự độ khó
  private nextPractice(mastered: Set<string>, done: Set<string>, after: string): { slug: string; name: string } | null {
    const start = PRACTICE.findIndex((p) => p.slug === after) + 1
    const order = [...PRACTICE.slice(start), ...PRACTICE.slice(0, start)]
    const n = order.find((p) => p.slug !== after && practiceStatus(p, mastered, done) === 'open')
    return n ? { slug: n.slug, name: this.nameOf(n) } : null
  }

  // Bài mở đầu tiên theo thứ tự track (sau `after`, vòng lại đầu)
  private nextOpen(mastered: Set<string>, done: Set<string>, after?: string): { slug: string; name: string } | null {
    const list = TRACK.exercises
    const start = after ? list.findIndex((e) => e.slug === after) + 1 : 0
    const order = [...list.slice(start), ...list.slice(0, start)]
    const n = order.find((e) => e.slug !== after && exerciseStatus(e, mastered, done) === 'open')
    return n ? { slug: n.slug, name: this.nameOf(n) } : null
  }

  // Bản đồ track: thẻ từng bài kèm trạng thái mở/khóa
  overview(): TrackOverview {
    const s = this.state()
    const depth = depths(TRACK)
    const exercises: ExerciseCard[] = TRACK.exercises.map((e) => ({
      slug: e.slug,
      name: this.nameOf(e),
      nameEn: e.name,
      blurb: TRACK_VI.exercises[e.slug]?.blurb ?? e.blurb,
      depth: depth.get(e.slug) ?? 0,
      concepts: e.concepts.map((c) => ({ slug: c, name: this.conceptName(c) })),
      status: exerciseStatus(e, s.mastered, s.done),
      tasks: e.tasks.length,
      bestTasks: s.best.get(e.slug)?.size ?? 0,
    }))
    const practice: PracticeCard[] = PRACTICE.map((p) => ({
      slug: p.slug,
      name: this.nameOf(p),
      nameEn: p.name,
      blurb: PRACTICE_VI.exercises[p.slug]?.blurb ?? p.blurb,
      difficulty: p.difficulty,
      concepts: p.practices.map((c) => ({ slug: c, name: this.conceptName(c) })),
      status: practiceStatus(p, s.mastered, s.done),
    }))
    return {
      exercises,
      practice,
      next: this.nextOpen(s.mastered, s.done),
      progress: this.progress(),
      placementDone: s.placementDone,
      runtime: this.runtime.status(),
      aiAvailable: this.k.ai.isAvailable(),
      source: TRACK.source,
    }
  }

  // Bản nháp đã lưu của một bài, hoặc null
  private draft(slug: string): TrackFile[] | null {
    const row = this.k.db.get<{ files: string }>('SELECT files FROM code_drafts WHERE slug = ?', [slug])
    return row ? parse<TrackFile[] | null>(row.files, null) : null
  }

  // Chi tiết một bài: bài học, task, file và kết quả đã có
  exercise(slug: string): ExerciseView {
    const e = this.exerciseOrThrow(slug)
    const s = this.state()
    const practice = PRACTICE_BY_SLUG.get(slug)
    const vi = TRACK_VI.exercises[slug]
    const pvi = PRACTICE_VI.exercises[slug]
    const starter = e.files.solution
    const saved = this.draft(slug)
    // Bản nháp chỉ dùng khi có đúng các file như bản khởi đầu (track có thể đã đổi)
    const files =
      saved && saved.length === starter.length && starter.every((f) => saved.some((d) => d.path === f.path))
        ? starter.map((f) => saved.find((d) => d.path === f.path) as TrackFile)
        : starter
    const done = new Set([...s.done, slug])
    if (practice)
      return {
        kind: 'practice',
        difficulty: practice.difficulty,
        slug,
        name: this.nameOf(e),
        nameEn: e.name,
        blurb: pvi?.blurb ?? e.blurb,
        concepts: e.concepts.map((c) => ({ slug: c, name: this.conceptName(c) })),
        status: practiceStatus(practice, s.mastered, s.done),
        docs: pvi ? { ...e.docs, instructions: pvi.instructions } : e.docs,
        docsEn: e.docs,
        translated: !!pvi,
        tasks: [{ id: 1, title: PRACTICE_TASK_TITLE }],
        files,
        starter,
        readonly: e.files.editor,
        passedTasks: [...(s.best.get(slug) ?? [])].sort((a, b) => a - b),
        next: this.nextPractice(s.mastered, done, slug),
        runtime: this.runtime.status(),
        aiAvailable: this.k.ai.isAvailable(),
      }
    return {
      kind: 'concept',
      difficulty: null,
      slug,
      name: this.nameOf(e),
      nameEn: e.name,
      blurb: vi?.blurb ?? e.blurb,
      concepts: e.concepts.map((c) => ({ slug: c, name: this.conceptName(c) })),
      status: exerciseStatus(e, s.mastered, s.done),
      docs: vi ? { introduction: vi.introduction, instructions: vi.instructions, hints: vi.hints } : e.docs,
      docsEn: e.docs,
      translated: !!vi,
      tasks: vi?.tasks?.length === e.tasks.length ? vi.tasks : e.tasks,
      files,
      starter,
      readonly: e.files.editor,
      passedTasks: [...(s.best.get(slug) ?? [])].sort((a, b) => a - b),
      next: this.nextOpen(s.mastered, done, slug),
      runtime: this.runtime.status(),
      aiAvailable: this.k.ai.isAvailable(),
    }
  }

  // Chỉ nhận file lời giải của bài; phần còn lại lấy từ track đóng gói
  private solutionFiles(e: TrackExercise, files: TrackFile[]): TrackFile[] {
    return e.files.solution.map((f) => {
      const given = files.find((x) => x.path === f.path)
      return { path: f.path, content: given ? given.content : f.content }
    })
  }

  // Lưu bản nháp của người học
  saveDraft(slug: string, files: TrackFile[]): null {
    const e = this.exerciseOrThrow(slug)
    this.k.db.run(
      `INSERT INTO code_drafts(slug, files, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET files = excluded.files, updated_at = excluded.updated_at`,
      [slug, JSON.stringify(this.solutionFiles(e, files)), this.k.now().toISOString()],
    )
    return null
  }

  // Xóa bản nháp và trả về file khởi đầu
  resetDraft(slug: string): TrackFile[] {
    const e = this.exerciseOrThrow(slug)
    this.k.db.run('DELETE FROM code_drafts WHERE slug = ?', [slug])
    return e.files.solution
  }

  // Runtime và chạy mã
  runtimeStatus(refresh = false): Promise<JavaRuntimeStatus> {
    return this.runtime.detect(refresh)
  }

  // Bắt đầu cài runtime Java
  installRuntime(): JavaRuntimeStatus {
    void this.runtime.install()
    return this.runtime.status()
  }

  // Đường dẫn java đang dùng được, báo lỗi nếu chưa có
  private async java(): Promise<string> {
    await this.runtime.detect()
    const java = this.runtime.javaPath()
    if (!java) throw new UserError('java_missing', NOT_READY)
    return java
  }

  // Chạy một chương trình Java đơn file
  async run(code: string, stdin?: string): Promise<RunResult> {
    return runJava(await this.java(), code, { stdin, workRoot: this.workRoot })
  }

  // Biên dịch và chấm theo từng task
  async grade(slug: string, files: TrackFile[], durationSec = 0): Promise<GradeView> {
    const e = this.exerciseOrThrow(slug)
    const java = await this.java()
    const solution = this.solutionFiles(e, files)
    this.saveDraft(slug, solution)
    const res = await grade(
      java,
      this.libDir,
      [...solution, ...e.files.editor, ...e.files.tests, ...e.files.helpers],
      e.files.tests.map((t) => path.basename(t.path, '.java')),
      { workRoot: this.workRoot },
    )
    const practice = PRACTICE_BY_SLUG.get(slug)
    const tasksVi = practice ? [{ id: 1, title: PRACTICE_TASK_TITLE }] : TRACK_VI.exercises[slug]?.tasks
    // Bài luyện không gắn tag task: mọi test thuộc về task duy nhất
    const taskOf = (x: { task: number | null }) => (practice ? 1 : x.task)
    const tasks: TaskResult[] = e.tasks.map((t) => {
      const tests = res.tests.filter((x) => taskOf(x) === t.id)
      return {
        id: t.id,
        title: tasksVi?.find((v) => v.id === t.id)?.title ?? t.title,
        passed: res.compiled && tests.length > 0 && tests.every((x) => x.passed),
        tests: tests.map((x) => ({ name: x.name, passed: x.passed, message: x.message })),
      }
    })
    const other = res.tests
      .filter((x) => {
        const t = taskOf(x)
        return t === null || !e.tasks.some((k) => k.id === t)
      })
      .map((x) => ({ name: x.name, passed: x.passed, message: x.message }))
    const allPassed = res.compiled && !res.timedOut && res.tests.length > 0 && res.tests.every((x) => x.passed)
    const passed = tasks.filter((t) => t.passed).map((t) => t.id)

    let completed: GradeView['completed'] = null
    if (res.compiled) {
      const before = this.state()
      const firstCompletion = allPassed && !before.done.has(slug)
      const xp = !firstCompletion
        ? 0
        : practice
          ? practiceXp(practice.difficulty)
          : XP_PER_TASK * e.tasks.length + XP_BONUS
      this.k.db.transaction(() => {
        const at = this.k.now().toISOString()
        for (const task of tasks) {
          if (task.tests.length)
            recordEvidence(
              this.k.db,
              at,
              answer(
                'java',
                'java',
                'test',
                slug + ':' + task.id,
                'java:' + (e.concepts[0] ?? slug),
                Number(task.passed),
                'junit',
                'code',
              ),
            )
        }
        this.k.db.run(
          `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            MODULE,
            slug,
            e.name,
            e.tasks.length ? passed.length / e.tasks.length : allPassed ? 1 : 0,
            Math.round(durationSec),
            JSON.stringify({ passed, complete: allPassed, xp }),
            at,
          ],
        )
      })
      if (firstCompletion) {
        const reward = this.logActivity(e, durationSec, before.xp, xp)
        const after = this.state()
        const next = practice
          ? this.nextPractice(after.mastered, after.done, slug)
          : this.nextOpen(after.mastered, after.done, slug)
        completed = { reward, xp, next }
      }
    }
    return {
      compiled: res.compiled,
      compileErrors: res.compileErrors,
      tasks,
      other,
      allPassed,
      timedOut: res.timedOut,
      output: res.output,
      ms: res.ms,
      completed,
    }
  }

  // Lập trình có XP riêng; ngày vẫn tính vào streak chung qua một dòng activity_log
  private logActivity(e: TrackExercise, durationSec: number, xpBefore: number, xp: number): Reward {
    const now = this.k.now()
    const minutes = Math.max(1, Math.min(120, durationSec / 60 || e.tasks.length * 3))
    this.k.db.run(
      `INSERT INTO activity_log(module, action, title, ref, skill, minutes, xp, date, created_at, score)
       VALUES (?, 'code_exercise', ?, ?, NULL, ?, 0, ?, ?, 1)`,
      [MODULE, `Java: ${e.name}`.slice(0, 200), e.slug, minutes, localDateKey(now), now.toISOString()],
    )
    const before = levelFromXp(xpBefore).level
    const after = levelFromXp(xpBefore + xp).level
    return { xpGained: xp, levelUp: after > before ? after : null, questsCompleted: [], achievementsUnlocked: [] }
  }

  // Xếp lớp
  placement(): PlacementView {
    const probes = TRACK.concepts.flatMap((c) => {
      const p = probeFor(c.slug)
      return p ? [{ concept: c.slug, conceptName: this.conceptName(c.slug), ...p }] : []
    })
    return {
      probes,
      probeable: probes.map((p) => p.concept),
      graph: TRACK.exercises.map((e) => ({ slug: e.slug, concepts: e.concepts, prerequisites: e.prerequisites })),
    }
  }

  // Lưu kết quả xếp lớp: các khái niệm đã biết
  finishPlacement(known: string[], answers?: Record<string, boolean>): PlacementResult {
    const valid = [...new Set(known)].filter((c) => TRACK.concepts.some((x) => x.slug === c))
    this.k.db.run(
      `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
       VALUES (?, 'placement', 'Java placement', ?, 0, ?, ?)`,
      [
        PLACEMENT_MODULE,
        TRACK.concepts.length ? valid.length / TRACK.concepts.length : 0,
        attemptDetails(this.k.db, PLACEMENT_MODULE, 'placement', { known: valid, answers }),
        this.k.now().toISOString(),
      ],
    )
    const s = this.state()
    const skippedExercises = TRACK.exercises.filter((e) => exerciseStatus(e, s.mastered, s.done) === 'known').length
    return { known: valid, skippedExercises }
  }

  // AI
  async explain(input: { slug: string; code: string; problem: string }): Promise<CodeExplanation> {
    const e = this.exerciseOrThrow(input.slug)
    const vi = TRACK_VI.exercises[input.slug] ?? PRACTICE_VI.exercises[input.slug]
    const res = await this.k.ai.run(codeExplainPrompt, {
      lessonTitle: this.nameOf(e),
      task: (vi?.instructions ?? e.docs.instructions).slice(0, 3000),
      code: input.code,
      problem: input.problem,
    })
    return { ...res.data, provider: res.provider }
  }
}
