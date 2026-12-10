// Báo có bản iOS mới: app cài qua AltStore không tự cập nhật được, nên so phiên bản với nguồn AltStore
// (file altstore.json trong release "ios" của repo phát hành) rồi chỉ đường cài.
export const RELEASES_REPO = 'lebung/b-t-english-releases'
export const IOS_TAG = 'ios'
export const SOURCE_URL = `https://github.com/${RELEASES_REPO}/releases/download/${IOS_TAG}/altstore.json`
// Mở SideStore và thêm nguồn (một lần); sau đó tab Updates của SideStore có nút Update. AltStore dùng link riêng.
export const ADD_SOURCE_URL = `sidestore://source?url=${encodeURIComponent(SOURCE_URL)}`
export const ALTSTORE_SOURCE_URL = `altstore://source?url=${encodeURIComponent(SOURCE_URL)}`
export const OPEN_SIDESTORE_URL = 'sidestore://'

// So phiên bản dạng 1.4.0; số thiếu coi là 0
export function newerThan(a: string, b: string): boolean {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d > 0
  }
  return false
}

// Phiên bản mới nhất ghi trong tên release ("iOS 1.4.0"); API GitHub cho phép gọi từ trình duyệt (CORS)
export function versionOfRelease(r: unknown): string | null {
  const name = (r as { name?: unknown } | null)?.name
  const m = typeof name === 'string' ? /(\d+\.\d+\.\d+)/.exec(name) : null
  return m ? m[1]! : null
}

/**
 * Ghi chú phát hành trong thân release (scripts/ios_publish.py, PLAN UX 0.10): phần trước đoạn cuối
 * "Bản iOS x cho AltStore…". Bỏ dòng trống, tiêu đề markdown và dấu gạch đầu dòng; tối đa `max` dòng.
 */
export function releaseNotes(r: unknown, max = 5): string[] {
  const body = (r as { body?: unknown } | null)?.body
  if (typeof body !== 'string') return []
  const paras = body
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .filter((p) => !/^\s*Bản iOS \S+ cho AltStore/.test(p))
  return paras
    .flatMap((p) => p.split('\n'))
    .map((l) => l.replace(/^\s*(?:#+|[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, max)
}

export interface IosRelease {
  version: string
  notes: string[]
}

// Bản mới nhất và ghi chú của nó; API GitHub cho phép gọi từ trình duyệt (CORS)
export async function latestIosRelease(fetchImpl: typeof fetch = fetch): Promise<IosRelease | null> {
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${RELEASES_REPO}/releases/tags/${IOS_TAG}`, {
      headers: { accept: 'application/vnd.github+json' },
    })
    if (!res.ok) return null
    const r: unknown = await res.json()
    const version = versionOfRelease(r)
    return version ? { version, notes: releaseNotes(r) } : null
  } catch {
    return null
  }
}

export async function latestIosVersion(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  return (await latestIosRelease(fetchImpl))?.version ?? null
}

// Banner bản mới: "Để sau" ghi nhớ theo bản, nên mỗi bản chỉ báo một lần (lưu trong máy, không đồng bộ)
export const UPDATE_SEEN_KEY = 'lq.update.dismissed'
export function shouldShowUpdate(latest: string | null, current: string, dismissed: string | null): boolean {
  return !!latest && newerThan(latest, current) && dismissed !== latest
}

// Chỉ app iOS (Capacitor) mới cần dải này; trình duyệt luôn chạy bản mới nhất
export function isNativeApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return !!cap?.isNativePlatform?.()
}
