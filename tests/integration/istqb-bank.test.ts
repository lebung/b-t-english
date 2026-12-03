// Ngân hàng câu hỏi ISTQB: khoá "chọn HAI", khoá ẩn khi đang thi, LO lạ không bị ánh xạ ngầm, nhãn duyệt chỉ bằng AI
import { describe, expect, it, vi } from 'vitest'
import type { Kernel } from '../../src/main/kernel'
import { runModuleMigrations } from '../../src/main/db/migrations'
import { ISTQB_MIGRATIONS } from '../../src/modules/istqb/main/migrations'
import { QUALITY_STAGES } from '../../src/modules/istqb/main/prompts'
import { IstqbService } from '../../src/modules/istqb/main/service'
import { MISCONCEPTIONS, QUALITY_STAGE_VI } from '../../src/modules/istqb/shared/types'
import type { BankQuestionView, DisputeResult } from '../../src/modules/istqb/shared/views'
import type { TutorThreadView } from '../../src/modules/istqb/shared/tutor'
import { makeApp, makeKernel } from '../helpers/kernel'

// AI giải câu (istqb.solve) trả kết quả cho trước hoặc lỗi; các prompt khác chạy như thường
function solveAs(kernel: Kernel, out: { answer: string[]; confidence?: string } | Error) {
  const run = kernel.ai.run.bind(kernel.ai)
  return vi.spyOn(kernel.ai, 'run').mockImplementation(((spec: { id: string }, input: unknown) => {
    if (spec.id !== 'istqb.solve') return run(spec as never, input as never)
    if (out instanceof Error) return Promise.reject(out)
    return Promise.resolve({
      data: { answer: out.answer, reasoningVi: 'Lời giải thử.', confidence: out.confidence ?? 'high' },
      provider: 'mock',
      model: 'mock',
    })
  }) as typeof kernel.ai.run)
}

// Dựng dịch vụ ISTQB với đồng hồ cố định, AI giả và seed xác định
async function setup() {
  const t = new Date('2026-12-02T08:00:00Z').getTime()
  const { kernel } = await makeKernel({ now: () => new Date(t) })
  runModuleMigrations(kernel.db, 'istqb', ISTQB_MIGRATIONS)
  let seed = 0
  const svc = new IstqbService(kernel, () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280))
  return { kernel, svc }
}

const STEM = 'Which of the following is a typical test objective?'
const TWO = 'Which TWO of the following are typical objectives of testing? Select TWO options.'

describe('ISTQB bank – Select TWO', () => {
  it('a "Select TWO" import without a key is approved only with exactly two learner-chosen keys', async () => {
    const { kernel, svc } = await setup()
    solveAs(kernel, new Error('AI offline'))
    const q = (await svc.importQuestions({ text: TWO })).added[0]!
    expect(q).toMatchObject({ select: 2, answer: [], status: 'needs_review', answerBy: null })
    expect(q.note).toMatch(/AI chưa giải được/)
    expect(q.options).toHaveLength(5)
    expect(() => svc.setStatus({ id: q.id, version: 1, status: 'approved', answer: ['b'] })).toThrow(/đúng 2/)
    const v2 = svc.setStatus({ id: q.id, version: 1, status: 'approved', answer: ['d', 'b'] })
    expect(v2).toMatchObject({ version: 2, select: 2, answer: ['b', 'd'], status: 'approved', answerBy: 'learner' })
    expect(v2).toMatchObject({ humanReviewed: true, aiOnly: false })
  })

  it('a printed two-option key is kept and the reviewer answers two options', async () => {
    const { svc } = await setup()
    const q = (await svc.importQuestions({ text: `${TWO}\nAnswer: a, b` })).added[0]!
    expect(q).toMatchObject({ select: 2, answer: ['a', 'b'], status: 'approved', aiOnly: true })
    expect(q.review?.independentAnswer).toEqual(['a', 'b'])
  })
})

describe('ISTQB bank – keys hidden during an exam', () => {
  it('withholds every key, explanation and review while an attempt is in progress (server side)', async () => {
    const { svc } = await setup()
    const imported = (await svc.importQuestions({ text: `${STEM}\nAnswer: a` })).added[0]!
    expect(imported.answer).toEqual(['a'])
    const exam = svc.start({ mode: 'adaptive', nonNative: false, size: 5 })

    const bank = svc.bank()
    expect(bank.length).toBeGreaterThan(100)
    for (const q of bank)
      expect(q).toMatchObject({ keysHidden: true, answer: [], explanation: null, review: null, note: '' })
    const json = JSON.stringify(bank)
    expect(json).not.toMatch(/Đúng:|independentAnswer|optionsVi/)
    // Mọi cách đọc khác của bank cũng bị che, và duyệt lại (sẽ giải câu hỏi) bị từ chối
    expect(svc.setStatus({ id: imported.id, version: 1, status: 'flagged' })).toMatchObject({
      keysHidden: true,
      answer: [],
    })
    await expect(svc.reviewQuestion({ id: imported.id, version: 1 })).rejects.toThrow(/bài thi dở/)
    const during = (await svc.importQuestions({ text: 'Which activity belongs to test analysis?\nAnswer: a' }))
      .added[0]!
    expect(during).toMatchObject({ keysHidden: true, answer: [], review: null })

    svc.discard(exam.attemptId)
    const after = svc.bank().find((q) => q.id === imported.id)!
    expect(after).toMatchObject({ keysHidden: false, answer: ['a'] })
    expect(after.explanation).not.toBeNull()
  })
})

describe('ISTQB bank – §9 review stages', () => {
  it('an LO that is not in the syllabus is flagged for review, never silently mapped', async () => {
    const { svc } = await setup()
    const q = (await svc.importQuestions({ text: `${STEM}\nLO: FL-2.9.9\nAnswer: a` })).added[0]!
    expect(q.review?.conflict).toBe(false)
    expect(q.status).toBe('needs_review')
    expect(q.aiOnly).toBe(false)
    expect(q.lo).toMatch(/^FL-2\./)
    expect(q.note).toMatch(/FL-2\.9\.9.*không có trong syllabus/)
    expect(q.review?.stages.find((s) => s.stage === 'lo_classification')).toMatchObject({ ok: false })
    const ok = (await svc.importQuestions({ text: 'Which activity belongs to test analysis?\nAnswer: a' })).added[0]!
    expect(ok.review?.stages.find((s) => s.stage === 'lo_classification')).toMatchObject({ ok: true })
  })

  it('estimates difficulty (stage 9) and records the duplicate check as a named stage', async () => {
    const { svc } = await setup()
    // FL-4.2.2 là K3: ước lượng độ khó của người duyệt thay nhãn của bộ sinh
    const { added } = await svc.generate({ lo: 'FL-4.2.2', count: 2 })
    for (const q of added) {
      expect(q.difficulty).toBe('hard')
      expect(q.review?.difficulty).toMatchObject({ level: 'hard' })
      expect(q.review?.difficulty?.reason).toBeTruthy()
      expect(q.review?.stages.find((s) => s.stage === 'difficulty')).toMatchObject({ ok: true })
      expect(q.review?.stages.find((s) => s.stage === 'duplicate_check')).toMatchObject({ ok: true })
    }
    const imp = (await svc.importQuestions({ text: `${STEM}\nAnswer: a` })).added[0]!
    expect(imp.difficulty).toBe('easy')
    expect(imp.review?.stages.map((s) => s.stage).slice(0, 2)).toEqual(['content_extraction', 'lo_classification'])
  })

  it('every stage has a Vietnamese name, and failure notes do not show raw stage codes', async () => {
    const { kernel, svc } = await setup()
    solveAs(kernel, new Error('AI offline'))
    for (const s of [...QUALITY_STAGES, 'answer_key', 'duplicate_check', 'difficulty', 'lo_classification'])
      expect(QUALITY_STAGE_VI[s]).toBeTruthy()
    const q = (await svc.importQuestions({ text: STEM })).added[0]!
    expect(q.note).toMatch(/Kiểm tra đáp án/)
    expect(q.note).not.toMatch(/answer_key|lo_alignment/)
  })
})

describe('ISTQB bank – AI is not the final proof', () => {
  it('an AI-approved question is labelled until the learner confirms it (an append-only event)', async () => {
    const { kernel, svc } = await setup()
    const q = (await svc.generate({ lo: 'FL-1.1.1', count: 1 })).added[0]!
    expect(q).toMatchObject({ status: 'approved', aiOnly: true, humanReviewed: false })
    expect(q.review).toMatchObject({ approvedBy: 'ai', humanReviewed: false })

    const confirmed = svc.setStatus({ id: q.id, version: 1, status: 'approved' })
    expect(confirmed).toMatchObject({ version: 1, status: 'approved', aiOnly: false, humanReviewed: true })
    expect(confirmed.review).toMatchObject({ approvedBy: 'human', humanReviewed: true })
    const events = kernel.db.all<{ actor: string }>(
      'SELECT actor FROM istqb_question_events WHERE qid = ? ORDER BY seq',
      [q.id],
    )
    expect(events.map((e) => e.actor)).toEqual(['generate', 'user'])
    // AI duyệt lại không huỷ xác nhận của người học
    expect(await svc.reviewQuestion({ id: q.id, version: 1 })).toMatchObject({ aiOnly: false, humanReviewed: true })

    const s = (await svc.importQuestions({ text: `${STEM}\nAnswer: a`, sample: { set: 'A', firstNumber: 1 } }))
      .added[0]!
    expect(s).toMatchObject({ official: true, status: 'approved', aiOnly: true })

    const g = (await svc.generate({ lo: 'FL-1.1.1', count: 1 })).added[0]!
    expect(svc.setStatus({ id: g.id, version: 1, status: 'flagged', note: 'Đáp án đáng ngờ' }).status).toBe('flagged')
  })
})

describe('ISTQB bank – explanations and misconception tags on imports', () => {
  it('an imported question with a key gets an AI-written Vietnamese explanation and tags on every wrong option', async () => {
    const { svc } = await setup()
    const q = (await svc.importQuestions({ text: `${STEM}\nAnswer: a` })).added[0]!
    expect(q.explanation).not.toBeNull()
    expect(q.explanation!.writtenBy).toMatch(/do AI viết/)
    expect(q.explanation!.optionsVi.a).toMatch(/^Đúng/)
    expect(q.explanation!.optionsVi.b).toMatch(/^Sai/)
    expect(Object.keys(q.explanation!.misconceptions).sort()).toEqual(['b', 'c', 'd'])
    for (const tag of Object.values(q.explanation!.misconceptions)) expect(MISCONCEPTIONS).toContain(tag)
  })

  it('a printed key the reviewer disagrees with is kept, explained and flagged; a key chosen later gets one as a new version', async () => {
    const { kernel, svc } = await setup()
    const disputed = (await svc.importQuestions({ text: `${STEM}\nAnswer: b` })).added[0]!
    expect(disputed).toMatchObject({ status: 'flagged', answer: ['b'], answerBy: 'source' })
    expect(disputed.explanation!.optionsVi.b).toMatch(/^Đúng/)
    expect(disputed.explanation!.optionsVi.a).toMatch(/^Sai/)

    solveAs(kernel, new Error('AI offline'))
    const q = (await svc.importQuestions({ text: 'Which activity belongs to test analysis?' })).added[0]!
    expect(q.explanation).toBeNull()
    const v2 = svc.setStatus({ id: q.id, version: 1, status: 'approved', answer: ['a'] })
    expect(v2).toMatchObject({ version: 2, explanation: null })
    const v3 = await svc.reviewQuestion({ id: q.id, version: 2 })
    expect(v3).toMatchObject({ version: 3, answer: ['a'], status: 'approved', humanReviewed: true })
    expect(Object.keys(v3.explanation!.misconceptions).sort()).toEqual(['b', 'c', 'd'])
    expect(svc.bank().find((x) => x.id === q.id)!.version).toBe(3)
  })
})

describe('ISTQB bank – duplicates', () => {
  it('a rejected question does not block a re-import; an active one does', async () => {
    const { svc } = await setup()
    const q = (await svc.importQuestions({ text: STEM })).added[0]!
    expect((await svc.importQuestions({ text: STEM })).skipped[0]).toMatch(/trùng/)
    svc.setStatus({ id: q.id, version: 1, status: 'rejected' })
    const again = await svc.importQuestions({ text: STEM })
    expect(again.skipped).toEqual([])
    expect(again.added).toHaveLength(1)
    expect(again.added[0]!.id).not.toBe(q.id)
  })
})

describe('ISTQB bank – imports without a printed key', () => {
  it('AI solves the question, an independent review agrees, the explanation is written and the key is labelled', async () => {
    const { svc } = await setup()
    const q = (await svc.importQuestions({ text: STEM })).added[0]!
    expect(q).toMatchObject({ answer: ['a'], answerBy: 'ai', status: 'approved', aiOnly: true })
    expect(q.note).toMatch(/Nguồn không có đáp án – AI \(mock\/[^)]+\) giải ra a/)
    expect(q.explanation!.optionsVi.a).toMatch(/^Đúng/)
    expect(q.review?.conflict).toBe(false)
  })

  it('two AI solves that disagree leave the question flagged, unexplained, for the learner to decide', async () => {
    const { kernel, svc } = await setup()
    solveAs(kernel, { answer: ['c'] })
    const q = (await svc.importQuestions({ text: STEM })).added[0]!
    expect(q).toMatchObject({ answer: ['c'], answerBy: 'ai', status: 'flagged', explanation: null })
    expect(q.note).toMatch(/hai lượt AI giải độc lập cho hai đáp án khác nhau \(c và a\)/)
  })

  it('a low-confidence AI key is never approved automatically', async () => {
    const { kernel, svc } = await setup()
    solveAs(kernel, { answer: ['a'], confidence: 'low' })
    const q = (await svc.importQuestions({ text: STEM })).added[0]!
    expect(q).toMatchObject({ answer: ['a'], answerBy: 'ai', status: 'needs_review' })
    expect(q.note).toMatch(/độ tin cậy thấp/)
  })
})

describe('ISTQB bank – asking about and disputing a key', () => {
  // App đầy đủ (IPC như production) và một câu nhập vào
  async function imported(text: string) {
    const app = await makeApp()
    const { added } = await app.call<{ added: BankQuestionView[] }>('istqb:import', { text })
    return { app, q: added[0]! }
  }
  const dispute = (app: Awaited<ReturnType<typeof makeApp>>, q: BankQuestionView, answer: string[], reason: string) =>
    app.call<DisputeResult>('istqb:dispute', { id: q.id, version: q.version, answer, reason })

  it('an AI-solved key the AI agrees is wrong becomes a new version with the learner key and a new explanation', async () => {
    const { app, q } = await imported(STEM)
    expect(q.answerBy).toBe('ai')
    const r = await dispute(app, q, ['b'], 'Theo syllabus mục 1.1.1, đánh giá sản phẩm công việc là mục tiêu kiểm thử.')
    expect(r).toMatchObject({ verdict: 'change', correctAnswer: ['b'], changed: true, flagged: false })
    expect(r.question).toMatchObject({ version: 2, answer: ['b'], answerBy: 'learner', status: 'approved' })
    expect(r.question).toMatchObject({ humanReviewed: true, aiOnly: false })
    expect(r.question.explanation!.optionsVi.b).toMatch(/^Đúng/)
    // Phiên bản cũ vẫn còn nguyên
    expect(app.kernel.db.value('SELECT COUNT(*) FROM istqb_questions WHERE id = ?', [q.id])).toBe(2)
    expect(r.discussion.thread).toBe(q.thread)
    expect(r.discussion.messages.map((m) => m.role)).toEqual(['user', 'tutor'])
    expect(r.discussion.messages[0]!.text).toMatch(/^Phản biện: đáp án đúng là b\./)
    expect(r.discussion.messages[1]!.text).toMatch(/đáp án b đúng/)
  })

  it('a printed key is never changed by a dispute: the question is flagged for the learner to check the source', async () => {
    const { app, q } = await imported(`${STEM}\nAnswer: a`)
    expect(q).toMatchObject({ answerBy: 'source', status: 'approved' })
    const r = await dispute(app, q, ['b'], 'Theo syllabus, b mới đúng.')
    expect(r).toMatchObject({ verdict: 'change', changed: false, flagged: true })
    expect(r.question).toMatchObject({ version: 1, answer: ['a'], answerBy: 'source', status: 'flagged' })
    expect(r.question.note).toMatch(/không tự đổi/)
  })

  it('a dispute the AI rejects changes nothing, and follow-up questions continue the same conversation', async () => {
    const { app, q } = await imported(STEM)
    const r = await dispute(app, q, ['c'], 'Tôi nghĩ debug cũng là mục tiêu kiểm thử.')
    expect(r).toMatchObject({ verdict: 'keep', correctAnswer: ['a'], changed: false, flagged: false })
    expect(r.question).toMatchObject({ version: 1, answer: ['a'], status: 'approved' })
    const run = vi.spyOn(app.kernel.ai, 'run')
    const t = await app.call<TutorThreadView>('istqb:tutorAsk', {
      text: 'Vì sao debug không phải là kiểm thử?',
      questionId: q.id,
      version: q.version,
    })
    expect(t.thread).toBe(q.thread)
    expect(t.messages.map((m) => m.role)).toEqual(['user', 'tutor', 'user', 'tutor'])
    // Gia sư nhận câu hỏi kèm đáp án và nguồn của đáp án
    const input = run.mock.calls.find(([spec]) => spec.id === 'istqb.tutor')![1] as {
      reviewed: { correct: string[]; keyBy: string }
      history: unknown[]
    }
    expect(input.reviewed).toMatchObject({ correct: ['a'], keyBy: 'ai' })
    expect(input.history).toHaveLength(2)
  })

  it('refuses a dispute that repeats the key, has the wrong number of options, or comes during an exam', async () => {
    const { app, q } = await imported(STEM)
    await expect(dispute(app, q, ['a'], 'Đáp án này đúng mà.')).rejects.toMatchObject({ ipc: { code: 'same_key' } })
    await expect(dispute(app, q, ['b', 'c'], 'Chọn hai đáp án.')).rejects.toMatchObject({ ipc: { code: 'bad_key' } })
    await app.call('istqb:start', { mode: 'standard', nonNative: false })
    await expect(dispute(app, q, ['b'], 'Theo syllabus b đúng.')).rejects.toMatchObject({
      ipc: { code: 'exam_running' },
    })
    await expect(
      app.call('istqb:tutorAsk', { text: 'Đáp án câu này là gì?', questionId: q.id, version: q.version }),
    ).rejects.toMatchObject({ ipc: { code: 'exam_running' } })
  })
})
