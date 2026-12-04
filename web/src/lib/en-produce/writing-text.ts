// Hàm thuần viết của desktop (so sánh từ, đánh dấu lỗi, bảng tự kiểm tra) dùng chung cho điện thoại
// (trước đây là bản chép; giờ re-export để sửa ở desktop là điện thoại có ngay)
export { tokenize, wordDiff } from '@modules/writing/main/diff'
export type { Token } from '@modules/writing/main/diff'
export { markErrors, checkFixes, averageScore, buildChecklist } from '@modules/writing/main/feedback'
export type { DiffType, DiffOp, MarkedSegment, CheckStatus, CheckItem } from '@modules/writing/contract'
