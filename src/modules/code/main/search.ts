// Nguồn Ctrl+K của chế độ Lập trình (PLAN 3.3): bài tập Java và chủ đề OCP
import type { SearchResult } from '@shared/types'
import type { SearchSource } from '../../../main/kernel/search/search'
import { CERT_AREAS } from '../shared/cert'
import { PRACTICE, PRACTICE_VI, TRACK, TRACK_VI } from './content'

/** `code-ex:<slug>` mở bài tập (bài của khóa rồi bài luyện thêm); `code-ocp:<mảng>` mở bài học chủ đề OCP. */
export function codeSearchSources(): SearchSource[] {
  return [
    {
      id: 'code-ex',
      search: (_q, hit, max) => {
        const out: SearchResult[] = []
        const conceptName = (c: string) => TRACK_VI.concepts[c]?.name ?? c
        const seen = new Set<string>()
        for (const e of [...TRACK.exercises, ...PRACTICE]) {
          if (out.length >= max) break
          if (seen.has(e.slug)) continue
          seen.add(e.slug)
          const vi = TRACK_VI.exercises[e.slug]?.name ?? PRACTICE_VI.exercises[e.slug]?.name
          const concepts = ('concepts' in e ? e.concepts : e.practices).map(conceptName)
          if (!hit(e.slug, e.name, vi ?? '', ...concepts)) continue
          out.push({
            kind: 'page',
            id: `code-ex:${e.slug}`,
            title: vi ?? e.name,
            subtitle: vi && vi !== e.name ? e.name : (concepts[0] ?? ''),
            route: `/code/${e.slug}`,
          })
        }
        return out
      },
    },
    {
      id: 'code-ocp',
      search: (_q, hit, max) =>
        CERT_AREAS.filter((a) => hit(a.id, a.title, a.titleEn))
          .slice(0, max)
          .map((a) => ({
            kind: 'page',
            id: `code-ocp:${a.id}`,
            title: a.title,
            subtitle: a.titleEn,
            route: `/code/cert/learn/${a.id}`,
          })),
    },
  ]
}
