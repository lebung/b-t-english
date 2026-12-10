// Tìm kiếm toàn cục (Ctrl+K): nội dung, kho từ và các trang
import type { SearchResult } from '@shared/types'
import type { AppDatabase } from '../../db/database'
import type { ContentRegistry } from '../content/registry'

// Các trang trong app tìm được bằng Ctrl+K
export const PAGES: { id: string; title: string; titleVi: string; route: string; keywords: string }[] = [
  {
    id: 'dashboard',
    title: 'Today',
    titleVi: 'Hôm nay',
    route: '/',
    keywords: 'home dashboard plan trang chủ tổng quan',
  },
  {
    id: 'journey',
    title: 'Journey',
    titleVi: 'Hành trình',
    route: '/journey',
    keywords: 'roadmap plan goals lộ trình',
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
    keywords: 'đọc truyện article phiêu lưu đọc reading adventure',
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
    keywords: 'từ vựng flashcard ôn tập',
  },
  { id: 'tutor', title: 'AI tutor', titleVi: 'Gia sư AI', route: '/tutor', keywords: 'chat gia sư hỏi' },
  {
    id: 'game',
    title: 'Adventure',
    titleVi: 'Phiêu lưu',
    route: '/game',
    keywords: 'map quest achievement xp level bản đồ',
  },
  {
    id: 'stats',
    title: 'Progress',
    titleVi: 'Tiến độ',
    route: '/stats',
    keywords: 'thống kê biểu đồ progress statistics tiến độ',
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
    keywords: 'cài đặt theme language backup',
  },
  {
    id: 'ai-settings',
    title: 'AI Settings',
    titleVi: 'Cài đặt AI',
    route: '/settings/ai',
    keywords: 'api key gemini openai model',
  },
]

// Hạ chữ thường và bỏ dấu tiếng Việt để "hai dang" khớp "hải đăng"
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

// Dịch vụ tìm kiếm toàn cục trên nội dung, kho từ và các trang
export class SearchService {
  constructor(
    private readonly db: AppDatabase,
    private readonly content: ContentRegistry,
  ) {}

  // Tìm trong trang, nội dung đi kèm, phim AI, từ vựng và từ điển; cắt theo limit
  search(query: string, limit = 30): SearchResult[] {
    const q = norm(query.trim())
    if (q.length < 1) return []
    const hit = (...fields: string[]) => fields.some((f) => norm(f).includes(q))
    const out: SearchResult[] = []
    // Trang trong app
    for (const p of PAGES)
      if (hit(p.title, p.titleVi, p.keywords))
        out.push({ kind: 'page', id: p.id, title: p.title, subtitle: p.titleVi, route: p.route })
    // Bài đọc
    for (const r of this.content.reading())
      if (hit(r.title, r.topicTags.join(' '), r.summaryVi))
        out.push({
          kind: 'reading',
          id: r.id,
          title: r.title,
          subtitle: `Reading · ${r.cefr}`,
          route: `/reading/${r.id}`,
        })
    // Bài nghe
    for (const t of this.content.listening())
      if (hit(t.title, t.topic))
        out.push({
          kind: 'listening',
          id: t.id,
          title: t.title,
          subtitle: `Listening · ${t.cefr}`,
          route: `/listening/${t.id}`,
        })
    // Phim tương tác đi kèm
    for (const s of this.content.stories())
      if (hit(s.title, s.synopsisEn, s.synopsisVi, s.genre))
        out.push({ kind: 'story', id: s.id, title: s.title, subtitle: `Cinema · ${s.cefr}`, route: `/cinema/${s.id}` })
    // Phim do AI sinh nằm trong DB, không nằm trong nội dung đi kèm
    for (const s of this.db.all<{ id: string; title: string; genre: string; cefr: string }>(
      "SELECT id, title, genre, cefr FROM stories WHERE source = 'ai'",
    ))
      if (hit(s.title, s.genre))
        out.push({
          kind: 'story',
          id: s.id,
          title: s.title,
          subtitle: `Cinema · AI · ${s.cefr}`,
          route: `/cinema/${s.id}`,
        })
    // Ngữ pháp
    for (const g of this.content.grammar())
      if (hit(g.title, g.summaryEn, g.patterns.join(' ')))
        out.push({
          kind: 'grammar',
          id: g.id,
          title: g.title,
          subtitle: `Grammar · ${g.cefr}`,
          route: `/grammar/${g.id}`,
        })
    // Đề viết
    for (const w of this.content.writingPrompts())
      if (hit(w.title, w.instructions))
        out.push({
          kind: 'writing-prompt',
          id: w.id,
          title: w.title,
          subtitle: `Writing · ${w.cefr}`,
          route: `/writing?prompt=${w.id}`,
        })
    // Đề nói
    for (const s of this.content.speakingPrompts())
      if (hit(s.title, s.kind))
        out.push({
          kind: 'speaking-prompt',
          id: s.id,
          title: s.title,
          subtitle: `Speaking · ${s.cefr}`,
          route: `/speaking?prompt=${s.id}`,
        })
    // Khớp không phân biệt dấu nên lọc bằng JS thay vì LIKE; tối đa 10 từ vựng
    let vocabHits = 0
    for (const v of this.db.all<{ id: number; word: string; meaning_vi: string }>(
      'SELECT id, word, meaning_vi FROM vocabulary',
    )) {
      if (vocabHits >= 10) break
      if (!hit(v.word, v.meaning_vi)) continue
      vocabHits++
      out.push({
        kind: 'vocab',
        id: String(v.id),
        title: v.word,
        subtitle: v.meaning_vi,
        route: `/vocabulary?word=${v.id}`,
      })
    }
    // Từ điển offline: khớp đầu từ, hoặc nghĩa Việt khi truy vấn từ 3 ký tự
    for (const d of this.content.dictionary())
      if (norm(d.word).startsWith(q) || (q.length >= 3 && norm(d.meaningVi).includes(q)))
        out.push({
          kind: 'dictionary',
          id: d.word,
          title: d.word,
          subtitle: d.meaningVi,
          route: `/vocabulary?lookup=${encodeURIComponent(d.word)}`,
        })
    return out.slice(0, limit)
  }
}
