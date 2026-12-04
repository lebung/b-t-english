// Việc AI nhóm en-produce (Viết, Nói, IELTS): kiểm tra đầu vào, prompt và kết quả giữ dạng desktop
import { describe, expect, it } from 'vitest'
import { AI_TASKS } from '../../supabase/functions/_shared/tasks/index'
import { ipaTokens, roundBand, TASKS } from '../../supabase/functions/_shared/tasks/en-produce'
import { BadInput } from '../../supabase/functions/_shared/tasks/types'
import { FakeAi } from '../helpers/fakeEdge'

const run = (kind: string, ai: FakeAi, input: unknown) => {
  const t = TASKS[kind]!
  return t.run({ ai, now: new Date('2026-12-04T03:00:00Z') }, t.parse(input))
}

const FEEDBACK = {
  correctedText: 'He goes to school.',
  overallComment: 'Clear text.',
  cefrEstimate: 'a2',
  ieltsBandEstimate: 4.3,
  scores: {
    grammar: 6,
    spelling: 7,
    vocabulary: 6,
    sentenceStructure: 6,
    clarity: 8,
    coherence: 7,
    naturalness: 6,
    toneRegister: 12,
  },
  errors: [
    {
      original: 'he go',
      correction: 'he goes',
      category: 'Grammar',
      explanationVi: 'Ngôi thứ ba thêm -s.',
      rule: 'sv',
    },
  ],
  naturalAlternatives: [{ original: 'very good', better: 'excellent', why: 'More precise.' }],
  studyTopics: ['Present simple'],
  newVocabulary: [{ word: 'routine', meaningVi: 'thói quen' }],
}

describe('en-produce AI tasks', () => {
  it('registers every kind in the shared registry', () => {
    for (const k of [
      'writing.feedback',
      'writing.recheck',
      'speaking.feedback',
      'speaking.roleplay',
      'speaking.phonemes',
      'ielts.writing',
      'ielts.speaking',
    ])
      expect(AI_TASKS[k]).toBe(TASKS[k])
  })

  it('writing.feedback: validates input, keeps the desktop shape and normalises values', async () => {
    expect(() => TASKS['writing.feedback']!.parse({ text: '' })).toThrow(BadInput)
    const ai = new FakeAi().push(FEEDBACK)
    const out = (await run('writing.feedback', ai, {
      text: 'Every day he go to school.',
      taskType: 'paragraph',
      promptTitle: 'My day',
      promptCefr: 'A2',
      minWords: 40,
      maxWords: 80,
      level: 'A2',
      mistakes: ['grammar: missing -s (×3)'],
    })) as typeof FEEDBACK
    expect(out.cefrEstimate).toBe('A2')
    expect(out.ieltsBandEstimate).toBe(4.5)
    expect(out.scores.toneRegister).toBe(10)
    expect(out.errors[0]).toMatchObject({ category: 'grammar', rule: 'sv' })
    expect(out.newVocabulary[0]).toEqual({ word: 'routine', meaningVi: 'thói quen', example: '' })
    const sent = ai.inputs[0]!
    expect(sent.system).toContain('missing -s (×3)')
    expect(sent.system).toContain('CEFR A2')
    expect(sent.messages[0]!.content).toContain('Target length: 40-80 words.')
  })

  it('writing.feedback: asks again when errors are not copied from the text', async () => {
    const bad = { ...FEEDBACK, errors: [{ ...FEEDBACK.errors[0], original: 'she walk' }] }
    const ai = new FakeAi().push(bad, FEEDBACK)
    const out = (await run('writing.feedback', ai, { text: 'Every day he go to school.' })) as typeof FEEDBACK
    expect(out.errors).toHaveLength(1)
    expect(ai.inputs).toHaveLength(2)
    expect(ai.inputs[1]!.messages.at(-1)!.content).toContain('EXACTLY')
  })

  it('writing.recheck: returns comment, score and remaining issues', async () => {
    const ai = new FakeAi().push({
      comment: 'Good fixes.',
      score: 8,
      remainingIssues: [{ original: 'go', correction: 'goes', explanationVi: 'Còn lỗi.' }],
    })
    const out = await run('writing.recheck', ai, {
      original: 'he go home',
      revised: 'he goes home',
      errors: [{ original: 'he go', correction: 'he goes', category: 'grammar' }],
    })
    expect(out).toEqual({
      comment: 'Good fixes.',
      score: 8,
      remainingIssues: [{ original: 'go', correction: 'goes', explanationVi: 'Còn lỗi.' }],
    })
    expect(ai.inputs[0]!.messages[0]!.content).toContain('- grammar: "he go" → "he goes"')
  })

  it('speaking.feedback: sends measured metrics and rejects identical corrections', async () => {
    const good = {
      pronunciation: { score: 6, notes: ['Clear.'] },
      fluency: { score: 5, notes: [] },
      grammar: { score: 6, corrections: [{ original: 'he go', better: 'he goes', explanationVi: 'Thêm -s.' }] },
      vocabulary: { score: 6, suggestions: ['use "commute"'] },
      naturalVersion: 'He goes to work.',
      encouragement: 'Tốt lắm!',
      cefrEstimate: 'B1',
      mistakePatterns: [{ category: 'grammar', pattern: 'missing third-person -s', example: 'he go' }],
    }
    const same = {
      ...good,
      grammar: { score: 6, corrections: [{ original: 'Go', better: 'go.', explanationVi: 'x' }] },
    }
    const ai = new FakeAi().push(same, good)
    const out = (await run('speaking.feedback', ai, {
      mode: 'repeat',
      prompt: 'Say it',
      target: 'He goes to work',
      transcript: 'he go to work',
      measured: {
        durationSec: 4,
        speakingSec: 3,
        wordsPerMinute: 80,
        pauseCount: 1,
        longestPauseSec: 0.6,
        wordAccuracy: 0.75,
        missingWords: ['goes'],
        extraWords: [],
      },
      level: 'B1',
    })) as typeof good
    expect(out.mistakePatterns[0]).toEqual({
      category: 'grammar',
      pattern: 'missing third-person -s',
      example: 'he go',
      correction: '',
    })
    expect(ai.inputs).toHaveLength(2)
    const msg = ai.inputs[0]!.messages[0]!.content
    expect(msg).toContain('80 words per minute')
    expect(msg).toContain('word accuracy vs target 75%')
    expect(msg).toContain('missing words: goes')
  })

  it('speaking.roleplay: builds the conversation and accepts a null correction', async () => {
    const ai = new FakeAi().push({ reply: 'Sure! When?', correction: null, hintVi: 'Nói giờ.', done: false })
    const out = await run('speaking.roleplay', ai, {
      title: 'Booking a table',
      aiRole: 'waiter',
      openingLine: 'Hi, can I help?',
      goalVi: 'Đặt bàn',
      history: [
        { role: 'user', content: 'I want a table' },
        { role: 'assistant', content: 'For how many?' },
      ],
      userText: 'Two people',
    })
    expect(out).toEqual({ reply: 'Sure! When?', correction: null, hintVi: 'Nói giờ.', done: false })
    const msgs = ai.inputs[0]!.messages
    expect(msgs[0]).toEqual({ role: 'assistant', content: 'Hi, can I help?' })
    expect(msgs.at(-1)).toEqual({ role: 'user', content: 'Two people' })
    expect(() => TASKS['speaking.roleplay']!.parse({ title: 'x', userText: '' })).toThrow(BadInput)
  })

  it('speaking.phonemes: checks IPA output', async () => {
    expect(ipaTokens('ˈθɪŋk')).toEqual(['θ', 'ɪ', 'ŋ', 'k'])
    expect(ipaTokens('tʃ iː z')).toEqual(['tʃ', 'iː', 'z'])
    const ai = new FakeAi().push(
      { heardIpa: 'TINK', confidence: 'high' },
      { heardIpa: 't ɪ ŋ k', confidence: 'medium', tipVi: 'Đặt lưỡi giữa răng.' },
    )
    const out = await run('speaking.phonemes', ai, { word: 'think', targetIpa: 'θɪŋk', transcript: 'tink' })
    expect(out).toEqual({ heardIpa: 't ɪ ŋ k', confidence: 'medium', tipVi: 'Đặt lưỡi giữa răng.' })
    expect(ai.inputs).toHaveLength(2)
  })

  it('ielts.writing: needs distinct tasks and returns rounded bands per task', async () => {
    const t = TASKS['ielts.writing']!
    expect(() => t.parse({ tasks: [] })).toThrow(BadInput)
    expect(() =>
      t.parse({
        tasks: [
          { task: 'task2', prompt: 'p', text: 'a' },
          { task: 'task2', prompt: 'p', text: 'b' },
        ],
      }),
    ).toThrow(BadInput)
    const c = (band: number) => ({ band, commentVi: 'Nhận xét.' })
    const task = (id: string) => ({
      task: id,
      achievement: c(6.3),
      coherence: c(6),
      lexical: c(5.8),
      grammar: c(6),
      strengthsVi: 'Tốt.',
      improveVi: 'Thêm ví dụ.',
      upgrades: [{ original: 'a', better: 'b', whyVi: 'c' }],
    })
    const ai = new FakeAi().push({ tasks: [task('task2')] }, { tasks: [task('ac1'), task('task2')] })
    const out = (await run('ielts.writing', ai, {
      tasks: [
        { task: 'ac1', prompt: 'Describe the chart', data: 'bar: sales', text: 'The chart shows sales.' },
        { task: 'task2', prompt: 'Discuss', text: 'Some people think...' },
      ],
    })) as { tasks: ReturnType<typeof task>[] }
    expect(out.tasks.map((x) => x.task)).toEqual(['ac1', 'task2'])
    expect(out.tasks[0]!.achievement.band).toBe(6.5)
    expect(out.tasks[0]!.lexical.band).toBe(6)
    expect(ai.inputs[0]!.messages[0]!.content).toContain('Candidate’s answer (4 words)')
    expect(roundBand(6.75)).toBe(7)
  })

  it('ielts.speaking: refuses empty answers and scores the four criteria', async () => {
    const t = TASKS['ielts.speaking']!
    expect(() => t.parse({ answers: [{ part: 1, question: 'Q', transcript: '' }] })).toThrow(BadInput)
    const c = (band: number) => ({ band, commentVi: 'Ổn.' })
    const ai = new FakeAi().push({
      fluency: c(6),
      lexical: c(6),
      grammar: c(5.5),
      pronunciation: c(6),
      strengthsVi: 'Tự tin.',
      improveVi: 'Nói dài hơn.',
    })
    const out = await run('ielts.speaking', ai, {
      answers: [
        {
          part: 2,
          question: 'Describe a place',
          transcript: 'I like the beach a lot',
          durationSec: 10,
          speakingSec: 6,
          pauseCount: 1,
          longestPauseSec: 0.5,
        },
      ],
    })
    expect(out).toMatchObject({ grammar: { band: 5.5 }, improveVi: 'Nói dài hơn.' })
    expect(ai.inputs[0]!.messages[0]!.content).toContain('60 wpm')
  })
})
