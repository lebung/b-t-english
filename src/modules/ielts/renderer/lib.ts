// Hàm renderer nhỏ của IELTS: đếm ngược, id lượt mock, nhãn kỹ năng
import { Headphones, BookOpen, PenLine, Mic, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { IeltsFormat, IeltsOverview, IeltsSkill, MockTestCard } from '../contract'

export const SKILLS: IeltsSkill[] = ['listening', 'reading', 'writing', 'speaking']

export const SKILL_META: Record<IeltsSkill, { icon: LucideIcon; en: string; vi: string; minutes: number }> = {
  listening: { icon: Headphones, en: 'Listening', vi: 'Nghe', minutes: 30 },
  reading: { icon: BookOpen, en: 'Reading', vi: 'Đọc', minutes: 60 },
  writing: { icon: PenLine, en: 'Writing', vi: 'Viết', minutes: 60 },
  speaking: { icon: Mic, en: 'Speaking', vi: 'Nói', minutes: 14 },
}

// Định dạng giây thành mm:ss
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (v: number) => String(v).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

// Giây đã trôi và giây còn lại của minutes; gọi onTimeUp một lần khi về 0. `startElapsed`: số giây đã làm trước khi
// rời bài (làm tiếp bài đã lưu – đồng hồ dừng trong lúc rời bài, PLAN 2.1)
export function useExamClock(minutes: number, onTimeUp?: () => void, startElapsed = 0) {
  const start = useRef(Date.now() - Math.max(0, startElapsed) * 1000)
  const [now, setNow] = useState(Date.now())
  const fired = useRef(false)
  const cb = useRef(onTimeUp)
  cb.current = onTimeUp
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])
  const elapsed = Math.max(0, Math.floor((now - start.current) / 1000))
  const left = minutes * 60 - elapsed
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true
      cb.current?.()
    }
  }, [left])
  return { elapsed, left }
}

// Bài đang làm của một phần thi (PLAN 5.6): lưu trên máy để "Lưu và thoát" rồi làm tiếp đúng chỗ, đồng hồ dừng khi
// rời bài. Khóa mới `ielts.run.<kỹ năng>.<id phần>`, cùng kiểu với `ielts.draft.…`/`ielts.mock.…` (không đồng bộ, không
// đổi schema). Bản nháp Writing vẫn ở `ielts.draft.…` (giữ tên khóa và dạng giá trị); khóa này chỉ thêm đồng hồ.
export interface SectionRun {
  v: 1
  // Lượt thi thử của bài đang lưu; khác lượt đang mở thì bỏ (bài cũ của lượt khác)
  mockId: string | null
  // Giây đã làm
  elapsed: number
  // Listening/Reading: đáp án theo số câu
  answers?: Record<string, string>
  // Listening: số Part (1–4) đã phát – trong đề thi thử mỗi Part chỉ nghe một lần, cờ này đi theo bài làm
  heard?: number[]
  // Part/bài đọc/task đang mở
  page?: number
  // Speaking: câu trả lời đã ghi và bước đang hỏi
  spoken?: unknown[]
  step?: number
  savedAt: number
}

export const sectionRunKey = (skill: IeltsSkill, id: string) => `ielts.run.${skill}.${id}`

// Bài vừa nộp hoặc vừa hủy: không ghi lại lúc màn làm bài đóng (lưu khi rời màn chạy sau khi nộp xong)
const closed = new Set<string>()

const nums = (x: unknown): number[] | undefined =>
  Array.isArray(x) ? x.filter((n): n is number => Number.isInteger(n) && n > 0 && n < 100) : undefined

/** Đọc bài đã lưu; hỏng, khác lượt thi thử hoặc dạng lạ thì null (làm từ đầu). */
export function readSectionRun(raw: string | null, mockId: string | null): SectionRun | null {
  if (!raw) return null
  let x: unknown
  try {
    x = JSON.parse(raw)
  } catch {
    return null
  }
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  if (o.v !== 1 || (o.mockId ?? null) !== mockId) return null
  const elapsed = typeof o.elapsed === 'number' && Number.isFinite(o.elapsed) ? Math.max(0, Math.floor(o.elapsed)) : 0
  const answers: Record<string, string> = {}
  if (o.answers && typeof o.answers === 'object')
    for (const [k, v] of Object.entries(o.answers as Record<string, unknown>))
      if (/^\d{1,3}$/.test(k) && typeof v === 'string') answers[k] = v.slice(0, 120)
  return {
    v: 1,
    mockId,
    elapsed,
    answers,
    heard: nums(o.heard) ?? [],
    page: typeof o.page === 'number' && Number.isInteger(o.page) && o.page >= 0 ? o.page : 0,
    spoken: Array.isArray(o.spoken) ? o.spoken : [],
    step: typeof o.step === 'number' && Number.isInteger(o.step) && o.step >= 0 ? o.step : 0,
    savedAt: typeof o.savedAt === 'number' ? o.savedAt : 0,
  }
}

/** Bài đã lưu của một phần (null nếu chưa có). Mở màn làm bài thì bỏ dấu "đã nộp" của khóa này. */
export function loadSectionRun(key: string, mockId: string | null): SectionRun | null {
  closed.delete(key)
  try {
    return readSectionRun(localStorage.getItem(key), mockId)
  } catch {
    return null
  }
}

/** Lưu bài đang làm (bỏ qua nếu bài vừa nộp/hủy). */
export function saveSectionRun(key: string, run: Omit<SectionRun, 'v' | 'savedAt'>) {
  if (closed.has(key)) return
  try {
    localStorage.setItem(key, JSON.stringify({ v: 1, ...run, savedAt: Date.now() }))
  } catch {
    // không có storage: lần sau làm từ đầu
  }
}

/** Xóa bài đã lưu (đã nộp hoặc hủy bài). */
export function clearSectionRun(key: string) {
  closed.add(key)
  try {
    localStorage.removeItem(key)
  } catch {
    // bỏ qua
  }
}

// Id lượt có dạng "ma3-k2x9q1zt" (mock academic 3); main gom 4 kết quả theo id

const runKey = (format: IeltsFormat, n: number) => `ielts.mock.${format}.${n}`

// Tạo id lượt mock mới
export function newRunId(format: IeltsFormat, n: number): string {
  const rand = Math.random().toString(36).slice(2, 10).padEnd(8, '0')
  const id = `m${format === 'general' ? 'g' : 'a'}${n}-${rand}`
  try {
    localStorage.setItem(runKey(format, n), id)
  } catch {
    // không có storage: id vẫn dùng được trong lần này
  }
  return id
}

// Id lượt mock đang chạy, null nếu chưa có
export function currentRunId(format: IeltsFormat, n: number): string | null {
  try {
    const v = localStorage.getItem(runKey(format, n))
    return v && /^m[ag]\d+-[a-z0-9]{4,}$/.test(v) ? v : null
  } catch {
    return null
  }
}

// Tách id lượt thành định dạng và số đề
export function parseRunId(id: string | null | undefined): { format: IeltsFormat; n: number } | null {
  const m = id ? /^m(a|g)(\d+)-/.exec(id) : null
  return m ? { format: m[1] === 'g' ? 'general' : 'academic', n: Number(m[2]) } : null
}

// Màu của band so với mục tiêu
export const bandTone = (band: number | null, target: number | null): 'success' | 'warning' | 'danger' | 'neutral' =>
  band === null ? 'neutral' : band >= (target ?? 6.5) ? 'success' : band >= (target ?? 6.5) - 1 ? 'warning' : 'danger'

// Hiển thị band một chữ số thập phân
export const fmtBand = (b: number | null | undefined) => (b === null || b === undefined ? '–' : b.toFixed(1))

// Đường dẫn làm một phần của đề thi thử với id lượt (trang đề thi thử và "Việc tiếp theo" ở trang kết quả).
// Thẻ đề (MockTestCard) mang TÊN bài Listening/Reading/Speaking chứ không phải id (main gửi title), nên tra id
// theo tên trong danh sách luyện tập của tổng quan; không tra được thì dùng nguyên giá trị như trước.
export function mockSectionPath(
  mock: MockTestCard,
  s: IeltsSkill,
  runId: string,
  practice?: IeltsOverview['practice'],
): string {
  if (s === 'writing') return `/ielts/test/writing/${mock.task1}?task2=${mock.task2}&mock=${runId}`
  const name = s === 'listening' ? mock.listening : s === 'reading' ? mock.reading : mock.speaking
  const list: { id: string; title: string; format?: IeltsFormat }[] = practice?.[s] ?? []
  const hit =
    list.find((t) => t.id === name) ??
    list.find((t) => t.title === name && (t.format === undefined || t.format === mock.format))
  return `/ielts/test/${s}/${encodeURIComponent(hit?.id ?? name)}?mock=${runId}`
}
