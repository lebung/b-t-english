// Hàm thuần của module đọc
import type { Cefr, Question } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'
import { countWords } from '@core/text'

// Tốc độ đọc thoải mái (từ/phút) theo trình độ
const LEVEL_WPM: Record<Cefr, number> = { A1: 70, A2: 90, B1: 120, B2: 150, C1: 180, C2: 210 }

export function estimateMinutes(words: number, cefr: Cefr): number {
  return Math.max(1, Math.round(words / LEVEL_WPM[cefr]))
}

// Tốc độ mục tiêu theo trình độ
export function targetWpm(cefr: Cefr): number {
  return LEVEL_WPM[cefr]
}

// Tách đoạn của bài đọc
export function splitParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

export function passageWordCount(body: string): number {
  return countWords(body)
}

export interface RecommendCandidate {
  id: string
  cefr: Cefr
  readCount: number
}

// Gợi ý bài: chưa đọc đúng trình độ, rồi i+1, rồi thấp hơn, rồi đọc lại
export function recommendPassages(passages: RecommendCandidate[], level: Cefr, limit = 4): string[] {
  const li = CEFR_LEVELS.indexOf(level)
  const tier = (p: RecommendCandidate): number => {
    const d = CEFR_LEVELS.indexOf(p.cefr) - li
    const base = d === 0 ? 0 : d === 1 ? 1 : d === -1 ? 2 : 3 + Math.abs(d)
    return base + (p.readCount > 0 ? 10 : 0)
  }
  return passages
    .map((p, i) => ({ p, i, t: tier(p) }))
    .filter((x) => x.t < 10 + 2)
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.p.id)
}

// Chấm quiz: số câu đúng trên tổng
export function scoreQuiz(
  questions: Pick<Question, 'answerIndex'>[],
  answers: number[],
): { correct: boolean[]; count: number } {
  const correct = questions.map((q, i) => answers[i] === q.answerIndex)
  return { correct, count: correct.filter(Boolean).length }
}

// Biến tiêu đề thành id dạng /^[a-z0-9-]+$/
export function slugify(s: string, max = 40): string {
  const slug = s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
  return slug || 'passage'
}
