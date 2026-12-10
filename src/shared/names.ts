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

/** Tên 6 chương syllabus CTFL v4.0.1 (vi: tên tiếng Việt dùng trên mọi màn; en: tên gốc của giáo trình). */
export const ISTQB_CHAPTERS: Record<number, Name> = {
  1: n('Cơ bản về kiểm thử', 'Fundamentals of Testing'),
  2: n('Kiểm thử trong vòng đời phát triển phần mềm', 'Testing Throughout the Software Development Lifecycle'),
  3: n('Kiểm thử tĩnh', 'Static Testing'),
  4: n('Phân tích và thiết kế kiểm thử', 'Test Analysis and Design'),
  5: n('Quản lý các hoạt động kiểm thử', 'Managing the Test Activities'),
  6: n('Công cụ kiểm thử', 'Test Tools'),
}

/** Tên các mục syllabus CTFL v4.0.1 (1.1 … 6.2). */
export const ISTQB_SECTIONS: Record<string, Name> = {
  '1.1': n('Kiểm thử là gì?', 'What is Testing?'),
  '1.2': n('Vì sao cần kiểm thử?', 'Why is Testing Necessary?'),
  '1.3': n('Các nguyên tắc kiểm thử', 'Testing Principles'),
  '1.4': n('Hoạt động, sản phẩm và vai trò trong kiểm thử', 'Test Activities, Testware and Test Roles'),
  '1.5': n('Kỹ năng cốt lõi và thực hành tốt', 'Essential Skills and Good Practices in Testing'),
  '2.1': n('Kiểm thử trong vòng đời phát triển', 'Testing in the Context of a Software Development Lifecycle'),
  '2.2': n('Cấp độ kiểm thử và loại kiểm thử', 'Test Levels and Test Types'),
  '2.3': n('Kiểm thử bảo trì', 'Maintenance Testing'),
  '3.1': n('Cơ bản về kiểm thử tĩnh', 'Static Testing Basics'),
  '3.2': n('Phản hồi và quy trình rà soát', 'Feedback and Review Process'),
  '4.1': n('Tổng quan kỹ thuật kiểm thử', 'Test Techniques Overview'),
  '4.2': n('Kỹ thuật hộp đen', 'Black-box Test Techniques'),
  '4.3': n('Kỹ thuật hộp trắng', 'White-box Test Techniques'),
  '4.4': n('Kỹ thuật dựa trên kinh nghiệm', 'Experience-based Test Techniques'),
  '4.5': n('Cách tiếp cận dựa trên cộng tác', 'Collaboration-based Test Approaches'),
  '5.1': n('Lập kế hoạch kiểm thử', 'Test Planning'),
  '5.2': n('Quản lý rủi ro', 'Risk Management'),
  '5.3': n('Giám sát, kiểm soát và kết thúc kiểm thử', 'Test Monitoring, Test Control and Test Completion'),
  '5.4': n('Quản lý cấu hình', 'Configuration Management'),
  '5.5': n('Quản lý lỗi', 'Defect Management'),
  '6.1': n('Công cụ hỗ trợ kiểm thử', 'Tool Support for Testing'),
  '6.2': n('Lợi ích và rủi ro của tự động hóa kiểm thử', 'Benefits and Risks of Test Automation'),
}

/** Tên theo ngôn ngữ giao diện. */
export const nameOf = (name: Name, lang: Lang): string => name[lang]
