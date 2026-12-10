// Đường dẫn main process mở trong cửa sổ (khay hệ thống, thông báo cập nhật). Gom một chỗ để unit test kiểm mọi
// đường dẫn đều mở được trang thật và không bị tính là "Khác" trong thống kê thời gian (PLAN 3.6)

/** Mục của menu khay hệ thống mở một trang. */
export const TRAY_ROUTES = {
  review: '/vocabulary/review',
  coach: '/coach',
} as const

/** Bấm thông báo "bản mới đã tải xong" mở trang Giới thiệu của Cài đặt. */
export const UPDATE_READY_ROUTE = '/settings/about'
