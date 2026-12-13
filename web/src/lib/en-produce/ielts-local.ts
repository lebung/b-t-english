// Trạng thái IELTS lưu trên máy theo tài khoản: định dạng Academic/General (desktop: cờ 'ielts.format'),
// lượt thi thử đang làm, bản nháp bài đang làm (đáp án, bài viết, giờ đã dùng)
import type { IeltsFormat } from '@core/ielts'
import { makeRunId, type SpokenAnswer } from './ielts'

const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const set = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {
    // không có storage: chỉ mất phần ghi nhớ
  }
}

const formatKey = (user: string) => `lq.ielts.format.${user}`
const runKey = (user: string, f: IeltsFormat, n: number) => `lq.ielts.mock.${user}.${f}.${n}`
const draftKey = (user: string, id: string) => `lq.ielts.draft.${user}.${id}`

// Định dạng đang chọn
export const loadFormat = (user: string | null): IeltsFormat =>
  get(formatKey(user ?? 'anon')) === 'general' ? 'general' : 'academic'
export const saveFormat = (user: string | null, f: IeltsFormat) => set(formatKey(user ?? 'anon'), f)

// Id lượt thi thử đang làm của đề n
export function currentRun(user: string | null, f: IeltsFormat, n: number): string | null {
  const v = get(runKey(user ?? 'anon', f, n))
  return v && /^m[ag]\d+-[a-z0-9]{4,}$/.test(v) ? v : null
}

// Bắt đầu lượt thi thử mới
export function startRun(user: string | null, f: IeltsFormat, n: number): string {
  const id = makeRunId(f, n)
  set(runKey(user ?? 'anon', f, n), id)
  return id
}

/** Bản nháp bài đang làm. */
export interface SectionDraft {
  answers?: Record<string, string>
  texts?: Record<string, string>
  /** Giây đã làm (đồng hồ dừng khi rời màn hình). */
  elapsed?: number
  /** Speaking: các câu đã trả lời và bước đang làm. */
  spoken?: SpokenAnswer[]
  step?: number
  /**
   * Listening: số các Part đã phát (PLAN UX 5.6). Trường thêm sau, tùy chọn: nháp cũ không có thì coi như chưa
   * nghe Part nào. Đề thi thử dựa vào đây để giữ luật "chỉ nghe một lần" khi đổi Part hay mở lại bài.
   */
  heard?: number[]
  /**
   * Lúc lưu (mili giây, PLAN UX 5.5): trang chủ IELTS chọn bài dở mới nhất để "Làm tiếp". Trường thêm sau, tùy chọn:
   * nháp cũ không có thì coi như cũ nhất. Chỉ ở trên máy, không đồng bộ.
   */
  savedAt?: number
}

/** Các Part đã nghe trong nháp (bỏ giá trị lạ; nháp cũ không có trường này). */
export const heardParts = (d: SectionDraft): number[] =>
  Array.isArray(d.heard) ? [...new Set(d.heard.filter((n) => Number.isInteger(n) && n > 0))] : []

// Khóa nháp: phần thi + id đề + lượt mock
export const draftId = (skill: string, id: string, mock: string | null) => `${skill}:${id}:${mock ?? 'solo'}`

export function loadDraft(user: string | null, id: string): SectionDraft {
  try {
    const v = JSON.parse(get(draftKey(user ?? 'anon', id)) ?? '{}') as SectionDraft
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}
export const saveDraft = (user: string | null, id: string, d: SectionDraft, now = Date.now()) =>
  set(draftKey(user ?? 'anon', id), JSON.stringify({ ...d, savedAt: now }))
export const clearDraft = (user: string | null, id: string) => set(draftKey(user ?? 'anon', id), null)

/** Mọi nháp của tài khoản trên máy này (trang chủ IELTS tìm bài dở). Nháp hỏng bị bỏ qua. */
export function listDrafts(user: string | null): { id: string; draft: SectionDraft }[] {
  const prefix = draftKey(user ?? 'anon', '')
  const out: { id: string; draft: SectionDraft }[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(prefix)) continue
      const id = k.slice(prefix.length)
      const d = loadDraft(user, id)
      if (Object.keys(d).length) out.push({ id, draft: d })
    }
  } catch {
    // không có storage: không có nháp
  }
  return out
}
