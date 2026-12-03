// Ngân hàng câu hỏi ISTQB: khoá "chọn HAI", khoá ẩn khi đang thi, LO lạ không bị ánh xạ ngầm, nhãn duyệt chỉ bằng AI
import { describe, expect, it } from 'vitest'
import { runModuleMigrations } from '../../src/main/db/migrations'
import { ISTQB_MIGRATIONS } from '../../src/modules/istqb/main/migrations'
import { QUALITY_STAGES } from '../../src/modules/istqb/main/prompts'
import { IstqbService } from '../../src/modules/istqb/main/service'
import { MISCONCEPTIONS, QUALITY_STAGE_VI } from '../../src/modules/istqb/shared/types'
import { makeKernel } from '../helpers/kernel'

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
    const { svc } = await setup()
    const q = (await svc.importQuestions({ text: TWO })).added[0]!
    expect(q).toMatchObject({ select: 2, answer: [], status: 'needs_review' })
    expect(q.options).toHaveLength(5)
    expect(() => svc.setStatus({ id: q.id, version: 1, status: 'approved', answer: ['b'] })).toThrow(/đúng 2/)
    const v2 = svc.setStatus({ id: q.id, version: 1, status: 'approved', answer: ['d', 'b'] })
    expect(v2).toMatchObject({ version: 2, select: 2, answer: ['b', 'd'], status: 'approved' })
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
    const { svc } = await setup()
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

  it('a disputed key gets no explanation; a key chosen later gets one as a new version, key unchanged', async () => {
    const { svc } = await setup()
    const disputed = (await svc.importQuestions({ text: `${STEM}\nAnswer: b` })).added[0]!
    expect(disputed).toMatchObject({ status: 'flagged', explanation: null, answer: ['b'] })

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
