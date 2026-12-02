// Item response theory for the adaptive placement test: a 3-parameter logistic model with the guessing parameter
// fixed by the number of options, EAP ability estimates on a grid, and maximum-information item selection.
// Self-contained (no library): a few dozen lines are easier to audit and ship offline than a dependency.
import type { Cefr } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'

export interface IrtItem {
  /** Difficulty on the ability scale (A1 ≈ −2 … C2 ≈ +3). */
  b: number
  /** Discrimination. */
  a: number
  /** Lower asymptote (chance of guessing right). */
  c: number
}

export interface IrtResponse extends IrtItem {
  correct: boolean
}

/** Centre of each CEFR level on the ability scale; band edges are half-way between centres. */
export const CEFR_THETA: Record<Cefr, number> = { A1: -2, A2: -1, B1: 0, B2: 1, C1: 2, C2: 3 }

export function probCorrect(theta: number, i: IrtItem): number {
  return i.c + (1 - i.c) / (1 + Math.exp(-1.7 * i.a * (theta - i.b)))
}

/** Fisher information of an item at ability theta (3PL). */
export function information(theta: number, i: IrtItem): number {
  const p = probCorrect(theta, i)
  const q = 1 - p
  const k = 1.7 * i.a
  return (k * k * q * ((p - i.c) * (p - i.c))) / (p * (1 - i.c) * (1 - i.c))
}

const GRID = Array.from({ length: 141 }, (_, n) => -4 + n * 0.06) // −4 … +4.4

/**
 * Expected-a-posteriori ability with a normal prior. Returns the estimate and its standard error; with no
 * responses this is the prior itself.
 */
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

/**
 * The unused item with the most information at theta. To keep tests from being identical, one of the `top`
 * most informative items is drawn with `rng` (seeded per attempt so a resumed test stays the same).
 */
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

/** CEFR level for an ability, and how far into that level the learner is (0–100). */
export function thetaToCefr(theta: number): { cefr: Cefr; score: number } {
  let best: Cefr = 'A1'
  for (const lv of CEFR_LEVELS) if (theta >= CEFR_THETA[lv] - 0.5) best = lv
  const lower = CEFR_THETA[best] - 0.5
  const score = Math.round(Math.max(0, Math.min(1, theta - lower)) * 100)
  return { cefr: best, score: best === 'A1' && theta < lower ? 0 : score }
}

/** Default item parameters from its CEFR level (`shift` moves it within the level, e.g. by word frequency). */
export function itemFromCefr(cefr: Cefr, options: number, shift = 0, a = 1): IrtItem {
  return { b: CEFR_THETA[cefr] + Math.max(-0.45, Math.min(0.45, shift)), a, c: options > 1 ? 1 / options : 0 }
}
