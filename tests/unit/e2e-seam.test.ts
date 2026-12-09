import { describe, expect, it } from 'vitest'
import { readE2eSeam } from '../../src/main/e2eSeam'

// Móc seed/giờ cho test chụp ảnh: chỉ bật khi được phép và có biến
describe('readE2eSeam', () => {
  const env = { LQ_E2E_SEED: '42', LQ_E2E_NOW: '2026-12-07T09:00:00.000Z' }

  it('không bật thì trả rỗng dù có biến', () => {
    expect(readE2eSeam(env, false)).toEqual({})
  })

  it('thiếu biến thì trả rỗng', () => {
    expect(readE2eSeam({}, true)).toEqual({})
  })

  it('cùng seed cho cùng dãy số', () => {
    const a = readE2eSeam(env, true).rng!
    const b = readE2eSeam(env, true).rng!
    const xs = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(xs)
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true)
  })

  it('đồng hồ bắt đầu từ LQ_E2E_NOW rồi chạy theo giờ thật', () => {
    let t = 1_000
    const seam = readE2eSeam(env, true, () => t)
    expect(seam.now!().toISOString()).toBe('2026-12-07T09:00:00.000Z')
    t += 5_000
    expect(seam.now!().toISOString()).toBe('2026-12-07T09:00:05.000Z')
  })
})
