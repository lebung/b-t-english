// Bundled content of the ISTQB module: the syllabus extract (LOs, blueprint, exam rules), the original practice
// question bank, practice questions adapted from MIT-licensed open projects (with their origin), and the Vietnamese
// study lessons per Learning Objective. Bundled questions are practice questions, never official ISTQB questions.
import bankJson from '../content/bank.json'
import syllabusJson from '../content/ctfl-syllabus.json'
import lessonsJson from '../content/lessons.json'
import openBankJson from '../content/open-bank.json'
import type { KLevel, LessonEntry, Misconception, Question, QuestionOption, Syllabus } from '../shared/types'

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
  /** Version of this question; bump when the text or key changes (attempts keep their own snapshot). */
  version?: number
  /** Third-party origin with licence, for adapted open material. */
  origin?: { label: string; licence: string; url: string }
}

interface BankFile {
  syllabusVersion: string
  questions: BundledQuestion[]
}

export const PRACTICE_LABEL = 'Câu luyện tập B&T – không phải câu hỏi chính thức của ISTQB'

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
/** Adapted from MIT-licensed open projects (see THIRD_PARTY_NOTICES.md); each question carries its origin. */
const OPEN_BANK = openBankJson as unknown as BankFile
export const BUNDLED: Question[] = [
  ...BANK.questions.map((q) => bundledQuestion(q, BANK.syllabusVersion)),
  ...OPEN_BANK.questions.map((q) => bundledQuestion(q, OPEN_BANK.syllabusVersion)),
]

export const LESSONS = lessonsJson as unknown as Record<string, LessonEntry>
export const LESSON_ORIGIN: Record<LessonEntry['origin'], string> = {
  ayazhamiya:
    'Phỏng theo ghi chú khái niệm của github.com/ayazhamiya/istqb-ctfl-practice-exam (MIT), B&T dịch và biên soạn lại',
  'ayazhamiya+bt':
    'Phỏng theo ghi chú của github.com/ayazhamiya/istqb-ctfl-practice-exam (MIT), B&T dịch và chỉnh theo syllabus v4.0.1',
  bt: 'Bài do B&T biên soạn theo syllabus CTFL v4.0.1',
}
