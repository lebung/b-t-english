// Preload: chỉ phơi cầu nối tối thiểu theo danh sách cho phép
import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS } from '@modules/contract'
import { PUSH_EVENTS, type LqBridge, type PushEvent } from '@shared/ipc'

// Danh sách kênh và sự kiện được phép; renderer không bao giờ nhận ipcRenderer
const allowed = new Set<string>(CHANNELS)
const events = new Set<string>(PUSH_EVENTS)

// Cầu nối duy nhất phơi ra renderer
const bridge: LqBridge = {
  // Từ chối kênh ngoài danh sách trước khi gửi sang main
  invoke(channel, payload) {
    if (!allowed.has(channel)) {
      return Promise.resolve({
        ok: false,
        error: { code: 'unknown_channel', message: `Channel ${channel} is not allowed` },
      })
    }
    return ipcRenderer.invoke('lq:invoke', channel, payload)
  },
  // Chỉ đăng ký các sự kiện push hợp lệ; trả về hàm huỷ đăng ký
  on(event: PushEvent, listener) {
    if (!events.has(event)) return () => undefined
    const handler = (_e: Electron.IpcRendererEvent, name: string, payload: unknown) => {
      if (name === event) listener(payload)
    }
    ipcRenderer.on('lq:push', handler)
    return () => ipcRenderer.removeListener('lq:push', handler)
  },
  platform: process.platform,
}

contextBridge.exposeInMainWorld('lq', bridge)
