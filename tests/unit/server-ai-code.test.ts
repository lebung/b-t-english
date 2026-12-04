// Việc AI nhóm code (Java) của function "ai": kiểm tra đầu vào, prompt như desktop, kiểm tra/sửa JSON trả về
import { describe, expect, it } from 'vitest'
import { AI_TASKS } from '../../supabase/functions/_shared/tasks/index'
import { BadInput } from '../../supabase/functions/_shared/tasks/types'
import { FakeAi } from '../helpers/fakeEdge'

const run = (kind: string, input: unknown, ai: FakeAi) =>
  AI_TASKS[kind]!.run({ ai, now: new Date('2026-12-04T03:00:00.000Z') }, AI_TASKS[kind]!.parse(input))

const answer = { explanationVi: 'Dòng 2 thiếu dấu ;', hint: 'Xem lại dòng 2: thêm ; ở cuối.' }

describe('code.explain', () => {
  it('validates input and never needs a raw prompt', () => {
    const t = AI_TASKS['code.explain']!
    expect(() => t.parse({ task: 'x', code: 'y', problem: 'z' })).toThrow(BadInput)
    expect(() => t.parse({ lessonTitle: 'L', problem: '' })).toThrow(BadInput)
    expect(() => t.parse({ lessonTitle: 'L', problem: 'p', code: 'x'.repeat(8001) })).toThrow(BadInput)
    expect(t.parse({ lessonTitle: 'L', problem: 'p' })).toEqual({ lessonTitle: 'L', task: '', code: '', problem: 'p' })
  })

  it('sends the numbered program and returns the desktop shape', async () => {
    const ai = new FakeAi().push(answer)
    const out = await run(
      'code.explain',
      { lessonTitle: 'Lasagna', task: 'Return 40', code: 'class A {\n  int x = 1\n}', problem: "';' expected" },
      ai,
    )
    expect(out).toEqual(answer)
    const req = ai.inputs[0]!
    expect(req.json).toBe(true)
    expect(req.system).toMatch(/Do NOT write the corrected program/)
    expect(req.messages[0]!.content).toContain('  2 |   int x = 1')
    expect(req.messages[0]!.content).toContain("What went wrong:\n';' expected")
  })

  it('asks the model to repair an invalid answer once', async () => {
    const ai = new FakeAi().push({ explanationVi: '' }, answer)
    expect(await run('code.explain', { lessonTitle: 'L', problem: 'p' }, ai)).toEqual(answer)
    expect(ai.inputs).toHaveLength(2)
  })
})

describe('code.certExplain', () => {
  const input = {
    objective: 'Use primitives',
    question: 'What is printed?',
    code: 'int a = 5 / 2;\nSystem.out.println(a);',
    options: ['A. 2 (đúng)', 'B. 2.5', 'C. Compilation fails'],
    given: 'B',
    explanation: 'Integer division truncates.',
  }

  it('validates input', () => {
    const t = AI_TASKS['code.certExplain']!
    expect(() => t.parse({ ...input, options: ['A. x'] })).toThrow(BadInput)
    expect(() => t.parse({ ...input, question: '' })).toThrow(BadInput)
    expect(t.parse({ ...input, code: '' })).toMatchObject({ code: null })
  })

  it('builds the desktop prompt and returns {explanationVi, hint}', async () => {
    const ai = new FakeAi().push([answer])
    expect(await run('code.certExplain', input, ai)).toEqual(answer)
    const msg = ai.inputs[0]!.messages[0]!.content
    expect(ai.inputs[0]!.system).toMatch(/1Z0-830/)
    expect(msg).toContain('  1 | int a = 5 / 2;')
    expect(msg).toContain('A. 2 (đúng)')
    expect(msg).toContain('The learner picked: B')
  })
})
