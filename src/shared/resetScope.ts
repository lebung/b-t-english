// Phạm vi "Xóa quá trình học" theo chế độ: bảng nào xóa hết, bảng dùng chung xóa theo cột module
// Dùng chung cho desktop (SQLite), PWA (bộ nhớ đệm sync_rows) và lệnh xóa trên máy chủ (sync_rows)
import type { AppMode } from './types'

// Module của các chế độ không phải tiếng Anh, ghi trong activity_log / lesson_attempts / coach_views
export const MODE_MODULES: Record<Exclude<AppMode, 'english'>, string[]> = {
  istqb: ['istqb'],
  code: ['code', 'code-cert', 'code-placement'],
}
const OTHER_MODULES = Object.values(MODE_MODULES).flat()

// Bảng dùng chung mọi chế độ: chỉ xóa dòng có module thuộc chế độ đang xóa
export const SHARED_MODULE_TABLES = ['activity_log', 'lesson_attempts', 'coach_views'] as const

// Bảng chỉ thuộc một chế độ: xóa toàn bộ (cả bảng không đồng bộ)
export const MODE_TABLES: Record<AppMode, string[]> = {
  english: [
    'skill_levels',
    'vocabulary',
    'review_schedules',
    'review_logs',
    'assessments',
    'assessment_answers',
    'roadmaps',
    'roadmap_weeks',
    'lessons',
    'writing_submissions',
    'speaking_sessions',
    'listening_history',
    'reading_history',
    'reading_highlights',
    'reading_books',
    'reading_book_chapters',
    'stories',
    'story_progress',
    'xp_events',
    'tutor_conversations',
    'tutor_messages',
    'learner_mistakes',
    'favorites',
    'bookmarks',
    'coach_sessions',
    'coach_reports',
    'coach_qa',
    'coach_notifications',
    'achievements',
    'quests',
    'generated_content',
    'daily_stats',
  ],
  istqb: [
    'istqb_attempts',
    'istqb_reports',
    'istqb_term_answers',
    'istqb_tutor_messages',
    'istqb_check_answers',
    'istqb_question_events',
    'istqb_questions',
  ],
  code: ['code_drafts'],
}

// Dòng của bảng dùng chung có thuộc chế độ này không (tiếng Anh = mọi module không thuộc chế độ khác)
export function moduleInMode(mode: AppMode, module: unknown): boolean {
  const m = typeof module === 'string' ? module : ''
  return mode === 'english' ? !OTHER_MODULES.includes(m) : MODE_MODULES[mode].includes(m)
}

// Mọi bảng mà việc xóa một chế độ chạm tới
export const resetTables = (mode: AppMode): string[] => [
  ...MODE_TABLES[mode],
  ...SHARED_MODULE_TABLES,
  'evidence_events',
]

// Bộ lọc PostgREST trên sync_rows cho các dòng của chế độ: mỗi phần tử là tham số của một lệnh PATCH riêng
export function serverResetFilters(mode: AppMode): [string, string][][] {
  const list = (xs: readonly string[]) => xs.map((x) => `"${x}"`).join(',')
  const mods = list(mode === 'english' ? OTHER_MODULES : MODE_MODULES[mode])
  const byModule: [string, string] =
    mode === 'english'
      ? ['or', `(data->>module.is.null,data->>module.not.in.(${mods}))`]
      : ['data->>module', `in.(${mods})`]
  return [
    [
      ['tbl', `in.(${list(MODE_TABLES[mode])})`],
      ['deleted', 'is.false'],
    ],
    [['tbl', `in.(${list(SHARED_MODULE_TABLES)})`], ['deleted', 'is.false'], byModule],
    [
      ['tbl', 'in.("evidence_events")'],
      ['deleted', 'is.false'],
      ['data->>mode', `eq.${mode}`],
    ],
  ]
}

export const MODE_LABEL_VI: Record<AppMode, string> = {
  english: 'Tiếng Anh',
  istqb: 'ISTQB',
  code: 'Lập trình (Java)',
}

// Mô tả cho màn hình xác nhận: mất gì, còn gì
export const RESET_LOSES_VI: Record<AppMode, string[]> = {
  english: [
    'XP, cấp độ, chuỗi ngày học, nhiệm vụ và thành tích',
    'Từ vựng đã lưu và lịch ôn thẻ',
    'Bài kiểm tra trình độ, lộ trình, bài học và kết quả luyện 4 kỹ năng',
    'Sách đã nhập, lịch sử đọc, đánh dấu, truyện',
    'Hội thoại gia sư, lỗi hay mắc, báo cáo huấn luyện',
  ],
  istqb: [
    'Mọi bài thi thử, bài luyện và điểm',
    'Báo cáo đánh giá, câu trả lời thuật ngữ, câu hỏi gia sư ISTQB',
    'Câu hỏi AI đã tạo, câu đã nhập và lịch sử duyệt câu (ngân hàng câu có sẵn trong app vẫn còn)',
  ],
  code: ['Bài tập Java đã làm, bài kiểm tra xếp lớp và chứng chỉ', 'Bản nháp code'],
}
export const RESET_KEEPS_VI = 'Giữ lại: tài khoản, hồ sơ, mục tiêu, cài đặt và dữ liệu của các chế độ khác.'
