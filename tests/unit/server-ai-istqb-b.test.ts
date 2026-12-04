// Việc AI istqb-b cho điện thoại: kiểm tra đầu vào, dựng prompt có tài liệu nền, kiểm tra và sửa đầu ra như desktop
import { describe, expect, it } from 'vitest'
import { AI_TASKS } from '../../supabase/functions/_shared/tasks/index'
import {
  parseExtractInput,
  parseTutorInput,
  QUALITY_STAGES,
  TASKS,
} from '../../supabase/functions/_shared/tasks/istqb-b'
import { BadInput } from '../../supabase/functions/_shared/tasks/types'
import { FakeAi } from '../helpers/fakeEdge'

const run = async (kind: string, ai: FakeAi, input: unknown) => {
  const t = TASKS[kind]!
  return t.run({ ai, now: new Date('2026-12-04T03:00:00.000Z') }, t.parse(input)) as Promise<Record<string, unknown>>
}

const LO = { id: 'FL-4.2.2', k: 3, text: 'Apply boundary value analysis' }
const Q = {
  stem: 'Which value is a boundary of the range 1..10?',
  options: [
    { key: 'a', text: '0' },
    { key: 'b', text: '5' },
    { key: 'c', text: '7' },
    { key: 'd', text: '8' },
  ],
  select: 1,
  lo: LO,
  syllabusRef: '4.2.2',
}
const review = (answer = ['a']) => ({
  independentAnswer: answer,
  reasoning: 'Boundary.',
  stages: QUALITY_STAGES.map((stage) => ({ stage, ok: true, note: '' })),
  difficulty: 'medium',
  difficultyReasonVi: 'K3, một bước.',
})
const annotation = {
  conceptVi: 'BVA',
  explanationVi: 'a là biên ngoài.',
  optionsVi: { a: 'Đúng: biên.', b: 'Sai: giữa.', c: 'Sai: giữa.', d: 'Sai: giữa.' },
  misconceptions: { b: 'concept_confusion', c: 'concept_confusion', d: 'technique_misapplied' },
  exampleVi: 'Tuổi 18–60.',
}

describe('istqb-b AI tasks', () => {
  it('registers every task kind in the ai function', () => {
    for (const k of [
      'istqb.tutor',
      'istqb.explain',
      'istqb.review',
      'istqb.generate',
      'istqb.extract',
      'istqb.solve',
      'istqb.dispute',
    ])
      expect(AI_TASKS[k]).toBeDefined()
  })

  it('tutor: grounds the prompt in the material, drops refs outside it and asks again on praise', async () => {
    const ai = new FakeAi().push(
      { answerVi: 'Tuyệt vời! a đúng.', refs: [], terms: [], followUpVi: '', outOfScope: false },
      {
        answerVi: 'Đáp án **a**: 0 nằm ngay ngoài biên.',
        refs: ['FL-4.2.2', 'FL-9.9.9'],
        terms: ['boundary value analysis', 'made up'],
        followUpVi: 'Biên của 1..10 là gì?',
        outOfScope: false,
      },
    )
    const out = await run('istqb.tutor', ai, {
      question: 'Vì sao đáp án là a?',
      los: [
        {
          ...LO,
          section: '4.2.2',
          titleVi: 'Phân tích giá trị biên',
          summaryVi: 'Tóm tắt',
          trapsVi: ['Bẫy'],
          bodyVi: 'x'.repeat(5000),
        },
      ],
      terms: [
        {
          name: 'boundary value analysis',
          termVi: 'phân tích giá trị biên',
          definition: 'A technique…',
          explainVi: 'Giải thích',
        },
      ],
      reviewed: {
        kind: 'attempt',
        lo: 'FL-4.2.2',
        stem: Q.stem,
        options: Q.options,
        correct: ['a'],
        given: ['b'],
        syllabusRef: '4.2.2',
      },
      history: [{ role: 'user', text: 'trước' }],
    })
    expect(out.refs).toEqual(['FL-4.2.2'])
    expect(out.terms).toEqual(['boundary value analysis'])
    expect(out.provider).toBe('gemini')
    const prompt = ai.inputs[0]!.messages.at(-1)!.content
    expect(prompt).toContain('LO FL-4.2.2 (K3, section 4.2.2)')
    expect(prompt).toContain('TERM boundary value analysis')
    expect(prompt).toContain('learner chose: b')
    expect(prompt.length).toBeLessThan(5000)
    expect(ai.inputs[0]!.messages[0]).toEqual({ role: 'user', content: 'trước' })
    expect(ai.inputs).toHaveLength(2)
  })

  it('tutor: rejects missing questions and bad LO ids', () => {
    expect(() => parseTutorInput({ question: '' })).toThrow(BadInput)
    expect(() => parseTutorInput({ question: 'x', los: [{ id: 'bad' }] })).toThrow(BadInput)
    expect(parseTutorInput({ question: 'x' }).reviewed).toBeNull()
  })

  it('explain: needs every option explained in line with the key and a fresh check question', async () => {
    const good = {
      conceptVi: 'BVA',
      whyCorrectVi: 'Vì 0 ngoài biên.',
      optionsVi: annotation.optionsVi,
      misconceptionVi: 'CẦN KIỂM TRA: có thể sai.',
      syllabusRef: '4.2.2',
      exampleVi: 'Ví dụ',
      check: {
        stem: 'A field accepts 18..60. Which is a boundary?',
        options: ['17', '30', '40', '50'].map((t, i) => ({ key: 'abcd'[i], text: t })),
        answer: ['a'],
        explanationVi: '17 ngoài biên.',
      },
    }
    const ai = new FakeAi().push({ ...good, optionsVi: { ...good.optionsVi, a: 'Sai: x' } }, good)
    const out = await run('istqb.explain', ai, { ...Q, answer: ['a'], given: ['b'] })
    expect(out.misconceptionVi).toMatch(/^CẦN KIỂM TRA/)
    expect((out.check as { answer: string[] }).answer).toEqual(['a'])
    expect(ai.inputs).toHaveLength(2)
    expect(ai.inputs[1]!.messages.at(-1)!.content).toContain('contradicts the key')
  })

  it('review: reports conflicts and only annotates when the independent answer agrees', async () => {
    const ai = new FakeAi().push(review(['b']))
    const conflict = await run('istqb.review', ai, { ...Q, answer: ['a'], annotate: 'agree' })
    expect(conflict.conflict).toBe(true)
    expect(conflict.annotation).toBeNull()
    expect(ai.inputs).toHaveLength(1)

    const ai2 = new FakeAi().push(review(['a']), annotation)
    const agreed = await run('istqb.review', ai2, { ...Q, answer: ['a'], annotate: 'agree' })
    expect(agreed.conflict).toBe(false)
    expect((agreed.annotation as typeof annotation).misconceptions.d).toBe('technique_misapplied')
    expect(ai2.inputs[0]!.system).toContain('You do NOT see the answer key')
    expect(ai2.inputs[0]!.messages[0]!.content).not.toContain('Answer key')
  })

  it('generate: validates questions, then reviews each one in the same call', async () => {
    const g = {
      stem: 'A form accepts ages 18 to 60. Which pair are two-value boundaries?',
      options: Q.options,
      answer: ['a'],
      difficulty: 'medium',
      syllabusRef: '4.2.2',
      conceptVi: 'BVA',
      explanationVi: 'a đúng.',
      optionsVi: annotation.optionsVi,
      misconceptions: annotation.misconceptions,
      exampleVi: 'Ví dụ',
    }
    const ai = new FakeAi().push({ questions: [g] }, review(['a']))
    const out = await run('istqb.generate', ai, {
      lo: LO,
      chapterTitle: 'Test techniques',
      keywords: ['boundary'],
      count: 1,
      existing: ['old stem'],
      target: { misconceptions: ['concept_confusion', 'made_up'], wrongStems: ['wrong one'] },
      review: true,
    })
    expect((out.questions as unknown[]).length).toBe(1)
    expect((out.reviews as unknown[])[0]).toMatchObject({ independentAnswer: ['a'] })
    expect(ai.inputs[0]!.system).toContain('DIAGNOSTIC')
    expect(ai.inputs[0]!.system).toContain('concept_confusion')
    expect(ai.inputs[0]!.system).not.toContain('made_up')
    expect(ai.inputs[0]!.messages[0]!.content).toContain('wrong one')
  })

  it('extract: accepts a size-limited image and keeps only printed answers', async () => {
    expect(() => parseExtractInput({ text: '', los: [LO] })).toThrow(BadInput)
    expect(() =>
      parseExtractInput({ image: { data: btoa('x'.repeat(600)), mimeType: 'image/gif' }, los: [LO] }),
    ).toThrow(BadInput)
    expect(() => parseExtractInput({ text: 'q', los: [] })).toThrow(BadInput)
    const ai = new FakeAi().push({
      questions: [
        {
          number: '1',
          stem: Q.stem,
          options: Q.options,
          select: 1,
          sourceAnswer: null,
          lo: 'FL-4.2.2',
          k: 3,
          readable: true,
        },
      ],
    })
    const out = await run('istqb.extract', ai, {
      image: { data: btoa('x'.repeat(600)), mimeType: 'image/jpeg' },
      los: [LO],
    })
    expect((out.questions as { sourceAnswer: unknown }[])[0]!.sourceAnswer).toBeNull()
    expect(ai.inputs[0]!.image?.mimeType).toBe('image/jpeg')
    expect(ai.inputs[0]!.system).toContain('FL-4.2.2 (K3) Apply boundary value analysis')
  })

  it('solve and dispute: keep the key count and annotate when the learner wins an editable key', async () => {
    const solved = await run(
      'istqb.solve',
      new FakeAi().push({ answer: ['a'], reasoningVi: 'Vì…', confidence: 'low' }),
      Q,
    )
    expect(solved).toMatchObject({ answer: ['a'], confidence: 'low' })

    expect(() =>
      TASKS['istqb.dispute']!.parse({ ...Q, key: ['a'], keyBy: 'ai', proposed: ['a'], reason: 'giống' }),
    ).toThrow(BadInput)
    const ai = new FakeAi().push(
      { verdict: 'change', correctAnswer: ['b'], replyVi: 'Theo syllabus, b đúng.' },
      {
        ...annotation,
        optionsVi: { a: 'Sai: x', b: 'Đúng: y', c: 'Sai: z', d: 'Sai: w' },
        misconceptions: { a: 'concept_confusion', c: 'concept_confusion', d: 'logic_error' },
      },
    )
    const out = await run('istqb.dispute', ai, {
      ...Q,
      key: ['a'],
      keyBy: 'ai',
      proposed: ['b'],
      reason: 'Syllabus nói b',
      annotateOnChange: true,
    })
    expect(out.verdict).toBe('change')
    expect(out.annotation).not.toBeNull()
    expect(ai.inputs[0]!.messages[0]!.content).toContain('solved by AI')
  })
})
