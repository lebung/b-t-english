// Trình phát bài nghe (PLAN UX 4.6): nút tốc độ xoay vòng, nhãn vị trí câu
import { describe, expect, it } from 'vitest'
import { PLAYER_SPEEDS, nextSpeed, playerLineLabel, speedLabel } from '@shared/player'

describe('nút tốc độ xoay vòng', () => {
  it('đi hết các mức rồi về 1×', () => {
    let v = 1
    const seen: number[] = []
    for (let i = 0; i < PLAYER_SPEEDS.length; i++) {
      v = nextSpeed(v)
      seen.push(v)
    }
    expect(seen).toEqual([0.85, 0.75, 0.6, 1.25, 1])
  })
  it('tốc độ lạ về mức gần nhất rồi đi tiếp', () => {
    expect(nextSpeed(0.8)).toBe(0.75)
    expect(nextSpeed(0.62)).toBe(1.25)
  })
  it('nhãn bỏ số 0 thừa', () => {
    expect(speedLabel(1)).toBe('1×')
    expect(speedLabel(0.75)).toBe('0.75×')
    expect(speedLabel(1.25)).toBe('1.25×')
  })
})

describe('nhãn vị trí câu', () => {
  it('chưa phát nói tổng số câu, không có dấu –', () => {
    expect(playerLineLabel(null, 10)).toBe('Chưa phát · 10 câu')
    expect(playerLineLabel(2, 10)).toBe('Câu 3/10')
    expect(playerLineLabel(null, 4, 'en')).toBe('Not started · 4 lines')
  })
})
