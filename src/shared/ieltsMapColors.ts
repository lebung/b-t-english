// Màu bản đồ IELTS Writing Task 1 (dạng "map"): nguồn duy nhất cho máy tính và điện thoại.
// Bản đồ vẽ như bản in trên giấy trắng, giống nhau ở giao diện sáng và tối, nên không theo token giao diện
// (PLAN 4.1; GĐ6 việc 6.1 đưa mã hex ra khỏi màn hình).
export const IELTS_MAP_COLORS = {
  /** nền giấy */
  paper: '#ffffff',
  /** chữ, viền vòng số */
  ink: '#1b1b1b',
  /** viền các hình */
  stroke: '#475569',
  /** hình không thuộc loại nào dưới đây (tòa nhà, khu vực…) */
  other: '#fde68a',
  fill: { river: '#93c5fd', road: '#d4d4d8', tree: '#86efac' } as Record<string, string>,
} as const
