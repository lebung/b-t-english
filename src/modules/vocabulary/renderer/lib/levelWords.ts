// Danh sách từ theo cấp (Từ vựng → Theo cấp độ, PLAN 4.7, d-en-receptive-15): chọn câu ví dụ để hiện
// và dựng dữ liệu lưu một từ vào kho (cùng dạng với vocab:addLevelWords ở main, không đổi schema).
import type { LevelWord } from '@shared/types'

type Example = LevelWord['examples'][number]

// Từ ngữ thô hoặc cộc thường gặp trong câu Tatoeba; câu có các từ này không đưa lên danh sách từ cấp thấp
const CRUDE =
  /\b(shut up|stupid|idiot|dumb|damn|hell|crap|sucks?|shit\w*|fuck\w*|bitch\w*|bastard|ass(hole)?|piss\w*|kill (you|him|her|me))\b/i
const CRUDE_VI = /(im mồm|câm mồm|câm miệng|đồ ngốc|đồ ngu|đồ khốn|chết tiệt|mẹ kiếp)/i

/** Câu ví dụ nên hiện: bỏ câu thô, ưu tiên câu ngắn (ít chữ hơn dễ đọc ở cấp thấp); không còn câu nào thì null. */
export function pickLevelExample(examples: readonly Example[]): Example | null {
  const clean = examples.filter((e) => e.en.trim() && !CRUDE.test(e.en) && !CRUDE_VI.test(e.vi))
  if (!clean.length) return null
  return clean.reduce((best, e) => (e.en.length < best.en.length ? e : best))
}

/** Dữ liệu `vocab:save` cho một từ trong danh sách cấp, như vocab:addLevelWords (nguồn 'dictionary', chủ đề "CEFR A1"). */
export function levelWordToSave(w: LevelWord) {
  return {
    word: w.word,
    ...(w.ipa ? { ipa: w.ipa.slice(0, 80) } : {}),
    ...(w.pos.length ? { pos: w.pos.join(', ').slice(0, 40) } : {}),
    ...(w.meaningsVi.length ? { meaningVi: w.meaningsVi.join('; ').slice(0, 300) } : {}),
    examples: w.examples.slice(0, 8).map((e) => `${e.en} — ${e.vi}`.slice(0, 400)),
    cefr: w.cefr,
    topic: `CEFR ${w.cefr}`,
    sourceModule: 'dictionary' as const,
  }
}
