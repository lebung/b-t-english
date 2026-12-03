// Nhớ đoạn đang đọc trong chương, lưu sau khi ngừng cuộn
import { useEffect, useRef } from 'react'
import { api } from '@/lib/api'

const SAVE_AFTER_MS = 1200
const QUIET_START_MS = 1000

// Chỉ số đoạn đầu tiên có đáy nằm dưới đỉnh vùng cuộn
export function topParagraph(container: HTMLElement): number | null {
  const top = container.getBoundingClientRect().top + 80
  const paras = container.querySelectorAll<HTMLElement>('[data-para]')
  for (const el of paras) if (el.getBoundingClientRect().bottom > top) return Number(el.dataset.para)
  return paras.length ? paras.length - 1 : null
}

// Lưu đoạn đầu màn hình khi cuộn dừng và khi rời trang
export function useChapterPosition(bookId: string, idx: number, initial: number | null, enabled: boolean) {
  const sent = useRef(initial ?? 0)
  const pending = useRef<number | null>(null)

  useEffect(() => {
    if (!enabled) return
    const scroller = document.getElementById('main-scroll')
    if (!scroller) return
    const started = Date.now()
    let timer = 0
    const flush = () => {
      window.clearTimeout(timer)
      const para = pending.current
      pending.current = null
      if (para === null || para === sent.current) return
      sent.current = para
      void api('reading:saveChapterPosition', { id: bookId, idx, para }).catch(() => undefined)
    }
    const onScroll = () => {
      if (Date.now() - started < QUIET_START_MS) return
      const para = topParagraph(scroller)
      if (para === null) return
      pending.current = para
      window.clearTimeout(timer)
      timer = window.setTimeout(flush, SAVE_AFTER_MS)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      flush()
    }
  }, [bookId, idx, enabled])

  return {
    discard: () => {
      pending.current = null
    },
  }
}
