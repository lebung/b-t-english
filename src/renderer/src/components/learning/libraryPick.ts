// Thư viện các phòng kỹ năng (PLAN UX 4.5, mẫu 4.6 điểm 2) – một nguồn cho hai nền tảng ở src/shared/library.ts.
// Máy tính chỉ re-export để các import cũ vẫn chạy. Chỉ dùng lúc hiển thị: không đổi dữ liệu đã lưu.
export {
  aboveLevel,
  continueLabel,
  filterLabel,
  LIBRARY_TEXT,
  pickLibraryItems,
  topicLabel,
  type LibraryEntry,
  type LibraryPick,
} from '@shared/library'
