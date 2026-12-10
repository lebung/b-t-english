// Cuộn vùng nội dung về đầu. Trên điện thoại vùng cuộn là <main> của khung app (html, body cao 100%),
// nên window.scrollTo không có tác dụng (PLAN 1.9, phát hiện p-en-a-10).

/** Phần Document cần dùng (test truyền bản giả). */
export type ScrollDoc = Pick<Document, 'querySelector'>

/** Đưa <main> về đầu; smooth khi người dùng cần thấy chuyển động (ví dụ báo lỗi ở đầu màn). */
export function scrollMainToTop(opts: { smooth?: boolean } = {}, doc: ScrollDoc | undefined = globalThis.document) {
  const main = doc?.querySelector('main')
  if (!main) return
  main.scrollTo({ top: 0, behavior: opts.smooth ? 'smooth' : 'auto' })
}
