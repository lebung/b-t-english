// Chủ điểm 'Nên ôn tiếp' của bài viết ghép đúng bài Ngữ pháp có sẵn
import { describe, expect, it } from 'vitest'
import grammar from '../../src/content/grammar.json'
import { matchGrammarTopic } from '../../src/modules/writing/renderer/lib/studyTopics'

const topics = (grammar as { id: string; title: string }[]).map((g) => ({ id: g.id, title: g.title }))
const id = (t: string) => matchGrammarTopic(t, topics)?.id ?? null

describe('matchGrammarTopic', () => {
  it('matches English topic names from AI feedback', () => {
    expect(id('Present simple: third person -s')).toBe('gr-present-simple')
    expect(id('Articles (a/an/the)')).toBe('gr-articles')
    expect(id('Prepositions of place')).toBe('gr-prepositions-time-place')
    expect(id('The passive voice')).toBe('gr-passive-voice')
    expect(id('Present perfect continuous')).toBe('gr-present-perfect')
  })

  it('prefers the longer key', () => {
    expect(id('Third conditional')).toBe('gr-third-mixed-conditionals')
    expect(id('First conditional')).toBe('gr-conditionals-first-second')
  })

  it('matches Vietnamese topic names', () => {
    expect(id('Thì quá khứ đơn')).toBe('gr-past-simple')
    expect(id('Mệnh đề quan hệ')).toBe('gr-relative-clauses')
  })

  it('returns null for topics without a lesson and avoids partial words', () => {
    expect(id('Capital letters and punctuation')).toBeNull()
    expect(id('How to begin an email')).toBeNull()
    expect(id('Formal register')).toBeNull()
  })
})
