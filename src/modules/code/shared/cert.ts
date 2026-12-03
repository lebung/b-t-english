// Luyện thi chứng chỉ Java (1Z0-830): thông tin kỳ thi, mảng chủ đề và kiểu dữ liệu ngân hàng câu hỏi

// Thông tin kỳ thi công khai (trang Oracle MyLearn), hiển thị kèm nguồn
export const CERT_EXAM = {
  code: '1Z0-830',
  name: 'Java SE 21 Developer Professional',
  questions: 50,
  minutes: 120,
  passPercent: 68,
  url: 'https://mylearn.oracle.com/ou/exam/java-se-21-developer-professional-1z0-830/105037/139080/220555',
} as const

export type CertAreaId =
  | 'values'
  | 'flow'
  | 'oop-classes'
  | 'oop-inheritance'
  | 'exceptions'
  | 'collections'
  | 'streams'
  | 'modules'
  | 'concurrency'
  | 'io'
  | 'localization'

// Các mảng theo thứ tự học, kèm số câu trong 50 câu thi thử
export const CERT_AREAS: { id: CertAreaId; title: string; titleEn: string; mock: number }[] = [
  {
    id: 'values',
    title: 'Kiểu dữ liệu, chuỗi và ngày giờ',
    titleEn: 'Date, time, text, numeric and boolean values',
    mock: 5,
  },
  { id: 'flow', title: 'Điều khiển luồng chương trình', titleEn: 'Controlling program flow', mock: 4 },
  { id: 'oop-classes', title: 'Lớp, đối tượng và record', titleEn: 'Classes, objects and records', mock: 7 },
  {
    id: 'oop-inheritance',
    title: 'Kế thừa, interface, sealed và enum',
    titleEn: 'Inheritance, interfaces, sealed types and enums',
    mock: 7,
  },
  { id: 'exceptions', title: 'Xử lý ngoại lệ', titleEn: 'Handling exceptions', mock: 5 },
  { id: 'collections', title: 'Mảng, collection và generics', titleEn: 'Arrays, collections and generics', mock: 5 },
  { id: 'streams', title: 'Lambda và Stream', titleEn: 'Streams and lambda expressions', mock: 7 },
  { id: 'modules', title: 'Đóng gói và module', titleEn: 'Packaging and deploying Java code', mock: 3 },
  { id: 'concurrency', title: 'Lập trình đồng thời', titleEn: 'Managing concurrent code execution', mock: 3 },
  { id: 'io', title: 'Nhập/xuất (I/O và NIO.2)', titleEn: 'Using the Java I/O API', mock: 2 },
  { id: 'localization', title: 'Bản địa hóa và định dạng', titleEn: 'Localization and formatting', mock: 2 },
]

export interface CertOption {
  text: string
  compileError?: boolean
  exception?: string
}

export interface CertQuestion {
  id: string
  area: CertAreaId
  objective: string
  kind: 'code' | 'concept'
  difficulty: 1 | 2 | 3
  question: string
  code?: string
  options: CertOption[]
  answers: number[]
  explanation: string
}

export interface CertBank {
  // Nguồn nội dung (hiển thị trong app)
  source: string
  areas: { id: CertAreaId; lesson: { title: string; titleEn: string; md: string } }[]
  questions: CertQuestion[]
}

// Câu hỏi như hiển thị trước khi trả lời (không đáp án, không cờ kết quả)
export interface CertQuestionView {
  id: string
  area: CertAreaId
  objective: string
  difficulty: 1 | 2 | 3
  question: string
  code: string | null
  options: string[]
  choose: number
}

export interface CertChecked {
  id: string
  correct: boolean
  given: number[]
  answers: number[]
  explanation: string
}

export interface CertAreaCard {
  id: CertAreaId
  title: string
  titleEn: string
  questions: number
  lessonRead: boolean
  answered: number
  correct: number
  // Tỷ lệ câu của mảng trả lời đúng ở lần gần nhất (0..1), null nếu chưa có
  accuracy: number | null
}

export interface CertMockCard {
  attemptId: number
  percent: number
  passed: boolean
  correct: number
  total: number
  seconds: number
  createdAt: string
}

export interface CertOverview {
  exam: typeof CERT_EXAM
  areas: CertAreaCard[]
  totalQuestions: number
  mocks: CertMockCard[]
  mastered: number
  source: string
}

export interface CertLessonView {
  area: CertAreaId
  title: string
  titleEn: string
  md: string
  read: boolean
  questions: number
  prev: { id: CertAreaId; title: string } | null
  next: { id: CertAreaId; title: string } | null
}

export interface CertMockView {
  mockId: string
  minutes: number
  questions: CertQuestionView[]
}

export interface CertMockResult {
  attemptId: number
  percent: number
  passed: boolean
  correct: number
  total: number
  seconds: number
  byArea: { id: CertAreaId; title: string; correct: number; total: number }[]
  review: (CertQuestionView & CertChecked & { optionsFull: CertOption[] })[]
  xp: number
  createdAt: string
  aiAvailable: boolean
}

export type CertNextStep =
  | { kind: 'lesson'; area: CertAreaId; title: string }
  | { kind: 'practice'; area: CertAreaId; title: string; accuracy: number | null }
  | { kind: 'mock' }

// Bước tiếp theo: bài chưa đọc, mảng yếu nhất, thi thử, mảng nhiều câu chưa làm nhất
export function certNextStep(o: Pick<CertOverview, 'areas' | 'exam' | 'mocks'>): CertNextStep {
  const unread = o.areas.find((a) => !a.lessonRead)
  if (unread) return { kind: 'lesson', area: unread.id, title: unread.title }
  const pass = o.exam.passPercent / 100
  const weak = o.areas
    .filter((a) => a.accuracy !== null && a.accuracy < pass)
    .sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0))[0]
  if (weak) return { kind: 'practice', area: weak.id, title: weak.title, accuracy: weak.accuracy }
  if (!o.mocks.length) return { kind: 'mock' }
  const fresh = o.areas
    .filter((a) => a.answered < a.questions)
    .sort((a, b) => a.answered / (a.questions || 1) - b.answered / (b.questions || 1))[0]
  if (fresh) return { kind: 'practice', area: fresh.id, title: fresh.title, accuracy: fresh.accuracy }
  return { kind: 'mock' }
}
