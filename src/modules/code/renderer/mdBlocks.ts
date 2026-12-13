// Bước gom khối Markdown cho hiển thị (PLAN 5.4, d-code-06), không phụ thuộc React để test được bằng Node.
import type { MdBlock } from '@shared/markdown'

type ListBlock = Extract<MdBlock, { t: 'list' }>
/** Khối hiển thị: khối Markdown, hoặc khung cảnh báo gom từ tiêu đề in đậm + danh sách. */
export type MdDisplayBlock = MdBlock | { t: 'callout'; title: string; list: ListBlock }

// Đoạn chỉ gồm một cụm in đậm "Bẫy …" (bẫy thường gặp trong đề thi)
const TRAP_TITLE = /^\*\*(Bẫy[^*]*)\*\*:?$/

/** Gom đoạn "**Bẫy thường gặp …**" và danh sách ngay sau nó thành một khung cảnh báo. */
export function groupCallouts(blocks: readonly MdBlock[]): MdDisplayBlock[] {
  const out: MdDisplayBlock[] = []
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!
    const next = blocks[i + 1]
    const m = b.t === 'p' ? TRAP_TITLE.exec(b.text.trim()) : null
    if (m && next?.t === 'list') {
      out.push({ t: 'callout', title: m[1]!.trim(), list: next })
      i++
    } else out.push(b)
  }
  return out
}

/** Bỏ số thứ tự đầu tiêu đề ("1. Toán tử" → "Toán tử") cho mục lục, vốn tự đánh số. */
export const headingTitle = (text: string) =>
  text
    .replace(/^\d+\.\s+/, '')
    .replace(/`+([^`]+)`+/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim()
