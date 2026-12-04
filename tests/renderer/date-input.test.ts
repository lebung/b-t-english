// Ô ngày hiện ngày/tháng/năm: chuyển qua lại với dạng lưu yyyy-mm-dd, từ chối ngày không có thật
import { describe, expect, it } from 'vitest'
import { dmyToIso, isoToDmy, parseHm } from '../../src/renderer/src/lib/dateText'

describe('ô ngày ngày/tháng/năm', () => {
  it('hiện ngày lưu dưới dạng ngày/tháng/năm', () => {
    expect(isoToDmy('2026-12-04')).toBe('04/12/2026')
    expect(isoToDmy('')).toBe('')
    expect(isoToDmy('12/04/2026')).toBe('')
  })

  it('đọc nhiều cách gõ ngày phổ biến', () => {
    expect(dmyToIso('04/12/2026')).toBe('2026-12-04')
    expect(dmyToIso('4/12/2026')).toBe('2026-12-04')
    expect(dmyToIso('4-12-26')).toBe('2026-12-04')
    expect(dmyToIso('4.12.2026')).toBe('2026-12-04')
    expect(dmyToIso(' 04 12 2026 ')).toBe('2026-12-04')
    expect(dmyToIso('04122026')).toBe('2026-12-04')
  })

  it('ngày trước tháng, không theo kiểu Mỹ', () => {
    expect(dmyToIso('12/04/2026')).toBe('2026-04-12')
    expect(dmyToIso('04/13/2026')).toBeNull()
  })

  it('ô trống là bỏ ngày, chữ sai hoặc ngày không có thật bị từ chối', () => {
    expect(dmyToIso('   ')).toBe('')
    expect(dmyToIso('hôm qua')).toBeNull()
    expect(dmyToIso('31/02/2026')).toBeNull()
    expect(dmyToIso('29/02/2026')).toBeNull()
    expect(dmyToIso('29/02/2028')).toBe('2028-02-29')
    expect(dmyToIso('00/01/2026')).toBeNull()
    expect(dmyToIso('01/01/1800')).toBeNull()
  })

  it('đi vòng không đổi giá trị', () => {
    for (const iso of ['2026-01-01', '2026-12-31', '2028-02-29']) expect(dmyToIso(isoToDmy(iso))).toBe(iso)
  })
})

describe('ô giờ 24 giờ', () => {
  it('đọc nhiều cách gõ giờ', () => {
    expect(parseHm('21:00')).toBe('21:00')
    expect(parseHm('7:30')).toBe('07:30')
    expect(parseHm('7h30')).toBe('07:30')
    expect(parseHm('7.30')).toBe('07:30')
    expect(parseHm('730')).toBe('07:30')
    expect(parseHm('0730')).toBe('07:30')
    expect(parseHm('7')).toBe('07:00')
    expect(parseHm('7h')).toBe('07:00')
  })

  it('từ chối giờ không có thật', () => {
    expect(parseHm('')).toBeNull()
    expect(parseHm('24:00')).toBeNull()
    expect(parseHm('12:60')).toBeNull()
    expect(parseHm('9 PM')).toBeNull()
  })
})
