// Tiện ích chung cho spec abuse/monkey: PRNG, stub hành động thoát app, kiểm tra sức khoẻ
import { expect, type ElectronApplication, type Page } from '@playwright/test'
import { seriousErrors, type LaunchedApp } from './fixtures'

// mulberry32: PRNG xác định để phát lại lượt đi từ seed
export function rng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)] as T,
    chance: (p: number) => next() < p,
  }
}
export type Rng = ReturnType<typeof rng>

// Thay API Electron mở cửa sổ gốc hoặc thoát app để click ngẫu nhiên không bị kẹt
export async function stubLeavingActions(app: ElectronApplication) {
  await app.evaluate(({ app: electronApp, dialog, shell }) => {
    const g = globalThis as unknown as { __lqStubbed?: { external: string[]; dialogs: number; relaunch: number } }
    g.__lqStubbed = { external: [], dialogs: 0, relaunch: 0 }
    const s = g.__lqStubbed
    const d = dialog as unknown as Record<string, unknown>
    d.showSaveDialog = async () => (s.dialogs++, { canceled: true, filePath: '' })
    d.showOpenDialog = async () => (s.dialogs++, { canceled: true, filePaths: [] })
    d.showMessageBox = async () => (s.dialogs++, { response: 0, checkboxChecked: false })
    const sh = shell as unknown as Record<string, unknown>
    sh.openExternal = async (url: string) => void s.external.push(url)
    sh.openPath = async () => ''
    sh.showItemInFolder = () => undefined
    // Chỉ stub relaunch: Playwright cần quit/exit để đóng app cuối test
    ;(electronApp as unknown as Record<string, unknown>).relaunch = () => void s.relaunch++
  })
}

// Hoàn tất onboarding qua API để test bắt đầu ở dashboard
export async function completeOnboarding(page: Page, name = 'Minh') {
  await page.evaluate(async (displayName) => {
    await window.lq.invoke('learner:updateProfile', {
      displayName,
      interests: ['travel'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    })
    await window.lq.invoke('journey:placementSkip')
  }, name)
  await page.reload()
  await page.waitForSelector('#main-scroll')
}

// Đi tới route bằng cách đặt hash
export const goto = (page: Page, route: string) => page.evaluate((r) => (window.location.hash = `#${r}`), route)

// Gọi IPC khứ hồi, trả về ms hoặc Infinity nếu không phản hồi kịp
export async function ipcPing(page: Page, timeoutMs = 2000): Promise<number> {
  const started = Date.now()
  const ok = await Promise.race([
    page
      .evaluate(async () => (await window.lq.invoke('settings:get')).ok)
      .then((r) => r)
      .catch(() => false),
    new Promise<false>((r) => setTimeout(() => r(false), timeoutMs)),
  ])
  return ok ? Date.now() - started : Infinity
}

export interface Health {
  boundary: boolean
  blank: boolean
  overflow: number
  docOverflow: number
  route: string
}

// Đọc trạng thái sức khoẻ của trang (lỗi, trắng, tràn ngang)
export async function readHealth(page: Page): Promise<Health> {
  return page.evaluate(() => {
    const main = document.getElementById('main-scroll')
    const root = document.getElementById('root')
    const text = (main ?? root)?.innerText.trim() ?? ''
    return {
      boundary: /Something went wrong/.test(document.body.innerText),
      blank: !main || text.length === 0,
      overflow: main ? main.scrollWidth - main.clientWidth : 0,
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      route: window.location.hash,
    }
  })
}

// Ném lỗi mô tả khi app ở trạng thái hỏng
export async function assertHealthy(lq: LaunchedApp, seen: number, opts: { ping?: boolean } = {}) {
  const { page } = lq
  const errors = seriousErrors(lq.consoleErrors.slice(seen))
  if (errors.length) throw new Error(`console error: ${errors.join(' | ').slice(0, 600)}`)
  let h = await readHealth(page)
  // Animation chuyển trang có thể tràn một khung hình: chỉ tính trạng thái kéo dài
  if (h.blank || h.overflow > 1 || h.docOverflow > 1) {
    await page.waitForTimeout(900)
    h = await readHealth(page)
  }
  if (h.boundary) throw new Error(`error boundary shown on ${h.route}`)
  if (h.blank) throw new Error(`blank page on ${h.route}`)
  if (h.overflow > 1 || h.docOverflow > 1)
    throw new Error(`horizontal overflow ${Math.max(h.overflow, h.docOverflow)}px on ${h.route}`)
  if (opts.ping !== false) {
    const ms = await ipcPing(page)
    if (!Number.isFinite(ms)) throw new Error(`IPC ping did not answer within 2 s on ${h.route}`)
  }
}

// Khẳng định app đang khoẻ
export async function expectHealthy(lq: LaunchedApp, seen = 0) {
  await expect(assertHealthy(lq, seen)).resolves.toBeUndefined()
}

// Đổi kích thước nội dung cửa sổ
export async function setWindowSize(app: ElectronApplication, width: number, height: number) {
  await app.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height),
    { width, height },
  )
  // Trang phải thật sự có cỡ này, kiểm tra bố cục ở cỡ nhỏ nhất mới có nghĩa
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getContentSize()))
    .toEqual([width, height])
}

// Chuỗi người học bất cẩn hoặc nghịch có thể gõ
export const NASTY_TEXT = [
  'hello',
  'Xin chào, tôi tên là Nguyễn Văn Minh – học tiếng Anh!',
  'Tiếng Việt có dấu: ắ ằ ẳ ẵ ặ ề ể ễ ệ ố ồ ổ ỗ ộ ứ ừ ử ữ ự đ',
  '😀🎉🔥👨‍👩‍👧‍👦🇻🇳 emoji 🙃',
  '<script>alert(1)</script><img src=x onerror=alert(2)>',
  '"; DROP TABLE vocab; --',
  '12345678901234567890',
  '-1',
  '0',
  '1e309',
  'NaN',
  '   ',
  '​​​zero​width​',
  'مرحبا بالعالم שלום עולם',
  '‮RTL override text',
  'a'.repeat(5000),
  'word '.repeat(1200),
  'Supercalifragilisticexpialidocious'.repeat(20),
  '%s %d {{x}} ${x} \\n \\u0000',
  'null',
  'undefined',
] as const

// Bọc điểm vào IPC của main để đếm lệnh theo kênh và chèn độ trễ/lỗi
export async function instrumentIpc(app: ElectronApplication) {
  await app.evaluate(({ ipcMain }) => {
    type Handler = (e: unknown, channel: string, payload: unknown) => Promise<unknown>
    const g = globalThis as unknown as {
      __lqIpc?: { calls: string[]; delay: Record<string, number>; fail: Record<string, unknown> }
    }
    if (g.__lqIpc) return
    const map = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })._invokeHandlers
    const orig = map.get('lq:invoke')
    if (!orig) throw new Error('lq:invoke handler not found')
    const state = { calls: [] as string[], delay: {} as Record<string, number>, fail: {} as Record<string, unknown> }
    g.__lqIpc = state
    ipcMain.removeHandler('lq:invoke')
    ipcMain.handle('lq:invoke', async (e, channel: string, payload: unknown) => {
      state.calls.push(channel)
      const ms = state.delay[channel] ?? 0
      if (ms) await new Promise((r) => setTimeout(r, ms))
      const fail = state.fail[channel]
      if (fail) return { ok: false, error: fail }
      return orig(e, channel, payload)
    })
  })
}

// Đếm số lần main nhận một kênh IPC
export async function ipcCalls(app: ElectronApplication, channel: string): Promise<number> {
  return app.evaluate(
    (_e, ch) =>
      (globalThis as unknown as { __lqIpc: { calls: string[] } }).__lqIpc.calls.filter((c) => c === ch).length,
    channel,
  )
}

// Chèn độ trễ (ms) cho một kênh IPC
export async function setIpcDelay(app: ElectronApplication, channel: string, ms: number) {
  await app.evaluate(
    (_e, a) => {
      ;(globalThis as unknown as { __lqIpc: { delay: Record<string, number> } }).__lqIpc.delay[a.channel] = a.ms
    },
    { channel, ms },
  )
}

// Cho kênh lỗi như khi mất mạng (null để xoá)
export async function setIpcFailure(
  app: ElectronApplication,
  channel: string,
  error: { code: string; message: string; hint?: string } | null,
) {
  await app.evaluate(
    (_e, a) => {
      const f = (globalThis as unknown as { __lqIpc: { fail: Record<string, unknown> } }).__lqIpc.fail
      if (a.error) f[a.channel] = a.error
      else delete f[a.channel]
    },
    { channel, error },
  )
}

export const OFFLINE_ERROR = {
  code: 'ai_network',
  message: 'Không kết nối được tới máy chủ AI. Kiểm tra Internet.',
}
