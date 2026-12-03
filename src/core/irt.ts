// IRT 3 tham số cho bài xếp lớp: ước lượng năng lực EAP, chọn câu nhiều thông tin nhất
import type { Cefr } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'

export interface IrtItem {
  /** Độ khó trên thang năng lực (A1 ≈ -2 ... C2 ≈ +3). */
  b: number
  /** Độ phân biệt. */
  a: number
  /** Cận dưới (xác suất đoán trúng). */
  c: number
}

export interface IrtResponse extends IrtItem {
  correct: boolean
}

// Tâm của mỗi bậc CEFR trên thang năng lực; ranh giới bậc nằm giữa hai tâm
export const CEFR_THETA: Record<Cefr, number> = { A1: -2, A2: -1, B1: 0, B2: 1, C1: 2, C2: 3 }

// Xác suất trả lời đúng theo mô hình 3PL
export function probCorrect(theta: number, i: IrtItem): number {
  return i.c + (1 - i.c) / (1 + Math.exp(-1.7 * i.a * (theta - i.b)))
}

// Thông tin Fisher của câu hỏi tại năng lực theta
export function information(theta: number, i: IrtItem): number {
  const p = probCorrect(theta, i)
  const q = 1 - p
  const k = 1.7 * i.a
  return (k * k * q * ((p - i.c) * (p - i.c))) / (p * (1 - i.c) * (1 - i.c))
}

// Lưới theta từ -4 đến +4.4 dùng cho ước lượng EAP
const GRID = Array.from({ length: 141 }, (_, n) => -4 + n * 0.06)

// Năng lực EAP với prior chuẩn; trả về ước lượng và sai số chuẩn (không có đáp án thì là prior)
export function eap(responses: IrtResponse[], priorMean = 0, priorSd = 1.25): { theta: number; se: number } {
  let sum = 0
  let sumT = 0
  const post = GRID.map((t) => {
    let lp = -((t - priorMean) ** 2) / (2 * priorSd * priorSd)
    for (const r of responses) {
      const p = Math.min(1 - 1e-9, Math.max(1e-9, probCorrect(t, r)))
      lp += Math.log(r.correct ? p : 1 - p)
    }
    return lp
  })
  const max = Math.max(...post)
  const w = post.map((lp) => Math.exp(lp - max))
  for (let n = 0; n < GRID.length; n++) {
    sum += w[n] as number
    sumT += (w[n] as number) * (GRID[n] as number)
  }
  const theta = sumT / sum
  let v = 0
  for (let n = 0; n < GRID.length; n++) v += (w[n] as number) * ((GRID[n] as number) - theta) ** 2
  return { theta, se: Math.sqrt(v / sum) }
}

// Câu chưa dùng nhiều thông tin nhất; bốc ngẫu nhiên trong top bằng rng (seed theo lượt thi)
export function mostInformative<T extends IrtItem & { id: string }>(
  bank: T[],
  used: Set<string>,
  theta: number,
  rng?: () => number,
  top = 3,
): T | null {
  const ranked = bank
    .filter((i) => !used.has(i.id))
    .map((i) => ({ i, info: information(theta, i) }))
    .sort((x, y) => y.info - x.info)
    .slice(0, Math.max(1, top))
  if (!ranked.length) return null
  const k = rng ? Math.min(ranked.length - 1, Math.floor(rng() * ranked.length)) : 0
  return (ranked[k] ?? ranked[0])?.i ?? null
}

// Bậc CEFR theo năng lực và vị trí trong bậc (0-100)
export function thetaToCefr(theta: number): { cefr: Cefr; score: number } {
  let best: Cefr = 'A1'
  for (const lv of CEFR_LEVELS) if (theta >= CEFR_THETA[lv] - 0.5) best = lv
  const lower = CEFR_THETA[best] - 0.5
  const score = Math.round(Math.max(0, Math.min(1, theta - lower)) * 100)
  return { cefr: best, score: best === 'A1' && theta < lower ? 0 : score }
}

// Tham số mặc định theo bậc CEFR; shift dịch trong bậc (vd theo tần suất từ)
export function itemFromCefr(cefr: Cefr, options: number, shift = 0, a = 1): IrtItem {
  return { b: CEFR_THETA[cefr] + Math.max(-0.45, Math.min(0.45, shift)), a, c: options > 1 ? 1 / options : 0 }
}
