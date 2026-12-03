// Bài xếp lớp thích ứng (CAT) theo từng kỹ năng trên mô hình IRT
import type { AssessmentItem, Cefr } from '@shared/content'
import { CEFR_THETA, eap, itemFromCefr, mostInformative, thetaToCefr, type IrtItem } from './irt'

/** Số câu tối đa cho mỗi kỹ năng; đa số người học dừng sớm hơn. */
export const ITEMS_PER_SKILL = 10
export const MIN_ITEMS_PER_SKILL = 5
/** Dừng kỹ năng khi sai số chuẩn của ước lượng nhỏ hơn mức này (~nửa bậc CEFR). */
export const TARGET_SE = 0.45

export interface AnsweredItem {
  itemId: string
  cefr: Cefr
  correct: boolean
  /** Tham số IRT của câu (nếu thiếu thì suy từ mức CEFR, 4 lựa chọn). */
  irt?: IrtItem
}

// Tham số IRT của câu hỏi: `difficulty` tường minh thắng, không thì suy từ CEFR
export function irtOf(item: Pick<AssessmentItem, 'cefr' | 'options'> & { difficulty?: number }): IrtItem {
  const base = itemFromCefr(item.cefr, item.options.length)
  return item.difficulty === undefined ? base : { ...base, b: item.difficulty }
}

// Đổi các câu đã trả lời sang dạng phản hồi IRT (thiếu tham số thì suy từ CEFR)
function responses(answered: AnsweredItem[]) {
  return answered.map((a) => ({ ...(a.irt ?? itemFromCefr(a.cefr, 4)), correct: a.correct }))
}

// Ước lượng năng lực hiện tại, xuất phát từ trình độ người học tự đánh giá
export function abilityOf(answered: AnsweredItem[], startLevel: Cefr): { theta: number; se: number } {
  return eap(responses(answered), CEFR_THETA[startLevel])
}

// Chọn câu kế tiếp, null khi đã đủ độ chính xác/hết số câu; rng làm mỗi lần thi khác nhau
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

// Trình độ, điểm trong bậc (0-100) và độ chính xác của các câu đã làm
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
