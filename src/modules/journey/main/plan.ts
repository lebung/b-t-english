// Kế hoạch hôm nay: chọn bài từ nội dung có sẵn, lưu để ổn định trong ngày; dựng dashboard
import type { Cefr } from '@shared/content'
import type { PlanLesson, Reward, Skill } from '@shared/types'
import { buildDailyPlan, lessonDone, libraryItems, weakestSkills, type LibraryItem, type PlanCore } from '@core/roadmap'
import { lessonNaturalKey, normalizeSessionMinutes, type SessionMinutes } from '@shared/session'
import { sessionView } from '@core/session'
import { checkEvent, checkHistory } from '@core/sessionCheck'
import { readEvidence, recordEvidence } from '../../../main/kernel/learner/evidence'
import { localDateKey, parseDateKey, addDays } from '@core/dates'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import { routeForPlanItem, skillForModule, tipForDate } from './logic'
import type { ContinueItem, DashboardData, PlanLessonView, PlanStatusResult, TodayPlan } from '../contract'
import type { VoaService } from '../../voa/main'
import { cefrIndex } from '@core/cefr'
import type { CourseService } from './course'
import type { RoadmapService } from './roadmap'

interface LessonRow {
  id: number
  date: string
  module: PlanLesson['module']
  title: string
  description: string
  content_ref: string | null
  estimated_minutes: number
  status: PlanLesson['status']
  completed_at: string | null
  position: number
}

// Chạy truy vấn trên bảng module khác; trả [] nếu khác cấu trúc
function safe<T>(fn: () => T[]): T[] {
  try {
    return fn()
  } catch {
    return []
  }
}

// Dịch vụ kế hoạch ngày và dashboard
export class PlanService {
  // Id bài tự hoàn thành trong tiến trình này
  private readonly auto = new Set<number>()

  constructor(
    private readonly k: Kernel,
    private readonly roadmaps: RoadmapService,
    private readonly course?: CourseService,
    private readonly voa?: VoaService,
  ) {}

  // Trục chính của ngày: bài khóa học kế tiếp và video VOA cho A1–A2
  private coreItems(minutes: SessionMinutes): PlanCore {
    const out: PlanCore = {}
    try {
      out.course = this.course?.nextLessons(1)[0]
      const level = this.k.learner.overallCefr()
      if (this.voa && minutes === 40 && cefrIndex(this.k.learner.overallCefr()) <= cefrIndex('A2')) {
        const v = this.voa
          .overview()
          .levels.find((l) => l.cefr === level)
          ?.lessons.find((l) => !l.done)
        if (v) out.voa = v
      }
    } catch (err) {
      this.k.log.warn(`journey: plan core items skipped: ${err instanceof Error ? err.message : String(err)}`)
    }
    return out
  }

  private today(): string {
    return localDateKey(this.k.now())
  }

  // Nội dung có sẵn làm ứng viên kế hoạch
  library(): LibraryItem[] {
    const c = this.k.content
    return libraryItems({
      reading: c.reading(),
      listening: c.listening(),
      grammar: c.grammar(),
      cinema: c.stories(),
      speaking: c.speakingPrompts(),
      writing: c.writingPrompts(),
    })
  }

  // Nội dung đã xong để kế hoạch đưa cái mới
  completedRefs(): Set<string> {
    const db = this.k.db
    const refs = [
      ...safe(() => db.all<{ r: string }>('SELECT DISTINCT passage_id AS r FROM reading_history')),
      ...safe(() => db.all<{ r: string }>('SELECT DISTINCT track_id AS r FROM listening_history')),
      ...safe(() =>
        db.all<{ r: string }>('SELECT DISTINCT prompt_id AS r FROM writing_submissions WHERE prompt_id IS NOT NULL'),
      ),
      ...safe(() =>
        db.all<{ r: string }>('SELECT DISTINCT prompt_id AS r FROM speaking_sessions WHERE prompt_id IS NOT NULL'),
      ),
      ...safe(() => db.all<{ r: string }>('SELECT story_id AS r FROM story_progress WHERE completed_at IS NOT NULL')),
      ...safe(() =>
        db.all<{ r: string }>(
          "SELECT DISTINCT content_ref AS r FROM lesson_attempts WHERE module = 'grammar' AND content_ref IS NOT NULL",
        ),
      ),
    ]
    return new Set(refs.map((x) => x.r).filter(Boolean))
  }

  // Kỹ năng cần ưu tiên theo trình độ
  private focusSkills(): { skills: Skill[]; roadmapId: number | null } {
    const roadmap = this.roadmaps.get()
    const levels = this.k.learner.skillLevels()
    const weakest = weakestSkills(levels, 3)
    if (roadmap) {
      const week =
        roadmap.weeks.find((w) => w.weekIndex === roadmap.currentWeek) ?? roadmap.weeks[roadmap.weeks.length - 1]
      const focus = week?.focusSkills.length ? week.focusSkills : roadmap.summary.prioritySkills
      return { skills: [...new Set([...focus, ...weakest])].slice(0, 4), roadmapId: roadmap.id }
    }
    return { skills: weakest, roadmapId: null }
  }

  private rows(date: string): LessonRow[] {
    return this.k.db.all<LessonRow>(
      'SELECT * FROM lessons WHERE date = ? ORDER BY position, module, COALESCE(content_ref,title), id',
      [date],
    )
  }

  private minutes(date: string) {
    const value = this.k.settings.getFlag('journey.minutes')
    const selected = value?.startsWith(date + ':') ? Number(value.slice(11)) : this.k.learner.profile().dailyMinutes
    return normalizeSessionMinutes(selected)
  }

  private create(date: string, minutes = this.minutes(date), existing: LessonRow[] = []) {
    const levels: Partial<Record<Skill, Cefr>> = {}
    for (const s of this.k.learner.skillLevels()) levels[s.skill] = s.cefr
    const { skills, roadmapId } = this.focusSkills()
    const fixed = existing.filter((r) => r.status !== 'todo').map((r) => this.toView(r))
    const plan = buildDailyPlan({
      ...this.coreItems(minutes),
      dateKey: date,
      dailyMinutes: minutes,
      focusSkills: skills,
      levels,
      library: this.library(),
      completedRefs: this.completedRefs(),
      dueCards: this.k.vocab.dueCount(),
      fixed,
      checkStarted: !!this.k.db.value('SELECT 1 FROM evidence_events WHERE id GLOB ?', [
        'session-check:' + date + ':*',
      ]),
    })
    const db = this.k.db
    const pending = new Map(plan.map((p, i) => [lessonNaturalKey(date, p.module, p.contentRef, p.title), { p, i }]))
    db.transaction(() => {
      for (const r of existing) {
        if (r.status !== 'todo') continue
        const key = lessonNaturalKey(date, r.module, r.content_ref, r.title)
        const keep = pending.get(key)
        if (!keep) db.run("DELETE FROM lessons WHERE id=? AND status='todo'", [r.id])
        else {
          pending.delete(key)
          if (r.position !== keep.i || r.estimated_minutes !== keep.p.estimatedMinutes)
            db.run("UPDATE lessons SET position=?,estimated_minutes=? WHERE id=? AND status='todo'", [
              keep.i,
              keep.p.estimatedMinutes,
              r.id,
            ])
        }
      }
      for (const { p, i } of pending.values()) {
        db.run(
          `INSERT INTO lessons(roadmap_id,date,module,title,description,content_ref,estimated_minutes,status,position)
          VALUES (?,?,?,?,?,?,?,'todo',?)`,
          [roadmapId, date, p.module, p.title, p.description, p.contentRef, p.estimatedMinutes, i],
        )
      }
    })
  }

  private state() {
    const { date, lessons } = this.todayPlan()
    const rows = lessons.map((l) => ({ ...l, key: lessonNaturalKey(date, l.module, l.contentRef, l.title) }))
    const history = checkHistory(date, readEvidence(this.k.db, true))
    return { ...sessionView(date, this.minutes(date), rows, history), history }
  }

  session() {
    return this.state().session
  }

  sessionMinutes(minutes: SessionMinutes) {
    const date = this.today()
    const rows = this.rows(date)
    this.autoComplete(date, rows)
    this.k.db.transaction(() => {
      this.k.settings.setFlag('journey.minutes', date + ':' + minutes)
      this.create(date, minutes, rows)
    })
    return this.session()
  }

  sessionSkip(key: string, undo = false) {
    const { session, check, history } = this.state()
    const from = undo ? 'skipped' : 'todo'
    if (!session.legs.some((l) => l.key === key && l.status === from)) return session
    // Kiểm tra đã bỏ qua vẫn trả lời được, không cần đổi trạng thái
    if (undo && key === 'check') return session
    if (key === 'check') {
      const e = checkEvent(check, history, key)
      if (e) recordEvidence(this.k.db, this.k.now().toISOString(), e.draft, e.id, e.novel)
    } else {
      const row = this.rows(session.date).find(
        (r) => lessonNaturalKey(r.date, r.module, r.content_ref, r.title) === key,
      )
      if (row)
        this.k.db.run('UPDATE lessons SET status=? WHERE id=? AND status=?', [undo ? 'todo' : 'skipped', row.id, from])
    }
    return this.session()
  }

  sessionCheck() {
    return this.state().check
  }

  sessionCheckAnswer(id: string, choice: number) {
    const { check, history } = this.state()
    const e = checkEvent(check, history, id, choice)
    if (!e) return check
    recordEvidence(this.k.db, this.k.now().toISOString(), e.draft, e.id, e.novel)
    return this.sessionCheck()
  }

  // Đánh dấu xong mục mà hôm nay đã làm trong module của nó (không thêm XP)
  private autoComplete(date: string, rows: LessonRow[]): void {
    const todo = rows.filter((r) => r.status === 'todo')
    if (!todo.length) return
    const activity = safe(() =>
      this.k.db.all<{ module: string; action: string; ref: string }>(
        'SELECT module, action, ref FROM activity_log WHERE date = ?',
        [date],
      ),
    )
    const start = parseDateKey(date).toISOString()
    const end = parseDateKey(addDays(date, 1)).toISOString()
    for (const module of ['writing', 'speaking']) {
      const table = module === 'writing' ? 'writing_submissions' : 'speaking_sessions'
      for (const r of this.k.db.all<{ ref: string }>(
        `SELECT prompt_id AS ref FROM ${table} WHERE created_at>=? AND created_at<?`,
        [start, end],
      ))
        activity.push({ module, ref: r.ref, action: 'practice' })
    }
    const attempts = new Set(
      this.k.db
        .all<{ key: string }>(
          "SELECT module||':'||content_ref AS key FROM lesson_attempts WHERE module IN ('journey','voa')",
        )
        .map((r) => r.key),
    )
    const nowIso = this.k.now().toISOString()
    const due = this.k.vocab.dueCount()
    for (const r of todo) {
      const done = lessonDone(r.module, r.content_ref, r.title, activity, due, attempts)
      if (done) {
        this.k.db.run("UPDATE lessons SET status = 'done', completed_at = ? WHERE id = ? AND status = 'todo'", [
          nowIso,
          r.id,
        ])
        r.status = 'done'
        r.completed_at = nowIso
        this.auto.add(r.id)
      }
    }
  }

  // Dòng DB → mục kế hoạch cho renderer
  private toView(r: LessonRow): PlanLessonView {
    return {
      id: r.id,
      date: r.date,
      module: r.module,
      title: r.title,
      description: r.description,
      contentRef: r.content_ref,
      estimatedMinutes: r.estimated_minutes,
      status: r.status,
      completedAt: r.completed_at,
      route: routeForPlanItem(r.module, r.content_ref, r.title),
      skill: skillForModule(r.module),
      autoDone: this.auto.has(r.id),
    }
  }

  // Kế hoạch hôm nay (tạo nếu chưa có)
  todayPlan(): TodayPlan {
    const date = this.today()
    if (!this.rows(date).length) this.create(date)
    const rows = this.rows(date)
    this.autoComplete(date, rows)
    const lessons = rows.map((r) => this.toView(r))
    const done = lessons.filter((l) => l.status === 'done')
    return {
      date,
      lessons,
      doneCount: done.length,
      totalMinutes: lessons.filter((l) => l.status !== 'skipped').reduce((n, l) => n + l.estimatedMinutes, 0),
      doneMinutes: done.reduce((n, l) => n + l.estimatedMinutes, 0),
    }
  }

  // Đánh dấu mục xong hoặc bỏ qua, cộng XP/phút nếu cần
  setStatus(id: number, status: PlanLesson['status']): PlanStatusResult {
    const row = this.k.db.get<LessonRow>('SELECT * FROM lessons WHERE id = ?', [id])
    if (!row) throw new UserError('not_found', 'Không tìm thấy bài học trong kế hoạch.')
    let reward: Reward | null = null
    const nowIso = this.k.now().toISOString()
    if (status === 'done' && row.status === 'todo' && row.date === this.today()) this.autoComplete(row.date, [row])
    if (status === 'done' && row.status !== 'done') {
      this.k.db.run("UPDATE lessons SET status = 'done', completed_at = ? WHERE id = ?", [nowIso, id])
      // chỉ tính phút khi module chưa tự ghi hoạt động này hôm nay
      const logged = Number(
        this.k.db.value('SELECT COUNT(*) FROM activity_log WHERE date = ? AND module = ? AND ref = ?', [
          this.today(),
          row.module,
          row.content_ref ?? '',
        ]) ?? 0,
      )
      reward = this.k.progress.record({
        type: 'lesson_completed',
        module: 'journey',
        skill: skillForModule(row.module),
        minutes: logged ? 0 : row.estimated_minutes,
        ref: `plan:${id}`,
        title: row.title,
      })
    } else if (status !== 'done') {
      this.k.db.run('UPDATE lessons SET status = ?, completed_at = NULL WHERE id = ?', [status, id])
      this.auto.delete(id)
    }
    return { plan: this.todayPlan(), reward }
  }

  // Mục "tiếp tục học": hoạt động hoặc sách mở gần nhất
  private continueItem(): ContinueItem | null {
    const c = this.k.content
    const rows = safe(() =>
      this.k.db.all<{ module: string; ref: string; title: string; created_at: string; action: string }>(
        `SELECT module, ref, title, created_at, action FROM activity_log
         WHERE action NOT IN ('word_saved', 'review_done', 'assessment_done') ORDER BY id DESC LIMIT 20`,
      ),
    )
    // sách người học mở gần nhất (bảng reading có thể vắng); sách đọc mới hơn hoạt động cuối thì ưu tiên
    const book = safe(() =>
      this.k.db.all<{ id: string; title: string; idx: number; chapter: string; at: string }>(
        `SELECT b.id, b.title, b.last_chapter AS idx, c.title AS chapter, b.last_opened_at AS at
         FROM reading_books b JOIN reading_book_chapters c ON c.book_id = b.id AND c.idx = b.last_chapter
         WHERE b.last_opened_at IS NOT NULL ORDER BY b.last_opened_at DESC LIMIT 1`,
      ),
    )[0]
    const bookItem = (): ContinueItem | null =>
      book
        ? {
            module: 'reading',
            title: `${book.title} – ${book.chapter}`.slice(0, 200),
            route: `/reading/book/${encodeURIComponent(book.id)}/${Number(book.idx)}`,
            at: book.at,
          }
        : null
    // module nội dung cần ref còn tồn tại; module mở thì quay về trang chủ
    const withRef: Record<string, (ref: string) => boolean> = {
      reading: (ref) => c.reading().some((x) => x.id === ref),
      listening: (ref) => c.listening().some((x) => x.id === ref),
      grammar: (ref) => c.grammar().some((x) => x.id === ref),
      cinema: (ref) => c.stories().some((x) => x.id === ref),
    }
    for (const r of rows) {
      const at = r.created_at
      if (book && book.at >= at) return bookItem()
      if (r.module === 'reading' && r.ref.startsWith('book:')) continue
      if (r.module === 'journey') {
        if (r.ref.startsWith('plan:')) continue
        const lessonId = r.ref.startsWith('course:') ? r.ref.slice(7) : null
        return { module: 'journey', title: r.title || 'Course', route: routeForPlanItem('journey', lessonId), at }
      }
      if (r.module === 'writing' || r.module === 'speaking' || r.module === 'tutor')
        return { module: r.module, title: r.title || r.module, route: `/${r.module}`, at }
      const check = withRef[r.module]
      if (check?.(r.ref))
        return { module: r.module, title: r.title || r.module, route: routeForPlanItem(r.module, r.ref), at }
    }
    return bookItem()
  }

  // Dữ liệu trang chủ
  dashboard(lastAssessment: DashboardData['lastAssessment']): DashboardData {
    const plan = this.todayPlan()
    const roadmap = this.roadmaps.get()
    const week = roadmap?.weeks.find((w) => w.weekIndex === roadmap.currentWeek) ?? null
    return {
      plan,
      roadmap: roadmap
        ? {
            id: roadmap.id,
            headline: roadmap.summary.headline,
            currentWeek: roadmap.currentWeek,
            totalWeeks: roadmap.weeks.length,
            weekTheme: week?.theme ?? null,
            weekObjectives: week?.objectives ?? [],
            weekFocus: week?.focusSkills ?? [],
          }
        : null,
      lastAssessment,
      continue: this.continueItem(),
      tip: tipForDate(plan.date),
      dueCards: this.k.vocab.dueCount(),
    }
  }
}
