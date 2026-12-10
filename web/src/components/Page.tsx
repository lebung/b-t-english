// Tiêu đề trang do từng màn tự đặt (các mảng học có route con riêng), kèm chế độ tập trung ẩn thanh tab
import { useEffect } from 'react'
import { create } from 'zustand'

interface PageState {
  title: string | null
  focus: boolean
  /** Đường quay lại khi không còn lịch sử (mở thẳng link). */
  back: string | null
}

export const usePage = create<PageState>(() => ({ title: null, focus: false, back: null }))

/**
 * Đặt tiêu đề thanh trên cho màn hiện tại. Màn có tiêu đề riêng luôn hiện nút quay lại.
 * focus: ẩn thanh tab (màn làm bài toàn màn hình). back: đường quay lại mặc định.
 */
export function usePageTitle(title: string, opts: { focus?: boolean; back?: string } = {}) {
  const { focus = false, back = null } = opts
  useEffect(() => {
    usePage.setState({ title, focus, back })
    return () => usePage.setState({ title: null, focus: false, back: null })
  }, [title, focus, back])
}

// Chỗ gắn ActionBar trong khung app (ngay trên thanh tab) và số ActionBar đang hiện (App bỏ đệm đáy của <main>)
interface ActionSlotState {
  el: HTMLElement | null
  count: number
}
export const useActionSlot = create<ActionSlotState>(() => ({ el: null, count: 0 }))
