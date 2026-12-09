// Móc chỉ dùng cho test chụp ảnh (PLAN UX 0.1): seed cho rng và giờ bắt đầu cố định.
// Chỉ đọc khi LQ_E2E=1 và app chưa đóng gói; thiếu biến thì trả rỗng, app chạy như thường.

export interface E2eSeam {
  /** rng có seed cho các service nhận rng (ISTQB, Glossary, chứng chỉ Code) */
  rng?: () => number
  /** Đồng hồ bắt đầu từ LQ_E2E_NOW rồi chạy tiếp theo giờ thật */
  now?: () => Date
}

// mulberry32: cùng seed thì cùng dãy số
export function seededRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Đọc LQ_E2E_SEED (số nguyên) và LQ_E2E_NOW (ISO); enabled = LQ_E2E=1 && !app.isPackaged
export function readE2eSeam(env: NodeJS.ProcessEnv, enabled: boolean, realNow: () => number = Date.now): E2eSeam {
  if (!enabled) return {}
  const seam: E2eSeam = {}
  const seed = Number(env.LQ_E2E_SEED)
  if (env.LQ_E2E_SEED && Number.isFinite(seed)) seam.rng = seededRng(seed)
  const base = env.LQ_E2E_NOW ? Date.parse(env.LQ_E2E_NOW) : NaN
  if (Number.isFinite(base)) {
    const start = realNow()
    seam.now = () => new Date(base + (realNow() - start))
  }
  return seam
}
