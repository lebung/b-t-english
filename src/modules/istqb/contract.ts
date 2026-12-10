// Hợp đồng IPC của mode ISTQB (kênh 'istqb:*'): thi thử CTFL v4.0.1 và đánh giá nghiêm
import { z } from 'zod'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { AttemptSummary } from './shared/analysis'
import type { TutorThreadItem, TutorThreadView } from './shared/tutor'
import type { ExamView } from './shared/types'
import type {
  AttemptResultView,
  BankQuestionView,
  CheckAnswerResult,
  ComparisonView,
  DashboardView,
  DiagnosticPrep,
  DisputeResult,
  GlossaryView,
  ImportResult,
  IstqbOverview,
  LessonListItem,
  LessonView,
  ReportListItem,
  ReportView,
  TermAnswerResult,
  TermQuizQuestion,
} from './shared/views'

const Id = z.string().uuid()
const Lo = z.string().regex(/^FL-\d\.\d\.\d$/)
const QId = z
  .string()
  .regex(/^[A-Za-z0-9._-]+$/)
  .max(80)
const Key = z.string().regex(/^[a-e]$/)
const Mode = z.enum(['standard', 'adaptive', 'diagnostic', 'sample'])
const Status = z.enum(['approved', 'needs_review', 'flagged', 'rejected'])
const SampleSet = z.string().regex(/^[A-Z]$/)
const Slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(80)

// Các kênh IPC của mode ISTQB
export const istqbContract = {
  'istqb:overview': channel<IstqbOverview>()(NoInput),
  // Bắt đầu bài thi; đáp án không tới renderer trước khi nộp
  'istqb:start': channel<ExamView>()(
    z.object({
      mode: Mode,
      nonNative: z.boolean().default(false),
      size: z.number().int().min(5).max(40).optional(),
      focusLos: z.array(Lo).max(10).optional(),
      sampleSet: SampleSet.optional(),
      examLang: z.literal('vi').optional(),
    }),
  ),
  'istqb:exam': channel<ExamView>()(z.object({ attemptId: Id })),
  'istqb:answer': channel<null>()(
    z.object({
      attemptId: Id,
      index: z.number().int().min(0).max(99),
      given: z.array(Key).max(2),
      marked: z.boolean(),
      timeSec: clampedNumber(0, 6 * 3600),
      elapsedSec: clampedNumber(0, 6 * 3600),
    }),
  ),
  'istqb:discard': channel<null>()(z.object({ attemptId: Id })),
  'istqb:submit': channel<AttemptResultView>()(z.object({ attemptId: Id, elapsedSec: clampedNumber(0, 6 * 3600) })),
  'istqb:result': channel<AttemptResultView>()(z.object({ attemptId: Id })),
  'istqb:history': channel<AttemptSummary[]>()(
    z
      .object({
        mode: Mode.optional(),
        passed: z.boolean().optional(),
        from: z.string().max(30).optional(),
        to: z.string().max(30).optional(),
        chapter: z.number().int().min(1).max(6).optional(),
        minPct: z.number().int().min(0).max(100).optional(),
        maxPct: z.number().int().min(0).max(100).optional(),
      })
      .default({}),
  ),
  'istqb:compare': channel<ComparisonView>()(z.object({ attemptIds: z.array(Id).min(2).max(10) })),
  'istqb:dashboard': channel<DashboardView>()(
    z
      .object({
        mode: Mode.optional(),
        from: z.string().max(30).optional(),
        to: z.string().max(30).optional(),
        last: z.number().int().min(1).max(200).optional(),
      })
      .default({}),
  ),
  // Chuẩn bị chẩn đoán: bảo đảm mỗi LO trọng tâm có câu chưa làm. offline: không gọi AI tạo câu, chỉ đếm câu chưa làm
  // sẵn có trong ngân hàng (PLAN 2.6: "Luyện lại các LO sai" vẫn chạy khi mất mạng)
  'istqb:prepareDiagnostic': channel<DiagnosticPrep>()(
    z.object({ focusLos: z.array(Lo).max(10).default([]), offline: z.boolean().optional() }).default({ focusLos: [] }),
  ),
  // Từ khóa Glossary ISTQB của CTFL (định nghĩa tiếng Anh chính thức, CC BY 4.0) kèm giải thích tiếng Việt
  'istqb:glossary': channel<GlossaryView>()(NoInput),
  // Một bài luyện thuật ngữ; đáp án ở main tới khi người học trả lời
  'istqb:termQuiz': channel<TermQuizQuestion[]>()(
    z.object({
      count: z.number().int().min(1).max(20).default(10),
      chapter: z.number().int().min(1).max(6).optional(),
      slugs: z.array(Slug).max(40).optional(),
    }),
  ),
  'istqb:termAnswer': channel<TermAnswerResult>()(
    z.object({ qid: z.string().uuid(), optionId: z.string().regex(/^[a-f0-9-]{1,36}$/) }),
  ),
  // Bài học tiếng Việt, mỗi Learning Objective một bài
  'istqb:lessons': channel<LessonListItem[]>()(NoInput),
  'istqb:lesson': channel<LessonView>()(z.object({ lo: Lo })),
  // Gia sư AI dựa trên giáo trình, bài học và Glossary (không có khóa AI vẫn trả lời từ tài liệu)
  'istqb:tutorAsk': channel<TutorThreadView>()(
    z.object({
      thread: Id.optional(),
      text: z.string().trim().min(1).max(1000),
      lo: Lo.optional(),
      attemptId: Id.optional(),
      index: z.number().int().min(0).max(99).optional(),
      questionId: QId.optional(),
      version: z.number().int().positive().optional(),
    }),
  ),
  // Phản biện đáp án một câu trong ngân hàng
  'istqb:dispute': channel<DisputeResult>()(
    z.object({
      id: QId,
      version: z.number().int().positive(),
      answer: z.array(Key).min(1).max(2),
      reason: z.string().trim().min(5).max(1500),
    }),
  ),
  // Báo bản dịch một câu chưa ổn: xếp một dòng vào hàng đợi đồng bộ (như app điện thoại), không đổi schema
  'istqb:reportTranslation': channel<{ queued: true }>()(
    z.object({
      qid: QId,
      hash: z.string().regex(/^[0-9a-f]{8}$/),
      issue: z.enum(['meaning', 'hint', 'unclear', 'term']),
      note: z.string().max(500).default(''),
    }),
  ),
  'istqb:tutorThread': channel<TutorThreadView>()(z.object({ thread: Id })),
  'istqb:tutorThreads': channel<TutorThreadItem[]>()(NoInput),
  // Trả lời câu kiểm tra của giải thích AI (lưu làm bằng chứng)
  'istqb:checkAnswer': channel<CheckAnswerResult>()(z.object({ reportId: z.number().int().positive(), key: Key })),
  // Báo cáo đánh giá nghiêm, lưu thành phiên bản mới (không ghi đè)
  'istqb:report': channel<ReportView>()(
    z.object({
      kind: z.enum(['attempt', 'comparison', 'gaps', 'readiness']),
      attemptIds: z.array(Id).max(10).default([]),
    }),
  ),
  'istqb:explain': channel<ReportView>()(z.object({ attemptId: Id, index: z.number().int().min(0).max(99) })),
  'istqb:reports': channel<ReportListItem[]>()(
    z.object({ kind: z.enum(['attempt', 'comparison', 'gaps', 'readiness', 'explanation']).optional() }).default({}),
  ),
  'istqb:reportGet': channel<ReportView>()(z.object({ id: z.number().int().positive() })),
  // Ngân hàng câu hỏi; khi đang thi mọi đáp án bị ẩn
  'istqb:bank': channel<BankQuestionView[]>()(
    z.object({ status: Status.optional(), source: z.string().max(20).optional() }).default({}),
  ),
  'istqb:setStatus': channel<BankQuestionView>()(
    z.object({
      id: QId,
      version: z.number().int().positive(),
      status: Status,
      note: z.string().max(500).optional(),
      answer: z.array(Key).min(1).max(2).optional(),
    }),
  ),
  'istqb:reviewQuestion': channel<BankQuestionView>()(z.object({ id: QId, version: z.number().int().positive() })),
  // Nhập câu từ ảnh chụp (≤ 8 MB) hoặc văn bản dán; đề mẫu chính thức chỉ lưu trên máy
  'istqb:import': channel<ImportResult>()(
    z
      .object({
        text: z.string().max(20_000).optional(),
        image: z
          .object({ base64: z.string().max(11_000_000), mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']) })
          .optional(),
        sample: z.object({ set: SampleSet, firstNumber: z.number().int().min(1).max(40).optional() }).optional(),
      })
      .refine((x) => !!x.text?.trim() || !!x.image, 'text or image required'),
  ),
  'istqb:generate': channel<ImportResult>()(z.object({ lo: Lo, count: z.number().int().min(1).max(5).default(3) })),
} satisfies Record<`istqb:${string}`, ChannelDef>
