// Starting a diagnostic: first make sure every focus LO has never-seen questions (the main process generates and
// reviews new ones aimed at the learner's misconceptions when the bank has run out), then start the attempt.
import { api, toApiError } from '@/lib/api'

export async function startDiagnostic(focusLos: string[], nonNative: boolean): Promise<string> {
  const prep = await api('istqb:prepareDiagnostic', { focusLos })
  try {
    const v = await api('istqb:start', { mode: 'diagnostic', nonNative, focusLos: prep.focusLos })
    return v.attemptId
  } catch (e) {
    // Say why there were not enough new questions (AI unavailable, questions held back by the quality review).
    const err = toApiError(e)
    throw new Error([err.message, ...prep.notes].join(' '))
  }
}
