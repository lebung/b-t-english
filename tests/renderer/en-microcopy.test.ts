// Lời chữ khung các phòng tiếng Anh (PLAN 4.11, d-en-receptive-18, d-en-productive-18, p-en-b-21):
// từ loại tiếng Việt, tiêu đề đề nói không lặp loại bài, tên chặng và bài phát âm tiếng Việt.
import { describe, expect, it } from 'vitest'
import { posLabel } from '../../src/renderer/src/lib/displayText'
import {
  promptDescription,
  promptTitle,
  pronLessonTitle,
  pronModuleDescription,
  pronModuleTitle,
} from '../../src/modules/speaking/renderer/lib/displayText'
import type { SpeakingPromptView } from '../../src/modules/speaking/contract'
import cefrWords from '../../src/content/packs/cefr-vocab/words.json'
import pronModules from '../../src/content/packs/cadence-pronunciation/modules.json'

describe('posLabel', () => {
  it('đổi viết tắt tiếng Anh thành tên tiếng Việt', () => {
    expect(posLabel('det', 'vi')).toBe('từ hạn định')
    expect(posLabel('conj', 'vi')).toBe('liên từ')
    expect(posLabel('adj', 'vi')).toBe('tính từ')
    expect(posLabel('adjective', 'vi')).toBe('tính từ')
    expect(posLabel('verb / noun', 'vi')).toBe('động từ / danh từ')
    expect(posLabel('noun (plural)', 'vi')).toBe('danh từ (số nhiều)')
  })
  it('bản tiếng Anh viết đủ, chuỗi lạ và trống giữ nguyên', () => {
    expect(posLabel('prep', 'en')).toBe('preposition')
    expect(posLabel('noun (plural of fungus)', 'vi')).toBe('danh từ (plural of fungus)')
    expect(posLabel('động từ', 'vi')).toBe('động từ')
    expect(posLabel('-', 'vi')).toBe('')
    expect(posLabel(null, 'vi')).toBe('')
  })
  it('mọi từ loại trong gói từ theo cấp đều có tên tiếng Việt (trừ lỗi dữ liệu)', () => {
    const { words } = cefrWords as unknown as { words: { pos: string[] }[] }
    const left = new Set<string>()
    for (const w of words) for (const p of w.pos) if (posLabel(p, 'vi') === p) left.add(p)
    expect([...left].filter((p) => p !== 'vern')).toEqual([])
  })
})

describe('Phòng nói: tiêu đề và mô tả', () => {
  it('bỏ tiền tố loại bài, giữ phần thi IELTS', () => {
    expect(promptTitle('Shadowing: Everyday Greetings')).toBe('Everyday Greetings')
    expect(promptTitle('Role-play: Checking In at a Hotel')).toBe('Checking In at a Hotel')
    expect(promptTitle('Real World: Seeing a Doctor')).toBe('Seeing a Doctor')
    expect(promptTitle('IELTS Part 2: A Memorable Trip')).toBe('IELTS Part 2: A Memorable Trip')
  })
  it('kịch bản hội thoại có mô tả tiếng Việt từ chủ đề và số lượt', () => {
    const p = {
      instructionsVi: 'x',
      scenario: { topic: 'Networking', summary: 'Open a short conversation.', turns: [{}, {}, {}] },
    } as unknown as SpeakingPromptView
    expect(promptDescription(p, 'vi')).toBe(
      'Hội thoại 3 lượt về làm quen trong công việc: nghe người đối thoại rồi trả lời bằng giọng nói.',
    )
    expect(promptDescription(p, 'en')).toBe('Open a short conversation.')
  })
})

describe('Lộ trình phát âm: tên tiếng Việt', () => {
  type Mod = { id: string; title: string; description: string; lessons: { id: string; title: string; type: string }[] }
  const raw = pronModules as unknown as Mod[] | Record<string, Mod[]>
  const modules = Array.isArray(raw) ? raw : (Object.values(raw)[0] ?? [])
  it('mọi chặng và mọi bài đều có tên tiếng Việt', () => {
    expect(modules).toHaveLength(10)
    for (const m of modules) {
      expect(pronModuleTitle(m, 'vi')).not.toBe(m.title)
      expect(pronModuleDescription(m, 'vi')).not.toBe(m.description)
      for (const l of m.lessons) {
        const vi = pronLessonTitle(l, 'vi')
        expect(vi).not.toMatch(/Practice|Module Exam|words|Voiced|Voiceless|minimal/)
        expect(pronLessonTitle(l, 'en')).toBe(l.title)
      }
    }
  })
  it('giữ ký hiệu âm trong tên bài luyện', () => {
    expect(pronLessonTitle({ id: 'm4-practice-a', title: 'Practice A — /v/ words', type: 'practice' }, 'vi')).toBe(
      'Luyện A – từ có /v/',
    )
    expect(pronLessonTitle({ id: 'm1-practice-b', title: 'Practice B — /ɒ/ and /ʌ/', type: 'practice' }, 'vi')).toBe(
      'Luyện B – /ɒ/ và /ʌ/',
    )
    expect(pronLessonTitle({ id: 'm1-exam', title: 'Module Exam', type: 'exam' }, 'vi')).toBe('Bài kiểm tra chặng')
  })
})
