// Cuộn vùng nội dung về đầu. Trên máy tính vùng cuộn là <main id="main-scroll"> của Shell, không phải window.
// Cùng tên và cách gọi với web/src/lib/scroll.ts (PLAN 1.9) để hai nền tảng đọc giống nhau.

/** Phần Document cần dùng (test truyền bản giả). */
export type ScrollDoc = Pick<Document, 'getElementById'>

/** Đưa vùng cuộn chính về đầu; smooth khi người dùng cần thấy chuyển động. */
export function scrollMainToTop(opts: { smooth?: boolean } = {}, doc: ScrollDoc | undefined = globalThis.document) {
  const main = doc?.getElementById('main-scroll')
  if (!main) return
  main.scrollTo({ top: 0, behavior: opts.smooth ? 'smooth' : 'auto' })
}
