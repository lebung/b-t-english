// Hàm xáo trộn, hỗ trợ rng có hạt giống để tái lập thứ tự
import { hashString, seededRandom } from './dates'

// Rng có hạt giống từ chuỗi bất kỳ: cùng khóa luôn ra cùng dãy
export function rngFor(key: string): () => number {
  return seededRandom(hashString(key))
}

// Xáo trộn Fisher-Yates ra mảng mới
export function shuffled<T>(xs: readonly T[], rng: () => number = Math.random): T[] {
  const out = [...xs]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j] as T, out[i] as T]
  }
  return out
}

// Hoán vị ngẫu nhiên của 0..n-1
export function permutation(n: number, rng: () => number = Math.random): number[] {
  return shuffled(
    Array.from({ length: n }, (_, i) => i),
    rng,
  )
}

// Các tập đáp án mà thứ tự có nghĩa (True/False/Not Given...) phải giữ nguyên
const FIXED_SETS = [
  ['true', 'false', 'not given'],
  ['yes', 'no', 'not given'],
  ['true', 'false'],
  ['yes', 'no'],
]
const POSITIONAL = /\b(all|none|both|neither) of (the )?(above|these|them)\b|^(a|b) and (a|b)$/i

// Đáp án có thứ tự mang nghĩa ("All of the above"...) thì không được xáo
export function keepsOptionOrder(options: readonly string[]): boolean {
  const norm = options.map((o) => o.trim().toLowerCase().replace(/[.!]$/, ''))
  if (FIXED_SETS.some((set) => set.length === norm.length && set.every((s, i) => norm[i] === s))) return true
  return options.some((o) => POSITIONAL.test(o.trim()))
}

// Thứ tự hiển thị: order[vị trí hiển thị] = chỉ số gốc; chấm điểm bằng chỉ số gốc
export function optionOrder(options: readonly string[], rng: () => number = Math.random): number[] {
  if (keepsOptionOrder(options)) return options.map((_, i) => i)
  return permutation(options.length, rng)
}

// Chọn ngẫu nhiên một phần tử (undefined nếu mảng rỗng)
export function pickOne<T>(xs: readonly T[], rng: () => number = Math.random): T | undefined {
  return xs.length ? xs[Math.floor(rng() * xs.length)] : undefined
}
