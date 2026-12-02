// IPC contract of the Code module (channels 'code:*'): the programming mode, built on the Exercism Java track.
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

const Slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(80)
const Files = z.array(z.object({ path: z.string().min(1).max(200), content: z.string().max(60_000) })).max(12)

export const codeContract = {
  'code:overview': channel<TrackOverview>()(NoInput),
  /** Programming XP and level (top bar in programming mode). */
  'code:progress': channel<TrackProgress>()(NoInput),
  'code:exercise': channel<ExerciseView>()(z.object({ slug: Slug })),
  'code:saveDraft': channel<null>()(z.object({ slug: Slug, files: Files })),
  'code:resetDraft': channel<TrackFile[]>()(z.object({ slug: Slug })),
  /** Compiles the learner's files with the exercise's JUnit tests; the first full pass completes the exercise. */
  'code:grade': channel<GradeView>()(
    z.object({ slug: Slug, files: Files, durationSec: clampedNumber(0, 8 * 3600).default(0) }),
  ),
  /** Current Java runtime status; `refresh` looks for a JDK again (e.g. after the learner installed one). */
  'code:runtime': channel<JavaRuntimeStatus>()(z.object({ refresh: z.boolean().optional() }).optional()),
  /** Starts downloading Temurin 21 and returns at once; poll 'code:runtime' for progress. */
  'code:installRuntime': channel<JavaRuntimeStatus>()(NoInput),
  /** Runs a single-file program (examples, playground). */
  'code:run': channel<RunResult>()(z.object({ code: z.string().max(20_000), stdin: z.string().max(4_000).optional() })),
  'code:placement': channel<PlacementView>()(NoInput),
  'code:finishPlacement': channel<PlacementResult>()(z.object({ known: z.array(Slug).max(100) })),
  /** AI tutor: explains a compile error or a failed test in Vietnamese and gives a hint (not the answer). */
  'code:explain': channel<CodeExplanation>()(
    z.object({ slug: Slug, code: z.string().max(60_000), problem: z.string().max(4_000) }),
  ),
} satisfies Record<`code:${string}`, ChannelDef>
