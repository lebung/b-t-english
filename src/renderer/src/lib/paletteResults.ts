// Xếp kết quả Ctrl+K theo chế độ (PLAN 3.3): kết quả của chế độ đang dùng trước, phần còn lại thành nhóm "Chế độ khác"
import type { AppMode, SearchResult } from '@shared/types'
import { DEFAULT_MODE, modeOfPath } from './modes'

/** Nguồn của kết quả: kind, hoặc tiền tố id của nguồn do module khai (`istqb-lo:FL-1.1.1` → `istqb-lo`) */
export type ResultSource = SearchResult['kind'] | 'istqb-lo' | 'istqb-term' | 'istqb-q' | 'code-ex' | 'code-ocp'

const MODULE_SOURCES = ['istqb-lo', 'istqb-term', 'istqb-q', 'code-ex', 'code-ocp'] as const

export function resultSource(r: Pick<SearchResult, 'kind' | 'id'>): ResultSource {
  if (r.kind !== 'page') return r.kind
  const prefix = r.id.split(':')[0]
  return (MODULE_SOURCES as readonly string[]).includes(prefix ?? '') ? (prefix as ResultSource) : 'page'
}

/** Nhãn loại của kết quả ở dòng phụ (tiếng Việt theo bảng tên 4.7) */
export const SOURCE_LABEL: Record<ResultSource, { en: string; vi: string }> = {
  page: { en: 'Page', vi: 'Trang' },
  reading: { en: 'Reading', vi: 'Bài đọc' },
  listening: { en: 'Listening', vi: 'Bài nghe' },
  story: { en: 'Interactive story', vi: 'Truyện tương tác' },
  grammar: { en: 'Grammar', vi: 'Ngữ pháp' },
  'writing-prompt': { en: 'Writing task', vi: 'Đề viết' },
  'speaking-prompt': { en: 'Speaking task', vi: 'Đề nói' },
  vocab: { en: 'Your word', vi: 'Từ của bạn' },
  dictionary: { en: 'Dictionary', vi: 'Từ điển' },
  'istqb-lo': { en: 'ISTQB lesson', vi: 'Bài học ISTQB' },
  'istqb-term': { en: 'ISTQB term', vi: 'Thuật ngữ ISTQB' },
  'istqb-q': { en: 'Question', vi: 'Câu hỏi' },
  'code-ex': { en: 'Java exercise', vi: 'Bài tập Java' },
  'code-ocp': { en: 'OCP topic', vi: 'Chủ đề OCP' },
}

/**
 * Chế độ của kết quả. Trang chung (Cài đặt, Yêu thích) không thuộc chế độ nào → null, xếp như chế độ đang dùng.
 * Trang "/" là Hôm nay của Tiếng Anh.
 */
export function resultMode(r: Pick<SearchResult, 'route'>): AppMode | null {
  const path = r.route.split(/[?#]/)[0] ?? ''
  return path === '/' ? DEFAULT_MODE : modeOfPath(path)
}

/** Số kết quả tối đa của nhóm "Chế độ khác" */
export const OTHER_MODE_MAX = 10

/** Tách kết quả: của chế độ đang dùng (kể cả trang chung) và của chế độ khác (tối đa OTHER_MODE_MAX), giữ thứ tự */
export function splitByMode(results: SearchResult[], mode: AppMode) {
  const current: SearchResult[] = []
  const other: { r: SearchResult; mode: AppMode }[] = []
  for (const r of results) {
    const m = resultMode(r)
    if (m === null || m === mode) current.push(r)
    else if (other.length < OTHER_MODE_MAX) other.push({ r, mode: m })
  }
  return { current, other }
}
