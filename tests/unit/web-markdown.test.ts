// Markdown của điện thoại (PLAN UX 5.4): chữ đậm chứa code không lộ backtick, đầu mục "Bẫy …" thành khung cảnh báo,
// liên kết đứng riêng một mục danh sách có vùng chạm 44px
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from '../../web/src/components/Markdown'

const html = (text: string, leads?: boolean) => renderToStaticMarkup(createElement(Markdown, { text, leads }))

describe('Markdown điện thoại', () => {
  it('chữ đậm và nghiêng phân tích tiếp code bên trong, không còn dấu backtick', () => {
    const out = html('**Số học với `char`.** Mọi phép toán *dùng `int`*.')
    expect(out).not.toContain('`')
    expect(out).toMatch(/<strong>Số học với <code[^>]*>char<\/code>\.<\/strong>/)
    expect(out).toMatch(/<em>dùng <code[^>]*>int<\/code><\/em>/)
  })

  it('leads: đoạn chỉ có chữ đậm là đầu mục nhỏ; "Bẫy …" kèm danh sách gom vào khung cảnh báo', () => {
    const md = '## 1. Kiểu\n\nĐoạn.\n\n**Bẫy thường gặp trong đề thi**\n\n- `long n = 3_000_000_000;` lỗi\n- câu hai\n'
    const out = html(md, true)
    expect(out).toContain('data-testid="md-trap"')
    expect(out).toMatch(/role="heading" aria-level="4"[^>]*>.*Bẫy thường gặp trong đề thi/)
    // Danh sách chỉ hiện một lần (trong khung)
    expect(out.match(/<ul/g)).toHaveLength(1)
    expect(out.indexOf('<ul')).toBeGreaterThan(out.indexOf('md-trap'))
    // Không bật leads thì vẫn là đoạn văn chữ đậm như cũ
    const plain = html(md)
    expect(plain).not.toContain('md-trap')
    expect(plain).toContain('<strong>Bẫy thường gặp trong đề thi</strong>')
  })

  it('mục danh sách chỉ là một liên kết có vùng chạm cao 44px', () => {
    const out = html('- [Gói java.time](https://docs.oracle.com/x)\n- chữ và [liên kết](https://a.b/c)\n')
    expect(out.match(/min-h-11/g)).toHaveLength(1)
    expect(out).toMatch(/min-h-11[^"]*"><a /)
  })
})
