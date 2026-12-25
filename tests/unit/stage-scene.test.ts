// Kiểm luật chọn tranh cảnh cho thẻ sân khấu (src/shared/stageScene.ts).
import { describe, expect, it } from 'vitest'
import { BACKDROPS } from '../../src/shared/content'
import { DEFAULT_STAGE_SCENES, pickStageScene, STAGE_SCENES } from '../../src/shared/stageScene'

const VALID = new Set<string>(BACKDROPS)

describe('pickStageScene', () => {
  it('mọi cảnh trong bảng đều thuộc BACKDROPS và mỗi mảng có 2–3 cảnh', () => {
    for (const [area, list] of Object.entries(STAGE_SCENES)) {
      expect(list.length, area).toBeGreaterThanOrEqual(2)
      expect(list.length, area).toBeLessThanOrEqual(3)
      for (const s of list) expect(VALID.has(s), `${area}:${s}`).toBe(true)
    }
    expect(DEFAULT_STAGE_SCENES.length).toBeGreaterThanOrEqual(2)
    for (const s of DEFAULT_STAGE_SCENES) expect(VALID.has(s), `default:${s}`).toBe(true)
  })

  it('giữ đúng các cảnh mẫu cho nói, nghe, viết', () => {
    expect(STAGE_SCENES.speaking).toEqual(['cafe', 'interview-room', 'hotel-lobby'])
    expect(STAGE_SCENES.listening).toEqual(['train', 'airport', 'market'])
    expect(STAGE_SCENES.writing).toEqual(['office', 'apartment'])
  })

  it('cùng đầu vào luôn cho cùng một cảnh', () => {
    const a = pickStageScene('speaking', 'Order coffee at a cafe')
    const b = pickStageScene('speaking', 'Order coffee at a cafe')
    const c = pickStageScene('SPEAKING', '  order coffee at a cafe  ')
    expect(a).toBe(b)
    expect(b).toBe(c)
  })

  it('mảng và khóa khác nhau chọn trong đúng tập cảnh của mảng', () => {
    const speakingPicked = new Set(
      ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta'].map((k) => pickStageScene('speaking', k)),
    )
    for (const s of speakingPicked) expect(STAGE_SCENES.speaking).toContain(s)
    expect(speakingPicked.size).toBeGreaterThan(1)

    const writingPicked = new Set(['w1', 'w2', 'w3', 'w4', 'w5', 'w6'].map((k) => pickStageScene('writing', k)))
    for (const s of writingPicked) expect(STAGE_SCENES.writing).toContain(s)
    expect(writingPicked.size).toBe(2)
  })

  it('mảng lạ hoặc khóa rỗng vẫn trả cảnh hợp lệ thuộc danh sách dự phòng', () => {
    expect(DEFAULT_STAGE_SCENES).toContain(pickStageScene('unknown-module', 'lesson-1'))
    expect(DEFAULT_STAGE_SCENES).toContain(pickStageScene(null, null))
    expect(DEFAULT_STAGE_SCENES).toContain(pickStageScene(undefined, ''))
    expect(STAGE_SCENES.listening).toContain(pickStageScene('listening'))
  })
})
