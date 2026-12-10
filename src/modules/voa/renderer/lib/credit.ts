// Dòng ghi nguồn VOA (PLAN 4.11, d-en-receptive-18): main trả câu tiếng Anh cố định (VOA_CREDIT),
// giao diện tiếng Việt dịch lúc hiển thị, không đổi dữ liệu trả về.
const VOA_SOURCE_VI = "Bài học, video và âm thanh: VOA Learning English – Let's Learn English"

/**
 * Câu ghi nguồn theo ngôn ngữ giao diện. `short`: thư viện đã có nhãn "Phạm vi công cộng" và liên kết
 * trang nguồn ngay cạnh nên bỏ hai phần đó khỏi câu (không lặp).
 */
export function voaCreditText(credit: string, L: (en: string, vi: string) => string, short = false): string {
  return L(
    credit,
    short ? `${VOA_SOURCE_VI}.` : `${VOA_SOURCE_VI} (learningenglish.voanews.com), thuộc phạm vi công cộng.`,
  )
}
