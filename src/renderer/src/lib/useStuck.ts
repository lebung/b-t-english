// Theo dõi một phần tử còn trong vùng cuộn chính (<main id="main-scroll">) hay đã cuộn khỏi (PLAN UX 4.6).
// - useOffscreen: phần tử đã ra khỏi vùng nhìn (ví dụ hàng nút Đọc to ở đầu chương) → hiện bản thu gọn dính đáy.
// - useStuck: đặt ref vào một mốc cao 0 ngay trước thanh `sticky top-0`; mốc ra khỏi vùng nhìn thì thanh đang dính,
//   chỉ khi đó mới thêm viền dưới (d-en-receptive-19).
import { useEffect, useRef, useState } from 'react'

export function useOffscreen<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null)
  const [offscreen, setOffscreen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setOffscreen(!!e && !e.isIntersecting), {
      root: document.getElementById('main-scroll'),
    })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return { ref, offscreen }
}

export function useStuck<T extends HTMLElement = HTMLDivElement>() {
  const { ref, offscreen } = useOffscreen<T>()
  return { ref, stuck: offscreen }
}
