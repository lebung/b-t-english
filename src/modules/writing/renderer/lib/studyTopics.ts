// Ghép chủ điểm 'Nên ôn tiếp' (chữ tự do của AI) với bài Ngữ pháp có sẵn để chip bấm được

export interface GrammarTopicRef {
  id: string
  title: string
}

// Từ khóa nhận ra từng bài ngữ pháp, tiếng Anh và tiếng Việt; khớp trọn từ, nhận cả số nhiều ('article' → 'articles')
const ALIASES: Record<string, string[]> = {
  'gr-to-be': ['to be', 'verb be', 'am is are', 'động từ to be'],
  'gr-present-simple': ['present simple', 'simple present', 'third person', 'hiện tại đơn', 'ngôi thứ ba'],
  'gr-present-continuous': ['present continuous', 'present progressive', 'hiện tại tiếp diễn'],
  'gr-articles': ['article', 'mạo từ'],
  'gr-plurals-countable': ['plural', 'countable', 'uncountable', 'số nhiều', 'đếm được'],
  'gr-there-is-are': ['there is', 'there are'],
  'gr-past-simple': ['past simple', 'simple past', 'past tense', 'quá khứ đơn'],
  'gr-past-continuous': ['past continuous', 'past progressive', 'quá khứ tiếp diễn'],
  'gr-prepositions-time-place': ['preposition', 'giới từ'],
  'gr-comparatives-superlatives': ['comparative', 'superlative', 'so sánh'],
  'gr-future-will-going-to': ['future', 'going to', 'tương lai'],
  'gr-present-perfect': ['present perfect', 'hiện tại hoàn thành'],
  'gr-modal-verbs': ['modal', 'khuyết thiếu', 'khiếm khuyết'],
  'gr-gerunds-infinitives': ['gerund', 'infinitive', 'danh động từ', 'động từ nguyên mẫu'],
  'gr-conditionals-first-second': ['first conditional', 'second conditional', 'conditional', 'câu điều kiện'],
  'gr-passive-voice': ['passive', 'bị động'],
  'gr-relative-clauses': ['relative clause', 'relative pronoun', 'mệnh đề quan hệ'],
  'gr-reported-speech': ['reported speech', 'indirect speech', 'câu tường thuật', 'gián tiếp'],
  'gr-linking-words-ielts': ['linking word', 'linker', 'connector', 'cohesive device', 'transition word', 'từ nối'],
  'gr-third-mixed-conditionals': ['third conditional', 'mixed conditional', 'điều kiện loại 3', 'điều kiện hỗn hợp'],
}

const norm = (s: string) =>
  ` ${s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `

// Phần chính của tên bài: bỏ ngoặc và phần sau dấu hai chấm, bỏ 'the' đầu ('The passive voice' → 'passive voice')
function mainPhrase(title: string): string {
  return title
    .replace(/\(.*?\)/g, ' ')
    .split(':')[0]!
    .replace(/^\s*the\s+/i, '')
    .trim()
}

// Bài ngữ pháp khớp nhất với một chủ điểm, hoặc null; từ khóa dài hơn thắng ('third conditional' hơn 'conditional')
export function matchGrammarTopic(topic: string, grammar: GrammarTopicRef[]): GrammarTopicRef | null {
  const text = norm(topic)
  let best: GrammarTopicRef | null = null
  let bestLen = 0
  for (const g of grammar) {
    const keys = [...(ALIASES[g.id] ?? []), mainPhrase(g.title)]
    for (const k of keys) {
      const key = norm(k)
      if (key.trim().length < 3) continue
      const hit = [key, `${key.trimEnd()}s `, `${key.trimEnd()}es `].some((v) => text.includes(v))
      if (hit && key.length > bestLen) {
        best = g
        bestLen = key.length
      }
    }
  }
  return best
}
