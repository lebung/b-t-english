// Chấm chép chính tả và điền chỗ trống: dùng chung đúng hàm của desktop
// (trước đây là bản chép; giờ re-export để sửa ở desktop là điện thoại có ngay)
export {
  dictationTokens,
  editDistance,
  allowedTypos,
  wordMatch,
  checkDictation,
  buildGaps,
  checkGap,
  lineSeed,
  estimateSeconds,
} from '@modules/listening/main/dictation'
export type { DiffStatus, DiffToken, DictationCheck, GapBlank, GapLine, GapResult } from '@modules/listening/contract'
