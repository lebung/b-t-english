// Hợp đồng mỗi module phải cài ở phía main
import type { Migration } from '../main/db/migrations'
import type { IpcRouter } from '../main/ipc/router'
import type { Kernel } from '../main/kernel'

export interface ModuleMain {
  id: string
  /** Bảng của module, áp sau schema kernel (đặt tên theo id module) */
  migrations?: Migration[]
  register(router: IpcRouter, kernel: Kernel): void
  /** Việc nền (timer, scheduler) chỉ app thật chạy sau bootstrap, không trong test; trả hàm dừng khi thoát */
  start?(kernel: Kernel): () => void
}
