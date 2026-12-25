// Tìm kiếm toàn cục (Ctrl+K): trang của cả ba chế độ, nguồn của module, nội dung, kho từ và từ điển
import type { SearchResult } from '@shared/types'
import type { AppDatabase } from '../../db/database'
import type { ContentRegistry } from '../content/registry'

// Các trang trong app tìm được bằng Ctrl+K (PLAN 3.3: trang của cả ba chế độ và các trang Cài đặt con).
// title là tên tiếng Anh, titleVi tên tiếng Việt (bảng tên 4.7); chế độ của trang suy ra từ route ở renderer.
export const PAGES: { id: string; title: string; titleVi: string; route: string; keywords: string }[] = [
  {
    id: 'dashboard',
    title: 'Today',
    titleVi: 'Hôm nay',
    route: '/',
    keywords: 'home dashboard plan trang chủ tổng quan tiếng anh english',
  },
  {
    id: 'journey',
    title: 'Journey',
    titleVi: 'Hành trình',
    route: '/journey',
    keywords: 'roadmap plan goals lộ trình kế hoạch 12 tuần',
  },
  {
    id: 'course',
    title: 'Course',
    titleVi: 'Giáo trình',
    route: '/journey/course',
    keywords: 'course syllabus lộ trình khóa học bài học',
  },
  {
    id: 'voa',
    title: 'VOA video course',
    titleVi: 'Khóa video VOA',
    route: '/voa',
    keywords: 'voa video let us learn english khóa video',
  },
  {
    id: 'skills',
    title: 'Skills',
    titleVi: 'Kỹ năng',
    route: '/skills',
    keywords: 'kỹ năng nghe nói đọc viết ngữ pháp truyện tương tác gia sư ai skills',
  },
  {
    id: 'listening',
    title: 'Listening',
    titleVi: 'Nghe',
    route: '/listening',
    keywords: 'nghe audio dictation phòng nghe listening lab',
  },
  {
    id: 'speaking',
    title: 'Speaking',
    titleVi: 'Nói',
    route: '/speaking',
    keywords: 'nói phát âm shadowing pronunciation phòng nói speaking studio',
  },
  {
    id: 'reading',
    title: 'Reading',
    titleVi: 'Đọc',
    route: '/reading',
    keywords: 'đọc truyện article phiêu lưu đọc reading adventure sách book',
  },
  {
    id: 'writing',
    title: 'Writing',
    titleVi: 'Viết',
    route: '/writing',
    keywords: 'viết essay email xưởng viết writing workshop',
  },
  {
    id: 'grammar',
    title: 'Grammar',
    titleVi: 'Ngữ pháp',
    route: '/grammar',
    keywords: 'ngữ pháp tense vương quốc ngữ pháp grammar kingdom',
  },
  {
    id: 'ielts',
    title: 'IELTS mock tests',
    titleVi: 'Thi thử IELTS',
    route: '/ielts',
    keywords: 'ielts mock test band đề thi thử',
  },
  {
    id: 'cinema',
    title: 'Interactive stories',
    titleVi: 'Truyện tương tác',
    route: '/cinema',
    keywords: 'phim rạp phim cinema story',
  },
  {
    id: 'vocabulary',
    title: 'Vocabulary',
    titleVi: 'Từ vựng',
    route: '/vocabulary',
    keywords: 'từ vựng flashcard kho từ từ điển dictionary',
  },
  {
    id: 'review',
    title: 'Review cards due',
    titleVi: 'Ôn thẻ cần ôn',
    route: '/vocabulary/review',
    keywords: 'ôn tập ôn thẻ flashcard review srs',
  },
  { id: 'tutor', title: 'AI tutor', titleVi: 'Gia sư AI', route: '/tutor', keywords: 'chat gia sư hỏi' },
  {
    id: 'stats',
    title: 'Progress',
    titleVi: 'Tiến độ',
    route: '/stats',
    keywords: 'thống kê biểu đồ progress statistics tiến độ tổng quan',
  },
  {
    id: 'game',
    title: 'Adventure',
    titleVi: 'Phiêu lưu',
    route: '/game',
    keywords: 'map quest achievement xp level bản đồ nhiệm vụ thành tích',
  },
  {
    id: 'coach',
    title: 'AI coach',
    titleVi: 'Huấn luyện AI',
    route: '/coach',
    keywords: 'coach báo cáo report lời khuyên huấn luyện',
  },
  {
    id: 'istqb',
    title: 'Today',
    titleVi: 'Hôm nay',
    route: '/istqb',
    keywords: 'istqb ctfl kiểm thử testing thi thử trang chủ',
  },
  {
    id: 'istqb-learn',
    title: 'Lessons',
    titleVi: 'Bài học',
    route: '/istqb/learn',
    keywords: 'istqb bài học lesson learning objective lo syllabus chương',
  },
  {
    id: 'istqb-glossary',
    title: 'Glossary',
    titleVi: 'Thuật ngữ',
    route: '/istqb/glossary',
    keywords: 'istqb thuật ngữ glossary định nghĩa term',
  },
  {
    id: 'istqb-tutor',
    title: 'Tutor',
    titleVi: 'Gia sư',
    route: '/istqb/tutor',
    keywords: 'istqb gia sư tutor hỏi đáp chat',
  },
  {
    id: 'istqb-bank',
    title: 'Question bank',
    titleVi: 'Ngân hàng câu hỏi',
    route: '/istqb/bank',
    keywords: 'istqb ngân hàng câu hỏi question bank nhập đề duyệt',
  },
  {
    id: 'istqb-history',
    title: 'History',
    titleVi: 'Lịch sử',
    route: '/istqb/history',
    keywords: 'istqb lịch sử bài thi history kết quả',
  },
  {
    id: 'istqb-dashboard',
    title: 'Analytics',
    titleVi: 'Phân tích',
    route: '/istqb/dashboard',
    keywords: 'istqb phân tích analytics sẵn sàng readiness điểm yếu',
  },
  {
    id: 'istqb-reports',
    title: 'Reports',
    titleVi: 'Báo cáo',
    route: '/istqb/reports',
    keywords: 'istqb báo cáo report đánh giá',
  },
  {
    id: 'code',
    title: 'Today',
    titleVi: 'Hôm nay',
    route: '/code',
    keywords: 'code java lập trình khóa java bài tập trang chủ',
  },
  {
    id: 'code-cert',
    title: 'OCP certification',
    titleVi: 'Chứng chỉ OCP',
    route: '/code/cert',
    keywords: 'ocp 1z0-830 java chứng chỉ certification thi thử',
  },
  {
    id: 'code-history',
    title: 'History & analytics',
    titleVi: 'Lịch sử & Phân tích',
    route: '/code/history',
    keywords: 'ocp java lịch sử phân tích thi thử history analytics',
  },
  {
    id: 'code-placement',
    title: 'Java placement',
    titleVi: 'Xếp lớp Java',
    route: '/code/placement',
    keywords: 'java xếp lớp placement kiểm tra đầu vào',
  },
  {
    id: 'library',
    title: 'Favorites',
    titleVi: 'Yêu thích',
    route: '/library',
    keywords: 'yêu thích bookmark đánh dấu',
  },
  {
    id: 'settings',
    title: 'Settings',
    titleVi: 'Cài đặt',
    route: '/settings',
    keywords: 'cài đặt theme giao diện language ngôn ngữ chung general',
  },
  {
    id: 'ai-settings',
    title: 'AI providers',
    titleVi: 'Nhà cung cấp AI',
    route: '/settings/ai',
    keywords: 'cài đặt ai api key gemini openai model',
  },
  {
    id: 'telegram-settings',
    title: 'Telegram',
    titleVi: 'Telegram',
    route: '/settings/telegram',
    keywords: 'cài đặt telegram bot nhắc học thông báo',
  },
  {
    id: 'account-settings',
    title: 'Account & sync',
    titleVi: 'Tài khoản và đồng bộ',
    route: '/settings/account',
    keywords: 'cài đặt tài khoản đồng bộ sync đăng nhập account cloud',
  },
  {
    id: 'data-settings',
    title: 'Data & backup',
    titleVi: 'Dữ liệu và sao lưu',
    route: '/settings/data',
    keywords: 'cài đặt dữ liệu sao lưu backup khôi phục restore xuất',
  },
  {
    id: 'about-settings',
    title: 'Updates & about',
    titleVi: 'Cập nhật và giới thiệu',
    route: '/settings/about',
    keywords: 'cài đặt cập nhật update phiên bản version giới thiệu',
  },
]

/** Hàm khớp không dấu của một lượt tìm: đúng khi một trong các trường chứa truy vấn. */
export type SearchHit = (...fields: string[]) => boolean

/**
 * Nguồn tìm kiếm do module khai (ISTQB: bài học LO, thuật ngữ, câu hỏi; Lập trình: bài tập, chủ đề OCP).
 * Kết quả dùng kind 'page' với id `<nguồn>:<mã>` (vd `istqb-lo:FL-1.1.1`); renderer đọc tiền tố để chọn nhãn loại
 * và icon. Mỗi nguồn trả tối đa `max` kết quả.
 */
export interface SearchSource {
  id: string
  search(q: string, hit: SearchHit, max: number): SearchResult[]
}

// Tối đa mỗi nguồn nội dung, để nguồn lớn (từ điển) không đẩy kết quả của chế độ khác ra khỏi danh sách
export const PER_SOURCE = 8

// Hạ chữ thường và bỏ dấu tiếng Việt để "hai dang" khớp "hải đăng"
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

// Dịch vụ tìm kiếm toàn cục trên nội dung, kho từ và các trang
export class SearchService {
  private readonly sources: SearchSource[] = []

  constructor(
    private readonly db: AppDatabase,
    private readonly content: ContentRegistry,
  ) {}

  // Module thêm nguồn tìm kiếm của chế độ mình (gọi trong register); trùng id thì thay nguồn cũ
  addSource(source: SearchSource): void {
    const i = this.sources.findIndex((s) => s.id === source.id)
    if (i >= 0) this.sources[i] = source
    else this.sources.push(source)
  }

  // Tìm trong trang, nguồn của module, nội dung đi kèm, truyện AI, từ vựng và từ điển; cắt theo limit.
  // Nội dung tiếng Anh: subtitle là cấp CEFR, renderer ghép nhãn loại theo ngôn ngữ giao diện.
  search(query: string, limit = 60): SearchResult[] {
    const q = norm(query.trim())
    if (q.length < 1) return []
    const hit = (...fields: string[]) => fields.some((f) => norm(f).includes(q))
    const out: SearchResult[] = []
    // Thêm kết quả của một nguồn, tối đa PER_SOURCE
    const take = (items: SearchResult[]) => out.push(...items.slice(0, PER_SOURCE))
    // Trang trong app (không giới hạn theo nguồn: danh sách ngắn)
    // Trang khớp tên đứng trước trang chỉ khớp từ khóa ("Ngữ pháp" + Enter mở Ngữ pháp, không mở Kỹ năng)
    const byTitle = PAGES.filter((p) => hit(p.title, p.titleVi))
    const byKeyword = PAGES.filter((p) => !byTitle.includes(p) && hit(p.keywords))
    for (const p of [...byTitle, ...byKeyword])
      out.push({ kind: 'page', id: p.id, title: p.title, subtitle: p.titleVi, route: p.route })
    // Nguồn của module (ISTQB, Lập trình); một nguồn lỗi không làm hỏng cả lượt tìm
    for (const src of this.sources) {
      try {
        take(src.search(q, hit, PER_SOURCE))
      } catch {
        // bỏ qua nguồn lỗi
      }
    }
    // Bài đọc
    take(
      this.content
        .reading()
        .filter((r) => hit(r.title, r.topicTags.join(' '), r.summaryVi))
        .slice(0, PER_SOURCE)
        .map((r) => ({ kind: 'reading', id: r.id, title: r.title, subtitle: r.cefr, route: `/reading/${r.id}` })),
    )
    // Bài nghe
    take(
      this.content
        .listening()
        .filter((t) => hit(t.title, t.topic))
        .slice(0, PER_SOURCE)
        .map((t) => ({ kind: 'listening', id: t.id, title: t.title, subtitle: t.cefr, route: `/listening/${t.id}` })),
    )
    // Truyện tương tác đi kèm, rồi truyện do AI sinh (nằm trong DB, không trong nội dung đi kèm)
    const aiStories = this.db.all<{ id: string; title: string; genre: string; cefr: string }>(
      "SELECT id, title, genre, cefr FROM stories WHERE source = 'ai'",
    )
    take([
      ...this.content
        .stories()
        .filter((st) => hit(st.title, st.synopsisEn, st.synopsisVi, st.genre))
        .slice(0, PER_SOURCE)
        .map((st): SearchResult => ({
          kind: 'story',
          id: st.id,
          title: st.title,
          subtitle: st.cefr,
          route: `/cinema/${st.id}`,
        })),
      ...aiStories
        .filter((st) => hit(st.title, st.genre))
        .slice(0, PER_SOURCE)
        .map((st): SearchResult => ({
          kind: 'story',
          id: st.id,
          title: st.title,
          subtitle: `AI · ${st.cefr}`,
          route: `/cinema/${st.id}`,
        })),
    ])
    // Ngữ pháp
    take(
      this.content
        .grammar()
        .filter((g) => hit(g.title, g.summaryEn, g.patterns.join(' ')))
        .slice(0, PER_SOURCE)
        .map((g) => ({ kind: 'grammar', id: g.id, title: g.title, subtitle: g.cefr, route: `/grammar/${g.id}` })),
    )
    // Đề viết
    take(
      this.content
        .writingPrompts()
        .filter((w) => hit(w.title, w.instructions))
        .slice(0, PER_SOURCE)
        .map((w) => ({
          kind: 'writing-prompt',
          id: w.id,
          title: w.title,
          subtitle: w.cefr,
          route: `/writing?prompt=${w.id}`,
        })),
    )
    // Đề nói
    take(
      this.content
        .speakingPrompts()
        .filter((sp) => hit(sp.title, sp.kind))
        .slice(0, PER_SOURCE)
        .map((sp) => ({
          kind: 'speaking-prompt',
          id: sp.id,
          title: sp.title,
          subtitle: sp.cefr,
          route: `/speaking?prompt=${sp.id}`,
        })),
    )
    // Kho từ: khớp không phân biệt dấu nên lọc bằng JS thay vì LIKE
    const vocab: SearchResult[] = []
    for (const v of this.db.all<{ id: number; word: string; meaning_vi: string }>(
      'SELECT id, word, meaning_vi FROM vocabulary',
    )) {
      if (vocab.length >= PER_SOURCE) break
      if (hit(v.word, v.meaning_vi))
        vocab.push({
          kind: 'vocab',
          id: String(v.id),
          title: v.word,
          subtitle: v.meaning_vi,
          route: `/vocabulary?word=${v.id}`,
        })
    }
    take(vocab)
    // Từ điển trên máy: khớp đầu từ, hoặc nghĩa Việt khi truy vấn từ 3 ký tự
    const dict: SearchResult[] = []
    for (const d of this.content.dictionary()) {
      if (dict.length >= PER_SOURCE) break
      if (norm(d.word).startsWith(q) || (q.length >= 3 && norm(d.meaningVi).includes(q)))
        dict.push({
          kind: 'dictionary',
          id: d.word,
          title: d.word,
          subtitle: d.meaningVi,
          route: `/vocabulary?lookup=${encodeURIComponent(d.word)}`,
        })
    }
    take(dict)
    return out.slice(0, limit)
  }
}
