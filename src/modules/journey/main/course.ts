import { unitAnswers } from '@shared/evidence'
import { recordEvidence } from '../../../main/kernel/learner/evidence'
// Lộ trình khóa học từ giáo trình Sprigo (MIT); hoàn thành bài lưu trong lesson_attempts
import packJson from '@content/packs/sprigo-en-syllabus/pack.json'
import syllabusJson from '@content/packs/sprigo-en-syllabus/syllabus.json'
import checks from '@content/lesson-checks.json'
import type { Cefr } from '@shared/content'
import {
  PackMetaSchema,
  SyllabusPackSchema,
  type PackMeta,
  type SyllabusLesson,
  type SyllabusPack,
} from '@shared/packs'
import type { Reward } from '@shared/types'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import { relatedGrammarTopics } from './logic'
import { CEFR_LEVELS } from '@shared/content'
import type {
  CourseLessonDetail,
  CourseLessonStatus,
  CourseOverview,
  LessonCompleteResult,
  SaveWordsResult,
  UnitTestResult,
  UnitTestView,
} from '../contract'
import { nextCefr } from '@core/cefr'
import {
  buildUnitTest,
  isBelow,
  LEVEL_TEST_SIZE,
  LEVEL_TEST_VOCAB,
  UNIT_TEST_PASS,
  type UnitTestQuestion,
} from './unitTest'

// Tên module của lần thi unit trong lesson_attempts
export const UNIT_TEST_MODULE = 'journey-unit-test'

export const COURSE_ATTRIBUTION = 'Course outline adapted from Sprigo (MIT)'

interface Located {
  lesson: SyllabusLesson
  levelIndex: number
  unitIndex: number
  flatIndex: number
}

// Dịch vụ khóa học: tiến độ bài, thi vượt unit, kiểm tra cuối cấp
export class CourseService {
  private syllabus: SyllabusPack | null = null
  private meta: PackMeta | null = null
  private flat: Located[] = []

  constructor(
    private readonly k: Kernel,
    private readonly sources: { syllabus: unknown; meta: unknown } = { syllabus: syllabusJson, meta: packJson },
  ) {}

  // Nạp giáo trình từ gói nội dung
  private load(): SyllabusPack {
    if (this.syllabus) return this.syllabus
    const parsed = SyllabusPackSchema.safeParse(this.sources.syllabus)
    if (!parsed.success) {
      this.k.log.error(`journey: syllabus pack invalid: ${parsed.error.issues[0]?.message ?? 'unknown'}`)
      throw new UserError(
        'content_invalid',
        'Dữ liệu khóa học bị lỗi. Hãy cài lại ứng dụng hoặc xem nhật ký trong Cài đặt → Chẩn đoán.',
      )
    }
    const meta = PackMetaSchema.safeParse(this.sources.meta)
    this.meta = meta.success ? meta.data : null
    this.syllabus = parsed.data
    this.flat = []
    parsed.data.forEach((level, levelIndex) =>
      level.units.forEach((unit, unitIndex) =>
        unit.lessons.forEach((lesson) =>
          this.flat.push({ lesson, levelIndex, unitIndex, flatIndex: this.flat.length }),
        ),
      ),
    )
    return parsed.data
  }

  // Bài đã hoàn thành
  private completedMap(): Map<string, string> {
    const rows = this.k.db.all<{ content_ref: string; at: string }>(
      `SELECT content_ref, MIN(created_at) AS at FROM lesson_attempts
       WHERE module = 'journey' AND content_ref IS NOT NULL GROUP BY content_ref`,
    )
    return new Map(rows.map((r) => [r.content_ref, r.at]))
  }

  // Các bài đã qua bằng bài thi unit
  private testedOut(): Set<string> {
    return new Set(
      this.k.db
        .all<{ content_ref: string; details: string | null }>(
          "SELECT content_ref, details FROM lesson_attempts WHERE module = 'journey'",
        )
        .filter((r) => {
          try {
            return (JSON.parse(r.details ?? '{}') as { kind?: string }).kind === 'test-out'
          } catch {
            return false
          }
        })
        .map((r) => r.content_ref),
    )
  }

  // Trình độ của bài xếp lớp gần nhất
  private placedLevel(): Cefr | null {
    return (
      this.k.db.value<Cefr>(
        'SELECT overall_cefr FROM assessments WHERE completed_at IS NOT NULL ORDER BY completed_at DESC, id DESC LIMIT 1',
      ) ?? null
    )
  }

  // Trạng thái của bài: done, tested-out, placed, todo
  private statusOf(
    id: string,
    cefr: Cefr,
    done: Map<string, string>,
    tested: Set<string>,
    placed: Cefr | null,
  ): CourseLessonStatus {
    if (tested.has(id)) return 'tested-out'
    if (done.has(id)) return 'done'
    if (placed && isBelow(CEFR_LEVELS, cefr, placed)) return 'placed'
    return 'todo'
  }

  // Tổng quan khóa học theo cấp và unit
  overview(): CourseOverview {
    const syllabus = this.load()
    const done = this.completedMap()
    const tested = this.testedOut()
    const placed = this.placedLevel()
    const levels = syllabus.map((level) => {
      const units = level.units.map((u) => {
        const lessons = u.lessons.map((l) => {
          const status = this.statusOf(l.id, l.cefr, done, tested, placed)
          return {
            id: l.id,
            order: l.order,
            title: l.title,
            description: l.description,
            completed: status !== 'todo',
            status,
          }
        })
        return {
          id: u.id,
          order: u.order,
          cefr: u.cefr,
          title: u.title,
          description: u.description,
          icon: u.icon,
          lessons,
          completed: lessons.filter((l) => l.completed).length,
          total: lessons.length,
          testable: lessons.some((l) => l.status === 'todo'),
        }
      })
      return {
        cefr: level.cefr,
        title: level.title,
        canDo: level.canDo,
        checkpoint: level.checkpoint?.title ?? null,
        units,
        completed: units.reduce((n, u) => n + u.completed, 0),
        total: units.reduce((n, u) => n + u.total, 0),
        placed: !!placed && isBelow(CEFR_LEVELS, level.cefr, placed),
      }
    })
    return {
      attribution: COURSE_ATTRIBUTION,
      sourceUrl: this.meta?.source ?? 'https://github.com/ozerozdas/sprigo',
      license: this.meta?.license ?? 'MIT',
      recommendedLevel: this.k.learner.overallCefr(),
      placedLevel: placed,
      levels,
      completed: levels.reduce((n, l) => n + l.completed, 0),
      total: levels.reduce((n, l) => n + l.total, 0),
    }
  }

  // Tìm bài trong giáo trình
  private locate(id: string): Located {
    this.load()
    const found = this.flat.find((f) => f.lesson.id === id)
    if (!found) throw new UserError('not_found', 'Không tìm thấy bài học này trong khóa học.')
    return found
  }

  // Chi tiết một bài kèm bài kế
  lesson(id: string): CourseLessonDetail {
    const syllabus = this.load()
    const loc = this.locate(id)
    const level = syllabus[loc.levelIndex] as SyllabusPack[number]
    const unit = level.units[loc.unitIndex] as SyllabusPack[number]['units'][number]
    const l = loc.lesson
    const completedAt = this.completedMap().get(l.id) ?? null
    const vocabulary = l.vocabulary.map((word) => {
      const hit = this.k.content.lookup(word)
      return {
        word,
        ipa: hit?.entry.ipa ?? null,
        meaningVi: hit?.entry.meaningVi ?? null,
        saved: this.k.vocab.findByWord(word) !== null,
      }
    })
    return {
      id: l.id,
      checks: checks.filter((q) => q.lessonId === l.id),
      cefr: l.cefr,
      title: l.title,
      description: l.description,
      order: l.order,
      unit: { id: unit.id, title: unit.title, icon: unit.icon, lessonCount: unit.lessons.length },
      levelTitle: level.title,
      canDo: level.canDo,
      grammar: l.grammar,
      vocabulary,
      activities: l.activities.map((a) => ({
        type: a.type,
        count: a.count,
        ...(a.scenario ? { scenario: a.scenario } : {}),
        ...(a.goal ? { goal: a.goal } : {}),
      })),
      completed: completedAt !== null,
      completedAt,
      prevId: this.flat[loc.flatIndex - 1]?.lesson.id ?? null,
      nextId: this.flat[loc.flatIndex + 1]?.lesson.id ?? null,
      relatedGrammar: relatedGrammarTopics(l, this.k.content.grammar()).map((g) => ({
        id: g.id,
        title: g.title,
        cefr: g.cefr as Cefr,
      })),
    }
  }

  // Hoàn thành bài: ghi nhận, XP, đưa từ vào kho từ
  complete(id: string, completed: boolean): LessonCompleteResult {
    const { lesson } = this.locate(id)
    const already = this.completedMap().has(id)
    let reward: Reward | null = null
    if (completed && !already) {
      // tối đa 15 phút để ngày còn chỗ luyện tập cạnh bài khóa học
      const minutes = Math.max(
        5,
        Math.min(
          25,
          lesson.activities.reduce((n, a) => n + a.count, 0),
        ),
      )
      this.k.db.run(
        `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
         VALUES ('journey', ?, ?, NULL, ?, ?, ?)`,
        [
          id,
          lesson.title,
          minutes * 60,
          JSON.stringify({ kind: 'course', cefr: lesson.cefr }),
          this.k.now().toISOString(),
        ],
      )
      const skill = lesson.grammar.length ? 'grammar' : 'vocabulary'
      reward = this.k.progress.record({
        type: 'lesson_completed',
        module: 'journey',
        skill,
        minutes,
        ref: `course:${id}`,
        title: lesson.title,
      })
      this.k.learner.addSkillProgress(skill, 0.5)
      this.bankWords(this.locate(id))
    } else if (!completed && already) {
      this.k.db.run("DELETE FROM lesson_attempts WHERE module = 'journey' AND content_ref = ?", [id])
    }
    return { lesson: this.lesson(id), reward }
  }

  // Bài thi vượt unit
  private unitOrThrow(unitId: string) {
    const syllabus = this.load()
    for (const level of syllabus) {
      const unit = level.units.find((u) => u.id === unitId)
      if (unit) return { unit, level }
    }
    throw new UserError('not_found', 'Không tìm thấy unit này trong khóa học.')
  }

  // Số lần thi unit đã làm
  private unitAttempts(unitId: string): number {
    return Number(
      this.k.db.value('SELECT COUNT(*) FROM lesson_attempts WHERE module = ? AND content_ref = ?', [
        UNIT_TEST_MODULE,
        unitId,
      ]) ?? 0,
    )
  }

  // Câu hỏi thi của lần thử hiện tại
  private questions(unitId: string, attempt: number): UnitTestQuestion[] {
    const { unit } = this.unitOrThrow(unitId)
    const levelWords = this.k.content.cefrWords().filter((w) => w.cefr === unit.cefr && w.vi.length)
    const grammar = this.k.content.assessment().filter((i) => i.skill === 'grammar' && i.cefr === unit.cefr)
    return buildUnitTest(unit, attempt, (w) => this.k.content.cefrWord(w), levelWords, grammar)
  }

  // Bài thi vượt unit của lần thử hiện tại
  unitTest(unitId: string): UnitTestView {
    const { unit } = this.unitOrThrow(unitId)
    const attempt = this.unitAttempts(unitId)
    const qs = this.questions(unitId, attempt)
    if (qs.length < 5) throw new UserError('unit_test_unavailable', 'Unit này chưa đủ câu hỏi để kiểm tra vượt bài.')
    return {
      unitId,
      title: unit.title,
      cefr: unit.cefr,
      attempt,
      passScore: UNIT_TEST_PASS,
      questions: qs.map((q) => ({
        id: q.id,
        kind: q.kind,
        prompt: q.prompt,
        ...(q.passage ? { passage: q.passage } : {}),
        options: q.options,
      })),
    }
  }

  // Chấm bài thi unit; đạt thì các bài của unit thành đã biết
  submitUnitTest(input: {
    unitId: string
    attempt: number
    answers: { id: string; choice: number }[]
  }): UnitTestResult {
    const { unit } = this.unitOrThrow(input.unitId)
    // chấm theo lần thử đó; số lần cũ (đã thử lại) bị từ chối
    if (input.attempt !== this.unitAttempts(input.unitId))
      throw new UserError('unit_test_stale', 'Bài kiểm tra này đã cũ. Hãy mở lại để làm bài mới.')
    const qs = this.questions(input.unitId, input.attempt)
    const given = new Map(input.answers.map((a) => [a.id, a.choice]))
    const results = qs.map((q) => ({ id: q.id, correct: given.get(q.id) === q.answer, answer: q.answer }))
    const correct = results.filter((r) => r.correct).length
    const score = qs.length ? correct / qs.length : 0
    const passed = score >= UNIT_TEST_PASS
    const nowIso = this.k.now().toISOString()
    let marked = 0
    this.k.db.transaction(() => {
      this.k.db.run(
        `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [UNIT_TEST_MODULE, unit.id, unit.title, score, JSON.stringify({ passed, correct, total: qs.length }), nowIso],
      )
      for (const draft of unitAnswers(input.unitId, results)) recordEvidence(this.k.db, nowIso, draft)
      if (!passed) return
      const done = this.completedMap()
      for (const l of unit.lessons) {
        if (done.has(l.id)) continue
        this.k.db.run(
          `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
           VALUES ('journey', ?, ?, ?, 0, ?, ?)`,
          [l.id, l.title, score, JSON.stringify({ kind: 'test-out', unitId: unit.id, cefr: l.cefr }), nowIso],
        )
        marked++
      }
    })
    return { unitId: unit.id, score, correct, total: qs.length, passed, markedLessons: marked, results }
  }

  // Bài kiểm tra cuối cấp
  private levelOrThrow(cefr: Cefr) {
    const level = this.load().find((l) => l.cefr === cefr)
    if (!level) throw new UserError('not_found', 'Không tìm thấy cấp độ này trong khóa học.')
    return level
  }

  // Câu hỏi kiểm tra cuối cấp
  private levelQuestions(cefr: Cefr, attempt: number): UnitTestQuestion[] {
    const level = this.levelOrThrow(cefr)
    // cả cấp được coi như một unit cho bộ dựng câu hỏi
    const pseudo = {
      ...level.units[0]!,
      id: `checkpoint-${cefr.toLowerCase()}`,
      cefr,
      lessons: level.units.flatMap((u) => u.lessons),
    }
    return buildUnitTest(
      pseudo,
      attempt,
      (w) => this.k.content.cefrWord(w),
      this.k.content.cefrWords().filter((w) => w.cefr === cefr && w.vi.length),
      this.k.content.assessment().filter((i) => i.skill === 'grammar' && i.cefr === cefr),
      { total: LEVEL_TEST_SIZE, vocab: LEVEL_TEST_VOCAB },
    )
  }

  // Bài kiểm tra cuối cấp
  levelTest(cefr: Cefr): UnitTestView {
    const level = this.levelOrThrow(cefr)
    const ref = `checkpoint-${cefr.toLowerCase()}`
    const attempt = this.unitAttempts(ref)
    const qs = this.levelQuestions(cefr, attempt)
    if (qs.length < 10)
      throw new UserError('unit_test_unavailable', 'Cấp này chưa đủ câu hỏi cho bài kiểm tra cuối cấp.')
    return {
      unitId: ref,
      title: level.checkpoint?.title ?? `${cefr} checkpoint`,
      cefr,
      attempt,
      passScore: UNIT_TEST_PASS,
      questions: qs.map((q) => ({
        id: q.id,
        kind: q.kind,
        prompt: q.prompt,
        ...(q.passage ? { passage: q.passage } : {}),
        options: q.options,
      })),
    }
  }

  // Chấm kiểm tra cuối cấp; đạt thì cả cấp xong và từ vựng/ngữ pháp lên cấp
  submitLevelTest(input: { cefr: Cefr; attempt: number; answers: { id: string; choice: number }[] }): UnitTestResult {
    const level = this.levelOrThrow(input.cefr)
    const ref = `checkpoint-${input.cefr.toLowerCase()}`
    if (input.attempt !== this.unitAttempts(ref))
      throw new UserError('unit_test_stale', 'Bài kiểm tra này đã cũ. Hãy mở lại để làm bài mới.')
    const qs = this.levelQuestions(input.cefr, input.attempt)
    const given = new Map(input.answers.map((a) => [a.id, a.choice]))
    const results = qs.map((q) => ({ id: q.id, correct: given.get(q.id) === q.answer, answer: q.answer }))
    const correct = results.filter((r) => r.correct).length
    const score = qs.length ? correct / qs.length : 0
    const passed = score >= UNIT_TEST_PASS
    const nowIso = this.k.now().toISOString()
    let marked = 0
    this.k.db.transaction(() => {
      this.k.db.run(
        `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [
          UNIT_TEST_MODULE,
          ref,
          level.checkpoint?.title ?? ref,
          score,
          JSON.stringify({ passed, correct, total: qs.length }),
          nowIso,
        ],
      )
      for (const draft of unitAnswers(ref, results)) recordEvidence(this.k.db, nowIso, draft)
      if (!passed) return
      const done = this.completedMap()
      for (const l of level.units.flatMap((u) => u.lessons)) {
        if (done.has(l.id)) continue
        this.k.db.run(
          `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
           VALUES ('journey', ?, ?, ?, 0, ?, ?)`,
          [l.id, l.title, score, JSON.stringify({ kind: 'test-out', unitId: ref, cefr: l.cefr }), nowIso],
        )
        marked++
      }
      // qua kiểm tra cuối cấp chứng minh trình độ: từ vựng và ngữ pháp lên cấp kế
      const up = nextCefr(input.cefr) ?? input.cefr
      for (const skill of ['vocabulary', 'grammar'] as const) {
        const cur = this.k.learner.skillLevels().find((s) => s.skill === skill)
        if (!cur || isBelow(CEFR_LEVELS, cur.cefr, up))
          this.k.learner.setSkillLevel({ skill, cefr: up, score: 10, source: 'assessment', estimated: false })
      }
    })
    return { unitId: ref, score, correct, total: qs.length, passed, markedLessons: marked, results }
  }

  // Các bài tiếp theo cần học, bỏ bài đã biết
  nextLessons(count = 1): { id: string; title: string; cefr: Cefr; minutes: number }[] {
    const overview = this.overview()
    const all = overview.levels.flatMap((l) => l.units.flatMap((u) => u.lessons.map((x) => ({ ...x, cefr: l.cefr }))))
    const todo = all.filter((x) => x.status === 'todo')
    const atLevel = todo.filter((x) => !isBelow(CEFR_LEVELS, x.cefr, overview.recommendedLevel))
    return (atLevel.length ? atLevel : todo).slice(0, count).map((x) => {
      const lesson = this.locate(x.id).lesson
      const minutes = Math.max(
        8,
        Math.min(
          15,
          lesson.activities.reduce((n, a) => n + a.count, 0),
        ),
      )
      return { id: x.id, title: x.title, cefr: x.cefr, minutes }
    })
  }

  // Từ của bài vào kho từ (không XP) để mai ôn lại
  private bankWords(loc: Located): number {
    const unit = this.load()[loc.levelIndex]?.units[loc.unitIndex]
    const res = this.k.vocab.importMany(
      loc.lesson.vocabulary
        .map((word) => ({ word, hit: this.k.content.lookup(word) }))
        .filter((x) => x.hit?.entry.meaningVi)
        .map(({ word, hit }) => ({
          word,
          ipa: hit?.entry.ipa || undefined,
          pos: hit?.entry.pos || undefined,
          meaningVi: hit?.entry.meaningVi,
          meaningEn: hit?.entry.meaningEn || undefined,
          examples: hit?.entry.example ? [hit.entry.example] : [],
          sourceModule: 'manual' as const,
          sourceRef: `course:${loc.lesson.id}`,
          cefr: hit?.entry.cefr ?? loc.lesson.cefr,
          topic: unit?.title.slice(0, 60),
        })),
    )
    return res.added
  }

  // Lưu từ khóa của bài vào kho từ
  saveWords(id: string): SaveWordsResult {
    const loc = this.locate(id)
    const syllabus = this.load()
    const unit = syllabus[loc.levelIndex]?.units[loc.unitIndex]
    let saved = 0
    let existing = 0
    for (const word of loc.lesson.vocabulary) {
      const hit = this.k.content.lookup(word)
      const e = hit?.entry
      const res = this.k.vocab.save({
        word,
        ipa: e?.ipa,
        pos: e?.pos,
        meaningVi: e?.meaningVi,
        meaningEn: e?.meaningEn,
        examples: e?.example ? [e.example] : [],
        sourceModule: 'manual',
        sourceRef: `course:${id}`,
        cefr: e?.cefr ?? loc.lesson.cefr,
        topic: unit?.title.slice(0, 60),
      })
      if (res.created) saved++
      else existing++
    }
    return { saved, existing, lesson: this.lesson(id) }
  }
}
