// Trình phát bài nghe (PLAN UX 4.6 "Trình phát và trình đọc"), chung cho máy tính và điện thoại:
// tốc độ là nút xoay vòng thay thanh trượt, nhãn câu đang phát dễ hiểu ("Chưa phát · 10 câu").
// Chỉ dùng lúc hiển thị: tốc độ vẫn là một số như cũ, không đổi dữ liệu đã lưu.
import type { Lang } from './names'

/** Các mức của nút tốc độ, theo thứ tự bấm: chậm dần rồi nhanh hơn chuẩn, bấm tiếp về 1×. */
export const PLAYER_SPEEDS: readonly number[] = [1, 0.85, 0.75, 0.6, 1.25]

/** Mức kế tiếp khi bấm nút tốc độ; tốc độ lạ (đặt từ thanh trượt cũ) về mức gần nhất rồi đi tiếp. */
export function nextSpeed(current: number, steps: readonly number[] = PLAYER_SPEEDS): number {
  if (steps.length === 0) return current
  let at = steps.findIndex((s) => Math.abs(s - current) < 0.001)
  if (at < 0) {
    at = 0
    steps.forEach((s, i) => {
      if (Math.abs(s - current) < Math.abs((steps[at] ?? 1) - current)) at = i
    })
  }
  return steps[(at + 1) % steps.length] ?? current
}

/** "0.75×", "1×", "1.25×" (bỏ số 0 thừa). */
export const speedLabel = (v: number): string => `${Number(v.toFixed(2))}×`

/** Nhãn vị trí trong trình phát: chưa phát thì nói tổng số câu, không hiện "Câu –/10". */
export function playerLineLabel(current: number | null, total: number, lang: Lang = 'vi'): string {
  if (current === null) return lang === 'vi' ? `Chưa phát · ${total} câu` : `Not started · ${total} lines`
  return lang === 'vi' ? `Câu ${current + 1}/${total}` : `Line ${current + 1}/${total}`
}
