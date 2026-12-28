// Đường dẫn của bản điện thoại (PLAN UX 3.6): danh sách trang có thật, đổi route máy tính sang route điện thoại
// và chuyển hướng của các trang đã gộp. Route đã lưu hoặc sinh ra (nhiệm vụ, lời khuyên của Huấn luyện AI,
// kế hoạch) giữ nguyên ở nguồn; điện thoại đổi lúc mở.

/** Mảng học tiếng Anh: mỗi mảng một thư mục `screens/en/<khóa>`, route `/<khóa>/*`. */
export const EN_MODULE_KEYS = [
  'vocab',
  'grammar',
  'reading',
  'listening',
  'voa',
  'stories',
  'speaking',
  'writing',
  'ielts',
  'journey',
  'adventure',
  'coach',
] as const

/** Trang cấp một của App.tsx (ngoài các mảng tiếng Anh); `:x` là tham số, `/*` là có route con. */
export const PHONE_PAGES = [
  '/',
  '/session',
  '/session/check',
  '/progress',
  '/progress/topic/:id',
  '/progress/mistakes',
  '/progress/retry/:id',
  '/learn',
  '/review',
  '/stats',
  '/reports',
  '/tutor',
  '/search',
  '/settings',
  '/istqb',
  '/istqb/practice',
  '/istqb/exam',
  '/istqb/result/:id',
  '/istqb/learn',
  '/istqb/learn/:lo',
  '/istqb/glossary',
  '/istqb/history',
  '/istqb/dashboard',
  '/istqb/reports/*',
  '/istqb/tutor',
  '/istqb/bank',
  '/code',
  '/code/learn',
  '/code/learn/:area',
  '/code/practice',
  '/code/practice/run',
  '/code/practice/result',
  '/code/mock',
  '/code/mock/run',
  '/code/result/:key',
  '/code/history',
  '/code/course/*',
] as const

/**
 * Trang đã gộp: đường cũ → trang mới. Đường cũ vẫn mở được (chuyển hướng, thay mục lịch sử).
 * - Thống kê chi tiết của Phiêu lưu là nội dung tab Tiến độ.
 * - Báo cáo chỉ còn một trang, trong Huấn luyện AI.
 */
export const PHONE_REDIRECTS: Readonly<Record<string, string>> = {
  '/adventure/stats': '/stats',
  '/reports': '/coach/reports',
}

const pathOf = (route: string) => route.split(/[?#]/)[0]?.replace(/\/+$/, '') || '/'

// Một mẫu route khớp một đường dẫn (không có phần ?query)
function matches(pattern: string, path: string): boolean {
  const p = pattern.split('/').filter(Boolean)
  const s = path.split('/').filter(Boolean)
  if (p.at(-1) === '*')
    return s.length >= p.length - 1 && p.slice(0, -1).every((x, i) => x.startsWith(':') || x === s[i])
  return p.length === s.length && p.every((x, i) => x.startsWith(':') || x === s[i])
}

/** Đường dẫn mở được một trang thật trên điện thoại (không rơi vào route `*` về Hôm nay). */
export function isPhoneRoute(route: string): boolean {
  const path = pathOf(route)
  const seg = path.split('/').filter(Boolean)[0] ?? ''
  if ((EN_MODULE_KEYS as readonly string[]).includes(seg)) return true
  return PHONE_PAGES.some((p) => matches(p, path))
}

/** Route máy tính (nhiệm vụ, lời khuyên, kế hoạch, khay) → route điện thoại. Phần ?query giữ nguyên. */
export function phoneRoute(route: string): string {
  const r = route.trim() || '/'
  const path = pathOf(r)
  const under = (root: string) => path === root || path.startsWith(`${root}/`)
  if (path === '/vocabulary/review') return '/review'
  // Mã trang con của máy tính không trùng mã trên điện thoại: mở trang đầu của mảng
  if (under('/vocabulary')) return '/vocab'
  if (under('/cinema')) return '/stories'
  if (under('/game')) return '/adventure'
  if (path === '/assessment') return '/journey/assessment'
  if (path === '/onboarding') return '/journey/onboarding'
  if (path.startsWith('/settings/')) return '/settings'
  if (PHONE_REDIRECTS[path]) return PHONE_REDIRECTS[path]
  return r
}
