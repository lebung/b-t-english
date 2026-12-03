// Tiện ích test: kernel trong bộ nhớ với mã hoá giả và cầu nối host giả
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createKernel, type Kernel, type KernelLog } from '../../src/main/kernel'
import type { Cipher } from '../../src/main/kernel/secure/keyStore'
import { NullTelegram } from '../../src/main/kernel/telegram/port'
import { IpcRouter } from '../../src/main/ipc/router'
import { registerKernelHandlers, type HostBridge } from '../../src/main/ipc/kernelHandlers'
import { MODULES_MAIN } from '../../src/modules/registry.main'

// Thay DPAPI đảo ngược được để test khẳng định khoá không lưu dạng rõ
export const fakeCipher: Cipher = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(s.split('').reverse().join(''), 'utf8').map((b) => b ^ 0x5a) as Buffer,
  decryptString: (b) =>
    Buffer.from(b.map((x) => x ^ 0x5a))
      .toString('utf8')
      .split('')
      .reverse()
      .join(''),
}

// Module Code không được thấy JDK của dev trong test thường (test chạy Java tự bật)
process.env.LQ_CODE_JAVA ??= 'none'

// Thư mục trống mới trong thư mục tạm của lượt chạy, xoá sau khi chạy xong
export function tempDir(prefix = 'lq-test-'): string {
  const parent =
    process.env.LQ_TEST_TMP && fs.existsSync(process.env.LQ_TEST_TMP) ? process.env.LQ_TEST_TMP : os.tmpdir()
  return fs.mkdtempSync(path.join(parent, prefix))
}

export interface TestKernelOptions {
  mockAi?: boolean
  now?: () => Date
  fetchImpl?: typeof fetch
  persistent?: boolean
  dir?: string
  // 'null' (mặc định): module nhận NullTelegram; 'real': giữ TelegramService thật cho test bot
  telegram?: 'null' | 'real'
  // Log của kernel + router (mặc định im lặng); test abuse bắt lỗi 'internal'
  log?: KernelLog
}

// Dựng kernel trong bộ nhớ (hoặc trên thư mục cho trước) với migration của mọi module
export async function makeKernel(opts: TestKernelOptions = {}): Promise<{ kernel: Kernel; dir: string }> {
  const dir = opts.dir ?? tempDir()
  const moduleMigrations = Object.fromEntries(
    MODULES_MAIN.filter((m) => m.migrations?.length).map((m) => [m.id, m.migrations ?? []]),
  )
  const kernel = await createKernel({
    paths: {
      userData: dir,
      dbFile: opts.persistent ? path.join(dir, 'data', 'lq.sqlite') : null,
      backups: path.join(dir, 'backups'),
      keysFile: path.join(dir, 'secure', 'keys.bin'),
      logs: path.join(dir, 'logs'),
    },
    cipher: fakeCipher,
    mockAi: opts.mockAi ?? true,
    now: opts.now,
    fetchImpl: opts.fetchImpl,
    log: opts.log,
    moduleMigrations,
  })
  if ((opts.telegram ?? 'null') === 'null') kernel.telegram = new NullTelegram()
  return { kernel, dir }
}

// Cầu nối host giả, ghi lại thông báo và liên kết đã mở
export function fakeHost(
  overrides: Partial<HostBridge> = {},
): HostBridge & { notifications: string[]; opened: string[] } {
  const notifications: string[] = []
  const opened: string[] = []
  return {
    version: '1.0.0-test',
    versions: { electron: 'test', chrome: 'test', node: process.versions.node },
    saveFile: async () => null,
    openFile: async () => null,
    openExternal: async (url) => {
      opened.push(url)
    },
    openPath: async (p) => {
      opened.push(p)
    },
    notify: (title, body) => notifications.push(`${title}: ${body}`),
    relaunch: () => undefined,
    online: () => true,
    notifications,
    opened,
    ...overrides,
  }
}

// Router đầy đủ với kernel và mọi handler module như production
export async function makeApp(opts: TestKernelOptions & { host?: Partial<HostBridge>; repeatWindowMs?: number } = {}) {
  const { kernel, dir } = await makeKernel(opts)
  const host = fakeHost(opts.host)
  const router = new IpcRouter(opts.log, { repeatWindowMs: opts.repeatWindowMs ?? 0 })
  registerKernelHandlers(router, kernel, host)
  for (const m of MODULES_MAIN) m.register(router, kernel)
  const call = async <T = unknown>(channel: string, payload?: unknown): Promise<T> => {
    const res = await router.dispatch(channel, payload)
    if (!res.ok)
      throw Object.assign(new Error(`${channel}: ${res.error.code} ${res.error.message}`), { ipc: res.error })
    return res.data as T
  }
  return { kernel, dir, host, router, call }
}
