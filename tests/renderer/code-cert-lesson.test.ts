// Bài OCP và hiển thị code (PLAN 5.4): gom "Bẫy thường gặp" thành khung cảnh báo, tên mục cho mục lục,
// đáp án nào hiện chữ đơn cách, khóa nhớ chỗ đọc
import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '@shared/markdown'
import { groupCallouts, headingTitle } from '../../src/modules/code/renderer/mdBlocks'
import { certLessonReadingKey, looksLikeCode } from '../../src/modules/code/renderer/lessonText'
import bank from '../../src/modules/code/content/java-cert.json'

describe('groupCallouts', () => {
  it('gom đoạn in đậm "Bẫy …" và danh sách ngay sau thành một khung', () => {
    const { blocks } = parseMarkdown('Mở đầu.\n\n**Bẫy thường gặp trong đề thi**\n\n- `a` sai\n- b sai\n\nĐoạn sau.')
    const out = groupCallouts(blocks)
    expect(out.map((b) => b.t)).toEqual(['p', 'callout', 'p'])
    const c = out[1]
    expect(c?.t === 'callout' && c.title).toBe('Bẫy thường gặp trong đề thi')
    expect(c?.t === 'callout' && c.list.items.length).toBe(2)
  })

  it('giữ nguyên khi sau tiêu đề in đậm không phải danh sách, hoặc đoạn in đậm khác', () => {
    const a = groupCallouts(parseMarkdown('**Bẫy thường gặp**\n\nChỉ là đoạn.').blocks)
    expect(a.map((b) => b.t)).toEqual(['p', 'p'])
    const b = groupCallouts(parseMarkdown('**Lưu ý**\n\n- x').blocks)
    expect(b.map((x) => x.t)).toEqual(['p', 'list'])
  })

  it('mỗi bài OCP có khung Bẫy thường gặp và không còn đoạn "**Bẫy …**" lẻ', () => {
    for (const a of bank.areas) {
      const out = groupCallouts(parseMarkdown(a.lesson.md).blocks)
      expect(
        out.some((b) => b.t === 'callout'),
        a.id,
      ).toBe(true)
      expect(
        out.some((b) => b.t === 'p' && /^\*\*Bẫy/.test(b.text)),
        a.id,
      ).toBe(false)
    }
  })
})

describe('headingTitle', () => {
  it('bỏ số thứ tự và dấu Markdown, giữ chữ', () => {
    expect(headingTitle('1. Kiểu nguyên thủy (primitive types)')).toBe('Kiểu nguyên thủy (primitive types)')
    expect(headingTitle('4. Phạm vi biến và `var`')).toBe('Phạm vi biến và var')
    expect(headingTitle('Tóm tắt')).toBe('Tóm tắt')
  })
})

describe('looksLikeCode', () => {
  it('output chương trình là code, lời tiếng Việt là câu văn', () => {
    for (const t of ['-3 1 -1', 'A B C', 'Mon Wed Thu', '[10, 30]', 'true', 'P14M40D P1Y2M40D'])
      expect(looksLikeCode(t), t).toBe(true)
    for (const t of ['Lỗi biên dịch', 'Ném ArithmeticException lúc chạy', 'Không in gì', ''])
      expect(looksLikeCode(t), t).toBe(false)
  })
})

it('khóa nhớ chỗ đọc của bài OCP có phạm vi riêng', () => {
  expect(certLessonReadingKey('streams')).toBe('code/cert-lesson/streams')
})
