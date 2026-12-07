// Gói câu đề mẫu chính thức đã soạn sẵn (nguyên văn + đáp án chính thức), đặt trong thư mục dữ liệu của app.
// App nhập khi khởi động rồi đổi tên tệp thành .imported; câu nhập được đồng bộ lên tài khoản của người học.
// Nội dung đề mẫu có bản quyền ISTQB: không đóng gói trong app, chỉ người học tự đặt gói vào máy mình.
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { Question } from '../shared/types'
import { LO_BY_ID, SYLLABUS } from './content'

const Key = z.enum(['a', 'b', 'c', 'd', 'e'])
const PackQuestion = z.object({
  number: z.number().int().min(1).max(99),
  stem: z.string().min(1).max(8000),
  options: z
    .array(z.object({ key: Key, text: z.string().min(1).max(2000) }))
    .min(2)
    .max(5),
  answer: z.array(Key).min(1).max(2),
  select: z.number().int().min(1).max(2),
})
export const PackSchema = z.object({
  kind: z.literal('istqb-sample-pack'),
  sampleSet: z.string().regex(/^[A-Z]$/),
  lang: z.enum(['vi', 'en']),
  title: z.string().max(200),
  source: z.string().max(300),
  questions: z.array(PackQuestion).min(1).max(99),
})
export type SamplePack = z.infer<typeof PackSchema>

export const PACK_DIR = 'istqb-packs'

// Câu hỏi từ một gói; id cố định theo bộ, số câu và ngôn ngữ nên nhập lại (hay máy khác nhập) không trùng
export function packQuestions(pack: SamplePack, now: string, syllabusVersion: string): Question[] {
  const los = SYLLABUS.sampleExamLos[pack.sampleSet] ?? []
  return pack.questions.map((x) => {
    const lo = los.find((s) => s.number === x.number)?.lo
    if (!lo || !LO_BY_ID.has(lo))
      throw new Error(`Câu ${x.number}: không có trong bảng LO của đề mẫu ${pack.sampleSet}`)
    if (x.answer.length !== x.select) throw new Error(`Câu ${x.number}: số đáp án khác số cần chọn`)
    if (x.answer.some((k) => !x.options.some((o) => o.key === k)))
      throw new Error(`Câu ${x.number}: đáp án không nằm trong các phương án`)
    const info = LO_BY_ID.get(lo)!
    return {
      id: `sample-${pack.sampleSet}-${x.number}-${pack.lang}`,
      version: 1,
      source: 'sample-import',
      official: true,
      originLabel: `${pack.title} – câu ${x.number} (© ISTQB®, ${pack.source})`,
      provenance: { sampleSet: pack.sampleSet, number: x.number, lang: pack.lang, extractedBy: 'pack' },
      private: true,
      syllabusVersion,
      lo,
      chapter: info.chapter,
      k: info.k,
      select: x.select,
      difficulty: 'medium',
      stem: x.stem,
      options: x.options,
      answer: [...x.answer].sort(),
      answerBy: 'source',
      syllabusRef: info.section,
      explanation: null,
      status: 'approved',
      review: null,
      createdAt: now,
    } as Question
  })
}

// Các gói chưa nhập trong thư mục dữ liệu
export function pendingPacks(userData: string): { file: string; pack: SamplePack | null; error: string | null }[] {
  const dir = path.join(userData, PACK_DIR)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const file = path.join(dir, f)
      try {
        const parsed = PackSchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')))
        return parsed.success
          ? { file, pack: parsed.data, error: null }
          : { file, pack: null, error: parsed.error.issues[0]?.message ?? 'sai định dạng' }
      } catch (e) {
        return { file, pack: null, error: String(e).slice(0, 200) }
      }
    })
}

// Đánh dấu gói đã xử lý để không nhập lại
export function markPack(file: string, ok: boolean) {
  try {
    fs.renameSync(file, `${file}.${ok ? 'imported' : 'failed'}`)
  } catch {
    // Không đổi tên được: lần sau nhập lại, câu đã có sẽ được bỏ qua
  }
}
