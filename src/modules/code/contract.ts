// Hợp đồng IPC của mode Code (kênh 'code:*'): học lập trình Java theo track Exercism
import { z } from 'zod'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type {
  ExerciseView,
  GradeView,
  PlacementResult,
  PlacementView,
  TrackFile,
  TrackOverview,
  TrackProgress,
} from './shared/track'
import type { CodeExplanation, JavaRuntimeStatus, RunResult } from './shared/types'
import type {
  CertChecked,
  CertLessonView,
  CertMockResult,
  CertMockView,
  CertOverview,
  CertQuestionView,
} from './shared/cert'

const Slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(80)
const CertArea = z.enum([
  'values',
  'flow',
  'oop-classes',
  'oop-inheritance',
  'exceptions',
  'collections',
  'streams',
  'modules',
  'concurrency',
  'io',
  'localization',
])
const CertId = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(60)
const Choice = z.array(z.number().int().min(0).max(9)).max(5)
const Files = z.array(z.object({ path: z.string().min(1).max(200), content: z.string().max(60_000) })).max(12)

// Các kênh IPC của mode Code
export const codeContract = {
  'code:overview': channel<TrackOverview>()(NoInput),
  'code:progress': channel<TrackProgress>()(NoInput),
  'code:exercise': channel<ExerciseView>()(z.object({ slug: Slug })),
  'code:saveDraft': channel<null>()(z.object({ slug: Slug, files: Files })),
  'code:resetDraft': channel<TrackFile[]>()(z.object({ slug: Slug })),
  'code:grade': channel<GradeView>()(
    z.object({ slug: Slug, files: Files, durationSec: clampedNumber(0, 8 * 3600).default(0) }),
  ),
  'code:runtime': channel<JavaRuntimeStatus>()(z.object({ refresh: z.boolean().optional() }).optional()),
  'code:installRuntime': channel<JavaRuntimeStatus>()(NoInput),
  'code:run': channel<RunResult>()(z.object({ code: z.string().max(20_000), stdin: z.string().max(4_000).optional() })),
  'code:placement': channel<PlacementView>()(NoInput),
  'code:finishPlacement': channel<PlacementResult>()(
    z.object({ known: z.array(Slug).max(100), answers: z.record(Slug, z.boolean()).optional() }),
  ),
  'code:explain': channel<CodeExplanation>()(
    z.object({ slug: Slug, code: z.string().max(60_000), problem: z.string().max(4_000) }),
  ),
  // Luyện thi chứng chỉ Java (1Z0-830)
  'code:certOverview': channel<CertOverview>()(NoInput),
  'code:certLesson': channel<CertLessonView>()(z.object({ area: CertArea })),
  'code:certRead': channel<{ lesson: CertLessonView; xp: number }>()(
    z.object({ area: CertArea, seconds: clampedNumber(0, 6 * 3600).default(0) }),
  ),
  'code:certPractice': channel<CertQuestionView[]>()(
    z.object({ area: CertArea.nullable().default(null), count: clampedNumber(1, 50).default(10) }),
  ),
  'code:certCheck': channel<CertChecked & { xp: number; aiAvailable: boolean }>()(
    z.object({ id: CertId, given: Choice }),
  ),
  'code:certExplain': channel<CodeExplanation>()(z.object({ id: CertId, given: Choice })),
  'code:certMock': channel<CertMockView>()(NoInput),
  'code:certSubmitMock': channel<CertMockResult>()(
    z.object({
      mockId: z.string().uuid(),
      ids: z.array(CertId).min(1).max(60),
      answers: z.record(CertId, Choice),
      seconds: clampedNumber(0, 6 * 3600).default(0),
    }),
  ),
  'code:certMockResult': channel<CertMockResult>()(z.object({ attemptId: z.number().int().positive() })),
} satisfies Record<`code:${string}`, ChannelDef>
