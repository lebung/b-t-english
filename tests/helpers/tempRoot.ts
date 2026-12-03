// Thư mục tạm cho mỗi lượt chạy, xoá ở teardown; thư mục sót của lượt bị kill được dọn lượt sau
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Cũ hơn mốc này thì không thể thuộc lượt chạy đang diễn ra
const STALE_AFTER_MS = 6 * 60 * 60 * 1000

// Xoá thư mục cùng nội dung; Windows có thể còn giữ file nên thử lại
export function removeDirSync(dir: string): boolean {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    return true
  } catch {
    return false
  }
}

// Xoá thư mục, thử lại khi Windows còn giữ file; trả về có xoá được không
export async function removeDir(dir: string): Promise<boolean> {
  try {
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    return true
  } catch {
    return false
  }
}

// Xoá thư mục tạm của OS có tiền tố trong prefixes và đổi lần cuối hơn 6 giờ
export function sweepStaleTempDirs(prefixes: string[]): number {
  const tmp = os.tmpdir()
  const cutoff = Date.now() - STALE_AFTER_MS
  let removed = 0
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(tmp, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const e of entries) {
    if (!e.isDirectory() || !prefixes.some((p) => e.name.startsWith(p))) continue
    const dir = path.join(tmp, e.name)
    try {
      if (fs.statSync(dir).mtimeMs > cutoff) continue
    } catch {
      continue
    }
    if (removeDirSync(dir)) removed++
  }
  return removed
}

// Tạo thư mục cha của lượt chạy, đặt vào process.env[envVar]; trả về hàm teardown
export function createRunRoot(prefix: string, envVar: string, opts: { keep?: boolean } = {}): () => void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  process.env[envVar] = root
  return () => {
    if (opts.keep) {
      console.warn(`Test data kept in ${root}`)
      return
    }
    removeDirSync(root)
  }
}
