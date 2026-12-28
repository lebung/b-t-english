// Điều hướng máy tính (PLAN 3.2): mục thanh bên nào đang sáng, và các trang gộp chung một mục (Q2)
import { NAMES, type Name } from '@shared/names'

/** Phần cần biết của một mục thanh bên để tìm mục đang sáng. */
export interface NavMatchItem {
  path: string
  activeFor?: string[]
}

// Đường dẫn khớp tiền tố p: đúng p, hoặc trang con của p. "/" chỉ khớp đúng "/" (mọi trang đều bắt đầu bằng "/")
const matches = (pathname: string, p: string) => pathname === p || (p !== '/' && pathname.startsWith(`${p}/`))

/**
 * Đường dẫn của mục thanh bên đang sáng: mục có tiền tố (đường dẫn của mục hoặc `activeFor`) dài nhất khớp trang
 * đang mở. Trang con sáng mục cha (bài tập Java `/code/:slug` sáng "Hôm nay"), trang chi tiết của mục khác thì
 * mục đó thắng vì tiền tố dài hơn (`/code/cert/mock` sáng "Chứng chỉ OCP"). Không mục nào khớp → null.
 */
export function activeNavPath(nav: NavMatchItem[], pathname: string): string | null {
  let best: { path: string; len: number } | null = null
  for (const n of nav) {
    for (const p of [n.path, ...(n.activeFor ?? [])]) {
      if (matches(pathname, p) && (!best || p.length > best.len)) best = { path: n.path, len: p.length }
    }
  }
  return best?.path ?? null
}

/** Một tab của mục gộp: nhãn, trang mở khi bấm, các tiền tố đường dẫn thuộc tab. */
export interface SectionTab {
  id: string
  label: Name
  path: string
  prefixes: string[]
}

/**
 * Mục gộp của thanh bên Tiếng Anh: đường dẫn cũ giữ nguyên, mỗi trang cũ thành một tab của mục.
 * - Lộ trình: Hành trình · Giáo trình · Khóa video VOA.
 * - Kỹ năng: Nghe · Nói · Đọc · Viết · Ngữ pháp · Truyện tương tác · Gia sư AI.
 * - Tiến độ: Năng lực (/progress) · Tổng quan (nội dung Thống kê, giống tab Tiến độ điện thoại) · Phiêu lưu · Huấn luyện AI.
 */
export const NAV_SECTIONS = {
  journey: [
    { id: 'journey', label: NAMES.english.journey, path: '/journey', prefixes: ['/journey'] },
    { id: 'course', label: NAMES.english.course, path: '/journey/course', prefixes: ['/journey/course'] },
    { id: 'voa', label: NAMES.english.voa, path: '/voa', prefixes: ['/voa'] },
  ],
  skills: [
    { id: 'listening', label: NAMES.english.listening, path: '/listening', prefixes: ['/listening'] },
    { id: 'speaking', label: NAMES.english.speaking, path: '/speaking', prefixes: ['/speaking'] },
    { id: 'reading', label: NAMES.english.reading, path: '/reading', prefixes: ['/reading'] },
    { id: 'writing', label: NAMES.english.writing, path: '/writing', prefixes: ['/writing'] },
    { id: 'grammar', label: NAMES.english.grammar, path: '/grammar', prefixes: ['/grammar'] },
    { id: 'cinema', label: NAMES.english.stories, path: '/cinema', prefixes: ['/cinema'] },
    { id: 'tutor', label: NAMES.english.tutor, path: '/tutor', prefixes: ['/tutor'] },
  ],
  progress: [
    { id: 'mastery', label: { vi: 'Năng lực', en: 'Mastery' }, path: '/progress', prefixes: ['/progress'] },
    { id: 'stats', label: { vi: 'Tổng quan', en: 'Overview' }, path: '/stats', prefixes: ['/stats'] },
    { id: 'game', label: NAMES.english.adventure, path: '/game', prefixes: ['/game'] },
    { id: 'coach', label: NAMES.english.coach, path: '/coach', prefixes: ['/coach'] },
  ],
} as const satisfies Record<string, SectionTab[]>

export type NavSection = keyof typeof NAV_SECTIONS

/** Tab của mục gộp ứng với trang đang mở (tiền tố dài nhất), mặc định tab đầu. */
export function sectionTabFor(section: NavSection, pathname: string): SectionTab {
  const tabs: readonly SectionTab[] = NAV_SECTIONS[section]
  let best: { tab: SectionTab; len: number } | null = null
  for (const t of tabs)
    for (const p of t.prefixes)
      if (matches(pathname, p) && (!best || p.length > best.len)) best = { tab: t, len: p.length }
  return best?.tab ?? tabs[0]!
}

/** Tiền tố các trang của mục gộp, trừ trang của chính mục: khai vào `activeFor` của mục thanh bên. */
export const sectionActiveFor = (section: NavSection, own: string): string[] =>
  NAV_SECTIONS[section].map((t) => t.path).filter((p) => p !== own && !p.startsWith(`${own}/`))
