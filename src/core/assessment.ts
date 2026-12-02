// Adaptive placement test: one computerized adaptive test (CAT) per skill on an IRT model (see ./irt). Each answer
// updates the ability estimate; the next item is the most informative one at that estimate; a skill stops once the
// estimate is precise enough (or after ITEMS_PER_SKILL items). The ability maps to a CEFR level and a score.
import type { AssessmentItem, Cefr } from '@shared/content'
import { CEFR_THETA, eap, itemFromCefr, mostInformative, thetaToCefr, type IrtItem } from './irt'

/** Upper bound per skill; most learners stop earlier. */
export const ITEMS_PER_SKILL = 10
export const MIN_ITEMS_PER_SKILL = 5
/** Stop a skill once the standard error of the ability estimate is below this (≈ half a CEFR level). */
export const TARGET_SE = 0.45

export interface AnsweredItem {
  itemId: string
  cefr: Cefr
  correct: boolean
  /** IRT parameters of the item when known (else derived from its CEFR level, 4 options). */
  irt?: IrtItem
}

/** IRT parameters of a bank item: explicit `difficulty` wins, else its CEFR level. */
export function irtOf(item: Pick<AssessmentItem, 'cefr' | 'options'> & { difficulty?: number }): IrtItem {
  const base = itemFromCefr(item.cefr, item.options.length)
  return item.difficulty === undefined ? base : { ...base, b: item.difficulty }
}

function responses(answered: AnsweredItem[]) {
  return answered.map((a) => ({ ...(a.irt ?? itemFromCefr(a.cefr, 4)), correct: a.correct }))
}

/** Current ability estimate for a skill, starting from the learner's self-assessed level. */
export function abilityOf(answered: AnsweredItem[], startLevel: Cefr): { theta: number; se: number } {
  return eap(responses(answered), CEFR_THETA[startLevel])
}

/**
 * Next item for a skill, or null when the skill is finished (enough precision, the item limit, or no items left).
 * `rng` (seeded per attempt) varies which of the most informative items is shown, so retakes differ.
 */
export function nextAssessmentItem(
  bank: AssessmentItem[],
  answered: AnsweredItem[],
  startLevel: Cefr,
  maxItems = ITEMS_PER_SKILL,
  rng?: () => number,
): AssessmentItem | null {
  if (answered.length >= maxItems) return null
  const { theta, se } = abilityOf(answered, startLevel)
  if (answered.length >= Math.min(MIN_ITEMS_PER_SKILL, maxItems) && se < TARGET_SE) return null
  const used = new Set(answered.map((a) => a.itemId))
  const pool = bank.map((item) => ({ ...irtOf(item), id: item.id, item }))
  return mostInformative(pool, used, theta, rng)?.item ?? null
}

/** Level, in-level score (0–100) and accuracy for a skill's answers. */
export function estimateLevel(
  answered: AnsweredItem[],
  startLevel: Cefr = 'A2',
): { cefr: Cefr; score: number; correct: number; answered: number; theta: number; se: number } {
  const correct = answered.filter((a) => a.correct).length
  const { theta, se } = abilityOf(answered, startLevel)
  if (!answered.length) return { cefr: 'A1', score: 0, correct: 0, answered: 0, theta, se }
  const lv = thetaToCefr(theta)
  return {
    ...lv,
    correct,
    answered: answered.length,
    theta: Math.round(theta * 100) / 100,
    se: Math.round(se * 100) / 100,
  }
}
