// "Pick the Vietnamese meaning" placement items generated from the CEFR word lists (cefr-vocab pack).
import type { AssessmentItem } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'
import type { CefrWord } from '@shared/packs'
import { hashString } from './dates'
import { CEFR_THETA } from './irt'

/** Vocabulary items per CEFR level generated from the word lists (the most frequent words of each level). */
export const VOCAB_ITEMS_PER_LEVEL = 40

/**
 * "Pick the Vietnamese meaning" items from the CEFR word lists. Difficulty: the level's centre, moved within the
 * level by frequency rank (NGSL: common words are easier). Distractors are meanings of other words of the same
 * level and part of speech, chosen deterministically so an item is always the same question.
 */
export function vocabularyItems(words: CefrWord[], perLevel = VOCAB_ITEMS_PER_LEVEL): AssessmentItem[] {
  const usable = words.filter((w) => w.vi.length && !/\s/.test(w.w) && w.w.length > 1)
  const out: AssessmentItem[] = []
  for (const cefr of CEFR_LEVELS) {
    const level = usable.filter((w) => w.cefr === cefr)
    const picked = level.slice(0, perLevel)
    const ranks = picked.map((w) => w.rank ?? 3000)
    const lo = Math.min(...ranks)
    const hi = Math.max(...ranks)
    picked.forEach((w, n) => {
      const answer = w.vi[0] as string
      const sameKind = level.filter((x) => x !== w && x.pos.some((p) => w.pos.includes(p)))
      const pool = (sameKind.length >= 3 ? sameKind : level.filter((x) => x !== w))
        .map((x) => x.vi[0] as string)
        .filter(
          (m) => m.toLowerCase() !== answer.toLowerCase() && !w.vi.some((v) => v.toLowerCase() === m.toLowerCase()),
        )
      const seed = hashString(`vocab:${w.w}`)
      const distractors: string[] = []
      for (let k = 0; distractors.length < 3 && k < pool.length; k++) {
        const m = pool[(seed + k * 7919) % pool.length] as string
        if (!distractors.includes(m)) distractors.push(m)
      }
      if (distractors.length < 3) return
      const shift = hi > lo ? (((ranks[n] as number) - lo) / (hi - lo) - 0.5) * 0.8 : 0
      out.push({
        id: `cefr-${cefr.toLowerCase()}-${w.w.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        skill: 'vocabulary',
        cefr,
        prompt: `Chọn nghĩa đúng của từ "${w.w}" / Choose the meaning of "${w.w}"`,
        options: [answer, ...distractors],
        answerIndex: 0,
        difficulty: CEFR_THETA[cefr] + shift,
      })
    })
  }
  return out
}
