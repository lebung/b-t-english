// Việc tiếp theo của trang Hôm nay chế độ Lập trình (PLAN 5.1): một thẻ chọn từ cả Khóa Java và Luyện thi OCP,
// bài OCP dở đi trước, chưa xếp lớp thì xếp lớp, rồi ưu tiên lộ trình vừa làm gần nhất (nhớ ở lq.code.lastTrack.v1).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LAST_TRACK_KEY,
  loadLastTrack,
  noteTrack,
  pickCodeStep,
  type CodeStepInput,
} from '../../src/modules/code/renderer/home'

class MemoryStorage {
  private m = new Map<string, string>()
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v))
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
}

const base: CodeStepInput = {
  mock: null,
  practice: null,
  placementDone: true,
  course: { slug: 'lasagna', name: 'Nấu món Lasagna' },
  courseStarted: true,
  cert: { kind: 'lesson', area: 'values', title: 'Kiểu dữ liệu' },
  last: null,
}

describe('pickCodeStep', () => {
  it('mặc định Khóa Java là việc chính, OCP là lối phụ', () => {
    const r = pickCodeStep(base)
    expect(r.main).toMatchObject({ kind: 'plan', what: 'course', slug: 'lasagna', started: true })
    expect(r.other).toMatchObject({ what: 'cert' })
  })

  it('vừa làm OCP thì OCP đi trước, Khóa Java thành lối phụ', () => {
    const r = pickCodeStep({ ...base, last: 'cert' })
    expect(r.main).toMatchObject({ what: 'cert', step: { kind: 'lesson', area: 'values' } })
    expect(r.other).toMatchObject({ what: 'course' })
  })

  it('bài thi thử dở đi trước mọi việc, rồi tới lượt luyện dở', () => {
    const mock = { answered: 3, total: 50, minutesLeft: 90 }
    const practice = { area: 'all' as const, checked: 2, total: 10 }
    expect(pickCodeStep({ ...base, mock, practice, placementDone: false }).main).toMatchObject({
      kind: 'resume',
      what: 'mock',
      answered: 3,
    })
    const r = pickCodeStep({ ...base, practice, last: 'cert' })
    expect(r.main).toMatchObject({ kind: 'resume', what: 'practice', area: 'all' })
    expect(r.other).toMatchObject({ what: 'course' })
  })

  it('chưa xếp lớp: một việc thiết lập, OCP là lối phụ', () => {
    const r = pickCodeStep({ ...base, placementDone: false, courseStarted: false })
    expect(r.main).toEqual({ kind: 'setup', what: 'placement' })
    expect(r.other).toMatchObject({ what: 'cert' })
  })

  it('xong cả Khóa Java thì OCP; chưa tải được OCP thì chỉ Khóa Java', () => {
    expect(pickCodeStep({ ...base, course: null }).main).toMatchObject({ what: 'cert' })
    expect(pickCodeStep({ ...base, course: null }).other).toBeNull()
    expect(pickCodeStep({ ...base, cert: null, last: 'cert' })).toMatchObject({
      main: { what: 'course' },
      other: null,
    })
    expect(pickCodeStep({ ...base, course: null, cert: null }).main).toMatchObject({
      what: 'cert',
      step: { kind: 'mock' },
    })
  })
})

describe('lộ trình vừa làm gần nhất', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()))
  afterEach(() => vi.unstubAllGlobals())

  it('ghi và đọc lại', () => {
    expect(loadLastTrack()).toBeNull()
    noteTrack('cert', 1)
    expect(loadLastTrack()).toBe('cert')
    expect(JSON.parse(localStorage.getItem(LAST_TRACK_KEY)!)).toEqual({ track: 'cert', at: 1 })
    noteTrack('course')
    expect(loadLastTrack()).toBe('course')
  })

  it('giá trị hỏng coi như chưa có', () => {
    localStorage.setItem(LAST_TRACK_KEY, '{oops')
    expect(loadLastTrack()).toBeNull()
    localStorage.setItem(LAST_TRACK_KEY, JSON.stringify({ track: 'ielts' }))
    expect(loadLastTrack()).toBeNull()
    localStorage.setItem(LAST_TRACK_KEY, '"cert"')
    expect(loadLastTrack()).toBeNull()
  })
})
