// Hàm gộp class của điện thoại: class sau thắng class trước cùng nhóm (PLAN 1.6)
import { describe, expect, it } from 'vitest'
import { cn } from '../../web/src/components/cn'

describe('cn (phone class merge)', () => {
  it('keeps text colour when a later class changes only the size', () => {
    expect(cn('text-muted text-body', 'text-caption')).toBe('text-muted text-caption')
    expect(cn('text-caption text-muted', 'text-accent')).toBe('text-caption text-accent')
    expect(cn('text-body-lg', 'text-accent-ink')).toBe('text-body-lg text-accent-ink')
    expect(cn('text-center text-sm', 'text-left')).toBe('text-sm text-left')
  })

  it('lets padding props override the default', () => {
    expect(cn('rounded-card border border-line bg-surface p-4', 'p-0')).toBe(
      'rounded-card border border-line bg-surface p-0',
    )
    expect(cn('p-4', 'px-4 py-1')).toBe('p-4 px-4 py-1')
    expect(cn('px-2 py-1', 'p-3')).toBe('p-3')
    expect(cn('pt-2', 'py-4')).toBe('py-4')
    expect(cn('-mx-4 mt-2', 'mx-0')).toBe('mt-2 mx-0')
  })

  it('separates border width, border colour and background colour', () => {
    expect(cn('border border-line bg-surface', 'border-accent/40 bg-accent/5')).toBe(
      'border border-accent/40 bg-accent/5',
    )
    expect(cn('border-b border-line', 'border-b-accent')).toBe('border-b border-line border-b-accent')
    expect(cn('border', 'border-2')).toBe('border-2')
    expect(cn('bg-surface', 'bg-cover')).toBe('bg-surface bg-cover')
  })

  it('treats variants separately', () => {
    expect(cn('bg-surface active:bg-surface-2', 'bg-layer')).toBe('active:bg-surface-2 bg-layer')
    expect(cn('active:bg-surface-2', 'active:bg-surface-3')).toBe('active:bg-surface-3')
    expect(cn('max-[359px]:hidden', 'hidden')).toBe('max-[359px]:hidden hidden')
  })

  it('merges radius, shadow, weight, display and size groups', () => {
    expect(
      cn('rounded-card shadow-card font-semibold flex h-11', 'rounded-control shadow-none font-normal grid h-12'),
    ).toBe('rounded-control shadow-none font-normal grid h-12')
    expect(cn('flex-1 flex-col', 'flex-row')).toBe('flex-1 flex-row')
  })

  it('drops falsy parts and duplicates, keeps unknown classes', () => {
    expect(cn('a', false, null, undefined, 'b a')).toBe('b a')
    expect(cn('animate-spin', 'tabular-nums')).toBe('animate-spin tabular-nums')
  })
})
