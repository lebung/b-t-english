// Phase 6 (programming): Java certification prep (1Z0-830) – lessons per topic area, practice with instant feedback,
// timed 50-question mock exams whose keys stay in main until handed in, and programming XP for all of it.
// Set LQ_TEST_JAVA_CERT=1 (with a JDK 21+) to also compile and run every code question against its answer key.
import { execFile, spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import bank from '../../src/modules/code/content/java-cert.json'
import type { NullTelegram, TelegramReply } from '../../src/main/kernel/telegram/port'
import { CERT_XP } from '../../src/modules/code/main/cert'
import { parseArea } from '../../src/modules/code/main/certTelegram'
import {
  CERT_AREAS,
  CERT_EXAM,
  type CertBank,
  type CertChecked,
  type CertLessonView,
  type CertMockResult,
  type CertMockView,
  type CertOverview,
  type CertQuestionView,
} from '../../src/modules/code/shared/cert'
import type { TrackProgress } from '../../src/modules/code/shared/track'
import { makeApp } from '../helpers/kernel'

const BANK = bank as unknown as CertBank
const KEY = new Map(BANK.questions.map((q) => [q.id, q]))
const wrongOf = (id: string) => {
  const q = KEY.get(id)!
  return [q.options.findIndex((_, i) => !q.answers.includes(i))]
}

describe('programming mode – Java certification prep', () => {
  it('shows the exam facts and one card per topic area with its lesson and questions', async () => {
    const { call } = await makeApp()
    const o = await call<CertOverview>('code:certOverview')
    expect(o.exam).toMatchObject({ code: '1Z0-830', questions: 50, minutes: 120, passPercent: 68 })
    expect(o.areas.map((a) => a.id)).toEqual(CERT_AREAS.map((a) => a.id))
    expect(o.totalQuestions).toBe(BANK.questions.length)
    for (const a of o.areas) {
      expect(a.questions, a.id).toBeGreaterThanOrEqual(CERT_AREAS.find((x) => x.id === a.id)!.mock)
      expect(a).toMatchObject({ lessonRead: false, answered: 0, accuracy: null })
    }
    expect(o.mocks).toEqual([])
    expect(o.mastered).toBe(0)
  })

  it('a lesson earns programming XP once; the shared streak counts the day', async () => {
    const { call, kernel } = await makeApp()
    const before = await call<TrackProgress>('code:progress')
    const l = await call<CertLessonView>('code:certLesson', { area: 'streams' })
    expect(l).toMatchObject({ area: 'streams', read: false, prev: { id: 'collections' }, next: { id: 'modules' } })
    expect(l.md.length).toBeGreaterThan(800)
    const r1 = await call<{ xp: number; lesson: CertLessonView }>('code:certRead', { area: 'streams', seconds: 300 })
    expect(r1.xp).toBe(CERT_XP.lesson)
    expect(r1.lesson.read).toBe(true)
    const r2 = await call<{ xp: number }>('code:certRead', { area: 'streams', seconds: 10 })
    expect(r2.xp).toBe(0)
    expect((await call<TrackProgress>('code:progress')).xp).toBe(before.xp + CERT_XP.lesson)
    expect(kernel.db.value("SELECT COUNT(*) FROM activity_log WHERE module = 'code' AND action = 'code_cert'")).toBe(1)
    // English XP is untouched
    expect(kernel.db.value("SELECT COALESCE(SUM(xp), 0) FROM activity_log WHERE module <> 'code'")).toBe(0)
    const o = await call<CertOverview>('code:certOverview')
    expect(o.areas.find((a) => a.id === 'streams')?.lessonRead).toBe(true)
  })

  it('rejects an unknown area or question', async () => {
    const { call } = await makeApp()
    await expect(call('code:certLesson', { area: 'nope' })).rejects.toThrow()
    await expect(call('code:certCheck', { id: 'no-such-question', given: [0] })).rejects.toThrow(/not_found/)
  })

  it('the AI tutor explains a missed question, but only once it has been answered (mock provider)', async () => {
    const { call } = await makeApp({ mockAi: true })
    const q = BANK.questions.find((x) => x.area === 'flow')!
    const given = wrongOf(q.id)
    // asking before answering would give the key away
    await expect(call('code:certExplain', { id: q.id, given })).rejects.toThrow(/invalid/)
    const checked = await call<{ correct: boolean; aiAvailable: boolean }>('code:certCheck', { id: q.id, given })
    expect(checked).toMatchObject({ correct: false, aiAvailable: true })
    const ai = await call<{ explanationVi: string; hint: string; provider: string }>('code:certExplain', {
      id: q.id,
      given,
    })
    expect(ai.provider).toBe('mock')
    expect(ai.explanationVi).toContain(String.fromCharCode(65 + given[0]!))
    expect(ai.hint.length).toBeGreaterThan(10)
    await expect(call('code:certExplain', { id: 'no-such-question', given: [0] })).rejects.toThrow(/not_found/)
  })

  it('practice: no key before checking, unanswered first, then missed; XP only for the first right answer', async () => {
    const { call } = await makeApp()
    const area = 'exceptions'
    const total = BANK.questions.filter((q) => q.area === area).length
    const first = await call<CertQuestionView[]>('code:certPractice', { area, count: 5 })
    expect(first).toHaveLength(5)
    expect(first.every((q) => q.area === area)).toBe(true)
    const text = JSON.stringify(first)
    for (const q of first) expect(text).not.toContain(KEY.get(q.id)!.explanation)
    expect(text).not.toMatch(/"answers"|compileError|"exception"/)

    const [a, b] = first
    const right = await call<CertChecked & { xp: number }>('code:certCheck', {
      id: a!.id,
      given: KEY.get(a!.id)!.answers,
    })
    expect(right).toMatchObject({ correct: true, xp: CERT_XP.firstCorrect })
    expect(right.explanation).toBe(KEY.get(a!.id)!.explanation)
    const again = await call<{ xp: number; correct: boolean }>('code:certCheck', {
      id: a!.id,
      given: KEY.get(a!.id)!.answers,
    })
    expect(again).toMatchObject({ correct: true, xp: 0 })
    const wrong = await call<CertChecked & { xp: number }>('code:certCheck', { id: b!.id, given: wrongOf(b!.id) })
    expect(wrong).toMatchObject({ correct: false, xp: 0, answers: KEY.get(b!.id)!.answers })

    // the whole area: everything never answered comes first, then the missed one, the right one last
    const next = await call<CertQuestionView[]>('code:certPractice', { area, count: 50 })
    expect(next).toHaveLength(total)
    expect(next.at(-1)?.id).toBe(a!.id)
    expect(next.at(-2)?.id).toBe(b!.id)

    const o = await call<CertOverview>('code:certOverview')
    expect(o.areas.find((x) => x.id === area)).toMatchObject({ answered: 2, correct: 1, accuracy: 0.5 })
    expect(o.mastered).toBe(1)
  })

  it('Telegram /ocp: a single-answer question with letter buttons; a press checks it and offers the next', async () => {
    const { call, kernel } = await makeApp()
    const tg = kernel.telegram as NullTelegram
    const cmd = tg.commands.find((c) => c.name === 'ocp')!
    expect(cmd.description.vi).toMatch(/OCP/)
    expect(parseArea('streams')).toBe('streams')
    expect(parseArea('7')).toBe('streams')
    expect(parseArea('ngoai le')).toBe('exceptions')
    expect(parseArea('')).toBeNull()

    const reply = (await cmd.run({ chatId: '1', args: 'collections' })) as TelegramReply
    const buttons = reply.buttons![0]!
    const [, , id, , area] = buttons[0]!.data.split(':')
    const q = KEY.get(id!)!
    expect(q.area).toBe('collections')
    expect(q.answers).toHaveLength(1)
    expect(buttons.map((b) => b.text)).toEqual(q.options.map((_, i) => String.fromCharCode(65 + i)))
    for (const b of buttons) expect(Buffer.byteLength(b.data)).toBeLessThanOrEqual(64)
    expect(reply.html).toContain('Java OCP')
    expect(reply.html).not.toContain(q.explanation.slice(0, 40))

    const cb = tg.callbacks.get('ocp')!
    const right = (await cb(`ocp:a:${id}:${q.answers[0]}:${area}`, { chatId: '1', args: '' })) as TelegramReply
    expect(right.html).toMatch(/Chính xác/)
    expect(right.html).toContain(`+${CERT_XP.firstCorrect} XP`)
    expect(right).toMatchObject({ edit: true, buttons: [[{ data: 'ocp:n:collections' }]] })
    const o = await call<CertOverview>('code:certOverview')
    expect(o.areas.find((a) => a.id === 'collections')).toMatchObject({ answered: 1, correct: 1 })

    // the next question skips the one just answered right
    const next = (await cb('ocp:n:collections', { chatId: '1', args: '' })) as TelegramReply
    expect(next.buttons![0]![0]!.data).not.toContain(`:${id}:`)
    const bad = (await cb('ocp:a:no-such-question:0:all', { chatId: '1', args: '' })) as TelegramReply
    expect(bad.text).toMatch(/Không tìm thấy/)
  })

  it('mixed practice draws from every area', async () => {
    const { call } = await makeApp()
    const qs = await call<CertQuestionView[]>('code:certPractice', { area: null, count: 50 })
    expect(qs).toHaveLength(50)
    expect(new Set(qs.map((q) => q.id)).size).toBe(50)
  })

  it('mock exam: 50 questions spread like the real exam, keys hidden; scored once; review shows everything', async () => {
    const { call, kernel } = await makeApp()
    const m = await call<CertMockView>('code:certMock')
    expect(m.minutes).toBe(CERT_EXAM.minutes)
    expect(m.questions).toHaveLength(CERT_EXAM.questions)
    expect(new Set(m.questions.map((q) => q.id)).size).toBe(CERT_EXAM.questions)
    for (const a of CERT_AREAS) expect(m.questions.filter((q) => q.area === a.id).length, a.id).toBe(a.mock)
    const text = JSON.stringify(m)
    expect(text).not.toMatch(/"answers"|"explanation"|compileError|"exception"/)

    // answer 40 right and 10 wrong: 80% passes
    const ids = m.questions.map((q) => q.id)
    const answers = Object.fromEntries(ids.map((id, i) => [id, i < 40 ? KEY.get(id)!.answers : wrongOf(id)]))
    const before = (await call<TrackProgress>('code:progress')).xp
    const res = await call<CertMockResult>('code:certSubmitMock', { mockId: m.mockId, ids, answers, seconds: 3600 })
    expect(res).toMatchObject({ correct: 40, total: 50, percent: 80, passed: true, seconds: 3600 })
    expect(res.xp).toBe(40 * CERT_XP.mockPerCorrect + CERT_XP.mockPassed)
    expect(res.byArea.reduce((s, a) => s + a.total, 0)).toBe(50)
    expect(res.review).toHaveLength(50)
    expect(res.review.every((r) => r.explanation.length > 0)).toBe(true)
    expect((await call<TrackProgress>('code:progress')).xp).toBe(before + res.xp)

    // handed in twice: rejected; the stored result reads back the same
    await expect(call('code:certSubmitMock', { mockId: m.mockId, ids, answers, seconds: 3600 })).rejects.toThrow(
      /invalid/,
    )
    const again = await call<CertMockResult>('code:certMockResult', { attemptId: res.attemptId })
    expect(again).toMatchObject({ correct: 40, percent: 80, passed: true, xp: res.xp })
    expect(kernel.db.value("SELECT COUNT(*) FROM lesson_attempts WHERE module = 'code-cert'")).toBe(1)

    const o = await call<CertOverview>('code:certOverview')
    expect(o.mocks).toHaveLength(1)
    expect(o.mocks[0]).toMatchObject({ attemptId: res.attemptId, percent: 80, passed: true })
    expect(o.mastered).toBe(40)
  })

  it('mock exam: unanswered questions count as wrong and a low score fails', async () => {
    const { call } = await makeApp()
    const m = await call<CertMockView>('code:certMock')
    const ids = m.questions.map((q) => q.id)
    const res = await call<CertMockResult>('code:certSubmitMock', { mockId: m.mockId, ids, answers: {}, seconds: 60 })
    expect(res).toMatchObject({ correct: 0, percent: 0, passed: false, xp: 0 })
    await expect(call('code:certMockResult', { attemptId: 999999 })).rejects.toThrow(/not_found/)
  })

  const JDK21 = (() => {
    if (process.env.LQ_TEST_JAVA_CERT !== '1') return false
    const r = spawnSync('java', ['-version'], { encoding: 'utf8' })
    return /version "(2[1-9]|[3-9]\d)/.test(`${r.stdout}${r.stderr}`)
  })()
  it.skipIf(!JDK21)(
    'every code question compiles and runs to exactly the outcome its key says (JDK 21)',
    async () => {
      // async, so the test worker stays responsive during the minutes the JDK runs take
      const script = path.join(__dirname, '../../scripts/verify-java-cert.cjs')
      const r = await new Promise<{ code: number; out: string }>((resolve) => {
        execFile(process.execPath, [script], { encoding: 'utf8', maxBuffer: 1 << 26 }, (err, stdout, stderr) =>
          resolve({ code: err ? Number(err.code ?? 1) : 0, out: `${stdout}\n${stderr}` }),
        )
      })
      expect(r.code, r.out).toBe(0)
      expect(r.out).toMatch(/all answers verified/)
    },
    30 * 60_000,
  )
})
