// Hàm gộp class của thư viện máy tính (PLAN 1.5): class đứng sau thắng class cùng nhóm đứng trước
import { describe, expect, it } from 'vitest'
import { classGroup, cm } from '../../src/renderer/src/components/ui/classMerge'

describe('cm – gộp class Tailwind', () => {
  it('cỡ chữ và màu chữ là hai nhóm khác nhau', () => {
    expect(cm('text-muted text-body', 'text-caption')).toBe('text-muted text-caption')
    expect(cm('text-caption', 'text-danger')).toBe('text-caption text-danger')
    expect(cm('text-muted', 'text-accent/80')).toBe('text-accent/80')
    expect(cm('text-body', 'text-[13px]')).toBe('text-[13px]')
    expect(cm('text-left text-muted', 'text-center')).toBe('text-muted text-center')
  })

  it('đệm: class sau thắng, p bao trùm px/py/pt…', () => {
    expect(cm('p-5', 'p-4')).toBe('p-4')
    expect(cm('px-2 py-3 pt-1', 'p-0')).toBe('p-0')
    expect(cm('p-5', 'px-2')).toBe('p-5 px-2')
    expect(cm('py-2', 'pt-4')).toBe('py-2 pt-4')
    expect(cm('pl-3', 'px-4')).toBe('px-4')
  })

  it('nền, viền, bo góc, bóng', () => {
    expect(cm('bg-surface', 'bg-accent/5')).toBe('bg-accent/5')
    expect(cm('border border-line', 'border-accent/30')).toBe('border border-accent/30')
    expect(cm('border border-line', 'border-2')).toBe('border-line border-2')
    expect(cm('border-line', 'border-t')).toBe('border-line border-t')
    expect(cm('rounded-card', 'rounded-control')).toBe('rounded-control')
    expect(cm('rounded-card', 'rounded-t-none')).toBe('rounded-card rounded-t-none')
    expect(cm('shadow-card', 'shadow-none')).toBe('shadow-none')
    expect(cm('bg-surface', 'bg-cover')).toBe('bg-surface bg-cover')
  })

  it('biến thể tách nhóm riêng', () => {
    expect(cm('hover:bg-surface-2 bg-surface', 'bg-layer')).toBe('hover:bg-surface-2 bg-layer')
    expect(cm('hover:bg-surface-2', 'hover:bg-surface-3')).toBe('hover:bg-surface-3')
    expect(cm('[&>svg]:size-4 size-9', 'size-11')).toBe('[&>svg]:size-4 size-11')
  })

  it('bố cục, cỡ, độ đậm, class lạ luôn giữ', () => {
    expect(cm('flex', 'hidden')).toBe('hidden')
    expect(cm('relative', 'absolute')).toBe('absolute')
    expect(cm('w-full', 'w-40')).toBe('w-40')
    expect(cm('max-w-6xl', 'max-w-3xl')).toBe('max-w-3xl')
    expect(cm('font-semibold font-display', 'font-normal')).toBe('font-display font-normal')
    expect(cm('gap-2', 'gap-x-4')).toBe('gap-2 gap-x-4')
    expect(cm('lq-select foo', 'foo bar')).toBe('lq-select foo bar')
    expect(cm('p-5', false, null, undefined, '')).toBe('p-5')
  })

  it('nhóm của từng class', () => {
    expect(classGroup('text-body-lg')).toBe('text-size')
    expect(classGroup('text-faint')).toBe('text-color')
    expect(classGroup('truncate')).toBe('text-overflow')
    expect(classGroup('border-dashed')).toBe('border-style')
    expect(classGroup('-mt-2')).toBe('mt')
    expect(classGroup('animate-spin')).toBeNull()
  })
})
