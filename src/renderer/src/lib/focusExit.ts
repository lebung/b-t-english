// Cầu nối giữa Shell và màn tập trung (PLAN 2.1): ở bố cục `focus`, phím tắt toàn cục của Shell (Ctrl+K, Ctrl+,,
// Ctrl+R, Ctrl+1–9) không rời trang ngay mà hỏi qua hộp thoại Thóat của màn đang mở.

/** Một yêu cầu rời màn tập trung. Không có `to` thì về trang mặc định của màn. */
export interface FocusExitRequest {
  /** Trang muốn tới sau khi lưu và thóat (Ctrl+R → ôn thẻ, Ctrl+, → Cài đặt…) */
  to?: string
  /** Việc làm thêm sau khi đã rời (Ctrl+K mở bảng tìm kiếm) */
  then?: () => void
}

export type FocusExitHandler = (req: FocusExitRequest) => void

let current: FocusExitHandler | null = null

/** Màn tập trung đăng ký nơi nhận yêu cầu thóat; trả về hàm hủy đăng ký. */
export function setFocusExitHandler(handler: FocusExitHandler): () => void {
  current = handler
  return () => {
    if (current === handler) current = null
  }
}

/** Shell gửi yêu cầu thóat. Trả về false khi chưa có màn nào nhận (khi đó phím chỉ bị chặn). */
export function requestFocusExit(req: FocusExitRequest = {}): boolean {
  if (!current) return false
  current(req)
  return true
}

/** Phím tắt toàn cục mà bố cục tập trung phải chặn (khớp với bảng phím tắt của Shell). */
export function isGuardedShortcut(e: { ctrlKey: boolean; metaKey: boolean; key: string }): boolean {
  if (!e.ctrlKey && !e.metaKey) return false
  const k = e.key.toLowerCase()
  return k === 'k' || k === ',' || k === 'r' || /^[1-9]$/.test(k)
}
