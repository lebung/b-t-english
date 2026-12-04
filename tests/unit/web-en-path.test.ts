// Logic thuần nhóm en-path trên điện thoại: lộ trình, phiêu lưu, coach, gia sư
import { describe, expect, it } from 'vitest'
import * as tutor from '../../web/src/lib/en-path/tutor'
import * as tutorSync from '../../web/src/lib/sync'

// ===== journey =====
import * as jr from '../../web/src/lib/en-path/journey'
import * as jc from '../../web/src/lib/en-path/journeyCore'
import * as jcontent from '../../web/src/lib/en-path/journeyContent'

describe('journey (phone)', () => {
  const { applyRows, emptyCache } = tutorSync
  const now = new Date(2026, 11, 4, 15, 0, 0)
  let n = 0
  const uuid = () => `web:t${++n}`
  type C = ReturnType<typeof emptyCache>
  const fresh = (): C => ({ ...emptyCache('u'), lastPullAt: now.toISOString() })
  const rowsOf = (c: C, tbl: string) => Object.values(c.rows[tbl] ?? {}).filter((r) => !r.deleted)

  it('maps desktop plan routes to phone screens', () => {
    expect(jr.phonePlanRoute('vocabulary', null, 'Review due cards')).toBe('/review')
    expect(jr.phonePlanRoute('vocabulary', null, 'Learn words')).toBe('/vocab')
    expect(jr.phonePlanRoute('cinema', 'the-lost-key')).toBe('/stories/the-lost-key')
    expect(jr.phonePlanRoute('writing', 'w-1')).toBe('/writing/write?prompt=w-1')
    expect(jr.phonePlanRoute('speaking', 's-1')).toBe('/speaking/practice/s-1')
    expect(jr.phonePlanRoute('journey', 'a1-u1-l1')).toBe('/journey/course/a1-u1-l1')
    expect(jr.lessonKey('2026-12-04', 'grammar', null, 'Title')).toBe('2026-12-04:grammar:Title')
  })

  it('skips placement with one merged profile row', () => {
    const rows = jc.skipPlacementRows(fresh(), now, { selfReportedLevel: 'intermediate', onboardingCompleted: true })
    expect(rows.filter((r) => r.tbl === 'user_profile')).toHaveLength(1)
    const c = applyRows(fresh(), rows)
    expect(jr.skillLevelsOf(c).every((x) => x.cefr === 'B1' && x.source === 'self')).toBe(true)
    expect(jr.profileOf(c)).toMatchObject({ selfReportedLevel: 'intermediate', overallCefr: 'B1' })
    expect(jr.profileOf(c).onboardingCompletedAt).toBeTruthy()
    expect(jr.nextStep(c, now).kind).toBe('assessment')
  })

  it('runs the adaptive placement test end to end', async () => {
    const bank = await jcontent.loadAssessmentBank()
    let c = applyRows(fresh(), [jr.profileRow(fresh(), { selfReportedLevel: 'elementary' }, now)])
    const start = jc.startAssessmentRows(c, now, uuid)
    expect(start.rec.startLevel).toBe('A2')
    c = applyRows(c, start.rows)
    const byId = new Map(bank.map((i) => [i.id, i]))
    for (let guard = 0; guard < 60; guard++) {
      const rec = jc.assessmentRec(c, start.key)!
      const s = jc.sessionOf(bank, rec, jc.answersOf(c, start.key))
      if (!s.current) break
      const item = byId.get(s.current.id)!
      const choice = s.current.options.indexOf(item.options[item.answerIndex]!)
      const rows = jc.answerRows(bank, rec, jc.answersOf(c, start.key), s.current.id, choice, now, uuid)
      expect(rows).toHaveLength(1)
      c = applyRows(c, rows)
      // bấm đúp câu vừa trả lời bị bỏ qua
      expect(jc.answerRows(bank, rec, jc.answersOf(c, start.key), item.id, choice, now, uuid)).toEqual([])
    }
    const rec = jc.assessmentRec(c, start.key)!
    const s = jc.sessionOf(bank, rec, jc.answersOf(c, start.key))
    expect(s.current).toBeNull()
    expect(s.progress.every((p) => p.done)).toBe(true)
    const est = jc.heuristicWriting('I live in Hanoi. I work every day because I like my job. I want to learn English.')
    const first = jc.productiveRow(rec, jc.answersOf(c, start.key), est, 'text', now, uuid)
    c = applyRows(c, [first])
    // chấm lại giữ khoá cũ (desktop có UNIQUE theo bài + câu)
    expect(jc.productiveRow(rec, jc.answersOf(c, start.key), est, 'text 2', now, uuid).row_key).toBe(first.row_key)
    const out = jc.finishAssessmentRows(c, bank, rec, jc.answersOf(c, start.key), now, uuid)
    c = applyRows(c, out.rows)
    expect(out.result.skills).toHaveLength(6)
    expect(out.result.skills.find((x) => x.skill === 'speaking')!.method).toBe('skipped')
    expect(out.result.skills.find((x) => x.skill === 'writing')!.method).toBe('heuristic')
    expect(jc.latestResult(c)!.overall).toBe(out.result.overall)
    expect(jr.profileOf(c).overallCefr).toBe(out.result.overall)
    const act = rowsOf(c, 'activity_log').find((r) => r.data.action === 'assessment_done')!
    // 60 XP gốc + thưởng điểm (trả lời đúng hết = +50%)
    expect(act.data).toMatchObject({ module: 'journey', xp: 90 })
    expect(jc.openAssessment(c)).toBeNull()
  })

  it('builds, replaces and tracks the 12-week roadmap', async () => {
    const lib = await jcontent.loadLibrary()
    let c = fresh()
    const input = jc.roadmapInput(c, lib.grammar)
    const built = jc.buildRoadmap(input, null)
    expect(built.source).toBe('offline')
    expect(built.weeks).toHaveLength(12)
    const first = jc.roadmapRows(c, built, now, uuid)
    c = applyRows(c, first.rows)
    c = applyRows(c, [jc.roadmapNotesRow(c, first.key, 'Ghi chú', now)!])
    const view = jc.roadmapView(c, '2026-12-11')!
    expect(view.currentWeek).toBe(2)
    expect(view.weeks[0]!.status).toBe('upcoming')
    expect(view.weeks[1]!.status).toBe('current')
    c = applyRows(c, [jc.weekStatusRow(c, view.weeks[0]!.key, 'done', now)!])
    expect(jc.roadmapView(c, '2026-12-11')!.weeks[0]!.status).toBe('done')
    const ai = {
      summary: { ...built.summary, headline: 'AI plan', milestones: [] },
      weeks: [...built.weeks].reverse().map((w) => ({ ...w, weekIndex: w.weekIndex + 10 })),
    }
    const second = jc.roadmapRows(c, jc.buildRoadmap(input, ai), now, uuid)
    c = applyRows(c, second.rows)
    const v2 = jc.roadmapView(c, '2026-12-04')!
    expect(v2.key).toBe(second.key)
    expect(v2.userNotes).toBe('Ghi chú')
    expect(v2.summary.headline).toBe('AI plan')
    expect(v2.summary.milestones.length).toBeGreaterThan(0)
    expect(v2.weeks.map((w) => w.weekIndex)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(c.rows.roadmaps![first.key]!.data.is_active).toBe(0)
    expect(jc.roadmapAiInput(input).grammarTopics.length).toBeLessThanOrEqual(24)
  })

  it('completes course lessons, saves words and tests out of units', async () => {
    const { syllabus } = await jcontent.loadSyllabus()
    const lib = await jcontent.loadLibrary()
    const cefr = await jcontent.loadCefrWords()
    const items = await jcontent.loadAssessmentItems()
    const goal = {
      kind: 'short',
      title: 'Words',
      metric: 'words',
      target_value: 100,
      current_value: 0,
      status: 'active',
    }
    let c = applyRows(fresh(), [
      { tbl: 'learning_goals', row_key: 'g1', deleted: false, client_updated_at: now.toISOString(), data: goal },
    ])
    const unit = syllabus[0]!.units[0]!
    const lesson = unit.lessons[0]!
    expect(jc.courseOverview(c, syllabus).total).toBeGreaterThan(100)
    expect(jc.nextLessons(c, syllabus)[0]!.id).toBe(lesson.id)

    const done = jc.completeLessonRows(c, syllabus, lesson.id, true, lib.lookup, now, uuid)
    expect(done.xp).toBe(20)
    c = applyRows(c, done.rows)
    expect(jc.completedMap(c).has(lesson.id)).toBe(true)
    expect(jc.completeLessonRows(c, syllabus, lesson.id, true, lib.lookup, now, uuid).rows).toEqual([])
    expect(jc.nextLessons(c, syllabus)[0]!.id).not.toBe(lesson.id)
    const undo = jc.completeLessonRows(c, syllabus, lesson.id, false, lib.lookup, now, uuid)
    expect(undo.rows.every((r) => r.deleted)).toBe(true)
    c = applyRows(c, undo.rows)
    expect(jc.completedMap(c).has(lesson.id)).toBe(false)

    const lesson2 = unit.lessons[1] ?? lesson
    const before = Number(c.rows.learning_goals!.g1!.data.current_value)
    const words = jc.saveLessonWordsRows(c, syllabus, lesson2.id, lib.lookup, now, uuid)
    c = applyRows(c, words.rows)
    expect(words.rows.filter((r) => r.tbl === 'learning_goals')).toHaveLength(words.saved ? 1 : 0)
    expect(Number(c.rows.learning_goals!.g1!.data.current_value)).toBe(before + words.saved)
    const detail = jc.lessonDetail(c, syllabus, lesson2.id, lib.lookup, lib.grammar)
    expect(detail.vocabulary.every((w) => w.saved)).toBe(true)

    const content = { cefr, grammar: items }
    const test = jc.unitTestOf(c, syllabus, unit.id, content)
    const all = Object.fromEntries(test.questions.map((q) => [q.id, q.answer]))
    const res = jc.submitTestRows(c, syllabus, test, all, now, uuid)
    expect(res.result.passed).toBe(true)
    c = applyRows(c, res.rows)
    expect(unit.lessons.every((l) => jc.completedMap(c).has(l.id))).toBe(true)
    expect(() => jc.submitTestRows(c, syllabus, test, all, now, uuid)).toThrow(jc.JourneyError)

    const level = jc.levelTestOf(c, syllabus, 'A1', content)
    const answers = Object.fromEntries(level.questions.map((q) => [q.id, q.answer]))
    c = applyRows(c, jc.submitTestRows(c, syllabus, level, answers, now, uuid).rows)
    const a1 = jc.courseOverview(c, syllabus).levels[0]!
    expect(a1.completed).toBe(a1.total)
    expect(jr.skillLevelsOf(c).find((x) => x.skill === 'grammar')!.cefr).toBe('A2')
  })

  it('creates today plan once and completes items', async () => {
    const lib = await jcontent.loadLibrary()
    const { syllabus } = await jcontent.loadSyllabus()
    let c = applyRows(fresh(), [jr.profileRow(fresh(), { dailyMinutes: 30, onboardingCompleted: true }, now)])
    const content = { library: lib.items, syllabus, voa: lib.voa }
    const rows = jc.createPlanRows(c, content, 3, now)
    expect(rows.length).toBeGreaterThan(1)
    c = applyRows(c, rows)
    expect(jc.createPlanRows(c, content, 3, now)).toEqual([])
    const plan = jr.planItems(c, '2026-12-04')
    expect(plan[0]!.module).toBe('vocabulary')
    const core = plan.find((p) => p.module === 'journey')!
    expect(core.route).toBe(`/journey/course/${core.contentRef}`)
    expect(plan.some((p) => p.module === 'voa')).toBe(true)
    expect(jr.nextStep(c, now)).toMatchObject({ kind: 'plan', route: plan[0]!.route })

    // học bài khóa học ở màn bài → mục kế hoạch tự xong
    c = applyRows(c, jc.completeLessonRows(c, syllabus, core.contentRef!, true, lib.lookup, now, uuid).rows)
    const auto = jr.autoCompleteRows(c, now, 3)
    expect(auto.map((r) => r.row_key)).toContain(core.key)
    c = applyRows(c, auto)
    expect(jr.autoCompleteRows(c, now, 3)).toEqual([])

    const other = jr.planItems(c, '2026-12-04').find((p) => p.status === 'todo')!
    const st = jr.planStatusRows(c, other.key, 'done', now, uuid)
    expect(st.xp).toBe(20)
    c = applyRows(c, st.rows)
    expect(jr.planItems(c, '2026-12-04').find((p) => p.key === other.key)!.status).toBe('done')
  })
})
// ===== end journey =====

// ===== adventure =====
import * as adv from '../../web/src/lib/en-path/adventure'
import * as advMeta from '../../web/src/lib/en-path/adventure-meta'

describe('adventure', () => {
  const { applyRows, emptyCache } = tutorSync
  const now = new Date(2026, 11, 4, 15, 0, 0) // thứ Sáu 2026-12-04, giờ địa phương
  const iso = (d: string, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).toISOString()
  let n = 0
  const act = (date: string, action: string, extra: Record<string, unknown> = {}, h = 9) => ({
    tbl: 'activity_log',
    row_key: `dev:a${++n}`,
    deleted: false,
    client_updated_at: iso(date, h),
    data: { module: 'x', action, title: action, minutes: 5, xp: 10, date, created_at: iso(date, h), ...extra },
  })
  const xpe = (date: string, amount: number, extra: Record<string, unknown> = {}) => ({
    tbl: 'xp_events',
    row_key: `dev:x${++n}`,
    deleted: false,
    client_updated_at: iso(date),
    data: { amount, source: 'listening_done', skill: 'listening', date, created_at: iso(date), ...extra },
  })

  it('computes level, streak and regions from xp_events and activity_log', () => {
    const cache = applyRows(emptyCache('u'), [
      act('2026-12-03', 'listening_done'),
      act('2026-12-04', 'listening_done'),
      xpe('2026-12-03', 120),
      xpe('2026-12-04', 60),
      xpe('2026-12-04', 30, { skill: 'grammar', source: 'grammar_done' }),
    ])
    const g = adv.gameState(cache, now)
    expect(g.totalXp).toBe(210)
    expect(g.level).toBe(2)
    expect(g.todayXp).toBe(90)
    expect(g.streak.current).toBe(2)
    expect(g.totalActiveDays).toBe(2)
    const ocean = g.regions.find((r) => r.key === 'listening-ocean')!
    expect(ocean).toMatchObject({ xp: 180, stage: 1, stageXp: 30, nextStageXp: 250 })
    expect(g.regions.find((r) => r.key === 'mastery-challenge')!.unlocked).toBe(false)
    expect(advMeta.recommendedRegion(advMeta.normalizeRegions(g.regions))).not.toBe('listening-ocean')
    expect(advMeta.regionsBlockingMastery(g.regions)).toHaveLength(6)
  })

  it('recomputes quest progress per period like the desktop metrics', () => {
    const acts = adv.activityRows(
      applyRows(emptyCache('u'), [
        act('2026-12-04', 'word_saved', {}, 8),
        act('2026-12-04', 'word_saved', {}, 9),
        act('2026-12-04', 'speaking_done', { minutes: 3 }, 10),
        act('2026-12-01', 'word_saved', {}, 10),
        act('2026-11-28', 'word_saved', {}, 10),
      ]),
    )
    expect(adv.metricAmount({ action: 'speaking_done', minutes: 3, xp: 0 }, 'speaking_seconds')).toBe(180)
    expect(adv.metricAmount({ action: 'word_saved', minutes: 3, xp: 4 }, 'words_saved')).toBe(1)
    expect(adv.metricAmount({ action: 'word_saved', minutes: 3, xp: 4 }, 'xp')).toBe(4)
    const q = {
      key: 'learn-words',
      metric: 'words_saved' as const,
      title: '',
      titleVi: '',
      target: 2,
      xpReward: 30,
      route: '/vocabulary',
    }
    const p = adv.questProgress(
      q,
      acts.filter((a) => a.date === '2026-12-04'),
      [],
    )
    expect(p.progress).toBe(2)
    expect(p.completedAt).toBe(iso('2026-12-04', 9))
    const res = adv.questsOf(acts, [], { now, dailyMinutes: 20, dueCards: 0, levels: [] })
    expect(res.daily).toHaveLength(3)
    expect(res.weekly).toHaveLength(3)
    const active = res.weekly.find((w) => w.metric === 'active_days')!
    expect(active.progress).toBe(2) // thứ Hai 1/12 và thứ Sáu 4/12; 28/11 thuộc tuần trước
    expect(res.daily[0]!.key).toBe('learn-words')
    const pinnedReview = adv.questsOf(acts, [], { now, dailyMinutes: 20, dueCards: 9, levels: [] })
    expect(pinnedReview.daily[0]).toMatchObject({ key: 'review-words', route: '/vocab' })
    // Bộ nhiệm vụ ngày đã chốt được giữ nguyên
    const pinned = adv.questsOf(acts, [], {
      now,
      dailyMinutes: 20,
      dueCards: 50,
      levels: [],
      pinnedDaily: res.dailyTemplates,
    })
    expect(pinned.daily.map((d) => d.key)).toEqual(res.daily.map((d) => d.key))
  })

  it('evaluates achievements from synced counts', () => {
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => act('2026-12-04', 'listening_done', { score: 1 }, 8 + i)),
      {
        tbl: 'vocabulary',
        row_key: 'hello',
        deleted: false,
        client_updated_at: iso('2026-12-04'),
        data: { word: 'hello' },
      },
    ]
    const cache = applyRows(emptyCache('u'), rows)
    const stats = adv.achievementStats(cache, now)
    expect(stats).toMatchObject({ listening: 5, words: 1, perfectQuizzes: 5, activeDays: 1 })
    const list = adv.achievementsOf(cache, now)
    const unlocked = list.filter((a) => a.unlockedAt !== null)
    expect(unlocked.length).toBeGreaterThan(0)
    expect(list.every((a) => a.progress >= 0 && a.progress <= 1)).toBe(true)
    expect(advMeta.sortAchievements(list)[0]!.unlockedAt).not.toBeNull()
  })

  it('builds stats, calendar and heatmap', () => {
    const cache = applyRows(emptyCache('u'), [
      act('2026-12-04', 'review_done', { skill: 'vocabulary', minutes: 30 }),
      xpe('2026-12-04', 40),
      {
        tbl: 'writing_submissions',
        row_key: 'dev:w1',
        deleted: false,
        client_updated_at: iso('2026-12-02'),
        data: { created_at: iso('2026-12-02'), feedback: JSON.stringify({ scores: { grammar: 6, clarity: 8 } }) },
      },
      {
        tbl: 'skill_levels',
        row_key: 'reading',
        deleted: false,
        client_updated_at: iso('2026-12-02'),
        data: { skill: 'reading', cefr: 'B1', score: 40, estimated: 1 },
      },
    ])
    const s = adv.statsOf(cache, now)
    expect(s.today).toMatchObject({ minutes: 30, xp: 40, reviews: 1 })
    expect(s.last30).toHaveLength(30)
    expect(s.skillMinutes.vocabulary).toBe(30)
    expect(s.writingScores).toEqual([{ date: s.writingScores[0]!.date, score: 7 }])
    expect(s.skillLevels[0]).toMatchObject({ skill: 'reading', cefr: 'B1', estimated: true })
    const cal = adv.calendarOf(adv.activityRows(cache), adv.xpRows(cache), '2026-11-01', '2026-12-04')
    const cols = advMeta.buildHeatmapWeeks('2026-12-04', 4, cal, 20)
    expect(cols).toHaveLength(4)
    expect(cols[3]!.find((c) => c.date === '2026-12-04')!.level).toBe(4)
    expect(cols[3]!.find((c) => c.date === '2026-12-06')!.future).toBe(true)
    expect(advMeta.heatmapSummary(cols)).toMatchObject({ activeDays: 1, minutes: 30 })
  })

  it('maps desktop routes and quest display', () => {
    expect(advMeta.phoneRoute('/vocabulary/review')).toBe('/review')
    expect(advMeta.phoneRoute('/cinema')).toBe('/stories')
    expect(advMeta.phoneRoute('/listening')).toBe('/listening')
    expect(advMeta.questDisplay({ metric: 'speaking_seconds', progress: 150, target: 300 })).toEqual({
      value: 2,
      target: 5,
      unit: 'phút',
    })
    expect(advMeta.stageFraction({ stageXp: 50, nextStageXp: 100 })).toBe(0.5)
    expect(advMeta.trailSegments(advMeta.normalizeRegions(undefined))).toHaveLength(6)
  })
})
// ===== end adventure =====

// ===== coach =====
describe('coach (phone)', () => {
  const load = async () => ({
    coach: await import('../../web/src/lib/en-path/coach'),
    sync: await import('../../web/src/lib/sync'),
  })
  const row = (tbl: string, row_key: string, data: Record<string, unknown>) => ({
    tbl,
    row_key,
    data,
    deleted: false,
    client_updated_at: '2026-12-01T00:00:00.000Z',
  })
  // Giờ địa phương để không phụ thuộc múi giờ máy chạy test
  const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m)
  const act = (key: string, day: number, h: number, minutes: number, extra: Record<string, unknown> = {}) =>
    row('activity_log', key, {
      module: 'listening',
      action: 'lesson_completed',
      title: 't',
      skill: 'listening',
      minutes,
      xp: 10,
      date: `2026-12-0${day}`,
      created_at: at(day, h).toISOString(),
      ...extra,
    })

  it('turns tracker snapshots into coach_sessions/coach_views rows like the desktop', async () => {
    const { coach } = await load()
    const now = at(4, 10, 30)
    const rows = coach.trackRows(
      {
        sessions: [
          {
            id: 'abc-1-x',
            startedAt: at(4, 10).toISOString(),
            lastActiveAt: at(4, 10, 5).toISOString(),
            activeSeconds: 9999,
            idleSeconds: 30,
            ended: false,
          },
          // Mốc ở tương lai xa: bỏ
          {
            id: 'bad',
            startedAt: at(4, 10).toISOString(),
            lastActiveAt: at(5, 10).toISOString(),
            activeSeconds: 5,
            idleSeconds: 0,
            ended: true,
          },
        ],
        views: [
          {
            id: 'v-1',
            sessionId: 'abc-1-x',
            route: '/vocab/topic/x?y=1',
            startedAt: at(4, 10).toISOString(),
            endedAt: at(4, 10, 2).toISOString(),
            activeSeconds: 100,
          },
        ],
      },
      now,
    )
    expect(rows).toHaveLength(2)
    const [s, v] = rows
    expect(s).toMatchObject({ tbl: 'coach_sessions', row_key: 'web:web-abc-1-x' })
    expect(s!.data).toMatchObject({
      id: 'web-abc-1-x',
      date: '2026-12-04',
      start_hour: 10,
      active_seconds: 360,
      ended: 0,
    })
    expect(v!.data).toMatchObject({
      id: 'web-v-1',
      session_id: 'web-abc-1-x',
      route: '/vocab/topic/x',
      module: 'vocabulary',
      hour: 10,
      active_seconds: 100,
    })
    expect(coach.phoneModuleForRoute('/')).toBe('dashboard')
    expect(coach.phoneModuleForRoute('/adventure/stats')).toBe('game')
    expect(coach.phoneModuleForRoute('/istqb')).toBe('other')
  })

  it('computes habit stats from synced rows (activities, app sessions, plan)', async () => {
    const { coach, sync } = await load()
    const cache = sync.applyRows(sync.emptyCache('u'), [
      row('user_profile', 'singleton', { daily_minutes: 20, self_reported_level: 'intermediate', target_ielts: 6.5 }),
      row('skill_levels', 'speaking', { skill: 'speaking', cefr: 'A2', score: 10 }),
      act('d:1', 2, 20, 15),
      act('d:2', 3, 21, 25, { module: 'speaking', skill: null }),
      act('d:3', 4, 9, 10, { score: 0.8 }),
      row('coach_sessions', 'web:s1', {
        id: 's1',
        started_at: at(4, 9).toISOString(),
        last_active_at: at(4, 9, 30).toISOString(),
        date: '2026-12-04',
        active_seconds: 1800,
      }),
      row('lessons', '2026-12-04:reading:x', { date: '2026-12-04', module: 'reading', title: 'x', status: 'done' }),
      row('lessons', '2026-12-04:speaking:y', { date: '2026-12-04', module: 'speaking', title: 'y', status: 'todo' }),
    ])
    const now = at(4, 12)
    const sig = coach.coachSignals(cache, now)
    expect(sig.profile.dailyMinutes).toBe(20)
    expect(sig.profile.skills.find((x) => x.skill === 'speaking')?.cefr).toBe('A2')
    // Kỹ năng thiếu lấy trình độ tự khai
    expect(sig.profile.skills.find((x) => x.skill === 'reading')?.cefr).toBe('B1')
    const week = coach.habitStats(sig, 'week', 0, '2026-12-04')
    expect(week.key).toMatch(/^2026-W\d{2}$/)
    expect(week.studyMinutes).toBe(50)
    expect(week.activeDays).toBe(3)
    expect(week.appMinutes).toBe(30)
    expect(week.plan).toMatchObject({ done: 1, total: 2 })
    expect(week.avgScore).toBe(0.8)
    expect(week.skillMix.find((m) => m.skill === 'speaking')?.minutes).toBe(25)
    expect(week.weakestSkills[0]).toBe('speaking')
    expect(week.deltas?.studyMinutes.previous).toBe(0)
    const day = coach.habitStats(sig, 'day', 0, '2026-12-04')
    expect(day.studyMinutes).toBe(10)
    const heat = coach.heatmapDays(cache, '2026-12-01', '2026-12-04')
    expect(heat.map((h) => h.minutes)).toEqual([0, 15, 25, 10])
    expect(heat[1]!.xp).toBe(0)
  })

  it('stores reports under period:period_key and merges AI advice like the desktop', async () => {
    const { coach, sync } = await load()
    const now = at(4, 12)
    const sig = coach.coachSignals(sync.emptyCache('u'), now)
    const stats = coach.habitStats(sig, 'week', 0, '2026-12-04')
    const ctx = coach.adviceContext(sig, 'week', '2026-12-04')
    expect(ctx.planDates).toEqual([
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ])
    const offline = coach.offlineAdvice(stats, ctx)
    const ai = coach.mergeAdvice(
      {
        ...offline,
        headline: 'AI',
        motivation: '',
        recommendations: [{ title: 'r', why: 'w', action: 'a', route: '/nowhere/deep', minutes: 5 }],
        nextPeriodPlan: [
          { day: '2026-12-01', focus: 'old', modules: ['reading'], activities: ['x'], minutes: 10 },
          { day: '2026-12-06', focus: 'b', modules: ['reading', 'reading'], activities: ['x'], minutes: 10 },
          { day: '2026-12-05', focus: 'a', modules: ['grammar'], activities: ['x'], minutes: 10 },
        ],
      },
      ctx,
      offline,
    )
    expect(ai.recommendations[0]!.route).toBe('/journey')
    expect(ai.nextPeriodPlan.map((d) => d.day)).toEqual(['2026-12-05', '2026-12-06'])
    expect(ai.nextPeriodPlan[1]!.modules).toEqual(['reading'])
    expect(ai.motivation).toBe(offline.motivation)
    const req = coach.adviceRequest(stats, ctx, sig, offline)
    expect(JSON.stringify(req).length).toBeLessThan(12_000)
    const r = coach.reportRow(stats, ai, { source: 'ai', provider: 'gemini', fallbackReason: null }, now)
    expect(r.row_key).toBe(`week:${stats.key}`)
    expect(typeof r.data.stats).toBe('string')
    const cache = sync.applyRows(sync.emptyCache('u'), [r])
    const [view] = coach.coachReportList(cache)
    expect(view).toMatchObject({ key: r.row_key, period: 'week', source: 'ai', appliedAt: null })
    expect(view!.advice.headline).toBe('AI')
    expect(view!.stats?.studyMinutes).toBe(0)
    expect(coach.phoneRoute('/vocabulary/review')).toBe('/review')
    expect(coach.phoneRoute('/cinema')).toBe('/stories')
    expect(coach.phoneRoute('/listening')).toBe('/listening')
  })

  it('applies a report plan as lessons rows and marks the report applied', async () => {
    const { coach, sync } = await load()
    const now = at(4, 12)
    const plan = [
      { day: '2026-12-03', focus: 'past', modules: ['reading' as const], activities: ['x'], minutes: 20 },
      {
        day: '2026-12-05',
        focus: 'Nghe',
        modules: ['listening' as const, 'vocabulary' as const],
        activities: ['a', 'b'],
        minutes: 30,
      },
      { day: '2026-12-06', focus: 'Đọc', modules: ['reading' as const], activities: ['c'], minutes: 20 },
    ]
    const report = coach.reportRow(
      coach.habitStats(coach.coachSignals(null, now), 'week', 0, '2026-12-04'),
      {
        ...coach.offlineAdvice(
          coach.habitStats(coach.coachSignals(null, now), 'week', 0, '2026-12-04'),
          coach.adviceContext(coach.coachSignals(null, now), 'week', '2026-12-04'),
        ),
        nextPeriodPlan: plan,
      },
      { source: 'offline', provider: null, fallbackReason: null },
      now,
    )
    const cache = sync.applyRows(sync.emptyCache('u'), [
      report,
      row('lessons', '2026-12-06:reading:rd-1', {
        date: '2026-12-06',
        module: 'reading',
        title: 'R',
        content_ref: 'rd-1',
        status: 'todo',
        position: 0,
      }),
      row('reading_history', 'web:h', { passage_id: 'rd-a1' }),
    ])
    const items = [
      { id: 'ls-a1', title: 'A1 track', cefr: 'A1' as const },
      { id: 'ls-b1', title: 'B1 track', cefr: 'B1' as const },
    ]
    const res = coach.applyPlanRows(cache, { key: report.row_key, plan }, (m) => (m === 'listening' ? items : []), now)
    expect(res.dates).toEqual(['2026-12-05', '2026-12-06'])
    expect(res.created).toBe(2)
    expect(res.skipped).toBe(1)
    const lessons = res.rows.filter((r) => r.tbl === 'lessons')
    // Trình độ tự khai mặc định A1 → bài A1
    expect(lessons.map((r) => r.row_key)).toEqual([
      '2026-12-05:listening:ls-a1',
      '2026-12-05:vocabulary:Review due flashcards',
    ])
    expect(lessons[0]!.data).toMatchObject({ module: 'listening', estimated_minutes: 15, status: 'todo', position: 0 })
    expect(String(lessons[0]!.data.description)).toContain('AI Coach · Nghe')
    const applied = res.rows.find((r) => r.tbl === 'coach_reports')!
    expect(applied.data.applied_at).toBe(now.toISOString())
    expect(coach.completedRefs(cache).has('rd-a1')).toBe(true)
    expect(
      coach.pickContent(
        'reading',
        '2026-12-05',
        new Set(['a']),
        [
          { id: 'a', title: 'A', cefr: 'B1' },
          { id: 'b', title: 'B', cefr: 'C2' },
        ],
        'B1',
      ).ref,
    ).toBe('b')
  })

  it('keeps Q&A history and reads pushed schedules', async () => {
    const { coach, sync } = await load()
    const now = at(4, 12)
    const q = coach.qaRow(
      { question: 'Khi nào?', answer: 'Lúc 20:00', source: 'ai', provider: 'gemini' },
      now,
      'web:q1',
    )
    expect(q.data).toMatchObject({
      question: 'Khi nào?',
      source: 'ai',
      provider: 'gemini',
      created_at: now.toISOString(),
    })
    const cache = sync.applyRows(sync.emptyCache('u'), [q])
    expect(coach.qaHistory(cache)[0]).toMatchObject({ key: 'web:q1', answer: 'Lúc 20:00' })
    const s = coach.parsePushedSchedules({
      schedules: { weeklyReport: { enabled: false, weekday: 3 } },
      reminderTime: '21:15',
    })
    expect(s.weeklyReport).toMatchObject({ enabled: false, weekday: 3, time: '20:00' })
    expect(s.eveningReminder.time).toBe('21:15')
    expect(coach.parsePushedSchedules(null).morningBrief.time).toBe('07:00')
  })
})
// ===== end coach =====

// ===== tutor =====
describe('tutor sync', () => {
  const { applyRows, emptyCache } = tutorSync
  const now = new Date('2026-12-04T10:00:00.000Z')
  let n = 0
  const uuid = () => `web:t${++n}`
  const reply = (over: Record<string, unknown> = {}) => ({
    reply: 'Great! You went home.',
    corrections: [
      {
        original: 'I goed home',
        corrected: 'I went home',
        explanation: 'quá khứ',
        category: 'grammar',
        pattern: 'past simple',
      },
      { original: 'I goed home', corrected: 'I went home', explanation: 'trùng' },
      { original: 'ok', corrected: 'ok', explanation: 'không đổi' },
    ],
    newWords: [{ word: 'commute', meaning: 'đi làm', ipa: '', example: '' }],
    pronunciationTips: ['Say /t/ at the end.'],
    ...over,
  })

  it('reads desktop conversations and orders same-time turns user first', () => {
    const cache = applyRows(emptyCache('u'), [
      {
        tbl: 'tutor_conversations',
        row_key: 'dev:1',
        deleted: false,
        client_updated_at: '2026-12-01T00:00:00Z',
        data: {
          id: 1,
          mode: 'ielts',
          title: 'Desk chat',
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:05:00Z',
        },
      },
      {
        tbl: 'tutor_messages',
        row_key: 'dev:3',
        deleted: false,
        client_updated_at: '2026-12-01T00:05:00Z',
        data: {
          id: 3,
          role: 'assistant',
          content: 'Hi there',
          created_at: '2026-12-01T00:05:00Z',
          conversation_key: 'dev:1',
        },
      },
      {
        tbl: 'tutor_messages',
        row_key: 'dev:2',
        deleted: false,
        client_updated_at: '2026-12-01T00:05:00Z',
        data: { id: 2, role: 'user', content: 'Hello', created_at: '2026-12-01T00:05:00Z', conversation_key: 'dev:1' },
      },
    ])
    const [c] = tutor.conversations(cache)
    expect(c).toMatchObject({
      key: 'dev:1',
      mode: 'ielts',
      title: 'Desk chat',
      messageCount: 2,
      lastMessage: 'Hi there',
    })
    expect(
      tutor
        .messagesByConversation(cache)
        .get('dev:1')!
        .map((m) => m.role),
    ).toEqual(['user', 'assistant'])
    expect(tutor.conversations(cache, 'hello')).toHaveLength(1)
    expect(tutor.conversations(cache, 'nothing')).toHaveLength(0)
  })

  it('writes a turn like the desktop: messages with conversation_key, title, mistakes, capped XP', () => {
    const created = tutor.newConversationRows('friendly', now, '', 'web:c1')
    let cache = applyRows(emptyCache('u'), created.rows)
    const rows = tutor.sendRows(
      cache,
      { conversationKey: 'web:c1', message: 'I goed home yesterday', reply: reply() },
      now,
      uuid,
    )
    const msgs = rows.filter((r) => r.tbl === 'tutor_messages')
    expect(msgs.map((r) => r.data.role)).toEqual(['user', 'assistant'])
    expect(msgs.every((r) => r.data.conversation_key === 'web:c1' && r.row_key.startsWith('web:'))).toBe(true)
    expect(JSON.parse(String(msgs[0]!.data.corrections))).toHaveLength(1)
    const conv = rows.find((r) => r.tbl === 'tutor_conversations')!
    expect(conv.data).toMatchObject({ title: 'I goed home yesterday', mode: 'friendly', updated_at: now.toISOString() })
    const mistake = rows.find((r) => r.tbl === 'learner_mistakes')!
    expect(mistake.row_key).toBe('grammar:past simple')
    expect(mistake.data).toMatchObject({ count: 1, example: 'I goed home', correction: 'I went home' })
    const act = rows.find((r) => r.tbl === 'activity_log')!
    expect(act.data).toMatchObject({
      module: 'tutor',
      action: 'tutor_message',
      skill: 'writing',
      xp: 2,
      ref: 'tutor:web:c1',
    })
    cache = applyRows(cache, rows)
    const again = tutor.sendRows(
      cache,
      { conversationKey: 'web:c1', message: 'x', reply: reply(), viaVoice: true },
      now,
      uuid,
    )
    expect(again.find((r) => r.tbl === 'learner_mistakes')!.data.count).toBe(2)
    expect(again.find((r) => r.tbl === 'activity_log')!.data.skill).toBe('speaking')
    expect(again.find((r) => r.tbl === 'tutor_conversations')!.data.title).toBe('I goed home yesterday')
    // Trần 20 XP/ngày
    const xpRows = Array.from({ length: 10 }, (_, i) => ({
      tbl: 'xp_events',
      row_key: `web:x${i}`,
      deleted: false,
      client_updated_at: now.toISOString(),
      data: { amount: 2, source: 'tutor_message', date: '2026-12-04', created_at: now.toISOString() },
    }))
    cache = applyRows(cache, xpRows)
    expect(tutor.tutorXpToday(cache, now)).toBeGreaterThanOrEqual(20)
    const capped = tutor.sendRows(cache, { conversationKey: 'web:c1', message: 'y', reply: reply() }, now, uuid)
    expect(capped.find((r) => r.tbl === 'activity_log')!.data.xp).toBe(0)
    expect(capped.some((r) => r.tbl === 'xp_events')).toBe(false)
    expect(tutor.mistakes(cache)[0]).toMatchObject({ pattern: 'past simple', count: 1 })
  })

  it('renames, deletes a conversation with its messages, and imports the old local chat', () => {
    const imported = tutor.importLocalChat(
      [
        { role: 'user', content: 'Hello', at: '2026-11-01T00:00:00Z' },
        { role: 'assistant', content: 'Hi!', at: '2026-11-01T00:00:01Z' },
      ],
      now,
      uuid,
    )!
    let cache = applyRows(emptyCache('u'), imported.rows)
    expect(tutor.messagesByConversation(cache).get(imported.key)).toHaveLength(2)
    cache = applyRows(cache, tutor.updateConversationRow(cache, imported.key, { title: 'Old', mode: 'casual' }, now))
    expect(tutor.conversations(cache)[0]).toMatchObject({ title: 'Old', mode: 'casual' })
    const del = tutor.deleteConversationRows(cache, imported.key, now)
    expect(del).toHaveLength(3)
    expect(del.every((r) => r.deleted)).toBe(true)
    cache = applyRows(cache, del)
    expect(tutor.conversations(cache)).toHaveLength(0)
    expect(tutor.importLocalChat([], now)).toBeNull()
  })

  it('saves a suggested word once with a new review card', () => {
    const rows = tutor.saveWordRows(
      null,
      { word: ' Commute ', meaning: 'đi làm', ipa: 'kəˈmjuːt', example: 'I commute.' },
      'tutor:web:c1',
      now,
      uuid,
    )
    expect(rows.map((r) => r.tbl)).toEqual(['vocabulary', 'review_schedules', 'activity_log', 'xp_events'])
    expect(rows[0]!.row_key).toBe('commute')
    expect(rows[1]!.data).toMatchObject({ word_key: 'commute', state: 'new' })
    const cache = applyRows(emptyCache('u'), rows)
    expect(tutor.hasWord(cache, 'COMMUTE')).toBe(true)
    expect(tutor.saveWordRows(cache, { word: 'commute', meaning: '', ipa: '', example: '' }, '', now)).toEqual([])
  })
})
// ===== end tutor =====

describe('en-path', () => {
  it('loads', () => expect(true).toBe(true))
})
