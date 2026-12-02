// IPC contract of the Code module (channels 'code:*'): learn programming, Java first. Course content and the
// pure checkers live in ./shared; this file only declares the channels.
import { z } from 'zod'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type {
  CheckResult,
  CodeExplanation,
  CodeLessonView,
  CodeOverview,
  CompleteResult,
  JavaRuntimeStatus,
  RunResult,
} from './shared/types'

const Id = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(80)
const Code = z.string().max(20_000)
const Stdin = z.string().max(4_000)

export const codeContract = {
  'code:overview': channel<CodeOverview>()(NoInput),
  'code:lesson': channel<CodeLessonView>()(z.object({ id: Id })),
  /** Current Java runtime status; `refresh` looks for a JDK again (e.g. after the learner installed one). */
  'code:runtime': channel<JavaRuntimeStatus>()(z.object({ refresh: z.boolean().optional() }).optional()),
  /** Starts downloading Temurin 21 and returns at once; poll 'code:runtime' for progress. */
  'code:installRuntime': channel<JavaRuntimeStatus>()(NoInput),
  'code:run': channel<RunResult>()(z.object({ code: Code, stdin: Stdin.optional() })),
  /** Runs a fix/write step's program against its expected output or tests. */
  'code:check': channel<CheckResult>()(z.object({ lessonId: Id, stepId: Id, code: Code })),
  'code:complete': channel<CompleteResult>()(
    z.object({
      lessonId: Id,
      durationSec: clampedNumber(0, 4 * 3600).default(0),
      steps: z
        .array(z.object({ stepId: Id, firstTry: z.boolean(), solved: z.boolean() }))
        .max(60)
        .default([]),
    }),
  ),
  /** Saves the lesson's English IT terms to the vocabulary bank. */
  'code:saveTerms': channel<{ saved: number; total: number }>()(z.object({ lessonId: Id })),
  /** AI tutor: explains a compile/runtime error or a failed test in Vietnamese and gives a hint (not the answer). */
  'code:explain': channel<CodeExplanation>()(
    z.object({
      lessonId: Id,
      stepId: Id.optional(),
      code: Code,
      problem: z.string().max(4_000),
    }),
  ),
} satisfies Record<`code:${string}`, ChannelDef>
