// Việc AI nhóm en-media trên máy chủ: viết truyện tương tác và bài nghe, kiểm tra cấu trúc, cho model sửa một lần
import { describe, expect, it } from 'vitest'
import { CinemaStorySchema, ListeningTrackSchema } from '@shared/content'
import listeningJson from '@content/listening.json'
import { AI_TASKS } from '../../supabase/functions/_shared/tasks/index'
import {
  checkGeneratedTrack,
  parseStoryInput,
  parseTrackInput,
  storyProblems,
  validateStory,
} from '../../supabase/functions/_shared/tasks/en-media'
import { BadInput } from '../../supabase/functions/_shared/tasks/types'
import { FakeAi } from '../helpers/fakeEdge'

const NOW = new Date('2026-12-04T09:00:00.000Z')

// Truyện hợp lệ ngắn (theo mock của desktop)
const line = (characterId: string, text: string) => ({ characterId, text, translationVi: `VI: ${text}` })
function storyAnswer() {
  return {
    id: 'whatever',
    title: 'The Rooftop Garden',
    genre: 'travel',
    cefr: 'C2',
    synopsisEn: 'Vy finds a secret garden on the roof.',
    synopsisVi: 'Vy phát hiện một khu vườn bí mật trên sân thượng.',
    setting: 'The roof of an apartment building.',
    characters: [
      { id: 'vy', name: 'Vy', role: 'A student', voiceGender: 'female', color: '#F4A261' },
      { id: 'sam', name: 'Mr. Sam', role: 'A gardener', voiceGender: 'male', color: 'green' },
    ],
    startSceneId: 's1',
    scenes: [
      {
        id: 's1',
        title: 'The Door',
        backdrop: 'apartment',
        mood: 'mysterious',
        lines: [line('narrator', 'Vy opens a small door.'), line('vy', 'Wow. Flowers everywhere!')],
        quiz: [
          {
            id: 's1-q1',
            type: 'mcq',
            prompt: 'Where is the garden?',
            options: ['On the roof', 'In the park', 'At school'],
            answerIndex: 0,
            explanation: 'She opens a door at the top of the stairs.',
          },
        ],
        nextSceneId: 's2',
      },
      {
        id: 's2',
        title: 'Hello',
        backdrop: 'park',
        mood: 'warm',
        lines: [line('sam', 'I grow tomatoes here.'), line('vy', 'Nice to meet you.')],
        choice: {
          prompt: 'What do you say?',
          options: [
            { text: 'Could I help you sometimes?', nextSceneId: 's3', quality: 'great', feedbackVi: 'Lịch sự.' },
            { text: 'Give me some tomatoes.', nextSceneId: 's4', quality: 'awkward', feedbackVi: 'Thiếu lịch sự.' },
          ],
        },
      },
      {
        id: 's3',
        title: 'Friends',
        backdrop: 'park',
        mood: 'upbeat',
        lines: [line('sam', 'Of course! Come every Saturday.')],
        ending: { type: 'good', summaryEn: 'Vy found a friend.', summaryVi: 'Vy có thêm bạn.' },
      },
      {
        id: 's4',
        title: 'A Cold Answer',
        backdrop: 'not-a-backdrop',
        mood: 'serious',
        lines: [line('sam', 'These are not for sale.')],
        ending: { type: 'bad', summaryEn: 'Vy sounded rude.', summaryVi: 'Vy nói thô lỗ.' },
      },
    ],
  }
}

describe('en-media AI tasks', () => {
  it('registers stories.generate and listening.generate and validates input', () => {
    expect(AI_TASKS['stories.generate']).toBeDefined()
    expect(AI_TASKS['listening.generate']).toBeDefined()
    expect(() => parseStoryInput({ genre: 'horror', cefr: 'A2' })).toThrow(BadInput)
    expect(() => parseStoryInput({ genre: 'travel', cefr: 'Z9' })).toThrow(BadInput)
    expect(parseStoryInput({ genre: 'travel', cefr: 'A2', length: 'long' })).toEqual({
      genre: 'travel',
      cefr: 'A2',
      length: 'short',
      theme: '',
    })
    expect(() => parseStoryInput({ genre: 'travel', cefr: 'A2', theme: 'x'.repeat(200) })).toThrow(BadInput)
    expect(() => parseTrackInput({ cefr: 'B1', topic: 'x' })).toThrow(BadInput)
    expect(parseTrackInput({ cefr: 'B1', topic: 'renting a flat', accent: 'fr-FR' })).toEqual({
      cefr: 'B1',
      topic: 'renting a flat',
      accent: 'en-US',
      kind: 'dialogue',
    })
  })

  it('writes a story that matches the desktop schema, forcing genre and level', async () => {
    const ai = new FakeAi().push(storyAnswer())
    const task = AI_TASKS['stories.generate']!
    const out = (await task.run(
      { ai, now: NOW },
      task.parse({ genre: 'social', cefr: 'A2', theme: 'a lost dog' }),
    )) as { story: unknown }
    const story = CinemaStorySchema.parse(out.story)
    expect(story.id).toBe(`ai-the-rooftop-garden-${NOW.getTime().toString(36)}`)
    expect(story).toMatchObject({ genre: 'social', cefr: 'A2' })
    expect(story.characters[1]!.color).toMatch(/^#[0-9A-Fa-f]{6}$/)
    expect(story.scenes[3]!.backdrop).toBe('city-night')
    expect(ai.inputs[0]!.system).toContain('Story idea from the learner: a lost dog')
    expect(ai.inputs[0]!.system).toContain('LEARNER LEVEL: CEFR A2')
    expect(ai.inputs[0]!.maxOutputTokens).toBe(12000)
  })

  it('asks the model to repair a broken scene graph', async () => {
    const broken = storyAnswer()
    broken.scenes[0]!.nextSceneId = 's9'
    const ai = new FakeAi().push(broken, storyAnswer())
    const task = AI_TASKS['stories.generate']!
    await task.run({ ai, now: NOW }, task.parse({ genre: 'social', cefr: 'A2' }))
    expect(ai.inputs).toHaveLength(2)
    expect(ai.inputs[1]!.messages.at(-1)!.content).toContain('unknown scene s9')
  })

  it('finds loops, dead ends and quiz answers given away', () => {
    const s = storyAnswer()
    const looped = {
      ...s,
      scenes: s.scenes.map((x) => (x.id === 's3' ? { ...x, ending: undefined, nextSceneId: 's1' } : x)),
    }
    expect(storyProblems(validateStoryLike(looped)).join(' ')).toContain('loop')
    const leak = storyAnswer()
    leak.scenes[0]!.quiz![0]!.prompt = 'Is the garden on the roof?'
    expect(() => validateStory(leak, { genre: 'social', cefr: 'A2', length: 'short', theme: '' }, 'ai-x')).toThrow(
      /contains the answer/,
    )
  })

  it('writes a listening track that matches the desktop schema', async () => {
    const sample = (listeningJson as { id: string }[])[0] as Record<string, unknown>
    const ai = new FakeAi().push({ ...sample, cefr: 'C2', accent: 'en-GB' })
    const task = AI_TASKS['listening.generate']!
    const out = (await task.run(
      { ai, now: NOW },
      task.parse({ cefr: 'B1', topic: 'Café life', accent: 'en-AU', kind: 'dialogue' }),
    )) as { track: unknown }
    const track = ListeningTrackSchema.parse(out.track)
    expect(track.id).toBe(`ai-cafe-life-${NOW.getTime().toString(36)}`)
    expect(track).toMatchObject({ cefr: 'B1', accent: 'en-AU', kind: 'dialogue' })
    expect(ai.inputs[0]!.system).toContain('Australian English')
  })

  it('repairs a track whose speaker is unknown', async () => {
    const sample = structuredClone((listeningJson as Record<string, unknown>[])[0]!) as {
      lines: { speaker: string }[]
    }
    const bad = structuredClone(sample)
    bad.lines[0]!.speaker = 'ghost'
    const ai = new FakeAi().push(bad, sample)
    const task = AI_TASKS['listening.generate']!
    await task.run({ ai, now: NOW }, task.parse({ cefr: 'A1', topic: 'coffee' }))
    expect(ai.inputs).toHaveLength(2)
    expect(ai.inputs[1]!.messages.at(-1)!.content).toContain('"ghost"')
    expect(checkGeneratedTrack(sample as never)).toBeNull()
  })
})

// Bỏ qua kiểm tra lối ra để chỉ thử phân tích đồ thị
function validateStoryLike(s: unknown) {
  return s as unknown as Parameters<typeof storyProblems>[0]
}
