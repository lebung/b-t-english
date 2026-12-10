// Bảng tên gọi dùng chung cho máy tính và điện thoại (PLAN 4.7). Mỗi tên dạng { vi, en }.
// Khung dựng ở việc 1.9: chỉ có tên các chế độ, tên các trang ISTQB (để GĐ2 dùng) và vài tên chung;
// việc 3.1 điền phần còn lại. Nhãn điều hướng, tiêu đề trang và i18n lấy tên từ đây.

export type Lang = 'vi' | 'en'

/** Một tên ở hai ngôn ngữ giao diện. */
export interface Name {
  vi: string
  en: string
}

const n = (vi: string, en: string): Name => ({ vi, en })

export const NAMES = {
  /** Tên các chế độ học. */
  mode: {
    english: n('Tiếng Anh', 'English'),
    istqb: n('ISTQB', 'ISTQB'),
    code: n('Lập trình', 'Coding'),
  },
  /** Các trang ISTQB (bảng 4.7, phần ISTQB). */
  istqb: {
    /** Trang `/istqb` */
    today: n('Hôm nay', 'Today'),
    /** Trang `/istqb/practice` (điện thoại) */
    practice: n('Luyện thi', 'Practice'),
    /** Trang `/istqb/learn` */
    lessons: n('Bài học', 'Lessons'),
    /** Trang `/istqb/glossary` */
    glossary: n('Thuật ngữ', 'Glossary'),
    /** Trang `/istqb/tutor` */
    tutor: n('Gia sư', 'Tutor'),
    /** Trang `/istqb/bank` */
    bank: n('Ngân hàng câu hỏi', 'Question bank'),
    /** Trang `/istqb/dashboard` */
    analytics: n('Phân tích', 'Analytics'),
    /** Trang `/istqb/history` */
    history: n('Lịch sử', 'History'),
    /** Trang `/istqb/reports` */
    reports: n('Báo cáo', 'Reports'),
    /** Báo cáo AI của một bài làm */
    assessmentReport: n('Báo cáo đánh giá', 'Assessment report'),
    /** Tab 5 điện thoại (Lịch sử + Phân tích + Báo cáo) */
    progress: n('Tiến độ', 'Progress'),
  },
  /** Tên chung mọi chế độ. */
  common: {
    today: n('Hôm nay', 'Today'),
    offline: n('Ngoại tuyến', 'Offline'),
    needsNetwork: n('Cần mạng', 'Needs internet'),
    brand: n('B&T English', 'B&T English'),
  },
} as const satisfies Record<string, Record<string, Name>>

/** Tên theo ngôn ngữ giao diện. */
export const nameOf = (name: Name, lang: Lang): string => name[lang]
