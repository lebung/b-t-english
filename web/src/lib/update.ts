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

export async function latestIosVersion(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${RELEASES_REPO}/releases/tags/${IOS_TAG}`, {
      headers: { accept: 'application/vnd.github+json' },
    })
    return res.ok ? versionOfRelease(await res.json()) : null
  } catch {
    return null
  }
}

// Chỉ app iOS (Capacitor) mới cần dải này; trình duyệt luôn chạy bản mới nhất
export function isNativeApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return !!cap?.isNativePlatform?.()
}
