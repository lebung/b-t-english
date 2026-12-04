// Khoá Java trên điện thoại: tiến độ đọc từ lesson_attempts như desktop, xếp lớp, luyện xếp dòng/tìm lỗi, bản nháp, AI
import { describe, expect, it } from 'vitest'
import { checkOrder } from '../../src/modules/code/shared/check'
import { exerciseStatus, nextProbe, settle, type PlacementState } from '../../src/modules/code/shared/track'
import { BANK, certExplainInput } from '../../web/src/lib/cert'
import { PRACTICE, TRACK } from '../../web/src/lib/course/content'
import {
  bugItems,
  checkDrillOrder,
  drillActivityRows,
  drillFor,
  parsonsItems,
  shuffleLines,
} from '../../web/src/lib/course/drill'
import {
  courseOverview,
  courseState,
  exerciseView,
  floorsOf,
  placementRows,
  placementView,
  practiceXp,
  splitTasks,
  XP_BONUS,
  XP_PER_TASK,
} from '../../web/src/lib/course/state'
import { errorReference, explainInput, loadDraft, saveDraft, clearDraft } from '../../web/src/lib/course/tutor'
import { memoryKV } from '../../web/src/lib/supabase'
import { applyRows, emptyCache, type PushRow } from '../../web/src/lib/sync'

const seq = () => {
  let n = 0
  return () => `web:id-${++n}`
}
const rng = () => 0.42
const now = new Date('2026-12-04T09:00:00Z')

// Một dòng lesson_attempts như desktop ghi (details là chuỗi JSON)
const desktopRow = (key: string, data: Record<string, unknown>): PushRow => ({
  tbl: 'lesson_attempts',
  row_key: key,
  data: { duration_sec: 0, score: null, title: 'x', ...data, details: JSON.stringify(data.details) },
  deleted: false,
  client_updated_at: String(data.created_at),
})

describe('web Java course – same progress as the desktop app', () => {
  it('starts with no placement and the first open exercise as next', () => {
    const s = courseState(emptyCache('u'))
    const ov = courseOverview(s)
    expect(ov.placementDone).toBe(false)
    expect(ov.exercises).toHaveLength(TRACK.exercises.length)
    expect(ov.practice).toHaveLength(PRACTICE.length)
    expect(ov.next?.slug).toBe(TRACK.exercises.find((e) => e.prerequisites.length === 0)?.slug)
    expect(ov.progress).toMatchObject({ xp: 0, level: 1, done: 0, total: TRACK.exercises.length })
    // Tầng tăng dần, tầng đầu có bài không cần tiên quyết
    const floors = floorsOf(ov.exercises)
    expect(floors[0]![0]).toBe(0)
    expect(floors.map((f) => f[0])).toEqual([...floors.map((f) => f[0])].sort((a, b) => a - b))
  })

  it('reads desktop exercise attempts, cert XP and the latest placement', () => {
    const first = TRACK.exercises[0]!
    let cache = emptyCache('u')
    cache = applyRows(cache, [
      desktopRow('d:1', {
        module: 'code',
        content_ref: first.slug,
        created_at: '2026-12-01T10:00:00Z',
        details: { passed: [1, 2], complete: false, xp: 0 },
      }),
      desktopRow('d:2', {
        module: 'code',
        content_ref: first.slug,
        created_at: '2026-12-01T10:05:00Z',
        details: { passed: [1, 2, 3, 4], complete: true, xp: 85 },
      }),
      desktopRow('d:3', {
        module: 'code-cert',
        content_ref: 'q:x',
        created_at: '2026-12-01T11:00:00Z',
        details: { xp: 2 },
      }),
      desktopRow('d:4', {
        module: 'code-placement',
        content_ref: 'placement',
        created_at: '2026-12-01T09:00:00Z',
        details: { known: ['strings'] },
      }),
      desktopRow('d:5', {
        module: 'code-placement',
        content_ref: 'placement',
        created_at: '2026-12-02T09:00:00Z',
        details: { known: [] },
      }),
    ])
    const s = courseState(cache)
    expect(s.done.has(first.slug)).toBe(true)
    expect([...s.best.get(first.slug)!]).toEqual([1, 2, 3, 4])
    expect(s.xp).toBe(87)
    expect(s.placementDone).toBe(true)
    // Lần xếp lớp mới nhất (rỗng) thắng
    expect(s.mastered.has('strings')).toBe(false)
    for (const c of first.concepts) expect(s.mastered.has(c)).toBe(true)
    const ov = courseOverview(s)
    expect(ov.exercises.find((e) => e.slug === first.slug)).toMatchObject({ status: 'done', bestTasks: 4 })
    expect(ov.next?.slug).not.toBe(first.slug)
  })

  it('writes the placement in the desktop format and marks known exercises', () => {
    const s = courseState(emptyCache('u'))
    const known = [...TRACK.exercises[0]!.concepts, 'not-a-concept']
    const out = placementRows(known, s, now, seq())
    expect(out.known).toEqual(TRACK.exercises[0]!.concepts)
    expect(out.rows).toHaveLength(1)
    const row = out.rows[0]!
    expect(row).toMatchObject({ tbl: 'lesson_attempts', row_key: 'web:id-1' })
    expect(row.data).toMatchObject({
      module: 'code-placement',
      content_ref: 'placement',
      title: 'Java placement',
      duration_sec: 0,
      score: out.known.length / TRACK.concepts.length,
    })
    expect(JSON.parse(String(row.data.details))).toEqual({ known: out.known })
    expect(out.skippedExercises).toBe(1)
    const after = courseState(applyRows(emptyCache('u'), out.rows))
    expect(after.placementDone).toBe(true)
    expect(courseOverview(after).exercises[0]!.status).toBe('known')
    // "Tôi mới bắt đầu": xếp lớp rỗng
    expect(JSON.parse(String(placementRows([], s, now, seq()).rows[0]!.data.details))).toEqual({ known: [] })
  })

  it('runs the adaptive placement to the end with Parsons probes', () => {
    const v = placementView()
    expect(v.probes.length).toBeGreaterThan(5)
    for (const p of v.probes) expect(checkOrder(p.step, p.step.lines)).toBe(true)
    const graph = { exercises: v.graph }
    let state: PlacementState = { known: [], unknown: [] }
    let asked = 0
    for (let c = nextProbe(graph, state, v.probeable); c && asked < 30; c = nextProbe(graph, state, v.probeable)) {
      state = settle(graph, state, c, true)
      asked++
    }
    expect(asked).toBeLessThan(v.probeable.length)
    expect(v.probeable.every((c) => state.known.includes(c))).toBe(true)
  })

  it('builds the exercise view with lesson, tasks, starter, exemplar and the desktop reward', () => {
    const s = courseState(emptyCache('u'))
    const e = TRACK.exercises[0]!
    const v = exerciseView(e.slug, s)!
    expect(v.kind).toBe('concept')
    expect(v.tasks).toHaveLength(e.tasks.length)
    expect(v.tasksEn).toEqual(e.tasks)
    expect(v.starter).toEqual(e.files.solution)
    expect(v.exemplar.length).toBeGreaterThan(0)
    expect(v.rewardXp).toBe(XP_PER_TASK * e.tasks.length + XP_BONUS)
    expect(v.docs.introduction.length).toBeGreaterThan(50)
    const { tasks } = splitTasks(v.docsEn.instructions)
    expect([...tasks.keys()]).toEqual(e.tasks.map((t) => t.id))

    const locked = TRACK.exercises.find((x) => exerciseStatus(x, s.mastered, s.done) === 'locked')!
    const lv = exerciseView(locked.slug, s)!
    expect(lv.status).toBe('locked')
    expect(lv.missing.length).toBeGreaterThan(0)

    const p = PRACTICE[0]!
    const pv = exerciseView(p.slug, s)!
    expect(pv.kind).toBe('practice')
    expect(pv.rewardXp).toBe(practiceXp(p.difficulty))
    expect(pv.tasks).toHaveLength(1)
    expect(exerciseView('nope', s)).toBeNull()
  })
})

describe('web Java phone practice – Parsons and spot the bug from the exemplar', () => {
  const lasagna = TRACK.exercises.find((e) => e.slug === 'lasagna') ?? TRACK.exercises[0]!
  const rich = TRACK.exercises.find((e) => parsonsItems(e.files.exemplar).length > 0)!

  it('makes line-ordering questions that accept the exemplar order', () => {
    const items = parsonsItems(rich.files.exemplar)
    expect(items.length).toBeGreaterThan(0)
    for (const it of items) {
      expect(it.step.lines.length).toBeGreaterThanOrEqual(3)
      expect(checkDrillOrder(it, it.step.lines)).toBe(true)
      expect(checkDrillOrder(it, [...it.step.lines].reverse())).toBe(
        it.step.lines.join() === [...it.step.lines].reverse().join(),
      )
      const shuffled = shuffleLines(it.step.lines, rng)
      expect(shuffled.map((x) => x.l).sort()).toEqual([...it.step.lines].sort())
    }
  })

  it('plants exactly one changed line per bug question, with a Vietnamese explanation', () => {
    let compile = 0
    for (const e of [...TRACK.exercises, ...PRACTICE.slice(0, 30)]) {
      for (const b of bugItems(e.files.exemplar, rng)) {
        expect(b.lines[b.bad]).not.toBe(b.fixed)
        expect(b.lines.filter((l, i) => i !== b.bad && l.trim() === b.lines[b.bad]!.trim())).toHaveLength(0)
        expect(b.vi.length).toBeGreaterThan(5)
        if (b.type === 'compile') compile++
      }
    }
    expect(compile).toBeGreaterThan(5)
    expect(drillFor(lasagna.files.exemplar, 8, rng).length).toBeGreaterThan(0)
    expect(drillFor(rich.files.exemplar, 3, rng)).toHaveLength(
      Math.min(3, drillFor(rich.files.exemplar, 99, rng).length),
    )
  })

  it('logs a finished drill for the streak without XP', () => {
    const rows = drillActivityRows('lasagna', 'Cook Your Lasagna', 3, 4, 300, now, seq())
    expect(rows).toHaveLength(1)
    expect(rows[0]!.tbl).toBe('activity_log')
    expect(rows[0]!.data).toMatchObject({
      module: 'code',
      action: 'code_drill',
      ref: 'lasagna',
      xp: 0,
      minutes: 5,
      score: 0.75,
    })
  })
})

describe('web Java drafts and AI inputs', () => {
  it('keeps a per-user draft only while it matches the starter files', () => {
    const kv = memoryKV()
    const starter = [{ path: 'src/main/java/A.java', content: 'class A {}' }]
    expect(loadDraft(kv, 'u1', 'a', starter)).toBeNull()
    saveDraft(kv, 'u1', 'a', [{ path: 'src/main/java/A.java', content: 'class A { int x; }' }])
    expect(loadDraft(kv, 'u1', 'a', starter)![0]!.content).toBe('class A { int x; }')
    expect(loadDraft(kv, 'u2', 'a', starter)).toBeNull()
    expect(loadDraft(kv, 'u1', 'a', [{ path: 'B.java', content: '' }])).toBeNull()
    clearDraft(kv, 'u1', 'a')
    expect(loadDraft(kv, 'u1', 'a', starter)).toBeNull()
  })

  it('builds bounded structured input for the code tutor', () => {
    const one = explainInput({
      name: 'Lasagna',
      instructions: 'x'.repeat(5000),
      files: [{ path: 'src/A.java', content: 'class A {}' }],
      question: '',
    })
    expect(one.task).toHaveLength(3000)
    expect(one.code).toBe('class A {}')
    expect(one.problem).toMatch(/phone/)
    const two = explainInput({
      name: 'L',
      instructions: '',
      files: [
        { path: 'src/A.java', content: 'a' },
        { path: 'src/B.java', content: 'b' },
      ],
      question: '  why?  ',
    })
    expect(two.code).toBe('// A.java\na\n\n// B.java\nb')
    expect(two.problem).toBe('why?')
  })

  it('lists the common Java errors with the shared Vietnamese explanations', () => {
    const refs = errorReference()
    expect(refs.filter((r) => r.kind === 'compile').length).toBeGreaterThanOrEqual(18)
    expect(refs.filter((r) => r.kind === 'runtime').length).toBe(5)
    for (const r of refs) expect(r.vi.length).toBeGreaterThan(10)
  })

  it('builds the cert tutor input like the desktop', () => {
    const q = BANK.questions.find((x) => x.code && x.answers.length === 1)!
    const wrong = q.options.findIndex((_, i) => !q.answers.includes(i))
    const input = certExplainInput(q, [wrong, wrong, 99])
    expect(input.given).toBe(String.fromCharCode(65 + wrong))
    expect(input.code).toBe(q.code)
    expect(input.options).toHaveLength(q.options.length)
    expect(input.options[q.answers[0]!]).toMatch(/\(đúng\)$/)
    expect(certExplainInput(q, []).given).toBe('(không chọn)')
  })
})
