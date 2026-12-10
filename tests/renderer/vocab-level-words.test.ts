// Danh sách từ theo cấp (PLAN 4.7, d-en-receptive-15): câu ví dụ hiện ra và dữ liệu lưu một từ
import { describe, expect, it } from 'vitest'
import type { LevelWord } from '@shared/types'
import { levelWordToSave, pickLevelExample } from '../../src/modules/vocabulary/renderer/lib/levelWords'

const ex = (en: string, vi = 'nghĩa') => ({ en, vi, source: '1' })

describe('pickLevelExample', () => {
  it('bỏ câu thô và chọn câu ngắn nhất còn lại', () => {
    expect(
      pickLevelExample([ex('Shut up and eat.', 'Im mồm vào và ăn đi.'), ex('I eat rice every day.'), ex('We eat.')]),
    ).toEqual(ex('We eat.'))
  })
  it('bỏ câu có phần dịch thô', () => {
    expect(pickLevelExample([ex('Be quiet.', 'Câm mồm đi.')])).toBeNull()
  })
  it('không khớp nhầm từ chứa chuỗi thô (hello, class)', () => {
    expect(pickLevelExample([ex('Hello, class!')])).toEqual(ex('Hello, class!'))
  })
  it('không có câu thì null', () => {
    expect(pickLevelExample([])).toBeNull()
  })
})

describe('levelWordToSave', () => {
  it('cùng dạng với vocab:addLevelWords, cắt theo giới hạn schema', () => {
    const w: LevelWord = {
      word: 'eat',
      cefr: 'A1',
      pos: ['verb'],
      ipa: '/iːt/',
      meaningsVi: ['ăn', 'x'.repeat(400)],
      examples: Array.from({ length: 10 }, (_, i) => ex(`We eat ${i}.`)),
      rank: 1,
      saved: false,
    }
    const s = levelWordToSave(w)
    expect(s).toMatchObject({
      word: 'eat',
      ipa: '/iːt/',
      pos: 'verb',
      cefr: 'A1',
      topic: 'CEFR A1',
      sourceModule: 'dictionary',
    })
    expect(s.meaningVi?.length).toBe(300)
    expect(s.examples).toHaveLength(8)
    expect(s.examples[0]).toBe('We eat 0. — nghĩa')
  })
  it('bỏ trường trống', () => {
    const s = levelWordToSave({
      word: 'a',
      cefr: 'A1',
      pos: [],
      ipa: null,
      meaningsVi: [],
      examples: [],
      rank: null,
      saved: false,
    })
    expect(s).not.toHaveProperty('ipa')
    expect(s).not.toHaveProperty('pos')
    expect(s).not.toHaveProperty('meaningVi')
  })
})
