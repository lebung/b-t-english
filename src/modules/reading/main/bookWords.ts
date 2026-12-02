// Hard words of a book chapter, offline: every word of the text is looked up in the CEFR word pack (with simple
// inflections undone), and the ones above the learner's reading level are listed – closest to the learner's level
// first, then the most repeated, so the list is what is worth learning before / while reading.
import type { Cefr } from '@shared/content'
import type { CefrWord } from '@shared/packs'
import type { BookWord } from '../contract'

const ORDER: Cefr[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

/** Base-form guesses for an inflected English word (the word itself first). */
export function baseForms(word: string): string[] {
  const w = word.toLowerCase()
  const out = [w]
  const add = (s: string) => s.length >= 2 && !out.includes(s) && out.push(s)
  const undouble = (s: string) => (/([bdfgklmnprtz])\1$/.test(s) ? s.slice(0, -1) : null)
  if (w.endsWith("'s") || w.endsWith('’s')) add(w.slice(0, -2))
  if (w.endsWith('ies')) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('es')) add(w.slice(0, -2))
  if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1))
  if (w.endsWith('ied')) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('ed')) {
    const stem = w.slice(0, -2)
    add(stem)
    add(`${stem}e`)
    const u = undouble(stem)
    if (u) add(u)
  }
  if (w.endsWith('ing')) {
    const stem = w.slice(0, -3)
    add(stem)
    add(`${stem}e`)
    const u = undouble(stem)
    if (u) add(u)
  }
  if (w.endsWith('ier')) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('iest')) add(`${w.slice(0, -4)}y`)
  if (w.endsWith('er')) add(w.slice(0, -2))
  if (w.endsWith('est')) add(w.slice(0, -3))
  if (w.endsWith('ily')) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('ly')) add(w.slice(0, -2))
  return out
}

/**
 * Words of `body` above `level` (with a Vietnamese meaning in the pack). Capitalised tokens are names unless the
 * same word also appears in lower case.
 */
export function hardWords(
  body: string,
  lookup: (word: string) => CefrWord | null,
  level: Cefr,
  limit = 12,
): BookWord[] {
  const tokens = body.match(/[A-Za-z][A-Za-z'’-]*[A-Za-z]|[A-Za-z]/g) ?? []
  const lower = new Set(tokens.filter((t) => t[0] === t[0]?.toLowerCase()).map((t) => t.toLowerCase()))
  const min = ORDER.indexOf(level) + 1
  const found = new Map<string, BookWord & { first: number; rank: number }>()
  const cache = new Map<string, CefrWord | null>()
  tokens.forEach((t, i) => {
    const lc = t.toLowerCase()
    if (t[0] !== t[0]?.toLowerCase() && !lower.has(lc)) return
    if (lc.length < 3) return
    let entry = cache.get(lc)
    if (entry === undefined) {
      entry = null
      for (const f of baseForms(lc)) {
        const e = lookup(f)
        if (e) {
          entry = e
          break
        }
      }
      cache.set(lc, entry)
    }
    if (!entry || !entry.vi.length || ORDER.indexOf(entry.cefr) < min) return
    const key = entry.w.toLowerCase()
    const cur = found.get(key)
    if (cur) cur.count++
    else
      found.set(key, {
        word: entry.w,
        form: lc,
        cefr: entry.cefr,
        ipa: entry.ipa ?? null,
        pos: entry.pos[0] ?? null,
        vi: entry.vi.slice(0, 2),
        count: 1,
        first: i,
        rank: entry.rank ?? 99_999,
      })
  })
  return [...found.values()]
    .sort(
      (a, b) =>
        ORDER.indexOf(a.cefr) - ORDER.indexOf(b.cefr) || b.count - a.count || a.rank - b.rank || a.first - b.first,
    )
    .slice(0, limit)
    .sort((a, b) => a.first - b.first)
    .map(({ first: _first, rank: _rank, ...w }) => w)
}
