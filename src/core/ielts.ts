// IELTS scoring: raw-score → band tables for Listening and Reading, the overall-band rounding rule, the
// Writing/Speaking band from criteria, and answer checking for gap-fill questions (word limits, spelling variants).
//
// Sources (facts, cited in the app): ielts.org "How IELTS is scored" (rounding rule) and the IDP score pages
// (ielts.idp.com/…/results/scores/listening and …/reading). The official tables are averages – the exact
// cut-offs vary a little between test versions – so the app labels every converted band as an estimate.

export type IeltsFormat = 'academic' | 'general'
export type IeltsSkill = 'listening' | 'reading' | 'writing' | 'speaking'

/** [minimum raw score out of 40, band], highest first. */
type Table = readonly (readonly [number, number])[]

export const LISTENING_TABLE: Table = [
  [39, 9],
  [37, 8.5],
  [35, 8],
  [32, 7.5],
  [30, 7],
  [26, 6.5],
  [23, 6],
  [18, 5.5],
  [16, 5],
  [13, 4.5],
  [11, 4],
  // below 11 the published table stops; continue with the same spacing so low scores still get a band
  [8, 3.5],
  [6, 3],
  [4, 2.5],
  [1, 2],
]

export const ACADEMIC_READING_TABLE: Table = [
  [39, 9],
  [37, 8.5],
  [35, 8],
  [33, 7.5],
  [30, 7],
  [27, 6.5],
  [23, 6],
  [19, 5.5],
  [15, 5],
  [13, 4.5],
  [10, 4],
  [8, 3.5],
  [6, 3],
  [4, 2.5],
  [1, 2],
]

export const GENERAL_READING_TABLE: Table = [
  [40, 9],
  [39, 8.5],
  [37, 8],
  [36, 7.5],
  [34, 7],
  [32, 6.5],
  [30, 6],
  [27, 5.5],
  [23, 5],
  [19, 4.5],
  [15, 4],
  [12, 3.5],
  [9, 3],
  [6, 2.5],
  [1, 2],
]

export const BAND_SOURCES = {
  rounding: 'https://ielts.org/for-test-takers/how-ielts-is-scored',
  listening: 'https://ielts.idp.com/results/scores/listening',
  reading: 'https://ielts.idp.com/results/scores/reading',
  descriptors: 'https://ielts.org/take-a-test/preparation-resources/understanding-band-scores',
}

function fromTable(table: Table, raw: number, outOf: number): number {
  // Practice sections may have fewer than 40 questions: scale to 40 first.
  const scaled = outOf > 0 ? Math.round((Math.max(0, Math.min(raw, outOf)) / outOf) * 40) : 0
  for (const [min, band] of table) if (scaled >= min) return band
  return 0
}

export function listeningBand(raw: number, outOf = 40): number {
  return fromTable(LISTENING_TABLE, raw, outOf)
}

export function readingBand(raw: number, format: IeltsFormat, outOf = 40): number {
  return fromTable(format === 'general' ? GENERAL_READING_TABLE : ACADEMIC_READING_TABLE, raw, outOf)
}

/**
 * Rounds a mean to an IELTS band: to the nearest half band, where .25 goes up to .5 and .75 goes up to the next
 * whole band (6.25 → 6.5, 6.125 → 6, 3.875 → 4).
 */
export function roundBand(mean: number): number {
  if (!Number.isFinite(mean)) return 0
  const r = Math.floor(mean * 4 + 1e-9) / 4 // quarter below (avoids float noise like 6.2499999)
  const whole = Math.floor(r)
  const frac = r - whole
  const band = frac < 0.25 ? whole : frac < 0.75 ? whole + 0.5 : whole + 1
  return Math.max(0, Math.min(9, band))
}

/** Overall band: the mean of the four skill bands, rounded with the IELTS rule. */
export function overallBand(bands: Record<IeltsSkill, number>): number {
  return roundBand((bands.listening + bands.reading + bands.writing + bands.speaking) / 4)
}

/** One task's band from its four criteria (each 0–9 in half bands). */
export function criteriaBand(criteria: number[]): number {
  if (!criteria.length) return 0
  return roundBand(criteria.reduce((a, b) => a + b, 0) / criteria.length)
}

/**
 * Writing band from the two tasks. Task 2 counts twice as much as Task 1 (ielts.org); the exact combination is
 * not published, so this weighted mean is the app's estimate.
 */
export function writingBand(task1: number, task2: number): number {
  return roundBand((task1 + 2 * task2) / 3)
}

// ---------- answer checking ----------

/** Lower-case, unify quotes/dashes/spaces, drop surrounding punctuation – what an examiner would ignore. */
export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'.,;:!?()]+|[\s"'.,;:!?()]+$/g, '')
    .replace(/\s*-\s*/g, '-')
    .trim()
}

/** Words as IELTS counts them: a hyphenated word is one word; a number is a number. */
export function countWords(s: string): { words: number; numbers: number } {
  const tokens = normalizeAnswer(s).split(' ').filter(Boolean)
  let numbers = 0
  let words = 0
  for (const t of tokens) {
    if (/^[\d.,:/]+(st|nd|rd|th|am|pm|p\.m|a\.m|%)?$/.test(t)) numbers++
    else words++
  }
  return { words, numbers }
}

export interface WordLimit {
  /** Maximum number of words. */
  words: number
  /** Whether a number may be added (ONE WORD AND/OR A NUMBER). */
  numbers: boolean
}

/** True when the answer breaks the instruction's word limit (an answer over the limit scores nothing). */
export function overLimit(answer: string, limit: WordLimit | null): boolean {
  if (!limit) return false
  const { words, numbers } = countWords(answer)
  if (limit.numbers) return words > limit.words || words + numbers > limit.words + 1
  return words + numbers > limit.words
}

/**
 * Checks a learner's answer against the accepted answers. Choice answers (letters, TRUE/FALSE/NOT GIVEN, roman
 * numerals) compare exactly; written answers ignore case and surrounding punctuation, and must respect the limit.
 */
export function checkAnswer(given: string | null | undefined, accepted: string[], limit: WordLimit | null): boolean {
  const g = normalizeAnswer(given ?? '')
  if (!g) return false
  if (overLimit(given ?? '', limit)) return false
  const variants = (a: string) => {
    const n = normalizeAnswer(a)
    // "6.45" and "6:45", "1,500" and "1500" are the same answer
    return [n, n.replace(/(\d)[.:](\d)/g, '$1:$2'), n.replace(/(\d),(\d)/g, '$1$2')]
  }
  const mine = variants(g)
  return accepted.some((a) => variants(a).some((v) => mine.includes(v)))
}

/** The band needed in a skill for an overall target, given the other three (null when out of reach). */
export function bandNeeded(target: number, others: number[]): number | null {
  for (let b = 0; b <= 9; b += 0.5) {
    const mean = (others.reduce((a, x) => a + x, 0) + b) / (others.length + 1)
    if (roundBand(mean) >= target) return b
  }
  return null
}
