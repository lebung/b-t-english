// Dịch lúc hiển thị chuỗi do code sinh ra (PLAN 3.1, bảng 4.7 tên gọi).
// Một nguồn cho hai nền tảng: hàm thuần ở src/core (roadmap, srs), máy tính chỉ bọc lại.
// Nguồn ở src/core và main giữ nguyên từng byte vì được lưu lại hoặc so bằng regex
// (vd "Review 12 due words" là khóa chọn đường dẫn /vocabulary/review và đánh dấu xong của kế hoạch ngày;
// mã khoảng ôn "1m" của src/core/srs.ts).
import { displayPlanDescription, displayPlanTitle, displayRoadmapText } from '@core/roadmap'
import { formatIntervalVi as coreFormatInterval } from '@core/srs'

export type UiLang = 'vi' | 'en'

export { displayPlanDescription, displayPlanTitle, displayRoadmapText }

/** Khoảng ôn của `formatInterval` ("1m", "3h", "8d", "4mo", "1.2y") thành chữ đầy đủ; chuỗi lạ giữ nguyên. */
export function formatIntervalLabel(label: string, lang: UiLang): string {
  return coreFormatInterval(label, lang)
}

/** Khoảng ôn tiếng Việt: "1m" → "1 phút", "8d" → "8 ngày". */
export const formatIntervalVi = (label: string): string => coreFormatInterval(label, 'vi')
