// Cỡ chữ đề thi và bài đọc (PLAN 2.5): đọc giá trị đã lưu, giá trị lạ về "Vừa", áp lên body không đụng html
import { describe, expect, it } from 'vitest'
import { applyReadSize, READ_SIZE_KEY, readReadSize } from '../../src/renderer/src/lib/readSize'

const store = (v: string | null) => ({ getItem: (k: string) => (k === READ_SIZE_KEY ? v : null) })

describe('readReadSize', () => {
  it('đọc Lớn và Rất lớn đã lưu', () => {
    expect(readReadSize(store('lg'))).toBe('lg')
    expect(readReadSize(store('xl'))).toBe('xl')
  })
  it('thiếu, Vừa hay giá trị lạ đều là Vừa', () => {
    expect(readReadSize(store(null))).toBe('md')
    expect(readReadSize(store('md'))).toBe('md')
    expect(readReadSize(store('huge'))).toBe('md')
    expect(readReadSize(undefined)).toBe('md')
  })
  it('localStorage lỗi thì về Vừa', () => {
    expect(
      readReadSize({
        getItem: () => {
          throw new Error('blocked')
        },
      }),
    ).toBe('md')
  })
})

describe('applyReadSize', () => {
  it('đặt data-read-size trên body; Vừa bỏ thuộc tính', () => {
    const body = { dataset: {} as Record<string, string | undefined> } as unknown as HTMLElement
    applyReadSize('xl', body)
    expect(body.dataset.readSize).toBe('xl')
    applyReadSize('md', body)
    expect(body.dataset.readSize).toBeUndefined()
  })
})
