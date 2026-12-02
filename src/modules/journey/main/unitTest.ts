// "Test out" of a course unit: a short quiz on the unit's own words (pick the Vietnamese meaning, from the CEFR word
// lists) and grammar items of the unit's level (placement bank). Passing marks every lesson of the unit as known.
// Questions are generated deterministically from the unit id and the attempt number, so the server can grade what
// it showed without storing the quiz, and a retake gets different questions.
import type { AssessmentItem, Cefr } from '@shared/content'
import type { CefrWord, SyllabusPack } from '@shared/packs'
import { optionOrder, rngFor, shuffled } from '@core/shuffle'

export const UNIT_TEST_SIZE = 12
export const UNIT_TEST_VOCAB = 8
export const UNIT_TEST_PASS = 0.8
/** End-of-level checkpoint: words from every unit of the level and the level's grammar. */
export const LEVEL_TEST_SIZE = 20
export const LEVEL_TEST_VOCAB = 12

type Unit = SyllabusPack[number]['units'][number]

export interface UnitTestQuestion {
  id: string
  kind: 'vocabulary' | 'grammar'
  prompt: string
  passage?: string
  options: string[]
  /** Index of the right option in `options` (never sent to the renderer). */
  answer: number
}

export function buildUnitTest(
  unit: Unit,
  attempt: number,
  lookup: (word: string) => CefrWord | null,
  levelWords: CefrWord[],
  grammar: AssessmentItem[],
  size: { total: number; vocab: number } = { total: UNIT_TEST_SIZE, vocab: UNIT_TEST_VOCAB },
): UnitTestQuestion[] {
  const rng = rngFor(`unit-test:${unit.id}:${attempt}`)
  const words = [...new Set(unit.lessons.flatMap((l) => l.vocabulary))]
    .map((w) => lookup(w))
    .filter((w): w is CefrWord => !!w && w.vi.length > 0)
  const uniqueWords = [...new Map(words.map((w) => [w.w.toLowerCase(), w])).values()]
  const vocab = shuffled(uniqueWords, rng).slice(0, size.vocab)
  const out: UnitTestQuestion[] = []
  for (const w of vocab) {
    const answer = w.vi[0] as string
    const pool = shuffled(
      levelWords.filter(
        (x) =>
          x.w.toLowerCase() !== w.w.toLowerCase() &&
          x.vi.length &&
          !w.vi.some((v) => v.toLowerCase() === (x.vi[0] as string).toLowerCase()),
      ),
      rng,
    )
    const distractors = [...new Set(pool.map((x) => x.vi[0] as string))].slice(0, 3)
    if (distractors.length < 3) continue
    const options = [answer, ...distractors]
    const order = optionOrder(options, rng)
    out.push({
      id: `v-${w.w.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      kind: 'vocabulary',
      prompt: `"${w.w}" nghĩa là gì? / What does "${w.w}" mean?`,
      options: order.map((i) => options[i] as string),
      answer: order.indexOf(0),
    })
  }
  for (const g of shuffled(grammar, rng).slice(0, size.total - out.length)) {
    const order = optionOrder(g.options, rng)
    out.push({
      id: `g-${g.id}`,
      kind: 'grammar',
      prompt: g.prompt,
      ...(g.passage ? { passage: g.passage } : {}),
      options: order.map((i) => g.options[i] as string),
      answer: order.indexOf(g.answerIndex),
    })
  }
  return out
}

/** CEFR level index helper for "below the placed level". */
export const isBelow = (levels: readonly Cefr[], a: Cefr, b: Cefr) => levels.indexOf(a) < levels.indexOf(b)
