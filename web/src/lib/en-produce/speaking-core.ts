// Phần thuần của speaking (đo bài nói, chấm điểm, gói phát âm) dùng chung với desktop
// (trước đây là bản chép; giờ re-export để sửa ở desktop là điện thoại có ngay)
export { measureSpeaking, creditedSpeakingSeconds, sessionScore, samePhoneme } from '@modules/speaking/main/metrics'
export { loadPronunciationPack, attributionOf } from '@modules/speaking/main/pronunciation'
export type {
  PackAttribution,
  ScenarioInfo,
  PronLessonSummary,
  PronModuleView,
  PronWordView,
} from '@modules/speaking/contract'
