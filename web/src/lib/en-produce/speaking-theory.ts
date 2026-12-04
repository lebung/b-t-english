// Bộ chuyển lý thuyết phát âm của desktop (allowlist, không chèn HTML thô) dùng chung cho điện thoại
// (trước đây là bản chép; giờ re-export để sửa ở desktop là điện thoại có ngay)
export { decodeEntities, theoryHtmlToBlocks, theoryHtmlToText } from '@modules/speaking/main/theory'
export type { InlineRun, TheoryBlock } from '@modules/speaking/contract'
