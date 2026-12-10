// Dịch lúc hiển thị chuỗi do code sinh ra (PLAN 3.1, bảng 4.7 tên gọi).
// Một nguồn cho hai nền tảng: hàm thuần ở src/core (roadmap, srs), máy tính chỉ bọc lại.
// Nguồn ở src/core và main giữ nguyên từng byte vì được lưu lại hoặc so bằng regex
// (vd "Review 12 due words" là khóa chọn đường dẫn /vocabulary/review và đánh dấu xong của kế hoạch ngày;
// mã khoảng ôn "1m" của src/core/srs.ts).
import { displayPlanDescription, displayPlanTitle, displayRoadmapText } from '@core/roadmap'
import { formatIntervalVi as coreFormatInterval } from '@core/srs'

export type UiLang = 'vi' | 'en'

export { displayPlanDescription, displayPlanTitle, displayRoadmapText }

/** Khoảng ôn của `formatInterval` ("1m", "3h", "8d", "4mo", "1.2y") thành chữ đầy đủ; chuỗi lạ giữ nguyên. */
export function formatIntervalLabel(label: string, lang: UiLang): string {
  return coreFormatInterval(label, lang)
}

/** Khoảng ôn tiếng Việt: "1m" → "1 phút", "8d" → "8 ngày". */
export const formatIntervalVi = (label: string): string => coreFormatInterval(label, 'vi')

// Từ loại (PLAN 4.11, d-en-receptive-18): dữ liệu ghi viết tắt tiếng Anh ("det", "conj", "adj")
// hoặc đầy đủ ("adjective", "noun (plural)", "verb / noun"). Hiển thị tiếng Việt, bản Anh thì viết đủ.
// Chuỗi lạ (từ loại người học tự gõ) giữ nguyên. Nguồn dữ liệu không đổi.
const POS_NAMES: Record<string, { en: string; vi: string }> = {
  noun: { en: 'noun', vi: 'danh từ' },
  n: { en: 'noun', vi: 'danh từ' },
  verb: { en: 'verb', vi: 'động từ' },
  v: { en: 'verb', vi: 'động từ' },
  adjective: { en: 'adjective', vi: 'tính từ' },
  adj: { en: 'adjective', vi: 'tính từ' },
  adverb: { en: 'adverb', vi: 'trạng từ' },
  adv: { en: 'adverb', vi: 'trạng từ' },
  pronoun: { en: 'pronoun', vi: 'đại từ' },
  pron: { en: 'pronoun', vi: 'đại từ' },
  preposition: { en: 'preposition', vi: 'giới từ' },
  prep: { en: 'preposition', vi: 'giới từ' },
  determiner: { en: 'determiner', vi: 'từ hạn định' },
  det: { en: 'determiner', vi: 'từ hạn định' },
  conjunction: { en: 'conjunction', vi: 'liên từ' },
  conj: { en: 'conjunction', vi: 'liên từ' },
  number: { en: 'number', vi: 'số từ' },
  num: { en: 'number', vi: 'số từ' },
  interjection: { en: 'interjection', vi: 'thán từ' },
  intj: { en: 'interjection', vi: 'thán từ' },
  'modal auxiliary': { en: 'modal verb', vi: 'động từ khuyết thiếu' },
  'modal verb': { en: 'modal verb', vi: 'động từ khuyết thiếu' },
  'phrasal verb': { en: 'phrasal verb', vi: 'cụm động từ' },
  phrase: { en: 'phrase', vi: 'cụm từ' },
  'modal phrase': { en: 'modal phrase', vi: 'cụm tình thái' },
  idiom: { en: 'idiom', vi: 'thành ngữ' },
  particle: { en: 'particle', vi: 'tiểu từ' },
  article: { en: 'article', vi: 'mạo từ' },
  other: { en: 'other', vi: 'khác' },
}
const POS_NOTES: Record<string, string> = {
  plural: 'số nhiều',
  uncountable: 'không đếm được',
  countable: 'đếm được',
}

function posOne(raw: string, lang: UiLang): string {
  const m = /^\s*([^()]+?)\s*(?:\(([^)]*)\))?\s*$/.exec(raw)
  const head = m?.[1]
  if (!head) return raw.trim()
  const base = POS_NAMES[head.toLowerCase()]
  const name = base ? base[lang] : head
  const extra = m[2]
  if (!extra) return name
  const note = lang === 'vi' ? (POS_NOTES[extra.toLowerCase()] ?? extra) : extra
  return `${name} (${note})`
}

/** "det" → "từ hạn định", "verb / noun" → "động từ / danh từ", "noun (plural)" → "danh từ (số nhiều)". */
export function posLabel(pos: string | null | undefined, lang: UiLang): string {
  if (!pos || !pos.trim() || pos.trim() === '-') return ''
  return pos
    .split(/\s*\/\s*/)
    .map((p) => posOne(p, lang))
    .join(' / ')
}
