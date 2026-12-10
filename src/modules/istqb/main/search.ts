// Nguồn Ctrl+K của chế độ ISTQB (PLAN 3.3): bài học theo LO, thuật ngữ và câu hỏi trong ngân hàng
import type { SearchResult } from '@shared/types'
import type { SearchSource } from '../../../main/kernel/search/search'
import { LESSONS, SYLLABUS } from './content'
import { GLOSSARY } from './glossary'
import type { IstqbService } from './service'

// Đề dài cắt cho vừa một dòng kết quả
const clip = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/**
 * Ba nguồn: `istqb-lo:<LO>` mở bài học, `istqb-term:<slug>` mở Thuật ngữ đúng thuật ngữ, `istqb-q:<mã>` mở Ngân hàng
 * câu hỏi đúng tab trạng thái và lọc theo mã câu. Mỗi nguồn tối đa `max` kết quả.
 */
export function istqbSearchSources(svc: Pick<IstqbService, 'searchQuestions'>): SearchSource[] {
  return [
    {
      id: 'istqb-lo',
      search: (_q, hit, max) => {
        const out: SearchResult[] = []
        for (const lo of SYLLABUS.los) {
          if (out.length >= max) break
          const lesson = LESSONS[lo.id]
          if (!hit(lo.id, lo.text, lesson?.titleVi ?? '', lesson?.summaryVi ?? '')) continue
          out.push({
            kind: 'page',
            id: `istqb-lo:${lo.id}`,
            title: lesson?.titleVi ?? lo.text,
            subtitle: `${lo.id} · K${lo.k}`,
            route: `/istqb/learn/${lo.id}`,
          })
        }
        return out
      },
    },
    {
      id: 'istqb-term',
      search: (_q, hit, max) => {
        const out: SearchResult[] = []
        for (const t of GLOSSARY.terms) {
          if (out.length >= max) break
          if (!hit(t.name, t.abbreviation, t.termVi, ...t.synonyms)) continue
          out.push({
            kind: 'page',
            id: `istqb-term:${t.slug}`,
            title: t.abbreviation ? `${t.name} (${t.abbreviation})` : t.name,
            subtitle: t.termVi,
            route: `/istqb/glossary?term=${encodeURIComponent(t.slug)}`,
          })
        }
        return out
      },
    },
    {
      id: 'istqb-q',
      // Câu hỏi: chỉ tìm khi gõ từ 3 ký tự (đề dài, chữ ngắn khớp quá nhiều câu)
      search: (q, hit, max) =>
        q.length < 3
          ? []
          : svc.searchQuestions(hit, max).map((x) => ({
              kind: 'page',
              id: `istqb-q:${x.id}`,
              title: clip(x.stem.replace(/\s+/g, ' ').trim()),
              subtitle: `${x.id} · ${x.lo}`,
              route: `/istqb/bank?status=${x.status}&q=${encodeURIComponent(x.id)}`,
            })),
    },
  ]
}
