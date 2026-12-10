import { useEffect } from 'react'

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

// Chỗ cuộn đã nhớ theo màn (trong phiên chạy; mở lại app thì về đầu)
const saved = new Map<string, number>()

/** Chỗ cuộn đã nhớ của một màn (test đọc). */
export const savedScroll = (key: string) => saved.get(key) ?? 0

/**
 * Nhớ chỗ cuộn của <main> cho một màn và khôi phục khi quay lại (PLAN UX 3.6, tab Học).
 * Khung app cuộn về đầu mỗi lần đổi trang (effect của cha chạy sau effect của con), nên khôi phục ở khung hình kế tiếp.
 */
export function useMainScrollMemory(key: string, doc: ScrollDoc | undefined = globalThis.document) {
  useEffect(() => {
    const main = doc?.querySelector('main')
    if (!main) return
    const top = saved.get(key) ?? 0
    const frame = requestAnimationFrame(() => {
      if (top > 0) main.scrollTo({ top })
    })
    // Trang kế tiếp tải chậm (lazy) thì màn này chỉ bị ẩn chứ chưa gỡ: chỉ nhớ khi địa chỉ còn là của màn này
    const here = globalThis.location?.hash
    const onScroll = () => {
      if (globalThis.location?.hash === here) saved.set(key, main.scrollTop)
    }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      main.removeEventListener('scroll', onScroll)
    }
  }, [key, doc])
}
