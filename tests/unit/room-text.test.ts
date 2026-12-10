// Lời chữ trong các phòng (PLAN UX 4.11): khung tiếng Việt, nội dung học giữ tiếng Anh, chỉ đổi lúc hiển thị
import { describe, expect, it } from 'vitest'
import modules from '@content/packs/cadence-pronunciation/modules.json'
import conversations from '@content/packs/cadence-pronunciation/conversations.json'
import speakingPrompts from '@content/speaking-prompts.json'
import {
  posLabel,
  pronLessonTitle,
  pronModuleText,
  scenarioSummary,
  speakingTitle,
  voaTopicLabel,
  wordSubline,
  wordTopic,
} from '@shared/roomText'
import { topicLabel } from '@shared/library'

describe('từ loại', () => {
  it('đổi viết tắt và viết đủ sang tiếng Việt', () => {
    expect(posLabel('det')).toBe('từ hạn định')
    expect(posLabel(['det', 'conj', 'prep'])).toBe('từ hạn định, liên từ, giới từ')
    expect(posLabel('adjective')).toBe('tính từ')
    expect(posLabel('modal auxiliary')).toBe('động từ khuyết thiếu')
    expect(posLabel('adj, adjective')).toBe('tính từ')
  })
  it('bỏ giá trị rỗng, "-" và nhãn vô nghĩa; từ loại lạ giữ nguyên', () => {
    expect(posLabel('-')).toBe('')
    expect(posLabel('')).toBe('')
    expect(posLabel(null)).toBe('')
    expect(posLabel(['other'])).toBe('')
    expect(posLabel('gerund')).toBe('gerund')
  })
  it('giao diện tiếng Anh viết đủ', () => {
    expect(posLabel('det', 'en')).toBe('determiner')
    expect(posLabel('noun', 'en')).toBe('noun')
  })
  it('chỉ chèn dấu chấm giữa khi có cả phát âm và từ loại', () => {
    expect(wordSubline('', 'det')).toBe('từ hạn định')
    expect(wordSubline('/ðə/', 'det')).toBe('/ðə/ · từ hạn định')
    expect(wordSubline('ðə', '-')).toBe('/ðə/')
  })
})

describe('Phòng nói', () => {
  it('bỏ tiền tố loại bài khỏi tiêu đề', () => {
    expect(speakingTitle('Shadowing: Everyday Greetings')).toBe('Everyday Greetings')
    expect(speakingTitle('Role-play: Checking In at a Hotel')).toBe('Checking In at a Hotel')
    expect(speakingTitle('Real World: Seeing a Doctor')).toBe('Seeing a Doctor')
    expect(speakingTitle('IELTS Part 2: A Memorable Trip')).toBe('IELTS Part 2: A Memorable Trip')
  })
  it('mọi đề có sẵn còn tiêu đề không rỗng sau khi bỏ tiền tố', () => {
    for (const p of speakingPrompts as { title: string }[]) {
      expect(speakingTitle(p.title).length).toBeGreaterThan(3)
      expect(speakingTitle(p.title)).not.toMatch(/^(Shadowing|Repeat|Role-play|Real World|Challenge):/)
    }
  })
  it('mọi kịch bản hội thoại có tóm tắt tiếng Việt và chủ đề tiếng Việt', () => {
    for (const s of conversations as { id: string; summary: string; topic: string }[]) {
      expect(scenarioSummary(`cadence-${s.id}`, s.summary)).not.toBe(s.summary)
      expect(scenarioSummary(s.id, s.summary, 'en')).toBe(s.summary)
      expect(topicLabel(s.topic)).not.toBe(s.topic)
    }
    expect(scenarioSummary('khong-co', 'Original')).toBe('Original')
  })
})

describe('Lộ trình phát âm', () => {
  type Mod = { id: string; title: string; description: string; lessons: { title: string; type: string }[] }
  it('mọi chặng có tên và mô tả tiếng Việt, ký hiệu âm giữ nguyên', () => {
    for (const m of modules as Mod[]) {
      const t = pronModuleText(m)
      expect(t.title).not.toBe(m.title)
      expect(t.description).not.toBe(m.description)
      for (const sym of m.description.match(/\/[^/\s,]+\//g) ?? []) expect(t.description).toContain(sym)
      expect(pronModuleText(m, 'en')).toEqual({ title: m.title, description: m.description })
    }
  })
  it('tên bài không còn chữ khung tiếng Anh', () => {
    for (const m of modules as Mod[])
      for (const l of m.lessons) {
        const t = pronLessonTitle({ ...l, moduleId: m.id })
        expect(t).not.toMatch(/Practice|Module Exam|\bwords\b|\band\b|minimal pairs/)
      }
    expect(pronLessonTitle({ title: 'Practice A — /æ/, /ɛ/, /ɪ/', type: 'practice' })).toBe('Luyện A — /æ/, /ɛ/, /ɪ/')
    expect(pronLessonTitle({ title: 'Practice B — /ɒ/ and /ʌ/', type: 'practice' })).toBe('Luyện B — /ɒ/ và /ʌ/')
    expect(pronLessonTitle({ title: 'Practice A — R/L minimal pairs', type: 'practice' })).toBe(
      'Luyện A — cặp tối thiểu R/L',
    )
    expect(pronLessonTitle({ title: 'Module Exam', type: 'exam' })).toBe('Bài kiểm tra chặng')
    expect(pronLessonTitle({ title: 'Module Exam', type: 'exam' }, 'en')).toBe('Module Exam')
  })
})

describe('chủ đề của từ', () => {
  it('VOA, chủ đề từ điển và chủ đề lạ', () => {
    expect(voaTopicLabel('VOA Level 2')).toBe('VOA · Cấp 2')
    expect(wordTopic('VOA Level 1')).toBe('VOA · Cấp 1')
    expect(wordTopic('daily-life')).toBe('Đời sống hằng ngày')
    expect(wordTopic('CEFR A1')).toBe('CEFR A1')
    expect(wordTopic('')).toBe('')
  })
})
