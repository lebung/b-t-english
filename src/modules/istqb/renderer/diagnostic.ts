// Starting a diagnostic: first make sure every focus LO has never-seen questions (the main process generates and
// reviews new ones aimed at the learner's misconceptions when the bank has run out), then start the attempt.
import { api, toApiError } from '@/lib/api'

const NON_NATIVE_KEY = 'istqb.nonNative'
/** The learner's "extra 25% time (not a native speaker)" choice, remembered on this device (default: on). */
export function nonNativePref(): boolean {
  try {
    return localStorage.getItem(NON_NATIVE_KEY) !== '0'
  } catch {
    return true
  }
}
export function setNonNativePref(on: boolean) {
  try {
    localStorage.setItem(NON_NATIVE_KEY, on ? '1' : '0')
  } catch {
    // storage unavailable: the choice applies to this page only
  }
}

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
