// Dữ liệu mẫu cho ảnh chụp (PLAN UX 0.9): bộ "đang ôn" ISTQB, gói đề mẫu giả, dữ liệu Tiếng Anh và Code.
// Mọi thứ đi qua IPC của chính app trong thư mục dữ liệu tạm; không đụng dữ liệu thật.
import fs from 'node:fs'
import path from 'node:path'
import { type Page } from '@playwright/test'
import { makeEpub } from '../helpers/epub'
import { inv } from './ipc'
import { ROOT } from './shots'

interface Opt {
  key: string
  text: string
}
interface ExamQ {
  index: number
  stem: string
  options: Opt[]
  select: number
  lo: string
}
interface ExamView {
  attemptId: string
  questions: ExamQ[]
}
interface ResultView {
  summary: { pct: number; correct: number; wrong: number; skipped: number }
}

// Đáp án đúng theo đề bài, lấy từ ngân hàng câu đi kèm app (đề thi không gửi đáp án tới renderer)
let answerKey: Map<string, string[]> | null = null
function keyFor(q: ExamQ): string[] | null {
  if (!answerKey) {
    answerKey = new Map()
    for (const f of ['bank.json', 'open-bank.json', 'bank-vi.json']) {
      const p = path.join(ROOT, 'src/modules/istqb/content', f)
      if (!fs.existsSync(p)) continue
      const data = JSON.parse(fs.readFileSync(p, 'utf8')) as {
        questions?: { stem: string; options: Opt[]; answer: string[] }[]
      }
      for (const b of data.questions ?? []) {
        if (!b.stem || !b.answer) continue
        const texts = b.answer.map((k) => b.options.find((o) => o.key === k)?.text ?? '')
        answerKey.set(b.stem, texts)
      }
    }
  }
  const texts = answerKey.get(q.stem)
  if (!texts) return null
  const keys = q.options.filter((o) => texts.includes(o.text)).map((o) => o.key)
  return keys.length === texts.length ? keys : null
}
const wrongFor = (q: ExamQ, right: string[] | null) =>
  q.options
    .map((o) => o.key)
    .filter((k) => !right?.includes(k))
    .slice(0, Math.max(1, q.select))

// Chương mạnh/yếu để kết quả theo chương không đều (chương 1, 2, 5 mạnh; 3, 4, 6 yếu)
const CHAPTER_RANK: Record<string, number> = { '1': 0, '2': 1, '5': 2, '6': 3, '4': 4, '3': 5 }
const chapterOf = (lo: string) => /FL-(\d)/.exec(lo)?.[1] ?? '9'

// Làm một bài: đúng đúng `target` câu (ưu tiên chương mạnh), đánh dấu vài câu, rồi nộp nếu submit
export async function takeIstqb(
  page: Page,
  start: Record<string, unknown>,
  opts: { target: number; mark?: number[]; submit?: boolean; answer?: number },
): Promise<{ attemptId: string; result: ResultView | null; known: number }> {
  const exam = await inv<ExamView>(page, 'istqb:start', { nonNative: false, ...start })
  const qs = exam.questions
  const known = qs.filter((q) => keyFor(q))
  const order = [...known].sort(
    (a, b) => (CHAPTER_RANK[chapterOf(a.lo)] ?? 9) - (CHAPTER_RANK[chapterOf(b.lo)] ?? 9) || a.index - b.index,
  )
  const right = new Set(order.slice(0, opts.target).map((q) => q.index))
  const upto = opts.answer ?? qs.length
  let elapsed = 0
  for (const q of qs) {
    if (q.index >= upto) break
    const t = 35 + ((q.index * 17) % 50)
    elapsed += t
    const key = keyFor(q)
    await inv(page, 'istqb:answer', {
      attemptId: exam.attemptId,
      index: q.index,
      given: right.has(q.index) && key ? key : wrongFor(q, key),
      marked: opts.mark?.includes(q.index) ?? false,
      timeSec: t,
      elapsedSec: elapsed,
    })
  }
  const result =
    opts.submit === false
      ? null
      : await inv<ResultView>(page, 'istqb:submit', { attemptId: exam.attemptId, elapsedSec: elapsed })
  return { attemptId: exam.attemptId, result, known: known.length }
}

// Gói đề mẫu giả dựng như tests/integration/istqb-vi-exam.test.ts (câu bịa), đặt vào thư mục dữ liệu tạm
export function writeFakeSamplePack(userData: string) {
  const dir = path.join(userData, 'istqb-packs')
  fs.mkdirSync(dir, { recursive: true })
  const pack = {
    kind: 'istqb-sample-pack',
    sampleSet: 'A',
    lang: 'vi',
    title: 'Bộ Đề thi Mẫu A',
    source: 'thử',
    questions: [
      {
        number: 1,
        stem: 'Câu một?',
        options: ['a', 'b', 'c', 'd'].map((key) => ({ key, text: `Phương án ${key}` })),
        answer: ['c'],
        select: 1,
      },
      {
        number: 6,
        stem: 'Câu sáu?',
        options: ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key, text: `Phương án ${key}` })),
        answer: ['e', 'a'],
        select: 2,
      },
    ],
  }
  fs.writeFileSync(path.join(dir, 'a-vi.json'), JSON.stringify(pack))
}

// Hồ sơ đã xong onboarding (bỏ qua bài xếp lớp)
export async function completeProfile(page: Page) {
  await inv(page, 'learner:updateProfile', {
    displayName: 'Minh',
    interests: ['travel'],
    purposes: ['ielts'],
    onboardingCompleted: true,
  })
  await inv(page, 'journey:placementSkip')
}

// Bốn đề chuẩn 40 câu đã nộp, số câu đúng chọn để ra 55 / 63 / 65 / 70% với seed cố định
// (PLAN ghi 62/66%: 62% không đạt được với 40 câu; đề 3 ra đúng 65% = ngưỡng đạt)
export const STANDARD_TARGETS = [22, 25, 25, 28]

export interface IstqbSeed {
  exams: string[]
  practice: string[]
  percents: (number | null)[]
  known: number[]
}

// Đề chuẩn đã nộp (gọi theo từng ngày giả lập)
export async function seedStandardExam(page: Page, seed: IstqbSeed, target: number) {
  const r = await takeIstqb(page, { mode: 'standard' }, { target, mark: [3, 17, 29] })
  seed.exams.push(r.attemptId)
  seed.percents.push(r.result?.summary.pct ?? null)
  seed.known.push(r.known)
}

// Phiên luyện thích ứng đã nộp
export async function seedPractice(page: Page, seed: IstqbSeed, size: number, target: number) {
  const r = await takeIstqb(page, { mode: 'adaptive', size }, { target, mark: [1] })
  seed.practice.push(r.attemptId)
}

// Dữ liệu Tiếng Anh và Code: thẻ đến hạn, kế hoạch hôm nay, bài viết có kết quả, IELTS, OCP, sách EPUB, báo cáo
export async function seedEnglishAndCode(page: Page): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {}
  const step = async (key: string, fn: () => Promise<unknown>) => {
    try {
      out[key] = await fn()
    } catch (err) {
      out[`${key}Error`] = String(err).slice(0, 300)
    }
  }
  await step(
    'vocab',
    async () => (await inv<{ added: number }>(page, 'vocab:addLevelWords', { cefr: 'A1', count: 12 })).added,
  )
  await step('today', async () => {
    const t = await inv<{ lessons: unknown[] }>(page, 'journey:today')
    return t.lessons.length
  })
  await step('writing', async () => {
    const r = await inv<{ view?: { submission?: { id?: number } } }>(page, 'writing:submit', {
      promptId: 'wp-sentence-about-me',
      taskType: 'sentence',
      promptText: 'Five Sentences About Me',
      text: 'My name is Minh. I am live in Da Nang with my family. I like travel and learn English every day. My job is tester in a software company. I want to speaking English good for my work.',
      minutes: 6,
      analyze: true,
    })
    return r.view?.submission?.id ?? null
  })
  await step('ielts', async () => {
    const answers: Record<string, string> = {}
    for (let i = 1; i <= 40; i++) if (i % 3) answers[String(i)] = i % 2 ? 'A' : 'library'
    const r = await inv<{ attemptId: number }>(page, 'ielts:submitObjective', {
      skill: 'listening',
      id: 'lt_test_1',
      answers,
      seconds: 1680,
    })
    return r.attemptId
  })
  await step('ocp', async () => {
    const mock = await inv<{ mockId: string; questions: { id: string; options: string[]; choose: number }[] }>(
      page,
      'code:certMock',
    )
    const answers: Record<string, number[]> = {}
    mock.questions.forEach((q, i) => {
      if (i % 4 !== 3)
        answers[q.id] = Array.from({ length: Math.max(1, q.choose) }, (_, j) => (i + j) % q.options.length)
    })
    const r = await inv<{ attemptId: number }>(page, 'code:certSubmitMock', {
      mockId: mock.mockId,
      ids: mock.questions.map((q) => q.id),
      answers,
      seconds: 3400,
    })
    return r.attemptId
  })
  await step('book', async () => {
    const filler = (i: number) =>
      `The river was quiet in the morning, and Lan walked along the bank to the old bridge. ${'She watched the boats and listened to the birds. '.repeat(4 + (i % 3))}`
    const b = await inv<{ id: string }>(page, 'reading:importBook', {
      name: 'river-days.epub',
      base64: makeEpub({
        title: 'River Days',
        author: 'Minh Anh',
        chapters: Array.from({ length: 6 }, (_, i) => ({
          title: `Chapter ${i + 1}`,
          paragraphs: [filler(i), filler(i + 1), filler(i + 2)],
        })),
      }).toString('base64'),
    })
    return b.id
  })
  await step('coachReport', async () => {
    const r = await inv<{ id: number }>(page, 'coach:generateReport', { period: 'week', useAi: false })
    return r.id
  })
  return out
}
