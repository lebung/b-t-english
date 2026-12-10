// Cài đặt máy tính theo mẫu Windows Settings (PLAN UX 3.8, d-shell-ds-10): thẻ nhóm và hàng cài đặt dùng chung.
// Phần quét mã của các tab Cài đặt và lịch thông báo nằm ở tests/unit/desktop-settings.test.ts.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SettingRow, SettingsCard } from '@/components/ui'

describe('SettingsCard và SettingRow', () => {
  it('thẻ nhóm: tiêu đề 16px, mô tả, nút bên phải, nội dung bên dưới', () => {
    const out = renderToStaticMarkup(
      h(SettingsCard, {
        title: 'Học tập',
        desc: 'Mục tiêu và nhắc học',
        actions: h('button', null, 'Đồng bộ ngay'),
        testId: 'x',
        children: h(SettingRow, { title: 'Giờ nhắc', desc: 'Mỗi ngày', children: h('input') }),
      }),
    )
    expect(out).toContain('<h3 class="text-body-lg font-semibold">Học tập</h3>')
    expect(out).toContain('Mục tiêu và nhắc học')
    expect(out).toContain('Đồng bộ ngay')
    expect(out).toContain('data-testid="x"')
    expect(out).toContain('Giờ nhắc')
  })

  it('hàng cài đặt: nhãn trái, điều khiển phải; xếp dọc khi vùng chứa hẹp hơn 560px', () => {
    const out = renderToStaticMarkup(h(SettingRow, { title: 'Chủ đề', children: h('select') }))
    expect(out).toContain('@container')
    expect(out).toContain('flex-col')
    expect(out).toContain('@min-[560px]:flex-row')
  })

  it('nhóm nguy hiểm tô đỏ tiêu đề', () => {
    const out = renderToStaticMarkup(h(SettingsCard, { title: 'Quyền riêng tư', danger: true }))
    expect(out).toContain('text-danger')
  })
})
