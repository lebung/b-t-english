// Gọi IPC của app từ test chụp ảnh và gắn bộ đếm/chèn lỗi ở main (chỉ trong lượt test)
import { type ElectronApplication, type Page } from '@playwright/test'

// Gọi một kênh qua window.lq.invoke; lấy data ra, báo lỗi khi ok sai
export async function inv<T = unknown>(page: Page, channel: string, payload?: unknown): Promise<T> {
  const res = await page.evaluate(
    async ([c, p]) => {
      const invoke = window.lq.invoke as unknown as (ch: string, x: unknown) => Promise<unknown>
      return invoke(c, p)
    },
    [channel, payload] as const,
  )
  const r = res as { ok?: boolean; data?: unknown; error?: unknown }
  if (!r?.ok) throw new Error(`${channel}: ${JSON.stringify(r?.error ?? r).slice(0, 400)}`)
  return r.data as T
}

interface VisState {
  pending: number
  delay: Record<string, number>
  fail: Record<string, unknown>
  patch: Record<string, unknown>
}

// Bọc handler lq:invoke ở main: đếm lệnh đang chạy, chèn độ trễ, lỗi, hoặc ghép thêm trường vào data
export async function instrumentIpc(app: ElectronApplication) {
  await app.evaluate(({ ipcMain }) => {
    type Handler = (e: unknown, channel: string, payload: unknown) => Promise<unknown>
    const g = globalThis as unknown as { __lqVis?: VisState }
    if (g.__lqVis) return
    const map = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })._invokeHandlers
    const orig = map.get('lq:invoke')
    if (!orig) throw new Error('lq:invoke handler not found')
    const state: VisState = { pending: 0, delay: {}, fail: {}, patch: {} }
    g.__lqVis = state
    ipcMain.removeHandler('lq:invoke')
    ipcMain.handle('lq:invoke', async (e, channel: string, payload: unknown) => {
      state.pending++
      try {
        const ms = state.delay[channel] ?? 0
        if (ms) await new Promise((r) => setTimeout(r, ms))
        if (state.fail[channel]) return { ok: false, error: state.fail[channel] }
        const res = (await orig(e, channel, payload)) as { ok: boolean; data?: unknown }
        const extra = state.patch[channel]
        if (extra && res?.ok) return { ...res, data: { ...(res.data as object), ...(extra as object) } }
        return res
      } finally {
        state.pending--
      }
    })
  })
}

// Đặt chèn trễ / lỗi / ghép data cho một kênh (null để xóa)
export async function setIpc(
  app: ElectronApplication,
  kind: 'delay' | 'fail' | 'patch',
  channel: string,
  value: number | object | null,
) {
  await app.evaluate(
    (_e, a) => {
      const s = (globalThis as unknown as { __lqVis: Record<string, Record<string, unknown>> }).__lqVis[a.kind]!
      if (a.value === null) delete s[a.channel]
      else s[a.channel] = a.value
    },
    { kind, channel, value },
  )
}

// Chờ tới khi main không còn lệnh IPC nào đang chạy (tối đa timeoutMs)
export async function waitIpcIdle(app: ElectronApplication, timeoutMs = 6000) {
  const end = Date.now() + timeoutMs
  let quiet = 0
  while (Date.now() < end) {
    const n = await app.evaluate(() => (globalThis as unknown as { __lqVis?: VisState }).__lqVis?.pending ?? 0)
    quiet = n === 0 ? quiet + 1 : 0
    if (quiet >= 2) return
    await new Promise((r) => setTimeout(r, 60))
  }
}
