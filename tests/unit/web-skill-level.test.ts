// Trình độ kỹ năng một nguồn trên điện thoại (PLAN UX 4.3, p-en-a-13): Phòng nghe, Đọc, Ngữ pháp, Phòng nói,
// Xưởng viết và Lộ trình đọc cùng một giá trị, kể cả khi cache trống.
import { describe, expect, it } from 'vitest'
import { SKILLS } from '@shared/types'
import { skillLevel as coreLevel } from '../../web/src/lib/en-core/common'
import { skillLevel as mediaLevel } from '../../web/src/lib/en-media/common'
import { skillLevel as produceLevel } from '../../web/src/lib/en-produce/learner'
import { skillLevelsOf } from '../../web/src/lib/en-path/journey'
import { applyRows, emptyCache, type PushRow, type SyncCache } from '../../web/src/lib/sync'

const row = (tbl: string, key: string, data: Record<string, unknown>): PushRow => ({
  tbl,
  row_key: key,
  data,
  deleted: false,
  client_updated_at: '2026-01-01T00:00:00Z',
})
const withRows = (rows: PushRow[]): SyncCache => applyRows(emptyCache('u'), rows)

function expectSame(cache: SyncCache) {
  const journey = skillLevelsOf(cache)
  for (const skill of SKILLS) {
    const j = journey.find((x) => x.skill === skill)!
    for (const f of [coreLevel, mediaLevel, produceLevel]) {
      const v = f(cache, skill)
      expect({ skill, cefr: v.cefr, score: v.score }).toEqual({ skill, cefr: j.cefr, score: j.score })
    }
  }
}

describe('trình độ kỹ năng một nguồn', () => {
  it('cache trống: mọi màn cùng A1', () => {
    expectSame(emptyCache('u'))
    expect(mediaLevel(emptyCache('u'), 'listening').cefr).toBe('A1')
  })
  it('theo mức tự đánh giá khi chưa có dòng kỹ năng', () => {
    const c = withRows([row('user_profile', 'singleton', { self_reported_level: 'elementary', overall_cefr: 'B1' })])
    expectSame(c)
    expect(produceLevel(c, 'speaking').cefr).toBe('A2')
  })
  it('dòng kỹ năng thắng, điểm kẹp 0..100', () => {
    const c = withRows([
      row('user_profile', 'singleton', { self_reported_level: 'intermediate' }),
      row('skill_levels', 'listening', { skill: 'listening', cefr: 'A2', score: 140 }),
    ])
    expectSame(c)
    expect(coreLevel(c, 'listening')).toMatchObject({ cefr: 'A2', score: 100 })
  })
})
