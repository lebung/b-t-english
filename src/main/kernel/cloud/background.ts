// Việc nền của đám mây: đồng bộ định kỳ và sao lưu hằng ngày
import type { Kernel } from '..'
import { SYNC_INTERVAL_MS } from './sync'

// Chạy nền: đồng bộ sau 5 giây rồi định kỳ, kèm sao lưu hằng ngày; trả về hàm dừng
export function startCloudServices(k: Kernel, opts: { firstDelayMs?: number } = {}): () => void {
  let stopped = false
  // Mỗi lượt: lỗi (offline, server sập) chỉ ghi log, lượt sau tự thử lại
  const tick = async () => {
    if (stopped || !k.cloud.isSignedIn()) return
    if (k.sync.settings().autoSync) {
      try {
        await k.sync.syncNow()
      } catch (err) {
        k.log.warn(`sync failed: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    try {
      await k.cloudBackups.maybeDailyBackup()
    } catch (err) {
      k.log.warn(`cloud backup failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  const first = setTimeout(() => void tick(), opts.firstDelayMs ?? 5000)
  const every = setInterval(() => void tick(), SYNC_INTERVAL_MS)
  return () => {
    stopped = true
    clearTimeout(first)
    clearInterval(every)
  }
}
