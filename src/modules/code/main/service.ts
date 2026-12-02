// Code module business logic: course progress, running and checking programs, lesson completion (XP, synced
// attempts), saving IT terms and the AI error explainer. Free of Electron imports so it runs under Vitest.
import path from 'node:path'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import { isPractice, lessonScore, outputsMatch } from '../shared/check'
import { COURSE } from '../shared/course'
import type {
  CheckResult,
  CodeChapterView,
  CodeExplanation,
  CodeLesson,
  CodeLessonCard,
  CodeLessonView,
  CodeOverview,
  CompleteResult,
  JavaRuntimeStatus,
  RunResult,
  StepResult,
  TestOutcome,
} from '../shared/types'
import { codeExplainPrompt } from './prompts'
import { runJava } from './runner'
import { JavaRuntime, type JavaRuntimeDeps } from './runtime'

export const MODULE = 'code'

interface Best {
  best: number
  attempts: number
}

const NOT_READY = 'Chưa có Java để chạy chương trình. Vào trang Lập trình và bấm "Cài Java" (chỉ cần làm một lần).'

export class CodeService {
  readonly runtime: JavaRuntime

  constructor(
    private readonly k: Kernel,
    runtimeDeps: Partial<JavaRuntimeDeps> = {},
  ) {
    this.runtime = new JavaRuntime({ dir: path.join(k.paths.userData, 'runtimes'), log: k.log, ...runtimeDeps })
  }

  private get workRoot() {
    return path.join(this.k.paths.userData, 'runtimes', 'tmp')
  }

  // ---------- progress ----------
  private bests(): Map<string, Best> {
    const rows = this.k.db.all<{ content_ref: string; best: number; n: number }>(
      `SELECT content_ref, MAX(COALESCE(score, 0)) AS best, COUNT(*) AS n FROM lesson_attempts
       WHERE module = ? GROUP BY content_ref`,
      [MODULE],
    )
    return new Map(rows.map((r) => [r.content_ref, { best: Number(r.best), attempts: Number(r.n) }]))
  }

  private allLessons(): { lesson: CodeLesson; chapterIndex: number }[] {
    return COURSE.flatMap((ch, chapterIndex) => ch.lessons.map((lesson) => ({ lesson, chapterIndex })))
  }

  private lessonOrThrow(id: string): CodeLesson {
    const l = this.allLessons().find((x) => x.lesson.id === id)?.lesson
    if (!l) throw new UserError('not_found', 'Không tìm thấy bài học này.')
    return l
  }

  private nextAfter(id: string): { id: string; title: string } | null {
    const all = this.allLessons()
    const i = all.findIndex((x) => x.lesson.id === id)
    const n = i >= 0 ? all[i + 1]?.lesson : undefined
    return n ? { id: n.id, title: n.title } : null
  }

  overview(): CodeOverview {
    const bests = this.bests()
    let previousDone = true
    let next: { id: string; title: string } | null = null
    const chapters: CodeChapterView[] = COURSE.map((ch) => {
      const lessons: CodeLessonCard[] = ch.lessons.map((l) => {
        const b = bests.get(l.id)
        // A lesson opens when the one before it is done; done lessons stay open for review.
        const status = b ? 'done' : previousDone ? 'new' : 'locked'
        if (!b && previousDone && !next) next = { id: l.id, title: l.title }
        previousDone = !!b
        return {
          id: l.id,
          title: l.title,
          titleEn: l.titleEn,
          summary: l.summary,
          minutes: l.minutes,
          project: !!l.project,
          status,
          best: b?.best ?? null,
          attempts: b?.attempts ?? 0,
        }
      })
      return {
        id: ch.id,
        order: ch.order,
        title: ch.title,
        titleEn: ch.titleEn,
        exam: ch.exam,
        summary: ch.summary,
        lessons,
        done: lessons.filter((l) => l.status === 'done').length,
      }
    })
    const total = chapters.reduce((n, c) => n + c.lessons.length, 0)
    const done = chapters.reduce((n, c) => n + c.done, 0)
    return {
      chapters,
      totals: { lessons: total, done },
      next,
      runtime: this.runtime.status(),
      aiAvailable: this.k.ai.isAvailable(),
    }
  }

  lesson(id: string): CodeLessonView {
    const all = this.allLessons()
    const i = all.findIndex((x) => x.lesson.id === id)
    const entry = all[i]
    if (!entry) throw new UserError('not_found', 'Không tìm thấy bài học này.')
    const ch = COURSE[entry.chapterIndex]
    if (!ch) throw new UserError('not_found', 'Không tìm thấy chương học này.')
    return {
      lesson: entry.lesson,
      chapter: { id: ch.id, title: ch.title, order: ch.order },
      index: ch.lessons.indexOf(entry.lesson),
      count: ch.lessons.length,
      best: this.bests().get(id)?.best ?? null,
      next: this.nextAfter(id),
      runtime: this.runtime.status(),
      aiAvailable: this.k.ai.isAvailable(),
    }
  }

  // ---------- runtime & running ----------
  runtimeStatus(refresh = false): Promise<JavaRuntimeStatus> {
    return this.runtime.detect(refresh)
  }

  installRuntime(): JavaRuntimeStatus {
    void this.runtime.install()
    return this.runtime.status()
  }

  private async java(): Promise<string> {
    await this.runtime.detect()
    const java = this.runtime.javaPath()
    if (!java) throw new UserError('java_missing', NOT_READY)
    return java
  }

  async run(code: string, stdin?: string): Promise<RunResult> {
    return runJava(await this.java(), code, { stdin, workRoot: this.workRoot })
  }

  async check(lessonId: string, stepId: string, code: string): Promise<CheckResult> {
    const step = this.lessonOrThrow(lessonId).steps.find((s) => s.id === stepId)
    if (!step || (step.kind !== 'fix' && step.kind !== 'write'))
      throw new UserError('invalid_input', 'Bước này không có phần chạy kiểm tra.')
    const java = await this.java()
    const tests =
      step.kind === 'fix'
        ? [{ stdin: step.stdin ?? '', output: step.expectedOutput, hidden: false }]
        : step.tests.map((t) => ({ stdin: t.stdin ?? '', output: t.output, hidden: !!t.hidden }))
    const outcomes: TestOutcome[] = []
    let first: RunResult | null = null
    for (const t of tests) {
      const run = await runJava(java, code, { stdin: t.stdin, workRoot: this.workRoot })
      first ??= run
      outcomes.push({
        passed: run.ok && outputsMatch(t.output, run.stdout),
        stdin: t.stdin,
        expected: t.output,
        actual: run.stdout,
        hidden: t.hidden,
      })
      // A program that does not compile fails every test the same way: no need to run the others.
      if (run.compileErrors.length || run.timedOut) break
    }
    const run = first as RunResult
    return { passed: outcomes.length === tests.length && outcomes.every((o) => o.passed), run, tests: outcomes }
  }

  // ---------- completion ----------
  complete(input: { lessonId: string; durationSec: number; steps: StepResult[] }): CompleteResult {
    const lesson = this.lessonOrThrow(input.lessonId)
    const practiceIds = new Set(lesson.steps.filter(isPractice).map((s) => s.id))
    const firstTry = new Set(
      input.steps.filter((s) => s.firstTry && s.solved && practiceIds.has(s.stepId)).map((s) => s.stepId),
    )
    const score = Math.round(lessonScore(lesson, firstTry) * 100) / 100
    const prev = this.bests().get(lesson.id)
    const durationSec = Math.round(input.durationSec)
    this.k.db.run(
      `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        MODULE,
        lesson.id,
        lesson.title,
        score,
        durationSec,
        JSON.stringify({
          firstTry: [...firstTry],
          solved: input.steps.filter((s) => s.solved).map((s) => s.stepId),
          practice: practiceIds.size,
        }),
        this.k.now().toISOString(),
      ],
    )
    const minutes = Math.max(1, Math.min(60, durationSec ? durationSec / 60 : lesson.minutes))
    const reward = this.k.progress.record({
      type: 'lesson_completed',
      module: MODULE,
      minutes,
      score,
      ref: lesson.id,
      title: `Java: ${lesson.title}`,
      // Repeating a lesson for practice is welcome but earns a small amount, so XP reflects new learning.
      xpOverride: prev ? 5 : undefined,
    })
    return {
      lessonId: lesson.id,
      score,
      best: Math.max(prev?.best ?? 0, score),
      firstTime: !prev,
      reward,
      next: this.nextAfter(lesson.id),
    }
  }

  saveTerms(lessonId: string): { saved: number; total: number } {
    const lesson = this.lessonOrThrow(lessonId)
    let saved = 0
    for (const t of lesson.terms) {
      const res = this.k.vocab.save({
        word: t.en,
        meaningVi: t.vi,
        context: `Java – ${lesson.titleEn}${t.note ? ` (${t.note})` : ''}`,
        sourceModule: 'manual',
      })
      if (res.created) saved++
    }
    return { saved, total: lesson.terms.length }
  }

  async explain(input: { lessonId: string; stepId?: string; code: string; problem: string }): Promise<CodeExplanation> {
    const lesson = this.lessonOrThrow(input.lessonId)
    const step = input.stepId ? lesson.steps.find((s) => s.id === input.stepId) : undefined
    const task = step && 'prompt' in step ? step.prompt : ''
    const res = await this.k.ai.run(codeExplainPrompt, {
      lessonTitle: lesson.title,
      task,
      code: input.code,
      problem: input.problem,
    })
    return { ...res.data, provider: res.provider }
  }
}
