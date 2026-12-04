// Phần luyện ISTQB trên điện thoại: gia sư, ngân hàng câu, giải thích sâu, chẩn đoán – cùng dữ liệu và quy tắc với desktop
import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { BUNDLED } from '../../src/modules/istqb/main/content'
import type { AttemptRecord, Question } from '../../src/modules/istqb/shared/types'
import { questionsFromCache, startAttempt, submitAttempt } from '../../web/src/lib/istqb'
import {
  bankVersions,
  latestQuestions,
  prepareDiagnostic,
  runDispute,
  runGenerate,
  runImport,
  runReviewQuestion,
  setStatusWrites,
  type Versioned,
} from '../../web/src/lib/istqb-practice/bank'
import { checkAnswerRow, explainedItems, runExplain } from '../../web/src/lib/istqb-practice/explain'
import {
  allMessages,
  askTutor,
  buildTutorInput,
  groundedAnswer,
  losFor,
  questionThread,
  termsIn,
  threadList,
} from '../../web/src/lib/istqb-practice/tutor'
import type { Ask } from '../../web/src/lib/istqb-practice/types'
import { applyRows, emptyCache, type SyncCache } from '../../web/src/lib/sync'

const seq = (p = 'k') => {
  let n = 0
  return () => `${p}-${++n}`
}
const clock = () => {
  let t = Date.parse('2026-12-04T08:00:00.000Z')
  return () => new Date((t += 1000))
}
const STAGES = [
  'lo_alignment',
  'k_level',
  'syllabus_scope',
  'single_best_answer',
  'ambiguity',
  'distractor_quality',
  'terminology',
  'language_clarity',
  'negative_wording',
  'scenario_completeness',
]
const review = (answer: string[]) => ({
  independentAnswer: answer,
  reasoning: 'r',
  stages: STAGES.map((stage) => ({ stage, ok: true, note: '' })),
  difficulty: 'hard',
  difficultyReasonVi: 'K3',
})
const meta = { provider: 'gemini', model: 'gemini-test' }

// AI giả: trả lời theo loại việc, kiểm tra bằng schema thật của client
function fakeAsk(answers: Record<string, unknown | ((input: Record<string, unknown>) => unknown)>) {
  const calls: { kind: string; input: Record<string, unknown> }[] = []
  const ask: Ask = async <T>(kind: string, input: unknown, schema: z.ZodType<T>) => {
    calls.push({ kind, input: input as Record<string, unknown> })
    const a = answers[kind]
    if (a === undefined) throw new Error(`no answer for ${kind}`)
    const v =
      typeof a === 'function' ? (a as (i: Record<string, unknown>) => unknown)(input as Record<string, unknown>) : a
    if (v instanceof Error) throw v
    return schema.parse(v)
  }
  return { ask, calls }
}

const withRows = (cache: SyncCache, rows: Parameters<typeof applyRows>[1]) => applyRows(cache, rows)

describe('web ISTQB tutor', () => {
  it('uses the same per-question thread id as the desktop (UUID v5 from SHA-1)', () => {
    const id = 'gen-4.2.2-abc'
    // Giá trị tính bằng SHA-1 của node: sha1('istqb-question:' + id), bản 5, biến thể RFC 4122
    expect(questionThread(id)).toBe('d4ed0204-a23c-5e33-8c2e-8a1cd24bafa6')
    expect(questionThread('x'.repeat(200))).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('finds terms and LOs like the desktop and answers from the material without AI', () => {
    const terms = termsIn('What is boundary value analysis?')
    expect(terms.some((t) => t.name.toLowerCase() === 'boundary value analysis')).toBe(true)
    expect(losFor('Giải thích FL-4.2.2 giúp mình', [])).toEqual(['FL-4.2.2'])
    const input = buildTutorInput({ text: 'Giải thích 4.2.2', lo: 'FL-1.1.1', reviewed: null, history: [] })
    expect(input.los.map((l) => l.id)).toEqual(['FL-1.1.1', 'FL-4.2.2'])
    const out = groundedAnswer(input)
    expect(out.refs).toEqual(['FL-1.1.1', 'FL-4.2.2'])
    expect(out.outOfScope).toBe(false)
    expect(groundedAnswer(buildTutorInput({ text: 'xyz', reviewed: null, history: [] })).outOfScope).toBe(true)
  })

  it('stores both turns in istqb_tutor_messages and falls back to the material when AI fails', async () => {
    const { ask } = fakeAsk({ 'istqb.tutor': new Error('offline') })
    const r = await askTutor(
      ask,
      { text: 'FL-4.2.2 là gì?', reviewed: null, messages: [] },
      clock(),
      seq('web'),
      () => 'thread-1',
    )
    expect(r.thread).toBe('thread-1')
    expect(r.aiError).toBeInstanceOf(Error)
    expect(r.rows).toHaveLength(2)
    const [user, tutor] = r.rows
    expect(user!.tbl).toBe('istqb_tutor_messages')
    expect(user!.data).toMatchObject({ thread: 'thread-1', role: 'user', source: 'rules', refs: '[]', context: null })
    expect(tutor!.data).toMatchObject({ role: 'tutor', source: 'rules', provider: null, lo: 'FL-4.2.2' })
    expect(JSON.parse(String(tutor!.data.refs))).toEqual(['FL-4.2.2'])

    // Hội thoại tiếp theo mang lịch sử; tin nhắn đọc lại theo thứ tự thời gian
    const cache = withRows(emptyCache('u'), r.rows)
    const msgs = allMessages(cache)
    expect(msgs.map((m) => m.role)).toEqual(['user', 'tutor'])
    expect(threadList(msgs)[0]).toMatchObject({ thread: 'thread-1', messages: 2, title: 'FL-4.2.2 là gì?' })
    const ok = fakeAsk({
      'istqb.tutor': {
        answerVi: 'Trả lời',
        refs: ['FL-4.2.2'],
        terms: [],
        followUpVi: 'Hỏi lại?',
        outOfScope: false,
        ...meta,
      },
    })
    const r2 = await askTutor(
      ok.ask,
      { text: 'Thêm ví dụ', thread: 'thread-1', reviewed: null, messages: msgs, private: true },
      clock(),
      seq('web'),
      () => 'unused',
    )
    expect((ok.calls[0]!.input.history as unknown[]).length).toBe(2)
    expect(r2.rows).toHaveLength(0)
    expect(r2.localTutor[1]!.data).toMatchObject({
      source: 'ai',
      provider: 'gemini',
      model: 'gemini-test',
      follow_up: 'Hỏi lại?',
    })
  })
})

// Một câu AI tạo đã đồng bộ, đáp án do AI
const aiQuestion = (): Question => ({
  ...BUNDLED.find((q) => q.lo === 'FL-4.2.2' && q.select === 1)!,
  id: 'gen-4.2.2-aaaa1111',
  version: 1,
  source: 'ai-generated',
  status: 'needs_review',
  explanation: null,
  review: null,
  createdAt: '2026-12-01T00:00:00.000Z',
})

describe('web ISTQB question bank', () => {
  const qRow = (q: Question) => ({
    tbl: 'istqb_questions',
    row_key: `${q.id}#${q.version}`,
    data: {
      id: q.id,
      version: q.version,
      source: q.source,
      official: 0,
      lo: q.lo,
      data: JSON.stringify(q),
      created_at: q.createdAt,
    },
    deleted: false,
    client_updated_at: q.createdAt,
  })

  it('applies events in order and edits the key as a new immutable version', () => {
    const q = aiQuestion()
    let cache = withRows(emptyCache('u'), [qRow(q)])
    let v = latestQuestions(bankVersions(cache)).find((x) => x.id === q.id)!
    expect(v.status).toBe('needs_review')
    const other = q.options.find((o) => !q.answer.includes(o.key))!.key
    const w = setStatusWrites(v, { status: 'approved', answer: [other] }, new Date('2026-12-04T09:00:00Z'), seq('web'))
    expect(w.rows.map((r) => r.row_key)).toEqual([`${q.id}#2`, 'web-1'])
    expect(w.rows[1]!.data).toMatchObject({ qid: q.id, qversion: 2, status: 'approved', actor: 'user', review: null })
    cache = withRows(cache, w.rows)
    v = latestQuestions(bankVersions(cache)).find((x) => x.id === q.id)!
    expect(v).toMatchObject({
      version: 2,
      answer: [other],
      answerBy: 'learner',
      status: 'approved',
      humanReviewed: true,
    })
    expect(questionsFromCache(cache).find((x) => x.id === q.id)!.version).toBe(2)

    const bundled = bankVersions(null).find((x) => x.source === 'bundled')!
    expect(() => setStatusWrites(bundled, { status: 'approved', answer: ['z'] }, new Date(), seq())).toThrow(
      /Không sửa đáp án/,
    )
  })

  it('re-runs the AI review and adds an explanation as a new version when the key is confirmed', async () => {
    const q = aiQuestion()
    const versions = bankVersions(withRows(emptyCache('u'), [qRow(q)]))
    const v = versions.find((x) => x.id === q.id)!
    const wrong = q.options.filter((o) => !q.answer.includes(o.key))
    const { ask, calls } = fakeAsk({
      'istqb.review': {
        review: review(q.answer),
        conflict: false,
        annotation: {
          conceptVi: 'c',
          explanationVi: 'e',
          optionsVi: Object.fromEntries(q.options.map((o) => [o.key, q.answer.includes(o.key) ? 'Đúng: x' : 'Sai: y'])),
          misconceptions: Object.fromEntries(wrong.map((o) => [o.key, 'concept_confusion'])),
          exampleVi: 'v',
        },
        ...meta,
      },
    })
    const w = await runReviewQuestion(ask, { q: v, versions, hidden: false }, clock(), seq('web'))
    expect(calls[0]!.input.annotate).toBe('agree')
    expect(w.rows.map((r) => r.tbl)).toEqual(['istqb_question_events', 'istqb_questions', 'istqb_question_events'])
    const next = JSON.parse(String(w.rows[1]!.data.data)) as Question
    expect(next.version).toBe(2)
    expect(next.difficulty).toBe('hard')
    expect(next.explanation?.writtenBy).toContain('gemini/gemini-test')
    expect(next.review?.stages.map((s) => s.stage)).toContain('duplicate_check')
    await expect(runReviewQuestion(ask, { q: v, versions, hidden: true }, clock(), seq())).rejects.toThrow(/bài thi dở/)
  })

  it('generates synced ai-generated questions, skipping duplicates and flagging key conflicts', async () => {
    const dup = BUNDLED.find((q) => q.lo === 'FL-1.1.1')!
    const fresh = {
      stem: 'A tester at a ferry company must decide which objective fits a new release. Which one?',
      options: ['Reduce risk', 'Prove no defects', 'Fix code', 'Skip reviews'].map((t, i) => ({
        key: 'abcd'[i]!,
        text: t,
      })),
      answer: ['a'],
      difficulty: 'easy',
      syllabusRef: '1.1.1',
      conceptVi: 'c',
      explanationVi: 'e',
      optionsVi: { a: 'Đúng', b: 'Sai', c: 'Sai', d: 'Sai' },
      misconceptions: { b: 'concept_confusion', c: 'concept_confusion', d: 'logic_error' },
      exampleVi: 'v',
    }
    const { ask } = fakeAsk({
      'istqb.generate': {
        questions: [{ ...fresh, stem: dup.stem, options: dup.options }, fresh],
        reviews: [review(['a']), review(['b'])],
        ...meta,
      },
    })
    const r = await runGenerate(
      ask,
      { lo: 'FL-1.1.1', count: 2, versions: bankVersions(null) },
      clock(),
      seq('web'),
      () => 'abcdef12-0000',
    )
    expect(r.skipped).toHaveLength(1)
    expect(r.added).toEqual([{ id: 'gen-1.1.1-abcdef12', version: 1, lo: 'FL-1.1.1', status: 'flagged' }])
    expect(r.writes.rows[0]).toMatchObject({ tbl: 'istqb_questions', row_key: 'gen-1.1.1-abcdef12#1' })
    expect(r.writes.rows[1]!.data).toMatchObject({ actor: 'generate', status: 'flagged' })
    expect(r.writes.localQuestions).toHaveLength(0)
  })

  it('imports from a photo into the local store only, solving questions printed without a key', async () => {
    const { ask, calls } = fakeAsk({
      'istqb.extract': {
        questions: [
          {
            number: '1',
            stem: 'At a bakery chain, which activity is static testing of the recipe app requirements?',
            options: ['Review', 'Run tests', 'Debug', 'Deploy'].map((t, i) => ({ key: 'abcd'[i]!, text: t })),
            select: 1,
            sourceAnswer: null,
            lo: 'FL-3.9.9',
            k: 2,
            readable: true,
          },
          {
            number: '2',
            stem: 'cut off',
            options: [
              { key: 'a', text: 'x' },
              { key: 'b', text: 'y' },
            ],
            select: 1,
            sourceAnswer: null,
            lo: 'FL-1.1.1',
            k: 1,
            readable: false,
          },
        ],
        ...meta,
      },
      'istqb.solve': { answer: ['a'], reasoningVi: 'r', confidence: 'high', ...meta },
      'istqb.review': { review: review(['a']), conflict: false, annotation: null, ...meta },
    })
    const r = await runImport(
      ask,
      { image: { base64: 'AAAA', mimeType: 'image/jpeg' }, versions: bankVersions(null) },
      clock(),
      seq('web'),
      () => 'ffff0000-1',
    )
    expect(calls.map((c) => c.kind)).toEqual(['istqb.extract', 'istqb.solve', 'istqb.review'])
    expect(calls[2]!.input.annotate).toBe('agree')
    expect(r.writes.rows).toHaveLength(0)
    expect(r.writes.localQuestions[0]).toMatchObject({
      id: 'img-ffff0000',
      source: 'image-import',
      private: true,
      answer: ['a'],
      answerBy: 'ai',
      lo: 'FL-3.1.1',
    })
    // LO lạ: tạm xếp vào LO gần nhất và chờ người kiểm
    expect(r.added[0]!.status).toBe('needs_review')
    expect(r.writes.localEvents[0]!.note).toContain('FL-3.9.9')
    expect(r.skipped[0]).toContain('Câu 2')
    // Câu nhập riêng vào ngân hàng trên máy này
    const local = { questions: r.writes.localQuestions, events: r.writes.localEvents }
    expect(bankVersions(null, local).some((q) => q.id === 'img-ffff0000')).toBe(true)
  })

  it('changes an AI-solved key on a successful dispute but only flags a printed key', async () => {
    const q = { ...aiQuestion(), answerBy: 'ai' as const }
    const versions = bankVersions(withRows(emptyCache('u'), [qRow(q)]))
    const v = versions.find((x) => x.id === q.id)! as Versioned
    const other = q.options.find((o) => !q.answer.includes(o.key))!.key
    const { ask } = fakeAsk({
      'istqb.dispute': {
        verdict: 'change',
        correctAnswer: [other],
        replyVi: 'Đồng ý theo syllabus.',
        annotation: null,
        ...meta,
      },
    })
    const r = await runDispute(
      ask,
      { q: v, answer: [other], reason: 'Syllabus mục 4.2.2', hidden: false },
      clock(),
      seq('web'),
    )
    expect(r.changed).toBe(true)
    expect(r.version).toBe(2)
    expect(r.writes.rows.map((x) => x.tbl)).toEqual([
      'istqb_questions',
      'istqb_question_events',
      'istqb_tutor_messages',
      'istqb_tutor_messages',
    ])
    expect(r.writes.rows[2]!.data).toMatchObject({ thread: questionThread(q.id), role: 'user' })
    expect(String(r.writes.rows[2]!.data.text)).toContain(`Phản biện: đáp án đúng là ${other}.`)

    const src = bankVersions(null).find((x) => x.source === 'bundled' && x.select === 1)!
    const other2 = src.options.find((o) => !src.answer.includes(o.key))!.key
    const r2 = await runDispute(
      ask,
      { q: src, answer: [other2], reason: 'Syllabus mục 1', hidden: false },
      clock(),
      seq('web'),
    )
    expect(r2).toMatchObject({ changed: false, flagged: true })
    expect(r2.writes.rows[0]!.data).toMatchObject({ status: 'flagged', actor: 'dispute' })
    await expect(
      runDispute(ask, { q: src, answer: src.answer, reason: 'x', hidden: false }, clock(), seq()),
    ).rejects.toThrow(/trùng đáp án/)
  })
})

describe('web ISTQB result: deep explanation, check answers, diagnostics', () => {
  const submitted = async (): Promise<{ a: AttemptRecord; cache: SyncCache }> => {
    const run = await startAttempt({
      mode: 'adaptive',
      size: 5,
      nonNative: false,
      attempts: [],
      questions: questionsFromCache(null),
      now: new Date('2026-12-04T08:00:00Z'),
      uuid: seq('a'),
      rng: () => 0.3,
    })
    const { record, rows } = submitAttempt(run, 60, new Date('2026-12-04T08:05:00Z'), seq('r'))
    return { a: record, cache: withRows(emptyCache('u'), rows) }
  }

  it('stores the explanation as an istqb_reports row and the check answer with its report key', async () => {
    const { a, cache } = await submitted()
    const it0 = a.items[0]!
    const { ask } = fakeAsk({
      'istqb.explain': {
        conceptVi: 'c',
        whyCorrectVi: 'w',
        optionsVi: {},
        misconceptionVi: 'CẦN KIỂM TRA: đáp án có thể sai',
        syllabusRef: '1.1.1',
        exampleVi: 'e',
        check: {
          stem: 'New?',
          options: ['a', 'b', 'c', 'd'].map((key) => ({ key, text: key })),
          answer: ['b'],
          explanationVi: 'b',
        },
        ...meta,
      },
    })
    const r = await runExplain(ask, { cache, attempt: a, index: 0 }, clock(), seq('web'))
    const subject = `${it0.qid}@${it0.qversion}`
    expect(r.reportKey).toBe(`explanation:${subject}:1`)
    expect(r.writes.rows[0]!.data).toMatchObject({
      kind: 'explanation',
      subject,
      version: 1,
      prompt_id: 'istqb.explain',
      model: 'gemini-test',
    })
    expect(JSON.parse(String(r.writes.rows[0]!.data.attempt_ids))).toEqual([a.id])
    expect(r.writes.rows[1]!.data).toMatchObject({ qid: it0.qid, status: 'flagged', actor: 'ai-explain' })

    let c2 = withRows(cache, r.writes.rows)
    c2 = withRows(c2, [
      checkAnswerRow(
        { reportKey: r.reportKey, attemptId: a.id, index: 0, lo: it0.lo, chosen: 'b', correct: true },
        new Date(),
        'web:c1',
      ),
    ])
    const ex = explainedItems(c2, a.id)
    expect(ex.byKey.get(subject)?.key).toBe(r.reportKey)
    expect(ex.checks.get(0)).toEqual({ chosen: 'b', correct: true })
    expect(c2.rows.istqb_check_answers!['web:c1']!.data).toMatchObject({
      report_key: r.reportKey,
      item_index: 0,
      correct: 1,
    })
    // Lần giải thích sau là phiên bản 2 của cùng chủ đề
    const r2 = await runExplain(ask, { cache: c2, attempt: a, index: 0 }, clock(), seq('web'))
    expect(r2.reportKey).toBe(`explanation:${subject}:2`)
  })

  it('tops up unseen questions with AI before a diagnostic on chosen LOs', async () => {
    const { a, cache } = await submitted()
    const lo = 'FL-2.2.1'
    const stems = [1, 2, 3].map(
      (n) => `Scenario ${n}: a logistics firm (${'xyz'.repeat(n)}) asks which test level fits case ${n * 7}?`,
    )
    const { ask, calls } = fakeAsk({
      'istqb.generate': () => ({
        questions: stems.map((stem, n) => ({
          stem,
          options: ['Unit ' + n, 'System ' + n * 3, 'Acceptance ' + n * 5, 'Integration ' + n * 11].map((t, i) => ({
            key: 'abcd'[i]!,
            text: t,
          })),
          answer: ['a'],
          difficulty: 'medium',
          syllabusRef: '2.2.1',
          conceptVi: 'c',
          explanationVi: 'e',
          optionsVi: { a: 'Đúng', b: 'Sai', c: 'Sai', d: 'Sai' },
          misconceptions: { b: 'concept_confusion', c: 'concept_confusion', d: 'logic_error' },
          exampleVi: 'v',
        })),
        reviews: stems.map(() => review(['a'])),
        ...meta,
      }),
    })
    // Mọi câu của LO đã gặp: không còn câu mới
    const all = latestQuestions(bankVersions(cache)).filter((q) => q.lo === lo)
    const seen: AttemptRecord = { ...a, id: 'seen', items: all.map((q) => ({ ...a.items[0]!, qid: q.id, lo })) }
    const prep = await prepareDiagnostic(
      ask,
      { focusLos: [lo], versions: bankVersions(cache), done: [a, seen] },
      clock(),
      seq('web'),
      seq('u'),
    )
    expect(calls).toHaveLength(1)
    expect(calls[0]!.input.target).toBeTruthy()
    expect(prep.generated).toBeGreaterThan(0)
    const c2 = withRows(cache, prep.writes.rows)
    const diag = await startAttempt({
      mode: 'diagnostic',
      nonNative: false,
      attempts: [a, seen],
      questions: questionsFromCache(c2),
      now: new Date(),
      uuid: seq('d'),
      focusLos: [lo],
      rng: () => 0.1,
    })
    expect(diag.config.focusLos).toEqual([lo])
    expect(diag.items.every((it) => it.lo === lo && it.qid.startsWith('gen-'))).toBe(true)
  })

  it('hides imported questions in the synced attempt but keeps the full local copy', async () => {
    const imported: Question = {
      ...aiQuestion(),
      id: 'img-12345678',
      source: 'image-import',
      private: true,
      status: 'approved',
      lo: 'FL-1.1.1',
    }
    const run = await startAttempt({
      mode: 'adaptive',
      size: 5,
      nonNative: false,
      attempts: [],
      questions: questionsFromCache(null, { questions: [imported], events: [] }),
      focusLos: ['FL-1.1.1'],
      now: new Date('2026-12-04T08:00:00Z'),
      uuid: seq('a'),
      rng: () => 0.9,
    })
    const withImported = {
      ...run,
      items: [
        { ...run.items[0]!, qid: imported.id, source: 'image-import' as const, stem: 'SECRET' },
        ...run.items.slice(1),
      ],
    }
    const { record, rows } = submitAttempt(withImported, 30, new Date('2026-12-04T08:02:00Z'), seq('r'))
    expect(record.items[0]!.stem).toBe('SECRET')
    const synced = JSON.parse(String(rows[0]!.data.data)) as AttemptRecord
    expect(synced.items[0]!.stem).not.toContain('SECRET')
    expect((synced.items[0] as { hidden?: boolean }).hidden).toBe(true)
    expect(synced.items[1]!.stem).toBe(record.items[1]!.stem)
  })
})
