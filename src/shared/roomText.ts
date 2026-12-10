// Lời chữ trong các phòng tiếng Anh (PLAN UX 4.11), chung cho máy tính và điện thoại:
// khung giao diện bằng tiếng Việt, nội dung học (từ, câu, ví dụ, lời thoại) giữ nguyên tiếng Anh.
// Mọi hàm ở đây chỉ dùng lúc hiển thị: dữ liệu đã lưu, gói nội dung và chuỗi được so bằng regex không đổi.
// Thiếu bản dịch thì trả lại chữ gốc, nên gói nội dung mới không làm hỏng màn hình.
import { topicLabel } from './library'
import type { Lang } from './names'

// ─────────────── Từ loại ───────────────

// Từ loại viết tắt (gói CEFR) và viết đủ (từ điển, AI) → tiếng Việt
const POS_VI: Record<string, string> = {
  noun: 'danh từ',
  n: 'danh từ',
  verb: 'động từ',
  v: 'động từ',
  adj: 'tính từ',
  adjective: 'tính từ',
  adv: 'trạng từ',
  adverb: 'trạng từ',
  pron: 'đại từ',
  pronoun: 'đại từ',
  prep: 'giới từ',
  preposition: 'giới từ',
  det: 'từ hạn định',
  determiner: 'từ hạn định',
  article: 'mạo từ',
  conj: 'liên từ',
  conjunction: 'liên từ',
  num: 'số từ',
  number: 'số từ',
  numeral: 'số từ',
  'modal auxiliary': 'động từ khuyết thiếu',
  modal: 'động từ khuyết thiếu',
  'auxiliary verb': 'trợ động từ',
  intj: 'thán từ',
  interjection: 'thán từ',
  exclamation: 'thán từ',
  particle: 'tiểu từ',
  'phrasal verb': 'cụm động từ',
  phrase: 'cụm từ',
  idiom: 'thành ngữ',
}

// Bản tiếng Anh viết đủ cho giao diện tiếng Anh (det → determiner)
const POS_EN: Record<string, string> = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  pron: 'pronoun',
  prep: 'preposition',
  det: 'determiner',
  conj: 'conjunction',
  num: 'number',
  intj: 'interjection',
}

/**
 * Từ loại để hiển thị: "det" → "từ hạn định", "adj, adv" → "tính từ, trạng từ".
 * Bỏ giá trị rỗng, "-" và nhãn vô nghĩa ("other", "vern"); từ loại lạ giữ nguyên.
 */
export function posLabel(pos: string | readonly string[] | null | undefined, lang: Lang = 'vi'): string {
  const parts = (typeof pos === 'string' ? pos.split(/[,/;]/) : (pos ?? []))
    .map((p) => p.trim())
    .filter((p) => p && p !== '-' && !/^(other|vern)$/i.test(p))
  const out: string[] = []
  for (const p of parts) {
    const key = p.toLowerCase().replace(/\.$/, '')
    const label = (lang === 'vi' ? POS_VI[key] : POS_EN[key]) ?? p
    if (!out.includes(label)) out.push(label)
  }
  return out.join(', ')
}

/** Dòng phát âm · từ loại dưới một từ: chỉ chèn "·" khi có cả hai phần (không còn "· det" mồ côi). */
export function wordSubline(ipa: string | null | undefined, pos: string | readonly string[] | null | undefined, lang: Lang = 'vi'): string {
  const clean = (ipa ?? '').trim().replace(/^\/|\/$/g, '')
  return [clean ? `/${clean}/` : '', posLabel(pos, lang)].filter(Boolean).join(' · ')
}

// ─────────────── Phòng nói ───────────────

// Tiền tố loại bài trong tiêu đề đề nói có sẵn: chip loại bài đã nói điều này nên bỏ khi hiển thị
const SPEAKING_PREFIX = /^(shadowing|repeat|role-?play|real[ -]world|challenge)\s*:\s*/i

/** "Shadowing: Everyday Greetings" → "Everyday Greetings" (thanh tiêu đề cũng ngắn lại). */
export function speakingTitle(title: string): string {
  const t = title.replace(SPEAKING_PREFIX, '').trim()
  return t || title
}

// Tóm tắt kịch bản hội thoại (gói Cadence) bằng tiếng Việt, theo id kịch bản
const SCENARIO_SUMMARY_VI: Record<string, string> = {
  'coffee-chat-introductions': 'Mở đầu một cuộc trò chuyện công việc ngắn mà không cứng nhắc hay như học thuộc.',
  'team-standup-update': 'Báo cáo tiến độ dự án ngắn gọn, giọng đều, thẳng ý và chuyên nghiệp.',
  'clinic-scheduling-call': 'Gọi điện đổi lịch khám: nói rõ ngày, giờ và đề nghị một cách lịch sự.',
  'hotel-change-request': 'Trình bày rõ vấn đề và xin một cách giải quyết hợp lý mà không cộc lốc.',
  'product-feedback-round': 'Góp ý về sản phẩm cân bằng, có suy nghĩ, không chung chung.',
  'project-delay-explanation': 'Giải thích việc chậm tiến độ: nhận trách nhiệm, rõ ràng, bình tĩnh.',
  'travel-story-recap': 'Kể một chuyện đi xa ngắn với nhịp, nhấn và mạch kể rõ hơn.',
  'interview-follow-up': 'Trò chuyện sau buổi phỏng vấn: ấm áp mà vẫn chính xác.',
  'deadline-negotiation': 'Thương lượng phạm vi và thời hạn mà không gay gắt hay lưỡng lự.',
  'client-check-in-lead': 'Dẫn một buổi cập nhật với khách hàng: làm chủ nhịp nói, chỗ nhấn và phần giải thích.',
}

/** Tóm tắt kịch bản để hiển thị: tiếng Việt khi có bản dịch, không thì bản gốc. */
export function scenarioSummary(id: string, summary: string, lang: Lang = 'vi'): string {
  const key = id.replace(/^cadence[-:]/, '')
  return (lang === 'vi' && SCENARIO_SUMMARY_VI[key]) || summary
}

// ─────────────── Lộ trình phát âm ───────────────

// Tên và mô tả chặng phát âm (gói Cadence) bằng tiếng Việt, theo id chặng
const PRON_MODULE_VI: Record<string, { title: string; description: string; theory: string }> = {
  'basic-short-vowels': {
    title: 'Nguyên âm ngắn cơ bản',
    description: 'Nắm vững năm nguyên âm ngắn cốt lõi: /æ/, /ɛ/, /ɪ/, /ɒ/, /ʌ/.',
    theory: 'Nguyên âm ngắn – cách tạo âm',
  },
  'basic-long-vowels': {
    title: 'Nguyên âm dài cơ bản',
    description: 'Làm chủ năm nguyên âm dài: /iː/, /ɑː/, /ɔː/, /uː/, /ɜː/.',
    theory: 'Nguyên âm dài – độ dài tạo nghĩa',
  },
  'th-sounds': {
    title: 'Âm TH',
    description: 'Phân biệt /ð/ (rung) và /θ/ (không rung) – âm TH đặc trưng của tiếng Anh.',
    theory: 'TH rung và TH không rung',
  },
  'v-w-distinction': {
    title: 'Phân biệt V và W',
    description: 'Tách bạch /v/ và /w/ – hai âm nhiều người học hay nhầm.',
    theory: 'V và W – hai âm rất khác nhau',
  },
  'r-l-distinction': {
    title: 'Phân biệt R và L',
    description: 'Nói đúng cặp /ɹ/ và /l/ – điểm quan trọng để nói rõ.',
    theory: 'R và L – khác biệt then chốt',
  },
  diphthongs: {
    title: 'Nguyên âm đôi',
    description: 'Lướt mượt qua năm nguyên âm đôi chính của tiếng Anh.',
    theory: 'Nguyên âm đôi – nguyên âm lướt',
  },
  'consonant-pairs': {
    title: 'Cặp phụ âm',
    description: 'Luyện các cặp rung/không rung: P/B, T/D, K/G.',
    theory: 'Cặp phụ âm rung và không rung',
  },
  'consonant-clusters': {
    title: 'Cụm phụ âm',
    description: 'Đọc cụm ba phụ âm đầu str-, spl-, scr-, spr- mà không chèn nguyên âm.',
    theory: 'Cụm phụ âm – không đọc tắt',
  },
  'flap-t-linking': {
    title: 'Âm T bật và nối âm',
    description: 'Nói mượt âm T bật kiểu Mỹ và các kiểu nối âm trong lời nói tự nhiên.',
    theory: 'Âm T bật – nét đặc trưng tiếng Anh Mỹ',
  },
  'schwa-reduction': {
    title: 'Âm schwa và giảm âm',
    description: 'Đọc âm tiết không nhấn thành /ə/ để có nhịp nói liền mạch tự nhiên.',
    theory: 'Âm schwa – âm phổ biến nhất tiếng Anh',
  },
}

/** Tên và mô tả chặng để hiển thị (tiếng Việt khi có bản dịch). */
export function pronModuleText(
  m: { id: string; title: string; description: string },
  lang: Lang = 'vi',
): { title: string; description: string } {
  const vi = lang === 'vi' ? PRON_MODULE_VI[m.id] : undefined
  return vi ? { title: vi.title, description: vi.description } : { title: m.title, description: m.description }
}

/**
 * Tên bài phát âm để hiển thị: "Practice A — /æ/, /ɛ/" → "Luyện A — /æ/, /ɛ/", "Module Exam" →
 * "Bài kiểm tra chặng", bài lý thuyết lấy tên tiếng Việt theo chặng. Phần âm và từ mẫu giữ nguyên.
 */
export function pronLessonTitle(
  l: { title: string; type: string; moduleId?: string | null },
  lang: Lang = 'vi',
): string {
  if (lang !== 'vi') return l.title
  if (l.type === 'exam' && /^module exam$/i.test(l.title.trim())) return 'Bài kiểm tra chặng'
  if (l.type === 'theory' && l.moduleId && PRON_MODULE_VI[l.moduleId]) return PRON_MODULE_VI[l.moduleId]!.theory
  const m = /^practice\s+([A-Z])\s*[—–-]\s*(.+)$/i.exec(l.title.trim())
  if (m) return `Luyện ${m[1]!.toUpperCase()} — ${translatePracticeTail(m[2]!)}`
  return l.title
}

// Đuôi tên bài luyện: giữ ký hiệu âm, dịch vài cụm khung ("words", "minimal pairs", "mixed")
function translatePracticeTail(tail: string): string {
  return tail
    .replace(/^(.+) minimal pairs$/i, 'cặp tối thiểu $1')
    .replace(/^More (.+) words$/i, 'thêm từ $1')
    .replace(/^(.+) words$/i, 'từ có $1')
    .replace(/\band mixed\b/i, 'và từ hỗn hợp')
    .replace(/^Initial schwa$/i, 'schwa đầu từ')
    .replace(/^Mid-word schwa$/i, 'schwa giữa từ')
    .replace(/^Voiceless (\/.+\/)$/i, '$1 không rung')
    .replace(/^Voiced (\/.+\/)$/i, '$1 rung')
    .replace(/\band\b/g, 'và')
}

// ─────────────── VOA ───────────────

/** Dòng ghi nguồn VOA bằng tiếng Việt (bản gốc tiếng Anh giữ ở VOA_CREDIT cho phần ghi công). */
export const VOA_CREDIT_VI =
  "Bài học, video và âm thanh: VOA Learning English – Let's Learn English, thuộc phạm vi công cộng."

/** "VOA Level 1" (chủ đề lưu kèm từ VOA) → "VOA · Cấp 1". */
export function voaTopicLabel(topic: string, lang: Lang = 'vi'): string | null {
  const m = /^VOA Level (\d+)$/i.exec(topic.trim())
  if (!m) return null
  return lang === 'vi' ? `VOA · Cấp ${m[1]}` : `VOA · Level ${m[1]}`
}

/** Chủ đề lưu kèm một từ để hiển thị: "VOA Level 1" → "VOA · Cấp 1", "daily-life" → "Đời sống hằng ngày". */
export function wordTopic(topic: string | null | undefined, lang: Lang = 'vi'): string {
  const t = (topic ?? '').trim()
  if (!t) return ''
  return voaTopicLabel(t, lang) ?? topicLabel(t, lang)
}
