// Nội dung đóng gói: giáo trình trích, ngân hàng câu luyện gốc, câu chuyển thể từ dự án MIT và bài học
import bankJson from '../content/bank.json'
import syllabusJson from '../content/ctfl-syllabus.json'
import lessonsJson from '../content/lessons.json'
import openBankJson from '../content/open-bank.json'
import type { KLevel, LessonEntry, Misconception, Question, QuestionOption, Syllabus } from '../shared/types'

// Giáo trình CTFL trích: LO, blueprint, quy tắc thi
export const SYLLABUS = syllabusJson as unknown as Syllabus
export const LO_BY_ID = new Map(SYLLABUS.los.map((l) => [l.id, l]))
export const CHAPTER_TITLE = new Map(SYLLABUS.chapters.map((c) => [c.n, c.title]))

export interface BundledQuestion {
  id: string
  lo: string
  k: KLevel
  select: number
  difficulty: 'easy' | 'medium' | 'hard'
  stem: string
  options: QuestionOption[]
  answer: string[]
  syllabusRef: string
  conceptVi: string
  explanationVi: string
  optionsVi: Record<string, string>
  misconceptions: Record<string, Misconception>
  exampleVi: string
  // Phiên bản câu hỏi; tăng khi đổi đề hoặc đáp án (bài đã làm giữ bản chụp riêng)
  version?: number
  // Nguồn bên thứ ba kèm giấy phép, cho tài liệu mở được chuyển thể
  origin?: { label: string; licence: string; url: string }
}

interface BankFile {
  syllabusVersion: string
  questions: BundledQuestion[]
}

export const PRACTICE_LABEL = 'Câu luyện tập B&T – không phải câu hỏi chính thức của ISTQB'

// Chuyển câu đóng gói thành phiên bản câu hỏi đã duyệt
export function bundledQuestion(b: BundledQuestion, syllabusVersion: string): Question {
  const lo = LO_BY_ID.get(b.lo)
  return {
    id: b.id,
    version: b.version ?? 1,
    source: 'bundled',
    official: false,
    originLabel: b.origin ? `${PRACTICE_LABEL} (phỏng theo ${b.origin.label}, ${b.origin.licence})` : PRACTICE_LABEL,
    provenance: b.origin ? { ...b.origin } : { author: 'B&T English' },
    private: false,
    syllabusVersion,
    lo: b.lo,
    chapter: lo?.chapter ?? Number(b.lo.slice(3, 4)),
    k: b.k,
    select: b.select,
    difficulty: b.difficulty,
    stem: b.stem,
    options: b.options,
    answer: b.answer,
    syllabusRef: b.syllabusRef,
    explanation: {
      conceptVi: b.conceptVi,
      explanationVi: b.explanationVi,
      optionsVi: b.optionsVi,
      misconceptions: b.misconceptions,
      exampleVi: b.exampleVi,
    },
    status: 'approved',
    review: null,
    createdAt: '2026-12-02T00:00:00.000Z',
  }
}

const BANK = bankJson as unknown as BankFile
// Chuyển thể từ dự án mở MIT (xem THIRD_PARTY_NOTICES.md); mỗi câu ghi nguồn
const OPEN_BANK = openBankJson as unknown as BankFile
// Câu luyện chuyển thể từ dự án mở MIT
export const BUNDLED: Question[] = [
  ...BANK.questions.map((q) => bundledQuestion(q, BANK.syllabusVersion)),
  ...OPEN_BANK.questions.map((q) => bundledQuestion(q, OPEN_BANK.syllabusVersion)),
]

// Bài học tiếng Việt theo Learning Objective
export const LESSONS = lessonsJson as unknown as Record<string, LessonEntry>
export const LESSON_ORIGIN: Record<LessonEntry['origin'], string> = {
  ayazhamiya:
    'Phỏng theo ghi chú khái niệm của github.com/ayazhamiya/istqb-ctfl-practice-exam (MIT), B&T dịch và biên soạn lại',
  'ayazhamiya+bt':
    'Phỏng theo ghi chú của github.com/ayazhamiya/istqb-ctfl-practice-exam (MIT), B&T dịch và chỉnh theo syllabus v4.0.1',
  bt: 'Bài do B&T biên soạn theo syllabus CTFL v4.0.1',
}
