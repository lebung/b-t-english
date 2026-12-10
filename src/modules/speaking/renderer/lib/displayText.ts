// Lời chữ khung của Phòng nói (PLAN 4.11, d-en-productive-18, p-en-b-21): dịch lúc hiển thị,
// dữ liệu gói (speaking-prompts.json, gói Cadence) giữ nguyên từng byte.
// Nội dung luyện (câu mẫu, từ, phần lý thuyết phát âm) vẫn là tiếng Anh.
import type { SpeakingPromptView } from '../../contract'

type Lang = 'vi' | 'en'

// Tiền tố loại bài trong tiêu đề đề luyện; chip dạng bài đã nói loại bài nên bỏ khỏi tiêu đề.
// Giữ "IELTS Part 2/3:" vì phần thi là thông tin riêng của đề.
const KIND_PREFIX = /^(shadowing|repeat|role-?play|real world|challenge)\s*:\s*/i

/** "Shadowing: Everyday Greetings" → "Everyday Greetings". */
export function promptTitle(title: string): string {
  const t = title.replace(KIND_PREFIX, '')
  return t.trim() ? t : title
}

// Chủ đề của 10 kịch bản hội thoại Cadence
const SCENARIO_TOPIC_VI: Record<string, string> = {
  Networking: 'làm quen trong công việc',
  'Work updates': 'báo cáo tiến độ công việc',
  Appointments: 'đặt lịch hẹn',
  Travel: 'du lịch',
  'Product review': 'góp ý sản phẩm',
  'Project communication': 'trao đổi về dự án',
  Storytelling: 'kể chuyện',
  Career: 'nghề nghiệp',
  Negotiation: 'thương lượng',
  'Client communication': 'trao đổi với khách hàng',
}

/**
 * Mô tả trên thẻ thư viện. Đề có sẵn dùng `instructionsVi`; kịch bản Cadence chỉ có tóm tắt tiếng Anh
 * nên giao diện tiếng Việt dựng câu từ chủ đề và số lượt (tóm tắt gốc vẫn ở trang luyện).
 */
export function promptDescription(p: SpeakingPromptView, lang: Lang): string {
  const s = p.scenario
  if (!s) return p.instructionsVi
  if (lang === 'en') return s.summary
  const topic = SCENARIO_TOPIC_VI[s.topic] ?? s.topic.toLowerCase()
  return `Hội thoại ${s.turns.length} lượt về ${topic}: nghe người đối thoại rồi trả lời bằng giọng nói.`
}

// Tên và mô tả 10 chặng của Lộ trình phát âm (theo id chặng trong gói Cadence)
const MODULE_VI: Record<string, { title: string; description: string }> = {
  'basic-short-vowels': {
    title: 'Nguyên âm ngắn cơ bản',
    description: 'Nắm chắc năm nguyên âm ngắn chính: /æ/, /ɛ/, /ɪ/, /ɒ/, /ʌ/.',
  },
  'basic-long-vowels': {
    title: 'Nguyên âm dài cơ bản',
    description: 'Làm chủ năm nguyên âm dài: /iː/, /ɑː/, /ɔː/, /uː/, /ɜː/.',
  },
  'th-sounds': {
    title: 'Âm TH',
    description: 'Phân biệt /ð/ hữu thanh và /θ/ vô thanh – âm TH quen thuộc của tiếng Anh.',
  },
  'v-w-distinction': {
    title: 'Phân biệt V / W',
    description: 'Tách rõ /v/ và /w/ – hai âm nhiều người học hay nhầm.',
  },
  'r-l-distinction': {
    title: 'Phân biệt R / L',
    description: 'Nói rõ cặp /ɹ/ và /l/ – điểm quyết định độ rõ khi nói tiếng Anh.',
  },
  diphthongs: {
    title: 'Nguyên âm đôi',
    description: 'Lướt mượt qua năm nguyên âm đôi chính của tiếng Anh.',
  },
  'consonant-pairs': {
    title: 'Cặp phụ âm',
    description: 'Luyện các cặp hữu thanh/vô thanh: P/B, T/D, K/G.',
  },
  'consonant-clusters': {
    title: 'Cụm phụ âm',
    description: 'Nói cụm ba phụ âm đầu str-, spl-, scr-, spr- mà không chèn thêm nguyên âm.',
  },
  'flap-t-linking': {
    title: 'T bật và nối âm',
    description: 'Luyện âm T bật kiểu Mỹ và cách nối âm khi nói tự nhiên.',
  },
  'schwa-reduction': {
    title: 'Âm schwa và giảm âm',
    description: 'Đọc âm tiết không nhấn thành /ə/ để câu nói có nhịp tự nhiên.',
  },
}

/** Tên chặng phát âm theo ngôn ngữ giao diện. */
export function pronModuleTitle(m: { id: string; title: string }, lang: Lang): string {
  return (lang === 'vi' && MODULE_VI[m.id]?.title) || m.title
}

/** Mô tả chặng phát âm theo ngôn ngữ giao diện. */
export function pronModuleDescription(m: { id: string; description: string }, lang: Lang): string {
  return (lang === 'vi' && MODULE_VI[m.id]?.description) || m.description
}

// Tên bài lý thuyết của từng chặng (theo id bài)
const THEORY_VI: Record<string, string> = {
  'm1-theory': 'Nguyên âm ngắn – cách tạo âm',
  'm2-theory': 'Nguyên âm dài – độ dài quan trọng',
  'm3-theory': 'TH – hữu thanh và vô thanh',
  'm4-theory': 'V và W – hai âm rất khác nhau',
  'm5-theory': 'R và L – một cặp phải phân biệt',
  'm6-theory': 'Nguyên âm đôi – nguyên âm lướt',
  'm7-theory': 'Cặp hữu thanh và vô thanh',
  'm8-theory': 'Cụm phụ âm – không nói tắt',
  'm9-theory': 'T bật – nét đặc trưng của tiếng Anh Mỹ',
  'm10-theory': 'Âm schwa – âm gặp nhiều nhất trong tiếng Anh',
}

// Phần sau dấu gạch của bài luyện: giữ ký hiệu âm, dịch các chữ khung
const PRACTICE_WORDS: [RegExp, string][] = [
  [/\bminimal pairs\b/i, 'cặp từ tối thiểu'],
  [/^More (.+) words$/i, 'thêm từ có $1'],
  [/^(.+) words$/i, 'từ có $1'],
  [/^Voiceless (.+)$/i, '$1 vô thanh'],
  [/^Voiced (.+)$/i, '$1 hữu thanh'],
  [/^Initial schwa$/i, 'schwa ở đầu từ'],
  [/^Mid-word schwa$/i, 'schwa giữa từ'],
  [/ and mixed$/i, ' và tổng hợp'],
  [/ and /g, ' và '],
]

/**
 * Tên bài phát âm: "Practice A — /v/ words" → "Luyện A – từ có /v/", "Module Exam" → "Bài kiểm tra chặng",
 * bài lý thuyết theo bảng. Tên lạ giữ nguyên.
 */
export function pronLessonTitle(l: { id: string; title: string; type: string }, lang: Lang): string {
  if (lang === 'en') return l.title
  if (l.type === 'exam') return 'Bài kiểm tra chặng'
  if (l.type === 'theory') return THEORY_VI[l.id] ?? l.title
  const m = /^Practice\s+([A-Z])\s*[—–-]\s*(.+)$/.exec(l.title)
  if (!m) return l.title
  let rest = m[2] ?? ''
  for (const [re, to] of PRACTICE_WORDS) rest = rest.replace(re, to)
  return `Luyện ${m[1]} – ${rest}`
}
